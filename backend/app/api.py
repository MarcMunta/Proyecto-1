"""API REST de Rutia. Arranque: uv run uvicorn app.api:app --port 8000"""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timedelta

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import config, data, escenarios
from .config import PlanParams
from .i18n import Idioma, frase, idioma_de, traducir
from .service import Motor, iso

motor: Motor | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global motor
    motor = Motor()
    motor.evaluacion()  # si no está en caché, empieza a calcularse ya en segundo plano
    yield


app = FastAPI(title="Rutia API", version="1.0.0", lifespan=lifespan,
              description="Datos de BDIADelivery y motor de planificación de reparto en frío.")


@app.exception_handler(StarletteHTTPException)
async def _error_http(request: Request, exc: StarletteHTTPException):
    """Los mensajes de error también salen en el idioma pedido."""
    detalle = frase(exc.detail, idioma_de(request))
    return await http_exception_handler(request, StarletteHTTPException(exc.status_code, detalle, exc.headers))


@app.middleware("http")
async def _vary_idioma(request: Request, call_next):
    """La respuesta depende de Accept-Language: que ninguna caché intermedia mezcle idiomas.

    También añade cabeceras de seguridad básicas: el navegador no adivina tipos de contenido, la
    web no se puede incrustar en otra página y no se filtra la dirección al salir a otro sitio.
    """
    response = await call_next(request)
    if request.url.path.startswith("/api"):
        response.headers.append("Vary", "Accept-Language")
        response.headers.setdefault("Cache-Control", "no-store")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


def m() -> Motor:
    if motor is None:
        raise HTTPException(503, "El motor aún se está cargando")
    return motor


def page(frame: pd.DataFrame, pagina: int, tamano: int) -> dict:
    total = len(frame)
    chunk = frame.iloc[(pagina - 1) * tamano: pagina * tamano]
    return {"total": total, "pagina": pagina, "tamano": tamano,
            "items": chunk.replace({np.nan: None}).to_dict("records")}


def norm(text: pd.Series) -> pd.Series:
    return (text.fillna("").astype(str).str.normalize("NFD")
            .str.encode("ascii", "ignore").str.decode("ascii").str.lower())


def needle(q: str | None) -> str:
    return norm(pd.Series([q or ""])).iloc[0].strip()


@app.get("/api/salud")
def salud() -> dict:
    motor_ = m()
    return {"estado": "ok", "matriz": motor_.matriz.fuente, "pedidos": len(motor_.ds.pedidos)}


# --------------------------------------------------------------------- resumen
@app.get("/api/resumen")
def resumen(idioma: Idioma) -> dict:
    motor_ = m()
    plan = motor_.plan()
    ds = motor_.ds
    referencia = datetime.fromisoformat(plan["referencia"])
    rutas = [motor_._sin_privados(r) for r in plan["rutas"]]
    entregas = [{**e, "ruta": r["id"], "camion": r["camion"]} for r in rutas for e in r["entregas"]]
    hoy = [e for e in entregas if datetime.fromisoformat(e["llegada"]).date() == referencia.date()]
    proximas = [r for r in rutas if r["estado"] == "Programada"][:5]
    destinos = ds.destinos
    return traducir({
        "referencia": plan["referencia"],
        "datos": {
            "pedidos": len(ds.pedidos), "unidades": int(ds.pedidos["unidades"].sum()),
            "lineas": len(ds.lineas), "importe": round(float(ds.pedidos["importe"].sum()), 2),
            "clientes": int(ds.pedidos["id_cliente"].nunique()), "clientesTotal": len(ds.clientes),
            "destinos": int(ds.pedidos["id_destino"].nunique()), "destinosTotal": len(destinos),
            "productos": int(ds.lineas["id_producto"].nunique()), "productosTotal": len(ds.productos),
            "provincias": int(ds.pedidos["provincia"].nunique()),
        },
        "plan": plan["resumen"],
        "comparacion": plan["comparacion"],
        "coordenadas": {
            "revisadas": len(destinos),
            "corregidas": int((destinos["estado_coordenadas"] != "valida").sum()),
            "corregidasConPedido": int(((destinos["estado_coordenadas"] != "valida")
                                        & destinos["id_destino"].isin(ds.pedidos["id_destino"])).sum()),
        },
        "entregasHoy": sorted(hoy, key=lambda e: e["llegada"]),
        "proximasSalidas": proximas,
        "rutasEnCurso": [r for r in rutas if r["estado"] == "En ruta"],
        "menorFrescura": sorted(entregas, key=lambda e: e["frescura"])[:5],
    }, idioma)


# ----------------------------------------------------------------------- rutas
@app.get("/api/rutas")
def rutas(idioma: Idioma) -> list[dict]:
    motor_ = m()
    return traducir([motor_._sin_privados(r) for r in motor_.plan()["rutas"]], idioma)


@app.get("/api/rutas/{rid}")
def ruta(rid: str, idioma: Idioma) -> dict:
    motor_ = m()
    detail = motor_.ruta(motor_.plan(), rid.upper())
    if detail is None:
        raise HTTPException(404, f"No existe la ruta {rid}")
    return traducir(detail, idioma)


@app.get("/api/rutas/{rid}/comparar")
def ruta_comparar(rid: str) -> dict:
    """La ruta frente al orden de un navegador (tipo Google Maps) y frente a un camión por pedido."""
    resultado = m().comparacion(rid.upper())
    if resultado is None:
        raise HTTPException(404, f"No existe la ruta {rid}")
    return resultado


@app.get("/api/red")
def red() -> dict:
    motor_ = m()
    return {"base": [config.DEPOT["lon"], config.DEPOT["lat"]], "rutas": motor_.red(motor_.plan())}


# --------------------------------------------------------------------- pedidos
def _pedidos_frame(motor_: Motor) -> pd.DataFrame:
    plan = motor_.plan()
    frame = motor_.ds.pedidos.copy()
    entregas = plan["porPedido"]
    last = {pid: max(v, key=lambda e: e["llegada"]) for pid, v in entregas.items()}
    frame["codigo"] = frame["id_pedido"].map(data.pedido_codigo)
    frame["ruta"] = frame["id_pedido"].map(lambda p: last[p]["ruta"])
    frame["camion"] = frame["id_pedido"].map(lambda p: last[p]["camion"])
    frame["salida"] = frame["id_pedido"].map(lambda p: last[p]["salida"])
    frame["entrega"] = frame["id_pedido"].map(lambda p: last[p]["llegada"])
    frame["frescura"] = frame["id_pedido"].map(lambda p: min(e["frescura"] for e in entregas[p]))
    frame["estado"] = frame["id_pedido"].map(lambda p: last[p]["estado"])
    frame["envios"] = frame["id_pedido"].map(lambda p: len(entregas[p]))
    frame["fecha_pedido"] = frame["fecha_pedido"].map(lambda d: iso(pd.Timestamp(d).to_pydatetime()))
    frame["importe"] = frame["importe"].round(2)
    return frame


PEDIDO_COLS = ["id_pedido", "codigo", "fecha_pedido", "id_cliente", "cliente", "id_destino", "direccion",
               "ciudad", "municipio", "provincia", "latitud", "longitud", "estado_coordenadas", "lineas",
               "unidades", "importe", "fabricacion_max_dias", "caducidad_min_dias", "ruta", "camion",
               "salida", "entrega", "frescura", "estado", "envios"]


@app.get("/api/pedidos")
def pedidos(q: str | None = None, estado: str | None = None, provincia: str | None = None,
            ruta: str | None = None, pagina: int = Query(1, ge=1), tamano: int = Query(25, ge=1, le=200),
            orden: str = Query("codigo", pattern="^-?(codigo|entrega|unidades|importe|frescura|provincia)$")) -> dict:
    frame = _pedidos_frame(m())[PEDIDO_COLS]
    if q:
        text = norm(frame["codigo"] + " " + frame["cliente"] + " " + frame["municipio"].fillna("")
                    + " " + frame["provincia"] + " " + frame["ruta"])
        frame = frame[text.str.contains(needle(q), regex=False)]
    if estado:
        frame = frame[frame["estado"] == estado]
    if provincia:
        frame = frame[frame["provincia"] == provincia]
    if ruta:
        frame = frame[frame["ruta"] == ruta.upper()]
    frame = frame.sort_values(orden.lstrip("-"), ascending=not orden.startswith("-"), kind="stable")
    result = page(frame, pagina, tamano)
    result["provincias"] = sorted(_pedidos_frame(m())["provincia"].unique().tolist())
    return result


@app.get("/api/pedidos/{pid}")
def pedido(pid: str) -> dict:
    motor_ = m()
    try:
        id_pedido = int(pid.upper().removeprefix("P-"))
    except ValueError as exc:
        raise HTTPException(404, f"No existe el pedido {pid}") from exc
    frame = _pedidos_frame(motor_)
    match = frame[frame["id_pedido"] == id_pedido]
    if match.empty:
        raise HTTPException(404, f"No existe el pedido {pid}")
    row = match[PEDIDO_COLS].iloc[0].replace({np.nan: None}).to_dict()
    salida = datetime.fromisoformat(row["salida"])
    lineas = motor_.ds.lineas[motor_.ds.lineas["id_pedido"] == id_pedido].copy()
    lineas["importe"] = (lineas["cantidad"] * lineas["precio_venta"]).round(2)
    lineas["inicio_fabricacion"] = lineas["fabricacion_dias"].map(lambda d: iso(salida - timedelta(days=int(d))))
    lineas["caduca"] = lineas["caducidad_dias"].map(lambda d: iso(salida + timedelta(days=int(d))))
    cols = ["numero_linea", "id_producto", "producto", "categoria", "cantidad", "precio_venta", "importe",
            "fabricacion_dias", "caducidad_dias", "inicio_fabricacion", "caduca", "n_lineas_origen"]
    # Lectura literal del enunciado (RF-01b): se fabrica desde el día siguiente al pedido y cada producto caduca
    # «fabricación + caducidad» días después; el pedido no está completo hasta que acaba el producto más lento.
    inicio_literal = datetime.fromisoformat(str(row["fecha_pedido"])) + timedelta(days=1)
    listo_dias = int(lineas["fabricacion_dias"].max())
    caduca_dias = int((lineas["fabricacion_dias"] + lineas["caducidad_dias"]).min())
    literal = {"listo": iso(inicio_literal + timedelta(days=listo_dias)),
               "caduca": iso(inicio_literal + timedelta(days=caduca_dias)),
               "margenDias": caduca_dias - listo_dias}
    categorias = (lineas.groupby("categoria")
                  .agg(unidades=("cantidad", "sum"), lineas=("cantidad", "size"),
                       fabricacion_dias=("fabricacion_dias", "max"), caducidad_dias=("caducidad_dias", "min"))
                  .reset_index().sort_values("unidades", ascending=False))
    return {**row, "entregas": motor_.plan()["porPedido"][id_pedido], "caducidadLiteral": literal,
            "lineasDetalle": lineas[cols].to_dict("records"), "categorias": categorias.to_dict("records")}


# ------------------------------------------------------------------- productos
def _demanda(motor_: Motor) -> pd.DataFrame:
    lineas = motor_.ds.lineas
    demanda = lineas.groupby("id_producto").agg(unidades_pedidas=("cantidad", "sum"),
                                                 pedidos=("id_pedido", "nunique")).reset_index()
    frame = motor_.ds.productos.merge(demanda, on="id_producto", how="left")
    frame[["unidades_pedidas", "pedidos"]] = frame[["unidades_pedidas", "pedidos"]].fillna(0).astype(int)
    return frame


@app.get("/api/productos")
def productos(q: str | None = None, categoria: str | None = None, con_pedidos: bool = False,
              pagina: int = Query(1, ge=1), tamano: int = Query(25, ge=1, le=200),
              orden: str = Query("-unidades_pedidas",
                                 pattern="^-?(id_producto|nombre|precio_venta|caducidad_dias|tiempo_fabricacion_medio_dias|unidades_pedidas)$")) -> dict:
    frame = _demanda(m())
    if q:
        text = norm(frame["nombre"] + " " + frame["categoria"] + " " + frame["id_producto"].astype(str))
        frame = frame[text.str.contains(needle(q), regex=False)]
    if categoria:
        frame = frame[frame["categoria"] == categoria]
    if con_pedidos:
        frame = frame[frame["pedidos"] > 0]
    frame = frame.sort_values(orden.lstrip("-"), ascending=not orden.startswith("-"), kind="stable")
    result = page(frame, pagina, tamano)
    result["categorias"] = sorted(m().ds.productos["categoria"].unique().tolist())
    return result


@app.get("/api/productos/{pid}")
def producto(pid: int) -> dict:
    motor_ = m()
    frame = _demanda(motor_)
    match = frame[frame["id_producto"] == pid]
    if match.empty:
        raise HTTPException(404, f"No existe el producto {pid}")
    row = match.iloc[0].to_dict()
    plan = motor_.plan()
    referencia = datetime.fromisoformat(plan["referencia"])
    lineas = motor_.ds.lineas[motor_.ds.lineas["id_producto"] == pid]
    lotes: dict[str, dict] = {}
    for line in lineas.itertuples(index=False):
        salida = max(e["salida"] for e in plan["porPedido"][int(line.id_pedido)])
        lote = lotes.setdefault(salida, {"salida": salida, "unidades": 0, "pedidos": []})
        lote["unidades"] += int(line.cantidad)
        lote["pedidos"].append(data.pedido_codigo(line.id_pedido))
    out = []
    for salida_iso, lote in sorted(lotes.items()):
        salida = datetime.fromisoformat(salida_iso)
        inicio = salida - timedelta(days=int(row["tiempo_fabricacion_medio_dias"]))
        estado = "Programado" if referencia < inicio else "En fabricación" if referencia < salida else "Expedido"
        out.append({**lote, "lote": f"L-{pid:05d}-{salida:%m%d}", "inicioFabricacion": iso(inicio),
                    "caduca": iso(salida + timedelta(days=int(row["caducidad_dias"]))), "estado": estado})
    return {**{k: (v.item() if hasattr(v, "item") else v) for k, v in row.items()},
            "referencia": plan["referencia"], "lotes": out}


# --------------------------------------------------------------------- calidad
@app.get("/api/calidad")
def calidad(idioma: Idioma) -> dict:
    motor_ = m()
    ds = motor_.ds
    destinos = ds.destinos.copy()
    con_pedido = set(ds.pedidos["id_destino"])
    corregidos = destinos[destinos["estado_coordenadas"] != "valida"].copy()
    corregidos["con_pedido"] = corregidos["id_destino"].isin(con_pedido)
    cols = ["id_destino", "direccion", "ciudad", "provincia", "estado_coordenadas", "motivo",
            "lat_original", "lon_original", "latitud", "longitud", "municipio_detectado", "municipio",
            "correccion_km", "con_pedido"]
    snaps = motor_.snap_m[1:]
    pedidos_destino = {int(k): [data.pedido_codigo(i) for i in sorted(v)]
                       for k, v in ds.pedidos.groupby("id_destino")["id_pedido"]}
    clientes = ds.clientes
    silver_dest = pd.read_parquet(config.SILVER / "destinos.parquet")
    return traducir({
        "coordenadas": {
            "revisadas": len(destinos),
            "porEstado": destinos["estado_coordenadas"].value_counts().to_dict(),
            "corregidas": [{**fila, "pedidos": pedidos_destino.get(int(fila["id_destino"]), [])}
                           for fila in corregidos[cols].replace({np.nan: None}).to_dict("records")],
            "accesoCarretera": {"destinos": len(snaps), "maxM": round(float(snaps.max())),
                                "p95M": round(float(np.percentile(snaps, 95))),
                                "masDe1Km": int((snaps > 1000).sum())},
            "metodo": ("Cada punto se cruza con los límites municipales oficiales (GISCO LAU 2024). "
                       "Si cae en el mar, fuera de España o en otra provincia, se recoloca en el municipio "
                       "de su provincia con al menos 1.000 habitantes más cercano al punto original."),
        },
        "datos": [
            {"clave": "cif", "tabla": "clientes", "indicador": "CIF con dígito de control incorrecto",
             "valor": int((~clientes["cif_valido"]).sum()), "total": len(clientes)},
            {"clave": "codigo_postal", "tabla": "destinos", "indicador": "Códigos postales que no corresponden a su provincia",
             "valor": int((~silver_dest["cp_valido"]).sum()), "total": len(silver_dest)},
            {"clave": "coordenadas", "tabla": "destinos", "indicador": "Coordenadas fuera de su provincia (corregidas)",
             "valor": len(corregidos), "total": len(destinos)},
            {"clave": "lineas_fusionadas", "tabla": "lineas_pedido", "indicador": "Líneas duplicadas fusionadas en la capa silver",
             "valor": int((ds.lineas["n_lineas_origen"] - 1).sum()), "total": int(ds.lineas["n_lineas_origen"].sum())},
            {"clave": "lineas_500", "tabla": "lineas_pedido", "indicador": "Líneas que superan 500 unidades tras fusionar",
             "valor": int(ds.lineas["supera_max_linea"].sum()), "total": len(ds.lineas)},
            {"clave": "fabricacion_caducidad", "tabla": "productos", "indicador": "Fabricación igual o mayor que la vida útil",
             "valor": int(ds.productos["fabricacion_ge_caducidad"].sum()), "total": len(ds.productos)},
            {"clave": "pedidos_hora", "tabla": "pedidos", "indicador": "Pedidos con la misma fecha y hora",
             "valor": int(ds.pedidos["fecha_pedido"].duplicated(keep=False).sum()), "total": len(ds.pedidos)},
        ],
    }, idioma)


# ---------------------------------------------------------------------- modelo
class Simulacion(BaseModel):
    flota: int | None = Field(None, ge=1, le=40)
    conductores: int | None = Field(None, ge=1, le=60)
    palets_por_camion: int | None = Field(None, ge=10, le=40)
    unidades_por_palet: int | None = Field(None, ge=100, le=1500)
    frescura_minima: float | None = Field(None, ge=0.0, le=0.95)
    precio_gasoleo: float | None = Field(None, ge=0.5, le=4)
    consumo_vacio_l_100km: float | None = Field(None, ge=10, le=60)
    consumo_lleno_l_100km: float | None = Field(None, ge=10, le=60)
    frio_l_h: float | None = Field(None, ge=0, le=8)
    coste_conductor_h: float | None = Field(None, ge=5, le=80)
    # Supuestos literales del enunciado: coste por km y velocidad media constantes.
    coste_km: float | None = Field(None, ge=0.2, le=5)
    velocidad_kmh: float | None = Field(None, ge=40, le=90)


def _ficha(plan: dict) -> dict:
    return {"parametros": plan["parametros"], "resumen": plan["resumen"], "comparacion": plan["comparacion"],
            "convergencia": plan["convergencia"], "matriz": plan["matriz"], "cumplimiento": plan["cumplimiento"]}


@app.get("/api/conductores")
def conductores(idioma: Idioma) -> dict:
    """Cuadrante de conductores y verificación del plan contra la normativa de conducción y descanso."""
    plan = m().plan()
    return traducir({**plan["cuadrante"], "cumplimiento": plan["cumplimiento"], "referencia": plan["referencia"]},
                    idioma)


def _n(valor: float) -> str:
    return f"{valor:g}".replace(".", ",")


@app.get("/api/modelo")
def modelo(idioma: Idioma) -> dict:
    motor_ = m()
    plan = motor_.plan()
    p = plan["parametros"]
    return traducir({
        **_ficha(plan),
        "pasos": [
            {"titulo": "Fabricación sincronizada",
             "texto": "Cada línea empieza a fabricarse para terminar justo antes de cargar el camión: "
                      "nada sale antes de estar hecho y la vida útil empieza a contar en la salida."},
            {"titulo": "Matriz real de carreteras",
             "texto": "Distancias y tiempos de camión entre la base y los 127 destinos con pedidos, "
                      "calculados con OSRM sobre OpenStreetMap."},
            {"titulo": "Ahorros de Clarke-Wright",
             "texto": "Parte de un viaje por pedido y une viajes mientras el ahorro sea positivo, "
                      "sin superar la capacidad ni la frescura mínima."},
            {"titulo": "Búsqueda local (VND)",
             "texto": "Reordena paradas y recoloca o intercambia pedidos entre rutas cercanas "
                      "mientras baje el coste total."},
            {"titulo": "Simulación de cada ruta",
             "texto": "Ida, entregas y vuelta a la base con pausas, noches, repostajes y descargas. "
                      "La jornada solo se alarga a 10 h si así el conductor duerme en casa."},
            {"titulo": "Gasóleo según la carga",
             "texto": f"El camión gasta {_n(p['consumo_vacio_l_100km'])} L/100 km vacío y "
                      f"{_n(p['consumo_lleno_l_100km'])} con {p['palets_por_camion']} palets; en cada tramo se "
                      "interpola con lo que queda a bordo. El equipo de frío suma "
                      f"{_n(p['frio_l_h'])} L/h hasta la última descarga. Descargar pronto lo pesado "
                      "abarata el resto del viaje."},
            {"titulo": "Cuadrante de conductores",
             "texto": "Cada ruta sale con el camión libre y el conductor descansado que menos ha conducido, "
                      "con descanso semanal de 45 h en casa como mucho cada seis días."},
        ],
        "restricciones": [
            "Capacidad del camión: 33 palets enteros.",
            "Pausa de 45 min tras 4 h 30 al volante o 6 h de trabajo (CE 561/2006 y Directiva 2002/15/CE).",
            "Conducción diaria de 9 h (10 h solo para volver a casa), 11 h de descanso y sin conducir de noche.",
            "56 h de conducción por semana, 90 h en dos semanas y 60 h de trabajo por semana.",
            "Descanso semanal de 45 h en casa como mucho tras seis días de trabajo.",
            "Vida útil restante en destino de al menos dos tercios para el producto más perecedero.",
            "Repostaje en una pausa cuando el gasóleo no llega a la base; nunca por debajo del 15 %.",
        ],
    }, idioma)


@app.get("/api/evaluacion", responses={202: {"description": "El experimento aún se está calculando"}})
def evaluacion(response: Response, idioma: Idioma) -> dict:
    """Comparación del modelo con métodos de referencia, pruebas de significación y robustez."""
    motor_ = m()
    datos = motor_.evaluacion()
    if datos is not None:
        return traducir(datos, idioma)
    if motor_.eval_error:
        raise HTTPException(500, f"La evaluación ha fallado: {motor_.eval_error}")
    response.status_code = 202
    return traducir({"estado": "calculando", "progreso": motor_.eval_progreso}, idioma)


@app.post("/api/plan/simular")
def simular(body: Simulacion, idioma: Idioma) -> dict:
    motor_ = m()
    base = PlanParams()
    params = base.with_updates(**body.model_dump())
    if params.consumo_vacio_l_100km > params.consumo_lleno_l_100km:
        raise HTTPException(422, "El consumo en vacío no puede ser mayor que el de plena carga.")
    try:
        plan = motor_.plan(params)
    except RuntimeError as error:  # la plantilla no alcanza para servir todos los pedidos dentro de la ley
        raise HTTPException(422, str(error)) from error
    return traducir({**_ficha(plan), "actual": _ficha(motor_.plan(base)),
                     "rutas": [{k: v for k, v in motor_._sin_privados(r).items() if k != "entregas"}
                               for r in plan["rutas"]]}, idioma)


# -------------------------------------------------- flota mínima e incertidumbre
@app.get("/api/flota")
def flota_minima(objetivo: float = Query(7.0, ge=1, le=120)) -> dict:
    """Flota mínima e inversión: plazo de entrega según el número de camiones propios."""
    return m().analisis_flota(objetivo)


@app.get("/api/incertidumbre")
def incertidumbre_plan() -> dict:
    """Riesgo del plan con tiempos de carretera y descarga inciertos (Monte Carlo)."""
    return m().riesgo()


@app.get("/api/aprendizaje")
def aprendizaje_modelo() -> dict:
    """Lo que el modelo ha aprendido de escenarios ya resueltos (λ y μ de los ahorros)."""
    datos = m().informe_aprendizaje()
    if datos is None:
        raise HTTPException(404, "Aún no hay nada aprendido: ejecuta scripts/aprender.py")
    return datos


# ------------------------------------------------------------------ escenarios
class ParametrosEscenario(BaseModel):
    flota: int = Field(10, ge=1, le=300)
    conductores: int = Field(14, ge=1, le=500)
    objetivo_dias: float = Field(7.0, ge=1, le=120)
    coste_km: float | None = Field(None, ge=0.2, le=5)
    velocidad_kmh: float | None = Field(None, ge=40, le=90)

    def plan_params(self) -> PlanParams:
        return PlanParams().with_updates(flota=self.flota, conductores=max(self.conductores, self.flota),
                                         coste_km=self.coste_km, velocidad_kmh=self.velocidad_kmh)


class GenerarEscenario(ParametrosEscenario):
    pedidos: int = Field(500, ge=10, le=escenarios.MAX_PEDIDOS)
    lineas_media: int = Field(100, ge=1, le=escenarios.MAX_LINEAS)
    max_unidades: int = Field(500, ge=1, le=500)
    extranjeros: bool = True
    destinos_extra: int = Field(100, ge=0, le=1500)
    semilla: int = Field(2026, ge=0, le=1_000_000)


class ImportarEscenario(ParametrosEscenario):
    filas: list[dict] = Field(..., min_length=1, max_length=150_000)


@app.post("/api/escenarios/generar")
def escenario_generar(body: GenerarEscenario, idioma: Idioma) -> dict:
    """Escenario de entrenamiento a la escala del enunciado (por defecto 500 pedidos × 100 líneas)."""
    pet = escenarios.Peticion(pedidos=body.pedidos, lineas_media=body.lineas_media, max_unidades=body.max_unidades,
                              extranjeros=body.extranjeros, destinos_extra=body.destinos_extra, semilla=body.semilla)
    try:
        return traducir(m().escenario_generado(pet, body.plan_params(), body.objetivo_dias), idioma)
    except RuntimeError as error:
        raise HTTPException(422, str(error)) from error


@app.post("/api/escenarios/importar")
def escenario_importar(body: ImportarEscenario, idioma: Idioma) -> dict:
    """Escenario real: líneas de pedido leídas de un CSV (ver /api/escenarios/plantilla)."""
    try:
        return traducir(m().escenario_importado(body.filas, body.plan_params(), body.objetivo_dias), idioma)
    except ValueError as error:
        errores = error.args[0] if error.args and isinstance(error.args[0], list) else [{"motivo": str(error)}]
        raise HTTPException(422, {"errores": errores}) from error
    except RuntimeError as error:
        raise HTTPException(422, str(error)) from error


@app.get("/api/escenarios/plantilla", response_class=PlainTextResponse)
def escenario_plantilla() -> PlainTextResponse:
    """CSV de ejemplo (separado por punto y coma) con pedidos reales y destinos en Portugal y Andorra."""
    return PlainTextResponse(m().plantilla_csv(), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": 'attachment; filename="rutia-escenario.csv"'})


# ------------------------------------------------------------ web compilada
if (config.ROOT / "dist" / "index.html").exists():
    app.mount("/", StaticFiles(directory=config.ROOT / "dist", html=True), name="web")
