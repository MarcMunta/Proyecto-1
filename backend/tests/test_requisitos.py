"""Pruebas de aceptación: un test (o más) por requisito funcional de docs/requisitos.md.

Cada test lleva en el nombre el requisito que comprueba (rf01, rf02…). Se ejecutan sin red, con la
caché local de carreteras y el experimento de evaluación reducido, igual que test_backend.py.
"""

from __future__ import annotations

import csv
import io
import os
from datetime import datetime

os.environ["RUTIA_OSRM"] = "0"
os.environ["RUTIA_EVAL"] = "rapida"

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import config, data, flota, incertidumbre, planner
from app.api import app
from app.config import PlanParams


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def escenario_pequeno(client):
    body = {"pedidos": 40, "lineas_media": 20, "destinos_extra": 20, "semilla": 11}
    response = client.post("/api/escenarios/generar", json=body)
    assert response.status_code == 200, response.text
    return response.json()


# --------------------------------------------------------------- datos de entrada
def test_rf01_la_formula_literal_de_caducidad_hace_inviables_todos_los_pedidos(client):
    """Justifica la fabricación sincronizada: leída al pie de la letra, ningún pedido llega a tiempo."""
    lineas = data.load().lineas
    por_pedido = lineas.assign(caduca=lineas["fabricacion_dias"] + lineas["caducidad_dias"]).groupby("id_pedido")
    margen = por_pedido["caduca"].min() - por_pedido["fabricacion_dias"].max()
    assert len(margen) == 133
    assert (margen < 0).all()          # algún producto caduca antes de que acabe de fabricarse el más lento
    assert margen.max() == -3
    literal = client.get("/api/pedidos/P-0002").json()["caducidadLiteral"]
    assert literal["margenDias"] == margen.loc[2]
    assert literal["caduca"] < literal["listo"]


# ------------------------------------------------------------- escenarios grandes
def test_rf02_escenario_generado_cubre_capitales_portugal_y_andorra(escenario_pequeno):
    datos = escenario_pequeno["datos"]
    assert datos["pedidos"] == 40
    assert set(datos["paises"]) == {"España", "Portugal", "Andorra"}
    assert datos["capitales"] == 40            # con pocos pedidos, cada uno va a una capital distinta
    assert datos["maxUnidadesLinea"] <= 500
    plan = escenario_pequeno["plan"]
    assert plan["entregas"] == 40 and plan["infactibles"] == 0
    assert plan["frescuraMin"] >= 2 / 3 - 1e-9
    assert all(r["cumple"] for r in escenario_pequeno["cumplimiento"])
    assert escenario_pequeno["matriz"] == "estimada"
    assert {p["pais"] for p in escenario_pequeno["porPais"]} == {"España", "Portugal", "Andorra"}
    fases = {k: v for k, v in escenario_pequeno["tiempos"].items() if k != "total"}
    assert sum(fases.values()) == pytest.approx(escenario_pequeno["tiempos"]["total"], abs=0.5)


def test_rf02_escala_del_enunciado_500_pedidos_de_100_lineas(client):
    response = client.post("/api/escenarios/generar", json={})
    assert response.status_code == 200, response.text
    body = response.json()
    datos = body["datos"]
    assert datos["pedidos"] == 500
    assert 95 <= datos["lineasMedia"] <= 105
    assert datos["capitales"] == 47 + 18 + 1  # todas las capitales de provincia, distrito y Andorra
    assert body["plan"]["infactibles"] == 0 and body["plan"]["entregas"] == 500
    assert body["plan"]["frescuraMin"] >= 2 / 3 - 1e-9
    assert body["tiempos"]["total"] < 60_000   # menos de un minuto en un portátil
    assert body["flota"]["minima"] is not None


def test_rf03_importar_un_escenario_real_desde_csv(client):
    plantilla = client.get("/api/escenarios/plantilla")
    assert plantilla.status_code == 200
    assert plantilla.headers["content-type"].startswith("text/csv")
    filas = list(csv.DictReader(io.StringIO(plantilla.text), delimiter=";"))
    response = client.post("/api/escenarios/importar", json={"filas": filas})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["origen"] == "importado"
    assert {"Portugal", "Andorra"} <= set(body["datos"]["paises"])
    assert body["datos"]["capitales"] >= 2     # Porto y Andorra la Vella se reconocen por su nombre
    assert body["plan"]["entregas"] == body["datos"]["pedidos"]


def test_rf03_la_importacion_rechaza_filas_invalidas_con_motivo(client):
    malas = [{"id_pedido": "x"},
             {"id_pedido": "1", "fecha_pedido": "2026-01-01", "id_producto": "999999", "cantidad": "5",
              "id_destino": "1"},
             {"id_pedido": "2", "fecha_pedido": "2026-01-01", "id_producto": "1", "cantidad": "900",
              "id_destino": "1"},
             {"id_pedido": "3", "fecha_pedido": "2026-01-01", "id_producto": "1", "cantidad": "5",
              "latitud": "48.85", "longitud": "2.35"}]
    response = client.post("/api/escenarios/importar", json={"filas": malas})
    assert response.status_code == 422
    motivos = [e["motivo"] for e in response.json()["detail"]["errores"]]
    assert motivos == ["no_entero", "producto_desconocido", "fuera_de_rango", "fuera_de_la_peninsula"]


# ------------------------------------------------------------------ flota mínima
def test_rf04_flota_minima_e_inversion(client):
    response = client.get("/api/flota", params={"objetivo": 7})
    assert response.status_code == 200
    body = response.json()
    puntos = [x for x in body["puntos"] if x["cabe"]]
    plazos = [x["plazoMaxDias"] for x in puntos]
    assert all(a >= b - 0.05 for a, b in zip(plazos, plazos[1:]))    # más camiones, nunca más plazo
    minima = body["minima"]
    assert minima["plazoMaxDias"] <= 7
    assert minima["inversion"] == minima["camiones"] * config.INVERSION_CAMION_EUR
    anteriores = [x for x in puntos if x["camiones"] < minima["camiones"]]
    assert all(x["plazoMaxDias"] > 7 for x in anteriores)            # es la mínima de verdad
    assert body["menorPlazo"]["plazoMaxDias"] == pytest.approx(body["plazoMinimoPosible"], abs=0.05)
    assert body["actual"]["camiones"] == PlanParams().flota
    assert client.get("/api/flota", params={"objetivo": 0}).status_code == 422


def test_rf04_conductores_por_camion():
    assert flota.conductores_para(10) == 14
    assert flota.conductores_para(1) == 2
    assert all(flota.conductores_para(n) >= n for n in range(1, 60))


# --------------------------------------------------------- supuestos del enunciado
def test_rf05_modo_enunciado_coste_por_km_y_velocidad_constante(client):
    response = client.post("/api/plan/simular", json={"coste_km": 1.2, "velocidad_kmh": 70})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["matriz"] == "velocidad constante"
    for ruta in body["rutas"]:
        assert ruta["coste"] == pytest.approx(ruta["km"] * 1.2, rel=1e-3, abs=0.05)
    assert client.post("/api/plan/simular", json={"velocidad_kmh": 200}).status_code == 422


# ----------------------------------------------------------- aprendizaje del modelo
def test_rf06_ahorro_generalizado_reduce_al_clasico():
    m = planner.Matriz(np.zeros((3, 3)), np.array([[0, 5, 9], [5, 0, 7], [9, 7, 0]], float), "prueba")
    assert planner.ahorro(m, 1, 2) == 5 + 9 - 7                       # Clarke y Wright (1964)
    assert planner.ahorro(m, 1, 2, lam=0.5, mu=0.5) == 5 + 9 - 3.5 + 2  # Paessens (1988)


def test_rf06_informe_de_aprendizaje(client):
    response = client.get("/api/aprendizaje")
    if not config.APRENDIZAJE.exists():
        assert response.status_code == 404
        return
    assert response.status_code == 200
    body = response.json()
    assert {"lambda", "mu"} <= set(body["elegido"])
    assert body["activo"] == body["elegido"]                         # el motor usa lo aprendido
    assert len(body["rejilla"]) == 32
    assert 0 <= body["prueba"]["pValor"] <= 1


# ------------------------------------------------------------------ incertidumbre
def test_rf07_riesgo_del_plan_con_monte_carlo(client):
    response = client.get("/api/incertidumbre")
    assert response.status_code == 200
    plan = response.json()["plan"]
    assert plan["costeP5"] <= plan["costeP50"] <= plan["costeP95"]
    assert 0 <= plan["probAlgunaBajoUmbral"] <= 1
    assert sum(c for _, _, c in plan["histograma"]) == incertidumbre.DisenoMC().muestras
    assert plan["sobrecosteMedioPct"] > 0      # los imprevistos encarecen de media (sesgo > 1)
    assert plan["frescuraMinPlan"] >= plan["frescuraMinima"]


def test_rf07_monte_carlo_es_reproducible():
    m = planner.Matriz(np.ones((2, 2)) * 100_000, np.ones((2, 2)) * 3600, "prueba")
    envio = planner.Envio("1", 1, 1, 600, 1, 30, 1, datetime(2026, 1, 1, 6))
    rec = planner.simular([envio], m, PlanParams())
    diseno = incertidumbre.DisenoMC(muestras=50)
    a = incertidumbre.analizar([rec], ["R-01"], m, PlanParams(), diseno)
    b = incertidumbre.analizar([rec], ["R-01"], m, PlanParams(), diseno)
    assert a == b


# ----------------------------------------------------------------- no funcionales
def test_rnf_cabeceras_de_seguridad(client):
    response = client.get("/api/salud")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert "no-store" in response.headers["cache-control"]


def test_rnf_limites_de_entrada(client):
    assert client.post("/api/escenarios/generar", json={"pedidos": 5000}).status_code == 422
    assert client.post("/api/escenarios/importar", json={"filas": []}).status_code == 422
