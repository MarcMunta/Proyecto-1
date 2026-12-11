"""Comparación de cada ruta del plan con dos alternativas que cualquiera tiene a mano.

- **Navegador** (como Google Maps con «optimizar paradas»): las mismas paradas en el orden más
  rápido por carretera, ida y vuelta desde Mataró. Solo mira el tiempo de viaje: no sabe de
  frescura, de la carga a bordo (que cambia el consumo) ni de pausas y descansos.
- **Sin planificar**: un camión por pedido, ida y vuelta.

Las tres opciones se pasan por el mismo simulador (normas, gasóleo, frescura y costes), así que
la diferencia se debe solo a cómo se forman y ordenan las rutas.
"""

from __future__ import annotations

import itertools

from . import planner
from .config import PlanParams
from .planner import Envio, Matriz, Recorrido

PERMUTAR_HASTA = 7  # paradas distintas; por encima, 2-opt sobre el vecino más cercano


def _tiempo(orden: list[int] | tuple[int, ...], m: Matriz) -> float:
    secuencia = [0, *orden, 0]
    return float(sum(m.dur[a, b] for a, b in zip(secuencia, secuencia[1:])))


def orden_navegador(envios: list[Envio], m: Matriz) -> list[Envio]:
    """Orden de paradas con menos tiempo de viaje, como lo calcularía un navegador.

    Con empate se queda el orden de partida, para no inventar diferencias.
    """
    nodos = list(dict.fromkeys(e.nodo for e in envios))
    if len(nodos) <= PERMUTAR_HASTA:
        mejor = list(min(itertools.permutations(nodos), key=lambda o: _tiempo(o, m)))
    else:
        mejor, pendientes, actual = [], set(nodos), 0
        while pendientes:
            actual = min(pendientes, key=lambda n: (m.dur[actual, n], n))
            mejor.append(actual)
            pendientes.remove(actual)
        mejora = True
        while mejora:
            mejora = False
            for i in range(len(mejor)):
                for j in range(i + 2, len(mejor) + 1):
                    prueba = mejor[:i] + mejor[i:j][::-1] + mejor[j:]
                    if _tiempo(prueba, m) < _tiempo(mejor, m) - 1e-6:
                        mejor, mejora = prueba, True
    grupos: dict[int, list[Envio]] = {}
    for e in envios:
        grupos.setdefault(e.nodo, []).append(e)
    return [e for n in mejor for e in grupos[n]]


def alternativas(rec: Recorrido, m: Matriz, p: PlanParams) -> dict[str, list[Recorrido]]:
    """Rutia, navegador y sin planificar para las paradas de una ruta del plan."""
    navegador = orden_navegador(rec.envios, m)
    mismo = [e.id for e in navegador] == [e.id for e in rec.envios]
    return {
        "rutia": [rec],
        "navegador": [rec if mismo else planner.simular(navegador, m, p)],
        "directo": [planner.simular([e], m, p) for e in rec.envios],
    }


def totales(recorridos: list[Recorrido]) -> dict:
    frescuras = [e.frescura for r in recorridos for e in r.eventos if e.tipo == "entrega"]
    return {
        "camiones": len(recorridos),
        "km": round(sum(r.km for r in recorridos), 1),
        "horas": round(sum(r.duracion_s for r in recorridos) / 3600, 1),
        "horasConduccion": round(sum(r.conduccion_s for r in recorridos) / 3600, 1),
        "litros": round(sum(r.litros for r in recorridos), 1),
        "coste": round(sum(r.coste for r in recorridos), 2),
        "frescuraMin": round(min(frescuras), 3) if frescuras else 1.0,
        "frescuraMedia": round(sum(frescuras) / len(frescuras), 3) if frescuras else 1.0,
        "pausas": sum(e.tipo == "pausa" for r in recorridos for e in r.eventos),
        "noches": int(sum(r.noches for r in recorridos)),
        "factible": all(r.factible for r in recorridos),
    }
