"""Rutas de datos y supuestos operativos del modelo.

La base de datos no trae vehículos, almacén ni costes. Los supuestos de este módulo
cubren ese hueco y se exponen en la API para que la interfaz los muestre.
"""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, replace
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
BBDD = ROOT / "bbdd"
SILVER = BBDD / "silver"
GOLD = BBDD / "gold"
DATA = BACKEND / "data"
GEO = DATA / "geo"
CACHE = DATA / "cache"
PLAN_DIR = DATA / "plan"

# Fuentes oficiales ya descargadas en Proyecto 3 (solo se usan al regenerar data/geo).
_P3_RAW = ROOT.parent / "Proyecto 3" / "p3-cpd" / "data" / "raw"
LAU_ZIP = Path(os.environ.get("RUTIA_LAU_ZIP", _P3_RAW / "municipios" / "gisco_lau_2024_4326.shp.zip"))
PADRON_CSV = Path(os.environ.get("RUTIA_PADRON_CSV", _P3_RAW / "demografia" / "ine_padron_municipios_29005.csv"))

OSRM_URL = os.environ.get("RUTIA_OSRM_URL", "https://routing.openstreetmap.de/routed-car")
OSRM_ENABLED = os.environ.get("RUTIA_OSRM", "1") != "0"
USER_AGENT = "rutia-academic-prototype/1.0"

# Almacén de Mataró: el enunciado lo sitúa en Mataró, pero la BBDD no trae su posición.
DEPOT = {"id": "base", "nombre": "Base de Mataró", "municipio": "Mataró", "provincia": "Barcelona",
         "lat": 41.5284, "lon": 2.4376}

# Lo que el sistema ha aprendido de la experiencia (módulo `aprendizaje`, script scripts/aprender.py).
# Se versiona con el código: al reentrenar se reescribe y el siguiente arranque ya planifica con ello.
APRENDIZAJE = DATA / "aprendizaje.json"


def _aprendido() -> dict:
    try:
        return json.loads(APRENDIZAJE.read_text(encoding="utf-8"))["elegido"]
    except (OSError, ValueError, KeyError):
        return {"lambda": 1.0, "mu": 0.0}   # Clarke-Wright clásico


APRENDIDO = _aprendido()

# Inversión en flota propia (precios orientativos de 2026, sin IVA): tractora de unos 100.000 €
# y semirremolque frigorífico de unos 70.000 €. Solo se usa para valorar la flota mínima.
INVERSION_CAMION_EUR = 170_000
CONDUCTORES_POR_CAMION = 1.4   # como el plan base: 14 conductores para 10 camiones


@dataclass(frozen=True)
class PlanParams:
    """Parámetros del planificador. Todos tienen un valor por defecto documentado."""

    flota: int = 10                    # camiones frigoríficos disponibles
    conductores: int = 14              # plantilla: los camiones siguen saliendo mientras unos descansan
    palets_por_camion: int = 33        # semirremolque frigorífico estándar
    unidades_por_palet: int = 600      # cajas de producto por europalet
    frescura_minima: float = 2 / 3     # regla del tercio: llega con 2/3 de vida útil
    hora_salida: int = 6               # salida de la base (hora local)
    # Gasóleo de tracción según la carga: se interpola entre vacío y lleno con los palets a bordo,
    # que bajan en cada entrega. El equipo de frío gasta aparte mientras queda mercancía.
    consumo_vacio_l_100km: float = 24.0  # tractora y semirremolque frigorífico sin carga
    consumo_lleno_l_100km: float = 34.0  # con los 33 palets (unas 40 t)
    frio_l_h: float = 2.5                # equipo de frío, de la carga a la última descarga
    precio_gasoleo: float = 1.45       # €/L
    coste_conductor_h: float = 24.0    # €/h de servicio
    coste_fijo_salida: float = 140.0   # amortización, seguro y frío por salida
    dieta_noche: float = 55.0          # dieta y aparcamiento vigilado por noche fuera
    co2_kg_l: float = 2.68
    deposito_l: float = 500.0
    descarga_fija_min: int = 15
    descarga_min_palet: int = 2
    # Supuestos literales del enunciado («coste por km constante», «velocidad media constante»).
    # Con None se usa el modelo detallado (gasóleo según carga, horas, dietas y tiempos por carretera).
    coste_km: float | None = None        # €/km; sustituye a todo el desglose de costes
    velocidad_kmh: float | None = None   # km/h; los tiempos pasan a ser distancia / velocidad
    # Forma de los ahorros de Clarke-Wright (Paessens, 1988): s = d(i,0) + d(0,j) − λ·d(i,j) + μ·|d(i,0) − d(0,j)|.
    # λ = 1, μ = 0 es el algoritmo clásico; los valores por defecto son los aprendidos.
    ahorro_lambda: float = float(APRENDIDO.get("lambda", 1.0))
    ahorro_mu: float = float(APRENDIDO.get("mu", 0.0))

    @property
    def capacidad(self) -> int:
        return self.palets_por_camion * self.unidades_por_palet

    def to_dict(self) -> dict:
        data = asdict(self)
        data["capacidad_unidades"] = self.capacidad
        return data

    def with_updates(self, **changes) -> "PlanParams":
        return replace(self, **{k: v for k, v in changes.items() if v is not None})


# Reglamento (CE) 561/2006 sobre tiempos de conducción y descanso.
CONDUCCION_CONTINUA_S = 4.5 * 3600         # art. 7: después, pausa de 45 min
PAUSA_S = 45 * 60
CONDUCCION_DIARIA_S = 9 * 3600             # art. 6.1
CONDUCCION_DIARIA_AMPLIADA_S = 10 * 3600   # art. 6.1: hasta dos veces por semana
AMPLIACIONES_SEMANA = 2
JORNADA_MAX_S = 13 * 3600                  # art. 8: 24 h menos el descanso diario de 11 h
DESCANSO_DIARIO_S = 11 * 3600
CONDUCCION_SEMANAL_S = 56 * 3600           # art. 6.2
CONDUCCION_BISEMANAL_S = 90 * 3600         # art. 6.3
DESCANSO_SEMANAL_S = 45 * 3600             # art. 8.6, siempre fuera de la cabina (Reglamento 2020/1054)
DIAS_ENTRE_DESCANSOS_SEMANALES = 6         # art. 8.6: como mucho seis periodos de 24 h

# Directiva 2002/15/CE (Real Decreto 1561/1995 en España): tiempo de trabajo del conductor.
TRABAJO_SIN_PAUSA_S = 6 * 3600             # art. 5: no más de 6 h seguidas sin pausa
TRABAJO_SEMANAL_S = 60 * 3600              # art. 4: máximo semanal

# Operación del camión.
REPOSTAJE_S = 20 * 60                      # parada propia cuando no coincide con una pausa
RESERVA_COMBUSTIBLE = 0.15                 # nunca por debajo del 15 % del depósito
LIMPIEZA_CARGA_S = 3600                    # en la base, entre una ruta y la siguiente

# Sin OSRM: distancia por carretera ≈ línea recta × factor de rodeo, a velocidad media de camión.
FACTOR_RODEO = 1.3
VELOCIDAD_KMH = 72.0
# OSRM da tiempos de turismo. Un camión de más de 3,5 t va limitado a 90 km/h en autovía
# y 80 km/h en carretera: en cada tramo la media nunca pasa de 80 km/h.
VELOCIDAD_MAX_CAMION_KMH = 80.0
