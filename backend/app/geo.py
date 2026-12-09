"""Geografía: municipios oficiales y validación de coordenadas de destinos.

Fuentes:
- Eurostat GISCO, límites municipales LAU 2024 a escala 1:1M (© EuroGeographics).
- INE, cifras oficiales del padrón municipal (tabla 29005).
"""

from __future__ import annotations

import json
import math
from functools import cache, cached_property
from pathlib import Path

import numpy as np
import pandas as pd
import shapely
from shapely import STRtree

from . import config

LAT0 = 40.0
KX = 111.320 * math.cos(math.radians(LAT0))  # km por grado de longitud en la península
KY = 110.574                                 # km por grado de latitud
TOLERANCIA_COSTA_KM = 0.5
POBLACION_MINIMA = 1000


def haversine_km(lat1, lon1, lat2, lon2):
    """Distancia ortodrómica en km. Acepta escalares o arrays de numpy."""
    lat1, lon1, lat2, lon2 = map(np.radians, (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371.0088 * np.arcsin(np.sqrt(a))


def bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Rumbo inicial en grados (0 = norte, sentido horario)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def _to_km(geom):
    return shapely.transform(geom, lambda xy: np.column_stack((xy[:, 0] * KX, xy[:, 1] * KY)))


def build_municipios(lau_zip: Path, padron_csv: Path) -> pd.DataFrame:
    """Extrae los municipios españoles del LAU de GISCO y les añade la población del padrón."""
    import shapefile  # pyshp

    reader = shapefile.Reader(str(lau_zip), encoding="utf-8")
    fields = [f[0] for f in reader.fields[1:]]
    rows = []
    for shape_record in reader.iterShapeRecords():
        record = dict(zip(fields, shape_record.record))
        if record.get("CNTR_CODE") != "ES":
            continue
        geom = shapely.geometry.shape(shape_record.shape.__geo_interface__)
        geom = shapely.make_valid(geom).simplify(0.0003, preserve_topology=True)
        code = str(record["GISCO_ID"]).removeprefix("ES_").zfill(5)
        point = geom.centroid if geom.contains(geom.centroid) else geom.representative_point()
        rows.append({
            "cod_ine": code, "cod_provincia": code[:2], "nombre": record["LAU_NAME"],
            "lat": round(point.y, 6), "lon": round(point.x, 6), "wkb": shapely.to_wkb(geom),
        })
    municipios = pd.DataFrame(rows)

    padron = pd.read_csv(padron_csv, sep=";", encoding="utf-8-sig", dtype=str)
    padron = padron[(padron["Sexo"] == "Total") & padron["Municipios"].str.match(r"^\d{5} ")]
    padron["cod_ine"] = padron["Municipios"].str[:5]
    padron["Total"] = pd.to_numeric(padron["Total"].str.replace(".", "", regex=False), errors="coerce")
    latest = padron.sort_values("Periodo").groupby("cod_ine").tail(1)[["cod_ine", "Total"]]
    municipios = municipios.merge(latest.rename(columns={"Total": "poblacion"}), on="cod_ine", how="left")
    municipios["poblacion"] = municipios["poblacion"].fillna(0).astype("int64")
    return municipios.sort_values("cod_ine").reset_index(drop=True)


class Municipios:
    """Índice espacial de municipios para localizar puntos y proponer correcciones."""

    def __init__(self, frame: pd.DataFrame):
        self.frame = frame.reset_index(drop=True)
        self.geoms = shapely.from_wkb(self.frame["wkb"].to_numpy())
        self.geoms_km = np.array([_to_km(g) for g in self.geoms])
        self.tree = STRtree(self.geoms)
        self.tree_km = STRtree(self.geoms_km)

    @classmethod
    def load(cls, path: Path | None = None) -> "Municipios":
        return cls(pd.read_parquet(path or config.GEO / "municipios_es.parquet"))

    def locate(self, lat: float, lon: float) -> int | None:
        hits = self.tree.query(shapely.Point(lon, lat), predicate="within")
        return int(hits[0]) if len(hits) else None

    def nearest(self, lat: float, lon: float, cod_provincia: str | None = None,
                poblacion_minima: int = 0) -> tuple[int, float]:
        """Municipio más cercano (distancia al polígono, en km) que cumple los filtros."""
        mask = np.ones(len(self.frame), dtype=bool)
        if cod_provincia:
            mask &= (self.frame["cod_provincia"] == cod_provincia).to_numpy()
        if poblacion_minima:
            mask &= (self.frame["poblacion"] >= poblacion_minima).to_numpy()
        candidates = np.flatnonzero(mask)
        point = shapely.Point(lon * KX, lat * KY)
        distances = shapely.distance(self.geoms_km[candidates], point)
        best = int(np.argmin(distances))
        return int(candidates[best]), float(distances[best])

    @cached_property
    def provincias_km(self) -> dict[str, object]:
        return {code: shapely.union_all(self.geoms_km[idx.to_numpy()])
                for code, idx in self.frame.groupby("cod_provincia").groups.items()}


def validar_destinos(destinos: pd.DataFrame, provincias: pd.DataFrame, municipios: Municipios) -> pd.DataFrame:
    """Comprueba que cada destino cae en tierra, en España y en su provincia.

    Los destinos válidos conservan sus coordenadas. Los erróneos se recolocan en el
    municipio de su provincia con al menos 1.000 habitantes más cercano al punto original.
    """
    cod_by_id = dict(zip(provincias["id_provincia"].astype(int), provincias["cod_ine_provincia"]))
    nombre_prov = dict(zip(provincias["cod_ine_provincia"], provincias["nombre"]))
    m = municipios.frame
    out = []
    for row in destinos.itertuples(index=False):
        lat, lon = float(row.latitud), float(row.longitud)
        esperado = cod_by_id[int(row.id_provincia)]
        idx = municipios.locate(lat, lon)
        estado, motivo = "valida", ""
        if idx is None:
            # Fuera de los polígonos: o muy pegado a la costa generalizada, o en el mar, o fuera de España.
            near_idx, dist_km = municipios.nearest(lat, lon)
            if dist_km <= TOLERANCIA_COSTA_KM and m.at[near_idx, "cod_provincia"] == esperado:
                idx = near_idx
            else:
                fuera_es = not _cerca_de_espana(lat, lon)
                estado = "fuera_de_espana" if fuera_es else "en_el_mar"
                motivo = ("Fuera de España" if fuera_es
                          else f"En el mar, a {dist_km:.1f} km de la costa de {m.at[near_idx, 'nombre']}".replace(".", ",", 1))
        elif m.at[idx, "cod_provincia"] != esperado:
            estado = "fuera_de_provincia"
            detectada = nombre_prov.get(m.at[idx, "cod_provincia"], m.at[idx, "cod_provincia"])
            motivo = f"Cae en {m.at[idx, 'nombre']} ({detectada}), no en {nombre_prov[esperado]}"

        record = {
            "id_destino": int(row.id_destino), "lat_original": lat, "lon_original": lon,
            "estado_coordenadas": estado, "motivo": motivo,
            "municipio_detectado": m.at[idx, "nombre"] if idx is not None else None,
        }
        if estado == "valida":
            record.update(latitud=lat, longitud=lon, municipio=m.at[idx, "nombre"],
                          cod_ine_municipio=m.at[idx, "cod_ine"], correccion_km=0.0)
        else:
            new_idx, _ = municipios.nearest(lat, lon, esperado, POBLACION_MINIMA)
            new_lat, new_lon = float(m.at[new_idx, "lat"]), float(m.at[new_idx, "lon"])
            record.update(latitud=new_lat, longitud=new_lon, municipio=m.at[new_idx, "nombre"],
                          cod_ine_municipio=m.at[new_idx, "cod_ine"],
                          correccion_km=round(float(haversine_km(lat, lon, new_lat, new_lon)), 2))
        out.append(record)
    return pd.DataFrame(out)


@cache
def _tierra():
    """Tierra firme de Natural Earth (la misma base local que usa el mapa de respaldo)."""
    data = json.loads((config.ROOT / "src" / "data" / "land.json").read_text(encoding="utf-8"))
    return shapely.union_all([shapely.geometry.shape(f["geometry"]) for f in data["features"]])


def _cerca_de_espana(lat: float, lon: float) -> bool:
    """Falso si el punto está en tierra de otro país (Portugal, Francia, Andorra)."""
    return not _tierra().contains(shapely.Point(lon, lat))
