"""Regenera los datos derivados del backend.

1. data/geo/municipios_es.parquet  · municipios oficiales (GISCO LAU 2024 + padrón INE)
2. bbdd/gold/destinos.parquet      · destinos con coordenadas validadas y corregidas
3. data/cache/osrm                 · matriz de carreteras y trazados de las rutas del plan

Uso: uv run python scripts/build_data.py [--geo] [--sin-rutas]
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import config, geo  # noqa: E402


def build_municipios(force: bool) -> geo.Municipios:
    target = config.GEO / "municipios_es.parquet"
    if force or not target.exists():
        print("· Municipios: leyendo GISCO LAU 2024 y padrón INE…")
        frame = geo.build_municipios(config.LAU_ZIP, config.PADRON_CSV)
        target.parent.mkdir(parents=True, exist_ok=True)
        frame.to_parquet(target, index=False)
    return geo.Municipios.load(target)


def build_gold(municipios: geo.Municipios) -> pd.DataFrame:
    destinos = pd.read_parquet(config.SILVER / "destinos.parquet")
    provincias = pd.read_parquet(config.SILVER / "provincias.parquet")
    pedidos = pd.read_parquet(config.SILVER / "pedidos.parquet")
    validacion = geo.validar_destinos(destinos, provincias, municipios)
    gold = destinos.drop(columns=["latitud", "longitud"]).merge(validacion, on="id_destino")
    config.GOLD.mkdir(parents=True, exist_ok=True)
    gold.to_parquet(config.GOLD / "destinos.parquet", index=False)

    corregidos = gold[gold["estado_coordenadas"] != "valida"].merge(
        provincias[["id_provincia", "nombre"]].rename(columns={"nombre": "provincia"}), on="id_provincia")
    corregidos["con_pedido"] = corregidos["id_destino"].isin(pedidos["id_destino"])
    cols = ["id_destino", "direccion", "ciudad", "provincia", "estado_coordenadas", "motivo",
            "lat_original", "lon_original", "latitud", "longitud", "municipio", "correccion_km", "con_pedido"]
    corregidos[cols].to_csv(config.GOLD / "coordenadas_corregidas.csv", index=False, encoding="utf-8")

    filas = "\n".join(
        f"| {r.id_destino} | {r.provincia} | {r.motivo} | {r.municipio} | {r.correccion_km:.1f} | "
        f"{'sí' if r.con_pedido else 'no'} |" for r in corregidos.itertuples())
    validos = int((gold["estado_coordenadas"] == "valida").sum())
    (config.GOLD / "LEEME.md").write_text(f"""# Capa gold: destinos con coordenadas validadas

Generada con `backend/scripts/build_data.py` a partir de `silver/destinos.parquet`.

## Qué se comprueba

Cada destino se cruza con los límites municipales oficiales de Eurostat GISCO (LAU 2024, escala 1:1M,
© EuroGeographics). Un punto es válido si cae en un municipio de su provincia. Se admite un margen de
{geo.TOLERANCIA_COSTA_KM} km junto a la costa, porque la línea de costa está generalizada.

## Qué se corrige

Los puntos en el mar, fuera de España o en otra provincia se recolocan en el municipio de su provincia
con al menos {geo.POBLACION_MINIMA} habitantes (padrón INE) más cercano al punto original. Se usa el
centroide del término municipal. Las coordenadas originales se conservan en `lat_original` y `lon_original`.

## Resultado

- Destinos revisados: {len(gold)}
- Válidos: {validos}
- Corregidos: {len(corregidos)} ({int(corregidos['con_pedido'].sum())} con pedidos)

| Destino | Provincia | Problema | Nueva ubicación | Desplazamiento (km) | Con pedido |
|---|---|---|---|---|---|
{filas}

Todos los destinos llevan además `municipio` y `cod_ine_municipio`: el municipio real donde cae el punto.
Las direcciones y ciudades de la BBDD ("Calle 1", "Ciudad 1") son inventadas y no se tocan.
""", encoding="utf-8")
    return gold


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--geo", action="store_true", help="regenera los municipios desde las fuentes oficiales")
    parser.add_argument("--sin-rutas", action="store_true", help="no descarga los trazados de las rutas")
    args = parser.parse_args()

    start = time.time()
    municipios = build_municipios(args.geo)
    gold = build_gold(municipios)
    print(f"· Destinos gold: {len(gold)} revisados, {int((gold['estado_coordenadas'] != 'valida').sum())} corregidos")

    from app.service import Motor  # importa data.load() ya con la capa gold escrita

    motor = Motor()
    print(f"· Matriz de carreteras: {motor.matriz.fuente} ({len(motor.puntos)} puntos)")
    plan = motor.plan()
    resumen = plan["resumen"]
    print(f"· Plan: {resumen['rutas']} rutas, {resumen['km']:.0f} km, {resumen['coste']:.0f} €, "
          f"ahorro {plan['comparacion']['ahorroPct']} % frente a un viaje por pedido")
    if not args.sin_rutas:
        for ruta in plan["rutas"]:
            detail = motor.ruta(plan, ruta["id"])
            print(f"  {ruta['id']} {detail['geometriaFuente']:9} {ruta['km']:>7.0f} km  {ruta['nombre']}")
    print(f"Listo en {time.time() - start:.0f} s")


if __name__ == "__main__":
    main()
