"""Incertidumbre: ¿qué pasa con el plan cuando la carretera y las descargas no van como se espera?

El plan se calcula con tiempos medios. En la realidad hay atascos, obras, mal tiempo, averías y
clientes que tardan en descargar. Este módulo estima el riesgo del plan con una simulación de
Monte Carlo: repite cada ruta, con el mismo orden de paradas, cientos de veces con tiempos
aleatorios y vuelve a aplicar todas las reglas (pausas, noches, gasóleo, frescura).

Modelo de la incertidumbre (supuestos documentados y editables):
- Cada tramo tarda su tiempo medio × un factor lognormal de media `sesgo` (los imprevistos suelen
  retrasar más que adelantar) y dispersión `sigma_tramo`.
- Con probabilidad `prob_incidencia` por ruta, un tramo al azar sufre una incidencia (accidente,
  avería, control) de `incidencia_h` horas, uniforme entre los dos extremos.
- Las descargas duran su tiempo medio × un factor lognormal de dispersión `sigma_descarga`.

Resultado: distribución del coste, probabilidad de que alguna entrega quede por debajo de la
frescura mínima, noches extra, retraso de la última entrega de cada ruta y las rutas con más riesgo.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, replace

import numpy as np

from . import planner
from .config import PlanParams
from .planner import Matriz, Recorrido


@dataclass(frozen=True)
class DisenoMC:
    muestras: int = 300
    sesgo: float = 1.05            # los tramos tardan de media un 5 % más de lo previsto
    sigma_tramo: float = 0.12      # dispersión lognormal de cada tramo
    prob_incidencia: float = 0.05  # probabilidad de una incidencia grave por ruta
    incidencia_h: tuple[float, float] = (0.5, 3.0)
    sigma_descarga: float = 0.25
    semilla: int = 2026


def _lognormal(rng: np.random.Generator, media: float, sigma: float, size=None):
    """Factor lognormal con la media pedida (no la mediana)."""
    return media * np.exp(rng.normal(-sigma ** 2 / 2, sigma, size))


def _local(rec: Recorrido, m: Matriz) -> tuple[list[planner.Envio], np.ndarray, np.ndarray]:
    """La ruta con sus nodos renumerados 1..k y su submatriz (base = 0)."""
    nodos = [0] + [e.nodo for e in rec.envios]
    envios = [replace(e, nodo=i + 1) for i, e in enumerate(rec.envios)]
    idx = np.ix_(nodos, nodos)
    return envios, m.dist[idx].copy(), m.dur[idx].copy()


def muestrear(rec: Recorrido, m: Matriz, p: PlanParams, d: DisenoMC, rng: np.random.Generator) -> list[Recorrido]:
    """`d.muestras` versiones de la ruta con tiempos aleatorios."""
    envios, dist, dur = _local(rec, m)
    piernas = list(zip([0] + list(range(1, len(envios) + 1)), list(range(1, len(envios) + 1)) + [0]))
    salida = []
    for _ in range(d.muestras):
        dur_s = dur.copy()
        factores = _lognormal(rng, d.sesgo, d.sigma_tramo, len(piernas))
        for (a, b), f in zip(piernas, factores):
            dur_s[a, b] = dur[a, b] * f
        if rng.random() < d.prob_incidencia:
            a, b = piernas[rng.integers(len(piernas))]
            dur_s[a, b] += rng.uniform(*d.incidencia_h) * 3600
        f_desc = float(_lognormal(rng, 1.0, d.sigma_descarga))
        q = replace(p, descarga_fija_min=p.descarga_fija_min * f_desc,
                    descarga_min_palet=p.descarga_min_palet * f_desc)
        salida.append(planner.simular(envios, Matriz(dist, dur_s, m.fuente), q))
    return salida


def _pct(valores, q) -> float:
    return round(float(np.percentile(valores, q)), 2)


def analizar(recorridos: list[Recorrido], ids: list[str], m: Matriz, p: PlanParams,
             d: DisenoMC = DisenoMC()) -> dict:
    """Monte Carlo del plan entero. `ids[i]` es el nombre de la ruta `recorridos[i]` (R-01…)."""
    rng = np.random.default_rng(d.semilla)
    costes = np.zeros(d.muestras)
    alguna_bajo = np.zeros(d.muestras, dtype=bool)
    entregas_bajo = np.zeros(d.muestras)
    noches_extra = np.zeros(d.muestras)
    frescura_min = np.full(d.muestras, np.inf)
    rutas = []
    for rid, rec in zip(ids, recorridos):
        sims = muestrear(rec, m, p, d, rng)
        coste = np.array([s.coste for s in sims])
        fresc = np.array([s.frescura_min for s in sims])
        bajo = np.array([sum(e.frescura < p.frescura_minima - 1e-9 for e in s.eventos if e.tipo == "entrega")
                         for s in sims])
        noches = np.array([s.noches - rec.noches for s in sims])
        retraso_h = np.array([(s.duracion_s - rec.duracion_s) / 3600 for s in sims])
        costes += coste
        alguna_bajo |= bajo > 0
        entregas_bajo += bajo
        noches_extra += np.maximum(noches, 0)
        frescura_min = np.minimum(frescura_min, fresc)
        rutas.append({
            "id": rid, "frescuraPlan": round(rec.frescura_min, 4),
            "probBajoUmbral": round(float(np.mean(bajo > 0)), 4),
            "frescuraP5": round(float(np.percentile(fresc, 5)), 4),
            "probNocheExtra": round(float(np.mean(noches > 0)), 4),
            "retrasoMedioH": round(float(np.mean(retraso_h)), 2),
            "retrasoP95H": _pct(retraso_h, 95),
            "costeP95": _pct(coste, 95), "costePlan": round(rec.coste, 2),
        })
    base = sum(r.coste for r in recorridos)
    bordes = np.linspace(costes.min(), costes.max(), 21)
    cuenta, _ = np.histogram(costes, bordes)
    rutas.sort(key=lambda r: (-r["probBajoUmbral"], -r["retrasoP95H"], r["id"]))
    return {
        "diseno": {**asdict(d), "incidenciaH": list(d.incidencia_h)},
        "plan": {
            "coste": round(base, 2), "costeMedio": round(float(costes.mean()), 2),
            "costeP5": _pct(costes, 5), "costeP50": _pct(costes, 50), "costeP95": _pct(costes, 95),
            "sobrecosteMedioPct": round(100 * (costes.mean() / base - 1), 2),
            "probAlgunaBajoUmbral": round(float(alguna_bajo.mean()), 4),
            "entregasBajoUmbralMedia": round(float(entregas_bajo.mean()), 3),
            "entregas": sum(len(r.envios) for r in recorridos),
            "nochesExtraMedia": round(float(noches_extra.mean()), 2),
            "frescuraMinP5": round(float(np.percentile(frescura_min, 5)), 4),
            "frescuraMinPlan": round(min(r.frescura_min for r in recorridos), 4),
            "frescuraMinima": p.frescura_minima,
            "histograma": [[round(float(a), 2), round(float(b), 2), int(c)]
                           for a, b, c in zip(bordes, bordes[1:], cuenta)],
        },
        "rutas": rutas,
    }
