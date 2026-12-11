"""Pruebas del backend: coordenadas, motor de planificación y API.

Requieren la capa gold y la caché (uv run python scripts/build_data.py). Se ejecutan sin red.
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta

os.environ["RUTIA_OSRM"] = "0"  # solo caché local
os.environ["RUTIA_EVAL"] = "rapida"  # experimento de evaluación reducido

import time

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import config, cuadrante, evaluacion, geo, planner
from app.api import app
from app.config import PlanParams


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def municipios():
    return geo.Municipios.load()


@pytest.fixture(scope="module")
def provincias():
    return pd.read_parquet(config.SILVER / "provincias.parquet")


def _id_provincia(provincias: pd.DataFrame, cod: str) -> int:
    return int(provincias.loc[provincias["cod_ine_provincia"] == cod, "id_provincia"].iloc[0])


# ------------------------------------------------------------------ geografía
def test_locate_finds_real_municipality(municipios):
    idx = municipios.locate(config.DEPOT["lat"], config.DEPOT["lon"])
    assert municipios.frame.at[idx, "nombre"] == "Mataró"


def test_point_in_wrong_province_is_moved_inside_its_province(municipios, provincias):
    # Condado de Treviño (Burgos) asignado a Álava.
    destino = pd.DataFrame([{"id_destino": 1, "id_provincia": _id_provincia(provincias, "01"),
                             "latitud": 42.73, "longitud": -2.70}])
    result = geo.validar_destinos(destino, provincias, municipios).iloc[0]
    assert result["estado_coordenadas"] == "fuera_de_provincia"
    fixed = municipios.locate(result["latitud"], result["longitud"])
    assert municipios.frame.at[fixed, "cod_provincia"] == "01"


def test_point_at_sea_is_moved_to_land(municipios, provincias):
    destino = pd.DataFrame([{"id_destino": 1, "id_provincia": _id_provincia(provincias, "08"),
                             "latitud": 41.30, "longitud": 2.60}])
    result = geo.validar_destinos(destino, provincias, municipios).iloc[0]
    assert result["estado_coordenadas"] == "en_el_mar"
    assert municipios.frame.at[municipios.locate(result["latitud"], result["longitud"]), "cod_provincia"] == "08"


def test_valid_point_keeps_its_coordinates(municipios, provincias):
    destino = pd.DataFrame([{"id_destino": 1, "id_provincia": _id_provincia(provincias, "28"),
                             "latitud": 40.4168, "longitud": -3.7038}])
    result = geo.validar_destinos(destino, provincias, municipios).iloc[0]
    assert result["estado_coordenadas"] == "valida"
    assert (result["latitud"], result["longitud"]) == (40.4168, -3.7038)
    assert result["municipio"] == "Madrid"


def test_gold_layer_has_every_destination_inside_its_province(municipios, provincias):
    gold = pd.read_parquet(config.GOLD / "destinos.parquet")
    cod = provincias.set_index("id_provincia")["cod_ine_provincia"]
    assert len(gold) == 1500
    for row in gold.itertuples():
        idx = municipios.locate(row.latitud, row.longitud)
        if idx is None:  # margen de costa
            idx, dist = municipios.nearest(row.latitud, row.longitud)
            assert dist <= geo.TOLERANCIA_COSTA_KM
        assert municipios.frame.at[idx, "cod_provincia"] == cod[row.id_provincia]


# --------------------------------------------------------------------- motor
def _matrix(n: int, km: float) -> planner.Matriz:
    dist = np.full((n, n), km * 1000.0)
    np.fill_diagonal(dist, 0)
    return planner.Matriz(dist, dist / 1000 / 70 * 3600)


def _envio(i: int, unidades: int = 6000, caducidad: int = 7) -> planner.Envio:
    return planner.Envio(f"P-{i:04d}", i, i, unidades, 10, caducidad, 15, datetime(2026, 12, 11))


def test_simulation_applies_breaks_and_daily_rest():
    rec = planner.simular([_envio(1)], _matrix(2, 900), PlanParams())
    tipos = [e.tipo for e in rec.eventos]
    assert "pausa" in tipos and "descanso" in tipos
    assert rec.conduccion_s == pytest.approx(2 * 900 / 70 * 3600, rel=1e-6)
    assert rec.noches >= 1
    # Nunca más de 4 h 30 min seguidas al volante.
    assert all(b.inicio - a.fin <= config.CONDUCCION_CONTINUA_S + 1
               for a, b in zip(rec.eventos, rec.eventos[1:]) if a.tipo != "entrega")


def test_freshness_rule_rejects_slow_routes():
    assert not planner.simular([_envio(1)], _matrix(2, 900), PlanParams(frescura_minima=0.95)).factible
    assert planner.simular([_envio(1)], _matrix(2, 900), PlanParams(frescura_minima=0.5)).factible


def test_optimizer_respects_capacity_and_merges_routes():
    p = PlanParams()
    envios = [_envio(i) for i in range(1, 7)]
    result = planner.optimizar(envios, _matrix(7, 100), p)
    assert all(r.unidades <= p.capacidad for r in result.recorridos)
    assert len(result.recorridos) < len(envios)
    assert sorted(e.id for r in result.recorridos for e in r.envios) == sorted(e.id for e in envios)
    assert result.convergencia[-1]["coste"] <= result.convergencia[0]["coste"]


def test_large_orders_are_split_into_full_loads():
    pedidos = pd.DataFrame([{"id_pedido": 1, "id_destino": 7, "unidades": 45_000, "fecha_pedido": datetime(2026, 11, 25),
                             "fabricacion_max_dias": 15, "caducidad_min_dias": 7}])
    envios = planner.preparar_envios(pedidos, {7: 1}, PlanParams())
    assert [e.unidades for e in envios] == [19_800, 19_800, 5_400]
    assert envios[0].listo == datetime(2026, 12, 11)


def test_capacity_counts_whole_pallets():
    envios = [planner.Envio(f"P-{i:04d}", i, i, 6000, 11, 7, 15, datetime(2026, 12, 11)) for i in (1, 2, 3)]
    assert planner.simular(envios, _matrix(5, 50), PlanParams()).factible
    # Cabe en unidades (18.300 de 19.800) pero no en el remolque: 34 palets de 33.
    extra = planner.Envio("P-0004", 4, 4, 300, 1, 7, 15, datetime(2026, 12, 11))
    assert not planner.simular(envios + [extra], _matrix(5, 50), PlanParams()).factible


def test_daily_driving_stretches_to_10h_only_to_sleep_at_home():
    def matriz(ida_km: float, vuelta_km: float) -> planner.Matriz:
        dist = np.array([[0, ida_km * 1000], [vuelta_km * 1000, 0]], dtype=float)
        return planner.Matriz(dist, dist / 1000 / 70 * 3600)

    cerca = planner.simular([_envio(1)], matriz(300, 360), PlanParams())  # 9 h 26 min al volante
    assert cerca.noches == 0 and cerca.ampliaciones == 1
    assert config.CONDUCCION_DIARIA_S < cerca.jornadas[0].conduccion <= config.CONDUCCION_DIARIA_AMPLIADA_S
    lejos = planner.simular([_envio(1)], matriz(300, 500), PlanParams())  # ni con 10 h llega
    assert lejos.noches == 1 and lejos.ampliaciones == 0
    assert all(j.conduccion <= config.CONDUCCION_DIARIA_S + 1 for j in lejos.jornadas)


def test_breaks_cover_work_time_and_fuel_never_runs_below_reserve():
    p = PlanParams(consumo_vacio_l_100km=60.0, consumo_lleno_l_100km=60.0)  # 2.700 km a 60 L/100 km
    rec = planner.simular([_envio(1), _envio(2)], _matrix(3, 900), p)
    assert rec.repostajes >= 3
    assert rec.combustible_min >= config.RESERVA_COMBUSTIBLE * p.deposito_l - 1e-6
    assert rec.trabajo_sin_pausa_max <= config.TRABAJO_SIN_PAUSA_S + 1
    assert rec.conduccion_continua_max <= config.CONDUCCION_CONTINUA_S + 1
    assert all(j.fin - j.inicio <= config.JORNADA_MAX_S + 1 for j in rec.jornadas)


def test_fuel_depends_on_load_aboard_and_reefer_time():
    p = PlanParams()
    assert planner.consumo_traccion(p, 0) == p.consumo_vacio_l_100km
    assert planner.consumo_traccion(p, p.palets_por_camion) == p.consumo_lleno_l_100km
    lleno = planner.Envio("P-0001", 1, 1, 33 * 600, p.palets_por_camion, 7, 1, datetime(2026, 12, 11))
    rec = planner.simular([lleno], _matrix(2, 300), p)
    # Ida con 33 palets, vuelta en vacío; el frío funciona hasta acabar la descarga.
    assert rec.litros_traccion == pytest.approx(300 * (p.consumo_lleno_l_100km + p.consumo_vacio_l_100km) / 100)
    descarga_fin = next(e.fin for e in rec.eventos if e.tipo == "entrega")
    assert rec.litros_frio == pytest.approx(p.frio_l_h * descarga_fin / 3600)
    assert rec.litros == pytest.approx(rec.litros_traccion + rec.litros_frio)
    assert rec.coste > planner.simular([lleno], _matrix(2, 300), p.with_updates(frio_l_h=0.0)).coste


def test_heavy_drop_first_burns_less_fuel_on_the_same_loop():
    p = PlanParams()
    pesado = planner.Envio("P-0001", 1, 1, 30 * 600, 30, 7, 1, datetime(2026, 12, 11))
    ligero = planner.Envio("P-0002", 2, 2, 2 * 600, 2, 7, 1, datetime(2026, 12, 11))
    m = _matrix(3, 200)  # triángulo equilátero: mismo recorrido en los dos sentidos
    primero_pesado = planner.simular([pesado, ligero], m, p)
    primero_ligero = planner.simular([ligero, pesado], m, p)
    assert primero_pesado.km == pytest.approx(primero_ligero.km)
    assert primero_pesado.litros_traccion < primero_ligero.litros_traccion
    assert primero_pesado.coste < primero_ligero.coste


def test_roster_gives_weekly_rest_at_home_and_respects_weekly_limits():
    p = PlanParams(flota=2, conductores=2)
    m = _matrix(16, 450)  # cada ruta: dos días y unas 13 h al volante
    agenda = cuadrante.asignar([planner.simular([_envio(i)], m, p) for i in range(1, 15)], p)
    reglas = cuadrante.verificar(agenda, p)
    assert all(r["cumple"] for r in reglas), [r for r in reglas if not r["cumple"]]
    for c in agenda.conductores:
        assert cuadrante._periodo_maximo(c) <= timedelta(days=config.DIAS_ENTRE_DESCANSOS_SEMANALES)
        assert any(b.salida - a.llegada >= cuadrante.DESCANSO_SEMANAL for a, b in zip(c.turnos, c.turnos[1:]))
        assert all(b.salida - a.llegada >= cuadrante.DESCANSO_DIARIO for a, b in zip(c.turnos, c.turnos[1:]))


# ------------------------------------------------------------------ evaluación
def test_holm_correction_is_step_down_and_monotone():
    assert evaluacion.holm([0.01, 0.04, 0.03]) == pytest.approx([0.03, 0.06, 0.06])
    assert evaluacion.holm([0.5, 0.9]) == pytest.approx([1.0, 1.0])


def test_rank_biserial_effect_size():
    assert evaluacion.biserial_rangos(np.array([3.0, 1.0, 2.0])) == 1.0
    assert evaluacion.biserial_rangos(np.array([-3.0, -1.0])) == -1.0
    assert evaluacion.biserial_rangos(np.array([2.0, -1.0])) == pytest.approx(1 / 3)
    assert evaluacion.biserial_rangos(np.zeros(4)) == 0.0


def test_comparison_detects_a_consistent_winner():
    rng = np.random.default_rng(0)
    base = rng.uniform(20_000, 30_000, 20)
    costes = {"directo": base * 2.4, "vecino": base * 1.08, "barrido": base * 1.2,
              "lns": base * rng.uniform(0.98, 1.1, 20), "cw": base * 1.01, "rutia": base}
    resultado = evaluacion.comparar(costes, evaluacion.Diseno(remuestreos=500))
    assert resultado["friedman"]["p"] < 1e-6 and resultado["friedman"]["k"] == 6
    rutia = next(f for f in resultado["metodos"] if f["clave"] == "rutia")
    assert rutia["rangoMedio"] < 1.5
    cw = next(f for f in resultado["pareadas"] if f["contra"] == "cw")
    assert cw["victorias"] == 20 and cw["significativa"] and cw["r"] == 1.0
    assert cw["ahorroIc"][0] <= cw["ahorroMedio"] <= cw["ahorroIc"][1]
    assert all(f["pHolm"] >= f["p"] for f in resultado["pareadas"])


def test_reference_methods_serve_every_order_once_within_capacity():
    p = PlanParams()
    envios = [_envio(i, unidades=3000 + 600 * i) for i in range(1, 9)]
    m = _matrix(9, 120)
    coords = [(41.5, 2.4)] + [(41.5 + 0.3 * np.sin(i), 2.4 + 0.3 * np.cos(i)) for i in range(1, 9)]
    diseno = evaluacion.Diseno(lns_por_pedido=3)
    costes = {}
    for clave in evaluacion.CLAVES:
        rutas, _ = evaluacion.ejecutar(clave, envios, m, p, coords, 1, diseno)
        assert sorted(e.id for r in rutas for e in r.envios) == sorted(e.id for e in envios), clave
        assert all(r.palets <= p.palets_por_camion and r.unidades <= p.capacidad for r in rutas), clave
        costes[clave] = sum(r.coste for r in rutas)
    assert costes["rutia"] <= costes["cw"] + 0.01 <= costes["directo"]


def test_lns_never_returns_a_worse_plan():
    p = PlanParams()
    envios = [_envio(i) for i in range(1, 7)]
    m = _matrix(7, 150)
    inicio = evaluacion.directo(envios, m, p)
    mejor, traza = evaluacion.lns(inicio, m, p, iteraciones=30, semilla=3)
    assert len(traza) == 30 and all(b <= a + 1e-9 for a, b in zip(traza, traza[1:]))
    assert sum(r.coste for r in mejor) <= sum(r.coste for r in inicio)


# ----------------------------------------------------------------------- API
def test_resumen(client):
    body = client.get("/api/resumen").json()
    assert body["datos"]["pedidos"] == 133
    assert body["datos"]["unidades"] == 819617
    assert body["coordenadas"]["corregidas"] == 16
    assert body["comparacion"]["ahorroPct"] > 30


def test_every_order_is_planned_once(client):
    rutas = client.get("/api/rutas").json()
    pedidos = [e["idPedido"] for r in rutas for e in r["entregas"]]
    assert sorted(pedidos) == list(range(1, 134))
    assert all(r["ocupacion"] <= 1 for r in rutas)
    assert all(r["frescuraMin"] >= 2 / 3 - 1e-6 for r in rutas)


def test_route_detail_has_geometry_and_navigation(client):
    ultima = client.get("/api/rutas").json()[-1]["id"]
    body = client.get(f"/api/rutas/{ultima}").json()
    assert body["geometriaFuente"] == "osrm"
    assert len(body["geometria"]) > 10
    assert body["paradas"][0]["id"] == "start" and body["paradas"][-1]["id"] == "end"
    assert len(body["tramos"]) == len(body["entregas"]) + 1
    assert client.get("/api/rutas/R-999").status_code == 404


def test_orders_search_and_detail(client):
    lista = client.get("/api/pedidos", params={"q": "p-0001", "tamano": 5}).json()
    assert lista["items"][0]["codigo"] == "P-0001"
    detalle = client.get("/api/pedidos/P-0001").json()
    assert len(detalle["lineasDetalle"]) == detalle["lineas"]
    assert detalle["ruta"].startswith("R-")
    assert client.get("/api/pedidos/P-9999").status_code == 404


def test_products_paging_and_lots(client):
    body = client.get("/api/productos", params={"categoria": "Yogur Natural", "tamano": 10}).json()
    assert body["total"] == 1000 and len(body["items"]) == 10
    top = body["items"][0]
    detail = client.get(f"/api/productos/{top['id_producto']}").json()
    assert sum(lote["unidades"] for lote in detail["lotes"]) == top["unidades_pedidas"]


def test_quality_and_model(client):
    calidad = client.get("/api/calidad").json()
    assert len(calidad["coordenadas"]["corregidas"]) == 16
    modelo = client.get("/api/modelo").json()
    assert modelo["convergencia"][0]["fase"] == "Un viaje por pedido"
    red = client.get("/api/red").json()
    assert len(red["rutas"]) == modelo["resumen"]["rutas"]


def test_plan_complies_with_driver_rules(client):
    modelo = client.get("/api/modelo").json()
    assert len(modelo["cumplimiento"]) >= 10
    assert all(r["cumple"] for r in modelo["cumplimiento"]), [r for r in modelo["cumplimiento"] if not r["cumple"]]
    agenda = client.get("/api/conductores").json()
    assert len(agenda["conductores"]) == modelo["parametros"]["conductores"]
    asignadas = [r["ruta"] for c in agenda["conductores"] for r in c["rutas"]]
    assert len(asignadas) == len(set(asignadas)) == modelo["resumen"]["rutas"]
    ruta = client.get("/api/rutas").json()[0]
    assert {e["sentido"] for e in ruta["entregas"]} <= {"ida", "vuelta"}
    assert all(0 < e["vidaUtilDias"] <= e["caducidadDias"] for e in ruta["entregas"])


def test_what_if_simulation(client):
    body = client.post("/api/plan/simular", json={"flota": 15, "frescura_minima": 0.85}).json()
    assert body["parametros"]["flota"] == 15
    # Lo que no cumple la frescura ni en viaje directo se declara, no se oculta.
    late = [r for r in body["rutas"] if r["frescuraMin"] < 0.85 - 1e-6]
    assert all("alerta" in r and r["noches"] >= 0 for r in late)
    assert body["resumen"]["entregasSinFrescura"] >= len(late)
    assert body["resumen"]["rutas"] > body["actual"]["resumen"]["rutas"]
    assert client.post("/api/plan/simular", json={"flota": 0}).status_code == 422


def test_evaluation_endpoint_compares_methods(client):
    deadline = time.monotonic() + 240
    while True:
        response = client.get("/api/evaluacion")
        if response.status_code == 200 or time.monotonic() > deadline:
            break
        assert response.status_code == 202 and response.json()["estado"] == "calculando"
        time.sleep(1)
    assert response.status_code == 200, response.text
    body = response.json()
    assert len(body["instancias"]) == body["diseno"]["instancias"] == 4
    assert {m["clave"] for m in body["metodos"]} == set(evaluacion.CLAVES)
    assert 0 <= body["friedman"]["p"] <= 1
    assert len(body["pareadas"]) == len(evaluacion.CLAVES) - 1
    directo = next(f for f in body["pareadas"] if f["contra"] == "directo")
    assert directo["victorias"] == 4
    real = body["planReal"]["metodos"]
    assert real["rutia"]["coste"] <= min(real[c]["coste"] for c in ("directo", "vecino", "barrido", "cw")) + 0.01
    assert len(body["planReal"]["frescuras"]) == 133
    assert len(body["sensibilidad"]["parametros"]) == len(evaluacion.SENSIBILIDAD)
    assert [c["inicio"] for c in body["estres"]["curvas"]] == ["directo", "vecino", "rutia"]
