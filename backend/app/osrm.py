"""Cliente OSRM con caché en disco y respaldo sin red.

Cada respuesta se guarda en data/cache/osrm, de modo que el plan por defecto funciona
sin conexión. Si OSRM no responde, se estima la carretera como línea recta × factor de rodeo.
"""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path

import httpx
import numpy as np

from . import config
from .geo import haversine_km

BLOQUE_TABLA = 48           # el servidor público rechaza tablas de más de ~100 coordenadas
_PAUSA_ENTRE_PETICIONES = 0.25
_last_request = 0.0


def _cache_path(kind: str, key: str) -> Path:
    digest = hashlib.sha1(key.encode()).hexdigest()[:20]
    return config.CACHE / "osrm" / f"{kind}-{digest}.json"


def _get(kind: str, path: str, params: dict, cache_only: bool = False) -> dict | None:
    global _last_request
    key = path + "?" + "&".join(f"{k}={v}" for k, v in sorted(params.items()))
    cached = _cache_path(kind, key)
    if cached.exists():
        return json.loads(cached.read_text(encoding="utf-8"))
    if cache_only or not config.OSRM_ENABLED:
        return None
    wait = _PAUSA_ENTRE_PETICIONES - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    try:
        response = httpx.get(f"{config.OSRM_URL}/{path}", params=params, timeout=60,
                             headers={"User-Agent": config.USER_AGENT})
        _last_request = time.monotonic()
        data = response.json()
    except (httpx.HTTPError, ValueError):
        return None
    if data.get("code") != "Ok":
        return None
    cached.parent.mkdir(parents=True, exist_ok=True)
    cached.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    return data


def _coords(points: list[tuple[float, float]]) -> str:
    """points: (lat, lon). OSRM espera lon,lat."""
    return ";".join(f"{lon:.6f},{lat:.6f}" for lat, lon in points)


def estimated_table(points: list[tuple[float, float]]) -> tuple[np.ndarray, np.ndarray]:
    lat = np.array([p[0] for p in points])
    lon = np.array([p[1] for p in points])
    km = haversine_km(lat[:, None], lon[:, None], lat[None, :], lon[None, :]) * config.FACTOR_RODEO
    return km * 1000, km / config.VELOCIDAD_KMH * 3600


def table(points: list[tuple[float, float]]) -> dict:
    """Matrices de distancia (m) y duración (s) por carretera entre todos los puntos."""
    n = len(points)
    dist, dur = estimated_table(points)
    snap = np.zeros(n)
    exact = np.zeros((n, n), dtype=bool)
    blocks = [list(range(i, min(i + BLOQUE_TABLA, n))) for i in range(0, n, BLOQUE_TABLA)]
    for a in blocks:
        for b in blocks:
            idx = a if a == b else a + b
            sources = list(range(len(a)))
            destinations = list(range(len(a))) if a == b else list(range(len(a), len(idx)))
            data = _get("table", f"table/v1/driving/{_coords([points[i] for i in idx])}", {
                "sources": ";".join(map(str, sources)),
                "destinations": ";".join(map(str, destinations)),
                "annotations": "duration,distance",
            })
            if not data:
                continue
            for si, i in enumerate(a):
                snap[i] = data["sources"][si]["distance"]
                for dj, j in enumerate(destinations):
                    d, t = data["distances"][si][dj], data["durations"][si][dj]
                    if d is not None and t is not None:
                        dist[i, idx[j]], dur[i, idx[j]], exact[i, idx[j]] = d, t, True
    np.fill_diagonal(dist, 0)
    np.fill_diagonal(dur, 0)
    return {"distance": dist, "duration": dur, "snap_m": snap,
            "fuente": "osrm" if exact.all() else ("mixta" if exact.any() else "estimada")}


def route(points: list[tuple[float, float]], cache_only: bool = False) -> dict | None:
    """Ruta completa con pasos de maniobra (geometría GeoJSON)."""
    data = _get("route", f"route/v1/driving/{_coords(points)}", {
        "overview": "full", "geometries": "geojson", "steps": "true", "continue_straight": "false",
    }, cache_only)
    return data["routes"][0] if data else None
