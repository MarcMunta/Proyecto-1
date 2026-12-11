"""Aprendizaje a partir de la experiencia: qué viajes conviene unir primero.

El planificador decide el orden en que une viajes con los ahorros generalizados de Clarke-Wright
(Paessens, 1988): s = d(i,0) + d(0,j) − λ·d(i,j) + μ·|d(i,0) − d(0,j)|. El algoritmo clásico usa
λ = 1 y μ = 0, pero los mejores valores dependen de cómo son los pedidos (dónde están, cuánto pesan,
cuánto duran). En lugar de fijarlos a mano, el sistema los aprende de escenarios ya resueltos:

- Experiencia (entrenamiento): escenarios generados a la escala del enunciado, con capitales de
  provincia de España, Portugal y Andorra, más subconjuntos de los pedidos reales.
- Qué se optimiza: el coste medio relativo frente al Clarke-Wright clásico, después de la búsqueda
  local completa (minimización del riesgo empírico sobre una rejilla de λ y μ).
- Validación: escenarios reales reservados que no se ven al entrenar (prueba de Wilcoxon de una
  cola) y el plan real con los 133 pedidos.
- Decisión: solo se adopta lo aprendido si mejora en entrenamiento y no empeora en la prueba;
  si no, el sistema sigue con el clásico.
- Mejora continua: `scripts/aprender.py` repite el proceso con más experiencia y reescribe
  `data/aprendizaje.json`; el siguiente arranque ya planifica con los valores nuevos.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, replace

import numpy as np
from scipy import stats

from . import planner
from .config import PlanParams
from .planner import Envio, Matriz

LAMBDAS = (0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2)
MUS = (0.0, 0.2, 0.4, 0.6)
CLASICO = (1.0, 0.0)
TOLERANCIA_PRUEBA = 0.001   # se acepta empeorar como mucho un 0,1 % en los escenarios de prueba


@dataclass(frozen=True)
class DisenoAprendizaje:
    sinteticos: int = 12            # escenarios de entrenamiento generados
    pedidos_sinteticos: int = 60
    reales_entrenamiento: int = 18  # subconjuntos de pedidos reales para entrenar
    reales_prueba: int = 12         # subconjuntos reservados para validar
    pedidos_reales: int = 40
    semilla: int = 7


@dataclass(frozen=True)
class Caso:
    tipo: str             # "sintetico" | "real" | "plan"
    envios: list[Envio]
    matriz: Matriz


def coste(caso: Caso, p: PlanParams, lam: float, mu: float) -> float:
    """Coste total del plan que sale con esos ahorros (Clarke-Wright + VND)."""
    q = replace(p, ahorro_lambda=lam, ahorro_mu=mu)
    return sum(r.coste for r in planner.optimizar(caso.envios, caso.matriz, q).recorridos)


def subconjuntos(envios: list[Envio], m: Matriz, n: int, pedidos: int, rng: np.random.Generator) -> list[Caso]:
    return [Caso("real", [envios[j] for j in sorted(rng.choice(len(envios), min(pedidos, len(envios)),
                                                                replace=False))], m)
            for _ in range(n)]


def entrenar(entrenamiento: list[Caso], prueba: list[Caso], real: Caso, p: PlanParams,
             diseno: DisenoAprendizaje, progreso: Callable[[str], None] | None = None) -> dict:
    avisar = progreso or (lambda _: None)
    inicio = time.perf_counter()
    costes: dict[tuple[float, float], np.ndarray] = {}
    for k, (lam, mu) in enumerate((l, u) for l in LAMBDAS for u in MUS):
        costes[(lam, mu)] = np.array([coste(c, p, lam, mu) for c in entrenamiento])
        avisar(f"rejilla {k + 1} de {len(LAMBDAS) * len(MUS)}")
    base = costes[CLASICO]
    relativo = {k: float(np.mean(v / base - 1)) for k, v in costes.items()}
    # Mejor en entrenamiento; a igualdad, el más cercano al clásico.
    elegido = min(relativo, key=lambda k: (round(relativo[k], 6), abs(k[0] - 1) + abs(k[1])))

    prueba_clasico = np.array([coste(c, p, *CLASICO) for c in prueba])
    prueba_elegido = np.array([coste(c, p, *elegido) for c in prueba])
    dif = prueba_elegido - prueba_clasico
    rel_prueba = float(np.mean(prueba_elegido / prueba_clasico - 1))
    p_valor = (float(stats.wilcoxon(prueba_elegido, prueba_clasico, alternative="less").pvalue)
               if np.any(dif != 0) else 1.0)
    real_clasico, real_elegido = coste(real, p, *CLASICO), coste(real, p, *elegido)
    adoptado = elegido != CLASICO and relativo[elegido] < 0 and rel_prueba <= TOLERANCIA_PRUEBA
    final = elegido if adoptado else CLASICO

    tipos = [c.tipo for c in entrenamiento]
    return {
        "generado": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "segundos": round(time.perf_counter() - inicio, 1),
        "diseno": asdict(diseno),
        "experiencia": {"entrenamiento": len(entrenamiento), "sinteticos": tipos.count("sintetico"),
                        "reales": tipos.count("real"), "prueba": len(prueba),
                        "pedidosEntrenamiento": sum(len(c.envios) for c in entrenamiento)},
        "rejilla": [{"lambda": lam, "mu": mu, "entrenamientoPct": round(100 * relativo[(lam, mu)], 3)}
                    for lam in LAMBDAS for mu in MUS],
        "mejorEntrenamiento": {"lambda": elegido[0], "mu": elegido[1],
                               "entrenamientoPct": round(100 * relativo[elegido], 3)},
        "prueba": {"escenarios": len(prueba), "mejoraPct": round(-100 * rel_prueba, 3),
                   "gana": int((dif < -0.005).sum()), "empata": int((abs(dif) <= 0.005).sum()),
                   "pierde": int((dif > 0.005).sum()), "pValor": round(p_valor, 4)},
        "real": {"pedidos": len(real.envios), "costeClasico": round(real_clasico, 2),
                 "costeAprendido": round(real_elegido, 2),
                 "mejoraPct": round(100 * (1 - real_elegido / real_clasico), 3)},
        "adoptado": adoptado,
        "elegido": {"lambda": final[0], "mu": final[1]},
    }
