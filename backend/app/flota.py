"""Flota mínima: cuántos camiones propios hacen falta y cuánto hay que invertir.

Es la pregunta de negocio del enunciado («determinar la inversión de la mínima flota de vehículos
posibles con titularidad propia»). Las rutas no dependen del número de camiones: el modelo las
forma primero y el cuadrante las reparte después. Con menos camiones las rutas esperan en la base a
que quede uno libre (la fabricación se retrasa con ellas, así que la frescura no cambia), y lo que se
alarga es el plazo de entrega.

Por eso la flota se decide con una curva: para cada tamaño de flota se repite el cuadrante (con la
misma proporción de conductores por camión que el plan base) y se mide el plazo de entrega. La
flota mínima es la más pequeña que entrega todos los pedidos dentro del plazo objetivo; la de menor
plazo posible es la que ya no hace esperar a ninguna ruta.
"""

from __future__ import annotations

import math
from dataclasses import replace
from datetime import timedelta

import numpy as np

from . import config, cuadrante, planner
from .config import PlanParams
from .planner import Recorrido

DIA_S = 86400.0


def _tamanos(rutas: int) -> list[int]:
    """Todos los tamaños hasta 20 camiones y, por encima, de 5 en 5 hasta una ruta por camión."""
    return sorted(set(range(1, min(rutas, 20) + 1)) | set(range(20, rutas + 1, 5)) | {rutas})


def conductores_para(camiones: int) -> int:
    """Plantilla para una flota: la misma proporción que el plan base (14 para 10 camiones)."""
    return max(camiones, math.ceil(camiones * config.CONDUCTORES_POR_CAMION))


def medir(recorridos: list[Recorrido], p: PlanParams, camiones: int) -> dict:
    """Cuadrante con `camiones` camiones y plazos de entrega que salen de él (en días)."""
    q = replace(p, flota=camiones, conductores=conductores_para(camiones))
    punto = {"camiones": camiones, "conductores": q.conductores,
             "inversion": camiones * config.INVERSION_CAMION_EUR}
    try:
        agenda = cuadrante.asignar(recorridos, q)
    except RuntimeError:   # no cabe en el horizonte del cuadrante (un año)
        return {**punto, "cabe": False}
    desde_listo, desde_pedido, esperas, llegadas = [], [], [], []
    for rec, _camion, _conductor, salida in agenda.asignacion:
        listo = max(e.listo for e in rec.envios)
        esperas.append((salida - planner.siguiente_salida(listo, p.hora_salida)).total_seconds() / DIA_S)
        llegadas.append(salida + timedelta(seconds=rec.duracion_s))
        for ev in rec.eventos:
            if ev.tipo != "entrega":
                continue
            llegada = salida + timedelta(seconds=ev.inicio)
            desde_listo.append((llegada - ev.envio.listo).total_seconds() / DIA_S)
            if ev.envio.fecha_pedido is not None:
                desde_pedido.append((llegada - ev.envio.fecha_pedido).total_seconds() / DIA_S)
    return {
        **punto, "cabe": True,
        "plazoMaxDias": round(max(desde_listo), 2),
        "plazoMedioDias": round(float(np.mean(desde_listo)), 2),
        "desdePedidoMaxDias": round(max(desde_pedido), 2) if desde_pedido else None,
        "esperaMediaDias": round(float(np.mean(esperas)), 2),
        "esperaMaxDias": round(max(esperas), 2),
        "ultimaLlegada": max(llegadas).replace(microsecond=0).isoformat(),
    }


def curva(recorridos: list[Recorrido], p: PlanParams) -> list[dict]:
    """Un punto por tamaño de flota, de un camión a uno por ruta."""
    return [medir(recorridos, p, n) for n in _tamanos(len(recorridos))]


def recomendar(puntos: list[dict], objetivo_dias: float) -> dict:
    """Flota mínima para el plazo objetivo y flota con la que ya no espera ninguna ruta."""
    validos = [x for x in puntos if x["cabe"]]
    menor = min(x["plazoMaxDias"] for x in validos)
    minima = next((x for x in validos if x["plazoMaxDias"] <= objetivo_dias + 1e-9), None)
    sin_espera = next(x for x in validos if x["plazoMaxDias"] <= menor + 0.05)
    return {"objetivoDias": objetivo_dias, "minima": minima, "menorPlazo": sin_espera,
            "plazoMinimoPosible": menor}


def analizar(recorridos: list[Recorrido], p: PlanParams, objetivo_dias: float,
             puntos: list[dict] | None = None) -> dict:
    """Curva completa, la flota actual y las dos recomendaciones."""
    puntos = puntos if puntos is not None else curva(recorridos, p)
    actual = next((x for x in puntos if x["camiones"] == p.flota), None) or medir(recorridos, p, p.flota)
    return {
        "rutas": len(recorridos),
        "inversionCamion": config.INVERSION_CAMION_EUR,
        "conductoresPorCamion": config.CONDUCTORES_POR_CAMION,
        "actual": actual,
        "puntos": puntos,
        **recomendar(puntos, objetivo_dias),
    }
