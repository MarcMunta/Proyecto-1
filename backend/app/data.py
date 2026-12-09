"""Acceso a BDIADelivery (capa silver + destinos gold) con DuckDB."""

from __future__ import annotations

from dataclasses import dataclass
from functools import cache

import duckdb
import pandas as pd

from . import config


@dataclass(frozen=True)
class Dataset:
    provincias: pd.DataFrame
    clientes: pd.DataFrame
    destinos: pd.DataFrame
    productos: pd.DataFrame
    lineas: pd.DataFrame
    pedidos: pd.DataFrame  # un registro por pedido, ya enriquecido


def _sql(con: duckdb.DuckDBPyConnection, query: str) -> pd.DataFrame:
    return con.execute(query).df()


def connect() -> duckdb.DuckDBPyConnection:
    """Vistas SQL sobre los Parquet. Los destinos usan las coordenadas corregidas (gold)."""
    gold = config.GOLD / "destinos.parquet"
    if not gold.exists():
        raise FileNotFoundError(f"Falta {gold}. Ejecuta: uv run python scripts/build_data.py")
    con = duckdb.connect()
    for name in ("provincias", "clientes", "productos", "pedidos", "lineas_pedido"):
        con.execute(f"CREATE VIEW {name} AS SELECT * FROM read_parquet('{(config.SILVER / f'{name}.parquet').as_posix()}')")
    con.execute(f"CREATE VIEW destinos AS SELECT * FROM read_parquet('{gold.as_posix()}')")
    return con


@cache
def load() -> Dataset:
    con = connect()
    pedidos = _sql(con, """
        WITH lineas AS (
            SELECT l.id_pedido,
                   COUNT(*)                                   AS lineas,
                   SUM(l.cantidad)                            AS unidades,
                   SUM(l.cantidad * p.precio_venta)           AS importe,
                   MAX(p.tiempo_fabricacion_medio_dias)       AS fabricacion_max_dias,
                   MIN(p.caducidad_dias)                      AS caducidad_min_dias,
                   COUNT(DISTINCT p.categoria)                AS categorias
            FROM lineas_pedido l JOIN productos p USING (id_producto)
            GROUP BY l.id_pedido
        )
        SELECT pe.id_pedido, pe.fecha_pedido, pe.id_cliente, c.nombre AS cliente,
               pe.id_destino, d.direccion, d.ciudad, d.municipio, d.cod_ine_municipio,
               pr.nombre AS provincia, pr.cod_ine_provincia, d.latitud, d.longitud,
               d.estado_coordenadas, d.correccion_km,
               l.lineas, l.unidades, l.importe, l.fabricacion_max_dias, l.caducidad_min_dias, l.categorias
        FROM pedidos pe
        JOIN clientes c USING (id_cliente)
        JOIN destinos d USING (id_destino)
        JOIN provincias pr ON pr.id_provincia = d.id_provincia
        JOIN lineas l USING (id_pedido)
        ORDER BY pe.id_pedido
    """)
    return Dataset(
        provincias=_sql(con, "SELECT * FROM provincias ORDER BY id_provincia"),
        clientes=_sql(con, "SELECT * FROM clientes ORDER BY id_cliente"),
        destinos=_sql(con, """SELECT d.*, p.nombre AS provincia FROM destinos d
                              JOIN provincias p USING (id_provincia) ORDER BY id_destino"""),
        productos=_sql(con, "SELECT * FROM productos ORDER BY id_producto"),
        lineas=_sql(con, """SELECT l.*, p.nombre AS producto, p.categoria, p.precio_venta,
                                   p.tiempo_fabricacion_medio_dias AS fabricacion_dias, p.caducidad_dias
                            FROM lineas_pedido l JOIN productos p USING (id_producto)
                            ORDER BY id_pedido, numero_linea"""),
        pedidos=pedidos,
    )


def pedido_codigo(id_pedido: int) -> str:
    return f"P-{int(id_pedido):04d}"
