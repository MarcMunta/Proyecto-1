"""Evaluación del planificador: métodos de referencia, pruebas estadísticas y robustez.

Diseño del experimento
- Escenarios: 30 subconjuntos de 40 pedidos tomados al azar (sin reemplazo, semilla fija)
  de los 133 de la base de datos, más el plan real con los 133.
- Métodos: los mismos datos, la misma matriz de carreteras y el mismo simulador con las
  normas de conducción, el gasóleo y la frescura; solo cambia cómo se forman las rutas.
- Medida principal: coste total del reparto (€), que ya suma gasóleo, horas del conductor,
  salidas y noches fuera.
- Pruebas: Friedman sobre los rangos de todos los métodos (k métodos × N escenarios),
  diferencia crítica de Nemenyi (Demšar, 2006) y, para Rutia frente a cada alternativa,
  Wilcoxon de rangos con signo unilateral con corrección de Holm, tamaño del efecto
  (correlación biserial de rangos) e intervalo de confianza bootstrap del ahorro medio.
- Robustez: sensibilidad del plan real a ±20 % en los supuestos de coste y prueba de estrés
  con una metaheurística de destrucción y reconstrucción (LNS) que intenta mejorar el plan.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
import time
from collections.abc import Callable
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
from scipy import stats

from . import planner
from .config import PlanParams
from .planner import Envio, Matriz, Recorrido

VERSION = 1

# Valores críticos q_α de la prueba de Nemenyi para α = 0,05 (Demšar, 2006, tabla 5a).
Q_NEMENYI_05 = {2: 1.960, 3: 2.343, 4: 2.569, 5: 2.728, 6: 2.850, 7: 2.949, 8: 3.031, 9: 3.102, 10: 3.164}


@dataclass(frozen=True)
class Diseno:
    instancias: int = 30
    pedidos: int = 40
    semilla: int = 2026
    remuestreos: int = 10_000
    alfa: float = 0.05
    lns_por_pedido: int = 25       # iteraciones de LNS por pedido de la instancia
    estres_iteraciones: int = 2000
    variacion: float = 0.20        # ±20 % en el análisis de sensibilidad


METODOS = [
    {"clave": "directo", "nombre": "Un viaje por pedido", "familia": "Referencia",
     "descripcion": "Cada pedido sale en su propio camión y vuelve. Es el reparto sin planificar."},
    {"clave": "vecino", "nombre": "Vecino más cercano", "familia": "Constructiva",
     "descripcion": "Desde la base va siempre al pedido pendiente más cercano que aún cabe y llega fresco; "
                    "cuando no cabe ninguno, vuelve y sale otro camión."},
    {"clave": "barrido", "nombre": "Barrido angular", "familia": "Constructiva",
     "descripcion": "Ordena los destinos por su ángulo alrededor de Mataró, llena camiones en ese orden "
                    "y después ordena las paradas de cada uno (Gillett y Miller, 1974)."},
    {"clave": "lns", "nombre": "Destruir y reconstruir (LNS)", "familia": "Metaheurística",
     "descripcion": "Parte de un viaje por pedido; en cada iteración retira de 4 a 20 pedidos y los vuelve a "
                    "colocar donde menos cuestan, aceptando a veces empeorar (recocido simulado). "
                    "25 iteraciones por pedido."},
    {"clave": "cw", "nombre": "Clarke-Wright", "familia": "Constructiva",
     "descripcion": "Ahorros de Clarke y Wright (1964) sin búsqueda local: la primera fase de Rutia."},
    {"clave": "rutia", "nombre": "Rutia", "familia": "Modelo",
     "descripcion": "Ahorros de Clarke-Wright seguidos de búsqueda local de vecindad variable (VND). "
                    "Es el modelo que genera el plan."},
]
CLAVES = [m["clave"] for m in METODOS]

SENSIBILIDAD = [
    ("precio_gasoleo", "Precio del gasóleo", "€/L"),
    ("consumo_lleno_l_100km", "Consumo a plena carga", "L/100 km"),
    ("consumo_vacio_l_100km", "Consumo en vacío", "L/100 km"),
    ("frio_l_h", "Gasto del equipo de frío", "L/h"),
    ("coste_conductor_h", "Coste del conductor", "€/h"),
    ("coste_fijo_salida", "Coste fijo por salida", "€"),
    ("dieta_noche", "Dieta por noche fuera", "€"),
    ("palets_por_camion", "Palets por camión", "palets"),
    ("frescura_minima", "Frescura mínima exigida", "%"),
]

Coords = list[tuple[float, float]]


# ------------------------------------------------------------------ métodos
def directo(envios: list[Envio], m: Matriz, p: PlanParams) -> list[Recorrido]:
    return [planner.simular([e], m, p) for e in envios]


def _cabe(ruta: list[Envio], e: Envio, p: PlanParams) -> bool:
    return (sum(x.palets for x in ruta) + e.palets <= p.palets_por_camion
            and sum(x.unidades for x in ruta) + e.unidades <= p.capacidad)


def vecino_mas_cercano(envios: list[Envio], m: Matriz, p: PlanParams) -> list[Recorrido]:
    pendientes = sorted(envios, key=lambda e: e.id)
    rutas: list[Recorrido] = []
    while pendientes:
        ruta: list[Envio] = []
        actual, sim = 0, None
        while True:
            for e in sorted(pendientes, key=lambda e: (m.dur[actual, e.nodo], e.id)):
                if not _cabe(ruta, e, p):
                    continue
                prueba = planner.simular(ruta + [e], m, p)
                if prueba.factible:
                    ruta.append(e)
                    pendientes.remove(e)
                    actual, sim = e.nodo, prueba
                    break
            else:
                break
        if not ruta:  # ni yendo directo llega fresco: viaja solo y el plan lo declara
            e = pendientes.pop(0)
            sim = planner.simular([e], m, p)
        rutas.append(sim)
    return rutas


def barrido(envios: list[Envio], m: Matriz, p: PlanParams, coords: Coords) -> list[Recorrido]:
    lat0, lon0 = coords[0]
    k = math.cos(math.radians(lat0))
    angulo = {e.id: math.atan2(coords[e.nodo][0] - lat0, (coords[e.nodo][1] - lon0) * k) for e in envios}
    orden = sorted(envios, key=lambda e: (angulo[e.id], e.id))
    if len(orden) > 1:  # se empieza tras el mayor hueco angular, para no partir un grupo de destinos
        angs = [angulo[e.id] for e in orden]
        huecos = [(angs[(i + 1) % len(angs)] - angs[i]) % (2 * math.pi) for i in range(len(angs))]
        inicio = (int(np.argmax(huecos)) + 1) % len(orden)
        orden = orden[inicio:] + orden[:inicio]
    rutas, ruta = [], []
    for e in orden:
        if ruta and not (_cabe(ruta, e, p) and planner.simular(ruta + [e], m, p).factible):
            rutas.append(planner._mejor_orden(planner.simular(ruta, m, p), m, p))
            ruta = []
        ruta.append(e)
    if ruta:
        rutas.append(planner._mejor_orden(planner.simular(ruta, m, p), m, p))
    return rutas


def clarke_wright(envios: list[Envio], m: Matriz, p: PlanParams) -> list[Recorrido]:
    """Clarke y Wright (1964) tal cual: ahorros clásicos (λ = 1, μ = 0), sin lo aprendido."""
    clasico = replace(p, ahorro_lambda=1.0, ahorro_mu=0.0)
    return planner.ahorros(envios, directo(envios, m, clasico), m, clasico)


def rutia(envios: list[Envio], m: Matriz, p: PlanParams) -> list[Recorrido]:
    return planner.optimizar(envios, m, p).recorridos


def _insertar(rutas: list[Recorrido], e: Envio, m: Matriz, p: PlanParams) -> None:
    """Inserción más barata y factible en una ruta cercana; si ninguna mejora el viaje propio, va solo."""
    solo = planner.simular([e], m, p)
    mejor: tuple[float, int | None, Recorrido] = (solo.coste, None, solo)
    for idx, r in enumerate(rutas):
        if not _cabe(r.envios, e, p):
            continue
        if float(m.dur[e.nodo, [x.nodo for x in r.envios]].min()) > planner.VECINDAD_S:
            continue
        for pos in range(len(r.envios) + 1):
            sim = planner.simular(r.envios[:pos] + [e] + r.envios[pos:], m, p)
            if sim.factible and sim.coste - r.coste < mejor[0]:
                mejor = (sim.coste - r.coste, idx, sim)
    if mejor[1] is None:
        rutas.append(mejor[2])
    else:
        rutas[mejor[1]] = mejor[2]


def lns(inicial: list[Recorrido], m: Matriz, p: PlanParams, iteraciones: int, semilla: int,
        temperatura: float = 0.01) -> tuple[list[Recorrido], list[float]]:
    """Destruir y reconstruir (Shaw, 1998; Schrimpf et al., 2000) con aceptación de recocido simulado.

    Devuelve la mejor solución y el mejor coste conocido tras cada iteración.
    """
    rng = random.Random(semilla)
    actual, mejor = list(inicial), list(inicial)
    c_actual = c_mejor = sum(r.coste for r in actual)
    t0 = temperatura * c_actual
    traza = []
    for it in range(iteraciones):
        envios = [e for r in actual for e in r.envios]
        q = min(len(envios), rng.randint(4, 20))
        if rng.random() < 0.6:  # retirada relacionada: un pedido y sus vecinos por carretera
            centro = rng.choice(envios)
            fuera = sorted(envios, key=lambda e: (m.dur[centro.nodo, e.nodo], e.id))[:q]
        else:
            fuera = rng.sample(envios, q)
        ids = {e.id for e in fuera}
        nuevo = []
        for r in actual:
            quedan = [e for e in r.envios if e.id not in ids]
            if len(quedan) == len(r.envios):
                nuevo.append(r)
            elif quedan:
                nuevo.append(planner.simular(quedan, m, p))
        if rng.random() < 0.5:
            rng.shuffle(fuera)
        else:
            fuera.sort(key=lambda e: (-e.palets, e.id))
        for e in fuera:
            _insertar(nuevo, e, m, p)
        c_nuevo = sum(r.coste for r in nuevo)
        t = t0 * (1 - it / iteraciones)
        if c_nuevo < c_actual or (t > 0 and rng.random() < math.exp(-(c_nuevo - c_actual) / t)):
            actual, c_actual = nuevo, c_nuevo
            if c_nuevo < c_mejor - 0.01:
                mejor, c_mejor = list(nuevo), c_nuevo
        traza.append(c_mejor)
    return mejor, traza


def ejecutar(clave: str, envios: list[Envio], m: Matriz, p: PlanParams, coords: Coords,
             semilla: int, diseno: Diseno) -> tuple[list[Recorrido], float]:
    inicio = time.perf_counter()
    if clave == "directo":
        rutas = directo(envios, m, p)
    elif clave == "vecino":
        rutas = vecino_mas_cercano(envios, m, p)
    elif clave == "barrido":
        rutas = barrido(envios, m, p, coords)
    elif clave == "lns":
        rutas, _ = lns(directo(envios, m, p), m, p, diseno.lns_por_pedido * len(envios), semilla)
    elif clave == "cw":
        rutas = clarke_wright(envios, m, p)
    elif clave == "rutia":
        rutas = rutia(envios, m, p)
    else:
        raise ValueError(clave)
    return rutas, (time.perf_counter() - inicio) * 1000


def medir(rutas: list[Recorrido], p: PlanParams, ms: float) -> dict:
    palets = sum(r.palets for r in rutas)
    frescuras = [e.frescura for r in rutas for e in r.eventos if e.tipo == "entrega"]
    return {
        "coste": round(sum(r.coste for r in rutas), 2),
        "km": round(sum(r.km for r in rutas), 1),
        "rutas": len(rutas),
        "ocupacion": round(palets / (len(rutas) * p.palets_por_camion), 4),
        "noches": int(sum(r.noches for r in rutas)),
        "horas": round(sum(r.duracion_s for r in rutas) / 3600, 1),
        "kmVacio": round(sum(r.km_vacio for r in rutas), 1),
        "frescuraMedia": round(float(np.mean(frescuras)), 4),
        "infactibles": sum(not r.factible for r in rutas),
        "ms": round(ms, 1),
    }


# ---------------------------------------------------------------- estadística
def holm(pvalores: list[float]) -> list[float]:
    """Corrección de Holm-Bonferroni (step-down), monótona y acotada en 1."""
    orden = sorted(range(len(pvalores)), key=lambda i: pvalores[i])
    ajustados = [0.0] * len(pvalores)
    acumulado = 0.0
    for rango, i in enumerate(orden):
        acumulado = max(acumulado, min(1.0, (len(pvalores) - rango) * pvalores[i]))
        ajustados[i] = acumulado
    return ajustados


def biserial_rangos(diferencias: np.ndarray) -> float:
    """Correlación biserial de rangos para datos pareados: (W+ − W−) / (W+ + W−), en [−1, 1]."""
    d = diferencias[np.abs(diferencias) > 0.005]
    if len(d) == 0:
        return 0.0
    rangos = stats.rankdata(np.abs(d))
    positivos, negativos = rangos[d > 0].sum(), rangos[d < 0].sum()
    return float((positivos - negativos) / (positivos + negativos))


def ic_bootstrap(valores: np.ndarray, remuestreos: int, rng: np.random.Generator, alfa: float = 0.05) -> list[float]:
    """Intervalo de confianza percentil de la media."""
    medias = rng.choice(valores, size=(remuestreos, len(valores)), replace=True).mean(axis=1)
    bajo, alto = np.percentile(medias, [100 * alfa / 2, 100 * (1 - alfa / 2)])
    return [float(bajo), float(alto)]


def comparar(costes: dict[str, np.ndarray], diseno: Diseno) -> dict:
    """Friedman + Nemenyi sobre todos los métodos y Wilcoxon (Holm) de Rutia frente a cada uno."""
    rng = np.random.default_rng(diseno.semilla)
    claves = [c for c in CLAVES if c in costes]
    matriz = np.column_stack([costes[c] for c in claves])
    n, k = matriz.shape
    rangos = np.vstack([stats.rankdata(fila) for fila in matriz])
    friedman = stats.friedmanchisquare(*matriz.T)
    cd = Q_NEMENYI_05[k] * math.sqrt(k * (k + 1) / (6 * n))

    mejor = matriz.min(axis=1)
    resumen = []
    for j, clave in enumerate(claves):
        exceso = matriz[:, j] / mejor - 1
        resumen.append({
            "clave": clave,
            "rangoMedio": round(float(rangos[:, j].mean()), 3),
            "excesoMedio": round(float(exceso.mean()), 5),
            "excesoIc": [round(x, 5) for x in ic_bootstrap(exceso, diseno.remuestreos, rng, diseno.alfa)],
            "mejorEn": int((matriz[:, j] <= mejor + 0.005).sum()),
        })

    pareadas = []
    for clave in claves:
        if clave == "rutia":
            continue
        otro, nuestro = costes[clave], costes["rutia"]
        diferencia = otro - nuestro          # > 0: Rutia es más barato
        ahorro = diferencia / otro
        if (np.abs(diferencia) > 0.005).any():
            prueba = stats.wilcoxon(otro, nuestro, alternative="greater", zero_method="wilcox")
            w, p = float(prueba.statistic), float(prueba.pvalue)
        else:
            w, p = 0.0, 1.0
        shapiro = float(stats.shapiro(diferencia).pvalue) if np.ptp(diferencia) > 0 and n >= 3 else 1.0
        pareadas.append({
            "contra": clave,
            "ahorroMedio": round(float(ahorro.mean()), 5),
            "ahorroIc": [round(x, 5) for x in ic_bootstrap(ahorro, diseno.remuestreos, rng, diseno.alfa)],
            "ahorroEurosMedio": round(float(diferencia.mean()), 2),
            "victorias": int((diferencia > 0.005).sum()),
            "empates": int((np.abs(diferencia) <= 0.005).sum()),
            "derrotas": int((diferencia < -0.005).sum()),
            "w": w, "p": p,
            "r": round(biserial_rangos(diferencia), 4),
            "shapiroP": shapiro,
        })
    for fila, ajustado in zip(pareadas, holm([f["p"] for f in pareadas])):
        fila["pHolm"] = ajustado
        fila["significativa"] = ajustado < diseno.alfa
    return {
        "friedman": {"estadistico": round(float(friedman.statistic), 3), "gl": k - 1, "p": float(friedman.pvalue),
                     "cd": round(cd, 3), "q": Q_NEMENYI_05[k], "n": n, "k": k},
        "metodos": resumen,
        "pareadas": pareadas,
    }


# ----------------------------------------------------------------- experimento
def huella(m: Matriz, p: PlanParams, diseno: Diseno, envios: list[Envio]) -> str:
    h = hashlib.sha256()
    h.update(np.ascontiguousarray(m.dist).tobytes())
    h.update(np.ascontiguousarray(m.dur).tobytes())
    h.update(repr((VERSION, p, diseno, [(e.id, e.nodo, e.unidades, e.caducidad_dias) for e in envios])).encode())
    return h.hexdigest()[:16]


def _reducir(traza: list[float], puntos: int = 120) -> list[list[float]]:
    if len(traza) <= puntos:
        return [[i + 1, round(v, 2)] for i, v in enumerate(traza)]
    pasos = np.unique(np.linspace(0, len(traza) - 1, puntos).round().astype(int))
    return [[int(i) + 1, round(traza[i], 2)] for i in pasos]


def _extremos(clave: str, valor: float, variacion: float) -> list[float]:
    if clave == "palets_por_camion":   # ±10 %: un remolque no crece un 20 %
        return [round(valor * (1 - variacion / 2)), round(valor * (1 + variacion / 2))]
    if clave == "frescura_minima":     # ±10 puntos sobre los dos tercios
        return [round(valor - 0.1, 4), round(valor + 0.1, 4)]
    return [round(valor * (1 - variacion), 4), round(valor * (1 + variacion), 4)]


def evaluar(preparar: Callable[[PlanParams], list[Envio]], m: Matriz, p: PlanParams, coords: Coords,
            diseno: Diseno = Diseno(), progreso: Callable[[str], None] | None = None) -> dict:
    """Ejecuta el experimento completo. `preparar(p)` da los envíos para unos parámetros."""
    envios = preparar(p)
    avisar = progreso or (lambda _: None)
    rng = np.random.default_rng(diseno.semilla)
    instancias = []
    for i in range(diseno.instancias):
        indices = sorted(rng.choice(len(envios), size=min(diseno.pedidos, len(envios)), replace=False).tolist())
        sub = [envios[j] for j in indices]
        fila = {"id": i + 1, "pedidos": len(sub), "palets": sum(e.palets for e in sub), "resultados": {}}
        for clave in CLAVES:
            rutas, ms = ejecutar(clave, sub, m, p, coords, diseno.semilla + i, diseno)
            fila["resultados"][clave] = medir(rutas, p, ms)
        instancias.append(fila)
        avisar(f"escenario {i + 1} de {diseno.instancias}")

    costes = {c: np.array([f["resultados"][c]["coste"] for f in instancias]) for c in CLAVES}
    comparacion = comparar(costes, diseno)
    catalogo = {m["clave"]: m for m in METODOS}
    for fila in comparacion["metodos"]:
        datos = [f["resultados"][fila["clave"]] for f in instancias]
        fila.update({
            **{k: v for k, v in catalogo[fila["clave"]].items() if k != "clave"},
            "costeMedio": round(float(np.mean([d["coste"] for d in datos])), 2),
            "kmMedio": round(float(np.mean([d["km"] for d in datos])), 1),
            "rutasMedias": round(float(np.mean([d["rutas"] for d in datos])), 2),
            "ocupacionMedia": round(float(np.mean([d["ocupacion"] for d in datos])), 4),
            "msMedio": round(float(np.mean([d["ms"] for d in datos])), 1),
        })

    # Plan real: los pedidos de la base de datos con cada método.
    real, planes = {}, {}
    for clave in CLAVES:
        rutas, ms = ejecutar(clave, envios, m, p, coords, diseno.semilla, diseno)
        planes[clave] = rutas
        real[clave] = medir(rutas, p, ms)
    avisar("plan real")
    palets = sum(e.palets for e in envios)
    frescuras = sorted(round(e.frescura, 4) for r in planes["rutia"] for e in r.eventos if e.tipo == "entrega")

    # Sensibilidad del plan real a los supuestos.
    base = real["rutia"]
    sensibilidad = []
    for clave, nombre, unidad in SENSIBILIDAD:
        valor = getattr(p, clave)
        casos = []
        for extremo in _extremos(clave, valor, diseno.variacion):
            q = replace(p, **{clave: type(valor)(extremo)})
            medida = medir(planner.optimizar(preparar(q), m, q).recorridos, q, 0)
            casos.append({"valor": extremo, "coste": medida["coste"], "rutas": medida["rutas"],
                          "km": medida["km"], "infactibles": medida["infactibles"]})
        sensibilidad.append({"clave": clave, "nombre": nombre, "unidad": unidad, "base": valor,
                             "bajo": casos[0], "alto": casos[1]})
    avisar("sensibilidad")

    # Prueba de estrés: LNS intenta mejorar tres puntos de partida, entre ellos el plan de Rutia.
    estres = []
    for clave in ("directo", "vecino", "rutia"):
        mejor, traza = lns(planes[clave], m, p, diseno.estres_iteraciones, diseno.semilla)
        estres.append({"inicio": clave, "costeInicial": real[clave]["coste"],
                       "costeFinal": round(sum(r.coste for r in mejor), 2), "rutasFinal": len(mejor),
                       "traza": _reducir(traza)})
    avisar("prueba de estrés")

    return {
        "version": VERSION,
        "generado": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "diseno": {"instancias": diseno.instancias, "pedidos": diseno.pedidos, "semilla": diseno.semilla,
                   "remuestreos": diseno.remuestreos, "alfa": diseno.alfa,
                   "lnsPorPedido": diseno.lns_por_pedido, "estresIteraciones": diseno.estres_iteraciones,
                   "variacion": diseno.variacion, "pedidosTotales": len(envios)},
        "instancias": instancias,
        **comparacion,   # friedman, metodos (resumen con nombre y descripción) y pareadas
        "planReal": {"metodos": real, "palets": palets,
                     "viajesMinimos": math.ceil(palets / p.palets_por_camion),
                     "frescuraMinima": p.frescura_minima, "frescuras": frescuras},
        "sensibilidad": {"base": {"coste": base["coste"], "rutas": base["rutas"], "km": base["km"]},
                         "variacion": diseno.variacion, "parametros": sensibilidad},
        "estres": {"iteraciones": diseno.estres_iteraciones, "rutia": base["coste"], "curvas": estres},
    }


def guardar(resultado: dict, ruta: Path, huella_: str) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    tmp = ruta.with_suffix(".tmp")
    tmp.write_text(json.dumps({"huella": huella_, **resultado}, ensure_ascii=False), encoding="utf-8")
    tmp.replace(ruta)


def cargar(ruta: Path, huella_: str) -> dict | None:
    try:
        datos = json.loads(ruta.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if datos.pop("huella", None) != huella_:
        return None
    return datos
