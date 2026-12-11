"""Escenarios de entrada: de entrenamiento (generados) o reales (importados).

El enunciado pide que la herramienta acepte «como entrada de cualquier escenario, ya sea de
entrenamiento o real» datasets de pedidos, productos y destinos, a escala de «unos 500 pedidos con
unas 100 líneas de promedio cada uno y 500 unidades de cada producto como máximo por línea», con
reparto en Andorra, España y Portugal y «como mínimo un destino por capital de provincia».

La BBDD de IA Delivery solo trae 133 pedidos y destinos en España. Este módulo cubre el resto:
- `generar`: escenario sintético reproducible (semilla) con las capitales de las 47 provincias
  peninsulares, las 18 capitales de distrito de Portugal continental y Andorra la Vella, más
  destinos de la BBDD; las cantidades siguen la misma distribución que el script de la BBDD.
- `importar`: escenario real a partir de líneas de pedido (la web lee un CSV) con validación.
- `planificar`: el mismo modelo que el plan real (Clarke-Wright + VND, simulación con normas,
  cuadrante y flota mínima), con matriz de distancias estimada (línea recta × 1,3) porque los
  destinos nuevos no tienen trazados por carretera en caché.
"""

from __future__ import annotations

import math
import time
import unicodedata
from dataclasses import dataclass
from datetime import datetime

import numpy as np
import pandas as pd

from . import config, cuadrante, flota, osrm, planner
from .config import PlanParams
from .planner import Matriz

# Capital de cada provincia peninsular (nombre de la tabla Provincias → texto que la identifica
# dentro del nombre oficial del municipio, sin acentos).
CAPITALES_ES = {
    "Álava": "vitoria", "Albacete": "albacete", "Alicante": "alicante", "Almería": "almeria",
    "Asturias": "oviedo", "Ávila": "avila", "Badajoz": "badajoz", "Barcelona": "barcelona",
    "Burgos": "burgos", "Cáceres": "caceres", "Cádiz": "cadiz", "Cantabria": "santander",
    "Castellón": "castell", "Ciudad Real": "ciudad real", "Córdoba": "cordoba", "A Coruña": "coruna",
    "Cuenca": "cuenca", "Girona": "girona", "Granada": "granada", "Guadalajara": "guadalajara",
    "Guipúzcoa": "donostia", "Huelva": "huelva", "Huesca": "huesca", "Jaén": "jaen", "León": "leon",
    "Lleida": "lleida", "Lugo": "lugo", "Madrid": "madrid", "Málaga": "malaga", "Murcia": "murcia",
    "Navarra": "pamplona", "Ourense": "ourense", "Palencia": "palencia", "Pontevedra": "pontevedra",
    "La Rioja": "logrono", "Salamanca": "salamanca", "Segovia": "segovia", "Sevilla": "sevilla",
    "Soria": "soria", "Tarragona": "tarragona", "Teruel": "teruel", "Toledo": "toledo",
    "Valencia": "valencia", "Valladolid": "valladolid", "Vizcaya": "bilbao", "Zamora": "zamora",
    "Zaragoza": "zaragoza",
}
# Capitales de distrito de Portugal continental y capital de Andorra (lat, lon).
CAPITALES_PT = [
    ("Aveiro", 40.6405, -8.6538), ("Beja", 38.0151, -7.8632), ("Braga", 41.5454, -8.4265),
    ("Bragança", 41.8061, -6.7567), ("Castelo Branco", 39.8222, -7.4909), ("Coimbra", 40.2033, -8.4103),
    ("Évora", 38.5714, -7.9135), ("Faro", 37.0194, -7.9322), ("Guarda", 40.5373, -7.2676),
    ("Leiria", 39.7436, -8.8071), ("Lisboa", 38.7223, -9.1393), ("Portalegre", 39.2967, -7.4285),
    ("Porto", 41.1579, -8.6291), ("Santarém", 39.2369, -8.6850), ("Setúbal", 38.5244, -8.8882),
    ("Viana do Castelo", 41.6918, -8.8344), ("Vila Real", 41.3006, -7.7441), ("Viseu", 40.6566, -7.9125),
]
CAPITALES_AD = [("Andorra la Vella", 42.5063, 1.5218)]

# Límites del reparto peninsular (Andorra, España y Portugal continentales).
LAT_RANGO = (35.9, 43.9)
LON_RANGO = (-9.6, 3.4)

MAX_PEDIDOS = 1000
MAX_LINEAS = 300


@dataclass(frozen=True)
class Peticion:
    """Parámetros de un escenario generado."""
    pedidos: int = 500
    lineas_media: int = 100
    max_unidades: int = 500
    extranjeros: bool = True      # destinos en Portugal y Andorra
    destinos_extra: int = 100     # destinos de la BBDD además de las capitales
    semilla: int = 2026


@dataclass
class Escenario:
    origen: str               # "generado" | "importado"
    destinos: pd.DataFrame    # id_destino, nombre, region, pais, latitud, longitud, capital
    pedidos: pd.DataFrame     # id_pedido, fecha_pedido, id_cliente, id_destino
    lineas: pd.DataFrame      # id_pedido, id_producto, cantidad
    avisos: list[dict]


def _plano(texto: str) -> str:
    return unicodedata.normalize("NFD", str(texto)).encode("ascii", "ignore").decode().lower()


_NOMBRES_CAPITALES = {_plano(n) for n, _, _ in CAPITALES_PT + CAPITALES_AD} | set(CAPITALES_ES.values())


def _es_capital(nombre: str) -> bool:
    """Si un destino importado está en una capital, por su nombre (sin tildes ni mayúsculas)."""
    return _plano(nombre).strip() in _NOMBRES_CAPITALES


def capitales(provincias: pd.DataFrame, municipios: pd.DataFrame) -> pd.DataFrame:
    """Capitales de provincia con sus coordenadas oficiales (centroide del municipio, GISCO LAU)."""
    filas = []
    for prov in provincias.itertuples(index=False):
        clave = CAPITALES_ES.get(prov.nombre)
        enprov = municipios[municipios["cod_provincia"] == prov.cod_ine_provincia]
        candidatos = enprov[enprov["nombre"].map(_plano).str.contains(clave, regex=False)] if clave else enprov
        fila = (candidatos if len(candidatos) else enprov).sort_values("poblacion", ascending=False).iloc[0]
        nombre = str(fila["nombre"])
        if ", " in nombre:   # «Coruña, A» → «A Coruña» (forma de nomenclátor con el artículo al final)
            base, articulo = nombre.rsplit(", ", 1)
            nombre = f"{articulo} {base}"
        filas.append({"nombre": nombre, "region": prov.nombre, "pais": "España",
                      "latitud": float(fila["lat"]), "longitud": float(fila["lon"]), "capital": True})
    filas += [{"nombre": n, "region": n, "pais": "Portugal", "latitud": la, "longitud": lo, "capital": True}
              for n, la, lo in CAPITALES_PT]
    filas += [{"nombre": n, "region": n, "pais": "Andorra", "latitud": la, "longitud": lo, "capital": True}
              for n, la, lo in CAPITALES_AD]
    return pd.DataFrame(filas)


def _cantidades(rng: np.random.Generator, n: int, maximo: int) -> np.ndarray:
    """Misma distribución que el script de la BBDD: 60 % de 1 a 25, 30 % de 25 a 124, 10 % de 125 a 500."""
    r = rng.random(n)
    q = np.where(r < 0.6, rng.integers(1, 26, n),
                 np.where(r < 0.9, rng.integers(25, 125, n), rng.integers(125, 501, n)))
    return np.minimum(q, maximo)


def generar(pet: Peticion, provincias: pd.DataFrame, municipios: pd.DataFrame, destinos_bd: pd.DataFrame,
            productos: pd.DataFrame, fecha: datetime) -> Escenario:
    """Escenario de entrenamiento reproducible a la escala del enunciado."""
    rng = np.random.default_rng(pet.semilla)
    caps = capitales(provincias, municipios)
    if not pet.extranjeros:
        caps = caps[caps["pais"] == "España"]
    extra = destinos_bd.sample(min(pet.destinos_extra, len(destinos_bd)), random_state=pet.semilla)
    extra = pd.DataFrame({"nombre": extra["municipio"].fillna(extra["ciudad"]), "region": extra["provincia"],
                          "pais": "España", "latitud": extra["latitud"].astype(float),
                          "longitud": extra["longitud"].astype(float), "capital": False})
    destinos = pd.concat([caps, extra], ignore_index=True)
    destinos.insert(0, "id_destino", range(1, len(destinos) + 1))

    # Cada capital recibe al menos un pedido (si hay pedidos suficientes; si no, primero una por
    # país para que los tres estén siempre representados); el resto de pedidos, al azar.
    n = pet.pedidos
    n_caps = len(caps)
    paises = caps["pais"].to_numpy()
    primeras = [int(rng.choice(np.flatnonzero(paises == pais))) for pais in dict.fromkeys(paises)]
    resto = [i for i in rng.permutation(n_caps) if i not in primeras]
    elegidos = (primeras + resto)[:min(n, n_caps)]
    elegidos += list(rng.integers(0, len(destinos), max(0, n - len(elegidos))))
    elegidos = rng.permutation(np.array(elegidos))
    pedidos = pd.DataFrame({"id_pedido": range(1, n + 1), "fecha_pedido": fecha,
                            "id_cliente": rng.integers(1, 501, n),
                            "id_destino": destinos["id_destino"].to_numpy()[elegidos]})
    ids_prod = productos["id_producto"].to_numpy()
    sigma = max(1.0, pet.lineas_media * 0.15)
    partes = []
    for pid in range(1, n + 1):
        k = int(np.clip(round(rng.normal(pet.lineas_media, sigma)), 1, min(MAX_LINEAS, len(ids_prod))))
        partes.append(pd.DataFrame({"id_pedido": pid, "id_producto": rng.choice(ids_prod, k, replace=False),
                                    "cantidad": _cantidades(rng, k, pet.max_unidades)}))
    return Escenario("generado", destinos, pedidos, pd.concat(partes, ignore_index=True), [])


def importar(filas: list[dict], destinos_bd: pd.DataFrame, productos: pd.DataFrame) -> Escenario:
    """Escenario real a partir de líneas de pedido. Lanza ValueError con la lista de errores.

    Cada fila: id_pedido, fecha_pedido, id_cliente, id_producto, cantidad y el destino, bien
    `id_destino` de la BBDD, bien `nombre_destino` + `pais` + `latitud` + `longitud`.
    """
    errores: list[dict] = []

    def error(fila: int, campo: str, motivo: str) -> None:
        if len(errores) < 50:
            errores.append({"fila": fila, "campo": campo, "motivo": motivo})

    bd = destinos_bd.set_index("id_destino")
    catalogo = set(int(x) for x in productos["id_producto"])
    destinos: dict[tuple, int] = {}
    filas_dest, pedidos, lineas = [], {}, []
    for i, f in enumerate(filas, start=2):   # fila 1 = cabecera del CSV
        try:
            pid = int(f["id_pedido"])
        except (KeyError, TypeError, ValueError):
            error(i, "id_pedido", "no_entero")
            continue
        try:
            fecha = pd.Timestamp(f.get("fecha_pedido")).to_pydatetime()
            if pd.isna(fecha):
                raise ValueError
        except (TypeError, ValueError):
            error(i, "fecha_pedido", "fecha_invalida")
            continue
        try:
            prod, cant = int(f["id_producto"]), int(f["cantidad"])
        except (KeyError, TypeError, ValueError):
            error(i, "id_producto/cantidad", "no_entero")
            continue
        if prod not in catalogo:
            error(i, "id_producto", "producto_desconocido")
            continue
        if not 1 <= cant <= 500:
            error(i, "cantidad", "fuera_de_rango")
            continue
        id_bd = f.get("id_destino")
        if id_bd not in (None, ""):
            try:
                fila_bd = bd.loc[int(id_bd)]
            except (KeyError, ValueError):
                error(i, "id_destino", "destino_desconocido")
                continue
            clave = ("bd", int(id_bd))
            datos = {"nombre": fila_bd["municipio"] or fila_bd["ciudad"], "region": fila_bd["provincia"],
                     "pais": "España", "latitud": float(fila_bd["latitud"]), "longitud": float(fila_bd["longitud"])}
        else:
            try:
                lat, lon = float(f["latitud"]), float(f["longitud"])
            except (KeyError, TypeError, ValueError):
                error(i, "latitud/longitud", "sin_destino")
                continue
            if not (LAT_RANGO[0] <= lat <= LAT_RANGO[1] and LON_RANGO[0] <= lon <= LON_RANGO[1]):
                error(i, "latitud/longitud", "fuera_de_la_peninsula")
                continue
            pais = str(f.get("pais") or "España").strip()
            nombre = str(f.get("nombre_destino") or f"{lat:.4f}, {lon:.4f}").strip()
            clave = ("gps", round(lat, 5), round(lon, 5))
            datos = {"nombre": nombre, "region": nombre, "pais": pais, "latitud": lat, "longitud": lon}
        if clave not in destinos:
            destinos[clave] = len(destinos) + 1
            filas_dest.append({"id_destino": destinos[clave], **datos, "capital": _es_capital(datos["nombre"])})
        previo = pedidos.get(pid)
        if previo and previo["id_destino"] != destinos[clave]:
            error(i, "id_destino", "pedido_con_dos_destinos")
            continue
        pedidos[pid] = {"id_pedido": pid, "fecha_pedido": fecha, "id_cliente": int(f.get("id_cliente") or 0),
                        "id_destino": destinos[clave]}
        lineas.append({"id_pedido": pid, "id_producto": prod, "cantidad": cant})
    if not pedidos and not errores:
        error(1, "archivo", "vacio")
    if len(pedidos) > MAX_PEDIDOS:
        error(1, "archivo", "demasiados_pedidos")
    if errores:
        raise ValueError(errores)
    lin = pd.DataFrame(lineas).groupby(["id_pedido", "id_producto"], as_index=False)["cantidad"].sum()
    return Escenario("importado", pd.DataFrame(filas_dest), pd.DataFrame(list(pedidos.values())), lin, [])


def resumen_pedidos(esc: Escenario, productos: pd.DataFrame) -> pd.DataFrame:
    """Un registro por pedido con lo que necesita el planificador (como `data.load().pedidos`)."""
    lin = esc.lineas.merge(productos[["id_producto", "tiempo_fabricacion_medio_dias", "caducidad_dias",
                                      "precio_venta"]], on="id_producto")
    agg = lin.assign(importe=lin["cantidad"] * lin["precio_venta"]).groupby("id_pedido").agg(
        lineas=("id_producto", "size"), unidades=("cantidad", "sum"), importe=("importe", "sum"),
        fabricacion_max_dias=("tiempo_fabricacion_medio_dias", "max"),
        caducidad_min_dias=("caducidad_dias", "min")).reset_index()
    return esc.pedidos.merge(agg, on="id_pedido").merge(esc.destinos, on="id_destino").sort_values("id_pedido")


def matriz(destinos: pd.DataFrame, p: PlanParams) -> Matriz:
    """Matriz estimada (línea recta × factor de rodeo) entre la base y los destinos, en ese orden."""
    puntos = [(config.DEPOT["lat"], config.DEPOT["lon"])] + list(
        zip(destinos["latitud"].astype(float), destinos["longitud"].astype(float)))
    dist, dur = osrm.estimated_table(puntos)
    if p.velocidad_kmh:
        dur = dist / (p.velocidad_kmh / 3.6)
    return Matriz(dist, dur, "estimada")


def _ms(desde: float) -> float:
    return round((time.perf_counter() - desde) * 1000, 1)


def preparar(esc: Escenario, productos: pd.DataFrame, p: PlanParams
             ) -> tuple[pd.DataFrame, pd.DataFrame, list[planner.Envio], Matriz]:
    """Pedidos resumidos, destinos con pedido (nodo i+1), envíos y matriz del escenario."""
    pedidos = resumen_pedidos(esc, productos)
    usados = esc.destinos[esc.destinos["id_destino"].isin(pedidos["id_destino"])].reset_index(drop=True)
    nodo = {int(d): i + 1 for i, d in enumerate(usados["id_destino"])}
    return pedidos, usados, planner.preparar_envios(pedidos, nodo, p), matriz(usados, p)


def planificar(esc: Escenario, productos: pd.DataFrame, p: PlanParams, objetivo_dias: float = 7.0) -> dict:
    """Plan completo del escenario: rutas, comparación, cumplimiento, países y flota mínima."""
    tiempos = {}
    t = time.perf_counter()
    pedidos, usados, envios, m = preparar(esc, productos, p)
    nodo = {int(d): i + 1 for i, d in enumerate(usados["id_destino"])}
    tiempos["preparacion"] = _ms(t)

    t = time.perf_counter()
    individuales = [planner.simular([e], m, p) for e in envios]
    cw = planner.ahorros(envios, individuales, m, p)
    tiempos["clarkeWright"] = _ms(t)
    t = time.perf_counter()
    rutas = planner.busqueda_local(cw, m, p)
    tiempos["vnd"] = _ms(t)
    t = time.perf_counter()
    try:
        agenda = cuadrante.asignar(rutas, p)
        cumplimiento = cuadrante.verificar(agenda, p)
    except RuntimeError:
        agenda, cumplimiento = None, []
    tiempos["cuadrante"] = _ms(t)
    t = time.perf_counter()
    analisis_flota = flota.analizar(rutas, p, objetivo_dias)
    tiempos["flota"] = _ms(t)
    tiempos["total"] = round(sum(tiempos.values()), 1)

    def totales(recs: list[planner.Recorrido]) -> dict:
        return {"rutas": len(recs), "km": round(sum(r.km for r in recs), 1),
                "coste": round(sum(r.coste for r in recs), 2), "litros": round(sum(r.litros for r in recs), 1),
                "co2Kg": round(sum(r.co2_kg for r in recs), 1), "noches": int(sum(r.noches for r in recs)),
                "horasConduccion": round(sum(r.conduccion_s for r in recs) / 3600, 1)}

    info = usados.set_index("id_destino")
    pais_de_nodo = {nodo[int(d)]: info.at[d, "pais"] for d in info.index}
    entregas = [(ev, r) for r in rutas for ev in r.eventos if ev.tipo == "entrega"]
    por_pais = []
    for pais in sorted(set(pais_de_nodo.values())):
        evs = [ev for ev, _ in entregas if pais_de_nodo[ev.envio.nodo] == pais]
        por_pais.append({"pais": pais, "pedidos": len({ev.envio.id_pedido for ev in evs}),
                         "destinos": int((usados["pais"] == pais).sum()),
                         "frescuraMin": round(min(ev.frescura for ev in evs), 4),
                         "frescuraMedia": round(float(np.mean([ev.frescura for ev in evs])), 4)})
    divididos = pedidos[pedidos["unidades"] > p.capacidad]
    avisos = list(esc.avisos) + [
        {"tipo": "pedido_mayor_que_camion", "pedido": int(r.id_pedido), "unidades": int(r.unidades),
         "palets": math.ceil(r.unidades / p.unidades_por_palet), "cargas": math.ceil(r.unidades / p.capacidad)}
        for r in divididos.itertuples(index=False)]
    if agenda is None:
        avisos.append({"tipo": "plantilla_insuficiente"})
    infactibles = [r for r in rutas if not r.factible]
    if infactibles:
        avisos.append({"tipo": "rutas_infactibles", "rutas": len(infactibles)})

    capitales_con_pedido = usados[usados["capital"]]
    total = totales(rutas)
    base = totales(individuales)
    return {
        "origen": esc.origen,
        "datos": {
            "pedidos": int(len(pedidos)), "lineas": int(len(esc.lineas)), "unidades": int(pedidos["unidades"].sum()),
            "lineasMedia": round(float(pedidos["lineas"].mean()), 1), "maxUnidadesLinea": int(esc.lineas["cantidad"].max()),
            "palets": int(sum(e.palets for e in envios)), "destinos": int(len(usados)),
            "capitales": int(len(capitales_con_pedido)),
            "paises": {k: int(v) for k, v in usados["pais"].value_counts().items()},
            "importe": round(float(pedidos["importe"].sum()), 2),
        },
        "matriz": m.fuente,
        "plan": {**total, "ocupacionMedia": round(float(np.mean([r.unidades / p.capacidad for r in rutas])), 4),
                 "frescuraMin": round(min(r.frescura_min for r in rutas), 4),
                 "frescuraMedia": round(float(np.mean([ev.frescura for ev, _ in entregas])), 4),
                 "entregas": len(entregas), "infactibles": len(infactibles),
                 "primeraSalida": planner.siguiente_salida(min(e.listo for e in envios), p.hora_salida).isoformat(),
                 "ultimaLlegada": analisis_flota["actual"].get("ultimaLlegada")},
        "sinOptimizar": base,
        "ahorroPct": round(100 * (1 - total["coste"] / base["coste"]), 1),
        "convergencia": [{"fase": "Un viaje por pedido", "coste": base["coste"], "rutas": base["rutas"]},
                         {"fase": "Ahorros de Clarke-Wright", "coste": round(sum(r.coste for r in cw), 2),
                          "rutas": len(cw)},
                         {"fase": "Búsqueda local (VND)", "coste": total["coste"], "rutas": total["rutas"]}],
        "cumplimiento": cumplimiento,
        "porPais": por_pais,
        "flota": analisis_flota,
        "tiempos": tiempos,
        "parametros": {"flota": p.flota, "conductores": p.conductores, "ahorroLambda": p.ahorro_lambda,
                       "ahorroMu": p.ahorro_mu},
        "avisos": avisos,
        "mapa": {
            "base": [config.DEPOT["lon"], config.DEPOT["lat"]],
            "destinos": [{"id": int(d.id_destino), "nombre": d.nombre, "pais": d.pais, "capital": bool(d.capital),
                          "at": [round(float(d.longitud), 5), round(float(d.latitud), 5)]}
                         for d in usados.itertuples(index=False)],
            "rutas": [[[round(float(usados.at[e.nodo - 1, "longitud"]), 4), round(float(usados.at[e.nodo - 1, "latitud"]), 4)]
                       for e in r.envios] for r in rutas],
        },
    }
