"""Servicio: une datos, matriz de carreteras y planificador, y da forma a las respuestas de la API."""

from __future__ import annotations

import json
import logging
import math
import os
import threading
from dataclasses import asdict
from datetime import datetime, timedelta
from functools import cached_property

import numpy as np
import pandas as pd
import shapely

from . import aprendizaje, comparar, config, cuadrante, data, escenarios, evaluacion, flota, incertidumbre, osrm, planner
from .config import PlanParams
from .geo import Municipios, bearing, haversine_km

ESTADO_RUTA = ("Programada", "En ruta", "Completada")
log = logging.getLogger("rutia")

# RUTIA_EVAL=rapida usa un experimento pequeño (pruebas automáticas); por defecto, el completo.
DISENO = (evaluacion.Diseno(instancias=4, pedidos=12, remuestreos=500, lns_por_pedido=5, estres_iteraciones=40)
          if os.environ.get("RUTIA_EVAL") == "rapida" else evaluacion.Diseno())


def iso(moment: datetime) -> str:
    return moment.replace(microsecond=0).isoformat()


def _round(value: float, digits: int = 1) -> float:
    return round(float(value), digits)


class Motor:
    """Estado del backend: dataset, matriz de distancias y planes calculados (con caché)."""

    def __init__(self):
        self.ds = data.load()
        self.dest_ids = sorted(int(x) for x in self.ds.pedidos["id_destino"].unique())
        self.nodo = {d: i + 1 for i, d in enumerate(self.dest_ids)}
        destinos = self.ds.destinos.set_index("id_destino")
        self.puntos = [(config.DEPOT["lat"], config.DEPOT["lon"])] + [
            (float(destinos.at[d, "latitud"]), float(destinos.at[d, "longitud"])) for d in self.dest_ids]
        tabla = osrm.table(self.puntos)
        camion = np.maximum(tabla["duration"], tabla["distance"] / (config.VELOCIDAD_MAX_CAMION_KMH / 3.6))
        self.matriz = planner.Matriz(tabla["distance"], camion, tabla["fuente"])
        self.snap_m = tabla["snap_m"]
        self.pedidos = self.ds.pedidos.set_index("id_pedido", drop=False)
        self._planes: dict[PlanParams, dict] = {}
        self._lock = threading.Lock()
        self._eval: dict | None = None
        self._eval_lock = threading.Lock()
        self._eval_hilo: threading.Thread | None = None
        self.eval_progreso = ""
        self.eval_error: str | None = None
        self._flota: dict[PlanParams, list[dict]] = {}
        self._riesgo: dict[PlanParams, dict] = {}
        self._redes: dict[int, list[dict]] = {}
        self._comparaciones: dict[int, dict] = {}
        self._escenarios: dict[tuple, dict] = {}
        self._escenario_lock = threading.Lock()

    @cached_property
    def municipios(self) -> Municipios:
        return Municipios.load()

    def matriz_para(self, p: PlanParams) -> planner.Matriz:
        """Matriz de carreteras; con velocidad constante (supuesto del enunciado), tiempo = distancia / v."""
        if not p.velocidad_kmh:
            return self.matriz
        return planner.Matriz(self.matriz.dist, self.matriz.dist / (p.velocidad_kmh / 3.6), "velocidad constante")

    # ------------------------------------------------------------------ plan
    def plan(self, params: PlanParams | None = None) -> dict:
        params = params or PlanParams()
        with self._lock:
            if params not in self._planes:
                self._planes[params] = self._construir(params)
            return self._planes[params]

    def _construir(self, p: PlanParams) -> dict:
        envios = planner.preparar_envios(self.ds.pedidos, self.nodo, p)
        resultado = planner.optimizar(envios, self.matriz_para(p), p)
        agenda = cuadrante.asignar(resultado.recorridos, p)
        asignacion = agenda.asignacion
        referencia = asignacion[0][3].replace(hour=12)
        rutas, por_pedido, ids = [], {}, {}
        for k, (rec, camion, conductor, salida) in enumerate(asignacion):
            ids[next(i for i, r in enumerate(resultado.recorridos) if r is rec)] = f"R-{k + 1:02d}"
            ruta = self._ruta_resumen(f"R-{k + 1:02d}", rec, camion, conductor, salida, referencia, p)
            if not rec.factible:
                ruta["alerta"] = (f"Llega con un {rec.frescura_min * 100:.0f} % de vida útil, por debajo del "
                                  f"{p.frescura_minima * 100:.0f} % exigido, incluso en viaje directo.")
            rutas.append({**ruta, "_rec": rec, "_salida": salida})
            for entrega in ruta["entregas"]:
                por_pedido.setdefault(entrega["idPedido"], []).append({**entrega, "ruta": ruta["id"],
                                                                     "camion": camion, "salida": ruta["salida"]})
        base = self._totales(resultado.individuales)
        total = self._totales(resultado.recorridos)
        llegadas = [r["_salida"] + timedelta(seconds=r["_rec"].duracion_s) for r in rutas]
        recs = [r["_rec"] for r in rutas]
        agenda_ui = cuadrante.resumen(agenda, ids, max(llegadas))
        nombres = {r["id"]: r["nombre"] for r in rutas}
        for conductor in agenda_ui["conductores"]:
            for turno in conductor["rutas"]:
                turno["nombre"] = nombres[turno["ruta"]]
        return {
            "parametros": p.to_dict(),
            "referencia": iso(referencia),
            "matriz": self.matriz_para(p).fuente,
            "resumen": {
                **total,
                "envios": sum(len(r["entregas"]) for r in rutas),
                "flota": p.flota,
                "ocupacionMedia": _round(np.mean([r["ocupacion"] for r in rutas]), 3),
                "frescuraMin": _round(min(r["frescuraMin"] for r in rutas), 3),
                "frescuraMedia": _round(np.mean([e["frescura"] for r in rutas for e in r["entregas"]]), 3),
                "entregasSinFrescura": sum(e["frescura"] < p.frescura_minima - 1e-9
                                           for r in rutas for e in r["entregas"]),
                "primeraSalida": iso(min(r["_salida"] for r in rutas)),
                "ultimaLlegada": iso(max(llegadas)),
                "rutasPorEstado": {e: sum(r["estado"] == e for r in rutas) for e in ESTADO_RUTA},
                "conductores": sum(bool(c.turnos) for c in agenda.conductores),
                "plantilla": p.conductores,
                "repostajes": sum(r.repostajes for r in recs),
                "jornadasAmpliadas": sum(r.ampliaciones for r in recs),
                "kmVacio": _round(sum(r.km_vacio for r in recs)),
                # Why routes do not merge further: whole pallets per shipment against truck capacity.
                "palets": sum(r["palets"] for r in rutas),
                "viajesMinimos": math.ceil(sum(r["palets"] for r in rutas) / p.palets_por_camion),
                "paletsEnvio": [min(e["palets"] for r in rutas for e in r["entregas"]),
                                max(e["palets"] for r in rutas for e in r["entregas"])],
                "pausas": sum(e.tipo == "pausa" for r in recs for e in r.eventos),
            },
            "cumplimiento": cuadrante.verificar(agenda, p),
            "cuadrante": agenda_ui,
            "comparacion": {
                "sinOptimizar": base,
                "ahorroKm": _round(base["km"] - total["km"]),
                "ahorroCoste": _round(base["coste"] - total["coste"], 2),
                "ahorroCo2Kg": _round(base["co2Kg"] - total["co2Kg"]),
                "ahorroPct": _round(100 * (1 - total["coste"] / base["coste"]), 1),
            },
            "convergencia": resultado.convergencia,
            "rutas": rutas,
            "porPedido": por_pedido,
        }

    @staticmethod
    def _totales(recorridos: list[planner.Recorrido]) -> dict:
        return {
            "rutas": len(recorridos),
            "km": _round(sum(r.km for r in recorridos)),
            "horasConduccion": _round(sum(r.conduccion_s for r in recorridos) / 3600),
            "litros": _round(sum(r.litros for r in recorridos)),
            "litrosFrio": _round(sum(r.litros_frio for r in recorridos)),
            "co2Kg": _round(sum(r.co2_kg for r in recorridos)),
            "coste": _round(sum(r.coste for r in recorridos), 2),
            "noches": int(sum(r.noches for r in recorridos)),
        }

    def _ruta_resumen(self, rid: str, rec: planner.Recorrido, camion: str, conductor: str,
                      salida: datetime, referencia: datetime, p: PlanParams) -> dict:
        llegada = salida + timedelta(seconds=rec.duracion_s)
        estado = "Completada" if llegada <= referencia else "En ruta" if salida <= referencia else "Programada"
        entregas = []
        # La entrega más lejana por carretera parte la ruta en ida y vuelta.
        lejos = max(range(len(rec.envios)), key=lambda i: self.matriz.dist[0, rec.envios[i].nodo]) if rec.envios else 0
        for n, ev in enumerate([e for e in rec.eventos if e.tipo == "entrega"], start=1):
            pedido = self.pedidos.loc[ev.envio.id_pedido]
            momento = salida + timedelta(seconds=ev.inicio)
            entregas.append({
                "numero": n, "envio": ev.envio.id, "idPedido": int(ev.envio.id_pedido),
                "pedido": data.pedido_codigo(ev.envio.id_pedido), "cliente": pedido["cliente"],
                "municipio": pedido["municipio"], "provincia": pedido["provincia"],
                "lat": float(pedido["latitud"]), "lon": float(pedido["longitud"]),
                "llegada": iso(momento), "descargaMin": int(round((ev.fin - ev.inicio) / 60)),
                "unidades": ev.envio.unidades, "palets": ev.envio.palets,
                "frescura": _round(ev.frescura, 3),
                "vidaUtilDias": _round(ev.envio.caducidad_dias * ev.frescura, 1),
                "caducidadDias": ev.envio.caducidad_dias,
                "fabricacionInicio": iso(salida - timedelta(days=ev.envio.fabricacion_dias)),
                "sentido": "ida" if n - 1 <= lejos else "vuelta",
                "estado": "Entregado" if momento <= referencia else "En reparto" if salida <= referencia else "En fabricación",
            })
        provincias = list(dict.fromkeys(e["provincia"] for e in entregas))
        return {
            "id": rid, "camion": camion, "conductor": conductor, "estado": estado,
            "nombre": " · ".join(provincias[:3]),
            "corredor": " · ".join(["Mataró", *dict.fromkeys(e["municipio"] for e in entregas)]),
            "provincias": provincias,
            "salida": iso(salida), "llegada": iso(llegada),
            "km": _round(rec.km), "horas": _round(rec.duracion_s / 3600),
            "horasConduccion": _round(rec.conduccion_s / 3600), "noches": rec.noches,
            "litros": _round(rec.litros), "litrosFrio": _round(rec.litros_frio),
            "co2Kg": _round(rec.co2_kg), "coste": _round(rec.coste, 2),
            "unidades": rec.unidades, "palets": rec.palets,
            "ocupacion": _round(rec.unidades / p.capacidad, 3),
            "frescuraMin": _round(rec.frescura_min, 3),
            "pausas": sum(e.tipo == "pausa" for e in rec.eventos),
            "repostajes": rec.repostajes,
            "litrosRepostados": _round(rec.litros_repostados),
            "combustibleMin": _round(rec.combustible_min / p.deposito_l, 3),
            "kmVacio": _round(rec.km_vacio),
            "jornadaAmpliada": rec.ampliaciones > 0,
            "horasTrabajo": _round(sum(j.trabajo for j in rec.jornadas) / 3600),
            "entregas": entregas,
        }

    # ------------------------------------------------------------ evaluación
    def _preparar(self, p: PlanParams) -> list[planner.Envio]:
        return planner.preparar_envios(self.ds.pedidos, self.nodo, p)

    def _eval_ruta(self):
        nombre = "evaluacion.json" if DISENO == evaluacion.Diseno() else "evaluacion-rapida.json"
        return config.CACHE / nombre

    def evaluacion(self) -> dict | None:
        """Experimento de evaluación del modelo; si no está en caché, se calcula en segundo plano."""
        with self._eval_lock:
            if self._eval is not None:
                return self._eval
            p = PlanParams()
            firma = evaluacion.huella(self.matriz, p, DISENO, self._preparar(p))
            guardado = evaluacion.cargar(self._eval_ruta(), firma)
            if guardado is not None:
                self._eval = guardado
                return guardado
            if self._eval_hilo is None or (not self._eval_hilo.is_alive() and self.eval_error):
                self.eval_error = None
                self._eval_hilo = threading.Thread(target=self._calcular_evaluacion, args=(firma,),
                                                   name="evaluacion", daemon=True)
                self._eval_hilo.start()
            return None

    def _calcular_evaluacion(self, firma: str) -> None:
        def avisar(texto: str) -> None:
            self.eval_progreso = texto
        try:
            resultado = evaluacion.evaluar(self._preparar, self.matriz, PlanParams(), self.puntos, DISENO, avisar)
            evaluacion.guardar(resultado, self._eval_ruta(), firma)
            with self._eval_lock:
                self._eval = resultado
        except Exception as error:  # se informa en la API en lugar de morir en silencio
            log.exception("La evaluación del modelo ha fallado")
            self.eval_error = str(error) or type(error).__name__

    # ------------------------------------------------- flota mínima e incertidumbre
    def analisis_flota(self, objetivo_dias: float, p: PlanParams | None = None) -> dict:
        """Curva flota ↔ plazo del plan (se calcula una vez por parámetros) y recomendación."""
        p = p or PlanParams()
        recs = [r["_rec"] for r in self.plan(p)["rutas"]]
        with self._lock:
            if p not in self._flota:
                self._flota[p] = flota.curva(recs, p)
            puntos = self._flota[p]
        return flota.analizar(recs, p, objetivo_dias, puntos)

    def riesgo(self, p: PlanParams | None = None) -> dict:
        """Monte Carlo del plan con tiempos de carretera y descarga inciertos."""
        p = p or PlanParams()
        plan = self.plan(p)
        with self._lock:
            if p not in self._riesgo:
                self._riesgo[p] = incertidumbre.analizar([r["_rec"] for r in plan["rutas"]],
                                                         [r["id"] for r in plan["rutas"]], self.matriz_para(p), p)
            return self._riesgo[p]

    # ------------------------------------------------------------- escenarios
    def escenario_generado(self, pet: escenarios.Peticion, p: PlanParams, objetivo_dias: float) -> dict:
        clave = (pet, p, objetivo_dias)
        with self._escenario_lock:   # uno a la vez: un escenario grande ocupa la CPU unos segundos
            if clave not in self._escenarios:
                if len(self._escenarios) >= 16:
                    self._escenarios.pop(next(iter(self._escenarios)))
                fecha = pd.Timestamp(self.ds.pedidos["fecha_pedido"].min()).to_pydatetime()
                esc = escenarios.generar(pet, self.ds.provincias, self.municipios.frame, self.ds.destinos,
                                         self.ds.productos, fecha)
                self._escenarios[clave] = {"peticion": asdict(pet),
                                           **escenarios.planificar(esc, self.ds.productos, p, objetivo_dias)}
            return self._escenarios[clave]

    def escenario_importado(self, filas: list[dict], p: PlanParams, objetivo_dias: float) -> dict:
        esc = escenarios.importar(filas, self.ds.destinos, self.ds.productos)   # ValueError si hay errores
        with self._escenario_lock:
            return escenarios.planificar(esc, self.ds.productos, p, objetivo_dias)

    def plantilla_csv(self, pedidos: int = 3) -> str:
        """CSV de ejemplo para importar: pedidos reales de la BBDD y dos destinos por coordenadas."""
        cab = "id_pedido;fecha_pedido;id_cliente;id_destino;nombre_destino;pais;latitud;longitud;id_producto;cantidad"
        filas = [cab]
        for ped in self.ds.pedidos.head(pedidos).itertuples(index=False):
            fecha = pd.Timestamp(ped.fecha_pedido).strftime("%Y-%m-%d %H:%M:%S")
            for lin in self.ds.lineas[self.ds.lineas["id_pedido"] == ped.id_pedido].head(5).itertuples(index=False):
                filas.append(f"{ped.id_pedido};{fecha};{ped.id_cliente};{ped.id_destino};;;;;{lin.id_producto};{lin.cantidad}")
        fecha = pd.Timestamp(self.ds.pedidos["fecha_pedido"].min()).strftime("%Y-%m-%d %H:%M:%S")
        productos = self.ds.productos["id_producto"].head(6).tolist()
        for pid, nombre, pais, lat, lon, prods in ((9001, "Porto", "Portugal", 41.1579, -8.6291, productos[:3]),
                                                   (9002, "Andorra la Vella", "Andorra", 42.5063, 1.5218, productos[3:])):
            for k, prod in enumerate(prods):
                filas.append(f"{pid};{fecha};1;;{nombre};{pais};{lat};{lon};{prod};{40 + 20 * k}")
        return "\n".join(filas) + "\n"

    # ------------------------------------------------------------- aprendizaje
    def casos_aprendizaje(self, d: aprendizaje.DisenoAprendizaje
                          ) -> tuple[list[aprendizaje.Caso], list[aprendizaje.Caso], aprendizaje.Caso]:
        """Experiencia para aprender: escenarios generados y pedidos reales (entrenamiento y prueba)."""
        p = PlanParams()
        envios = self._preparar(p)
        rng = np.random.default_rng(d.semilla)
        entrenamiento, prueba = [], []
        fecha = pd.Timestamp(self.ds.pedidos["fecha_pedido"].min()).to_pydatetime()
        for k in range(d.sinteticos):
            pet = escenarios.Peticion(pedidos=d.pedidos_sinteticos, destinos_extra=40, semilla=d.semilla * 100 + k)
            esc = escenarios.generar(pet, self.ds.provincias, self.municipios.frame, self.ds.destinos,
                                     self.ds.productos, fecha)
            _, _, env, m = escenarios.preparar(esc, self.ds.productos, p)
            entrenamiento.append(aprendizaje.Caso("sintetico", env, m))
        entrenamiento += aprendizaje.subconjuntos(envios, self.matriz, d.reales_entrenamiento, d.pedidos_reales, rng)
        prueba += aprendizaje.subconjuntos(envios, self.matriz, d.reales_prueba, d.pedidos_reales, rng)
        return entrenamiento, prueba, aprendizaje.Caso("plan", envios, self.matriz)

    @staticmethod
    def informe_aprendizaje() -> dict | None:
        try:
            datos = json.loads(config.APRENDIZAJE.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        p = PlanParams()
        return {**datos, "activo": {"lambda": p.ahorro_lambda, "mu": p.ahorro_mu}}

    # ---------------------------------------------------------------- vistas
    def publico(self, plan: dict) -> dict:
        """Plan sin campos internos, para la API."""
        return {**plan, "rutas": [self._sin_privados(r) for r in plan["rutas"]], "porPedido": None}

    @staticmethod
    def _sin_privados(ruta: dict) -> dict:
        return {k: v for k, v in ruta.items() if not k.startswith("_")}

    def ruta(self, plan: dict, rid: str) -> dict | None:
        ruta = next((r for r in plan["rutas"] if r["id"] == rid), None)
        if ruta is None:
            return None
        rec: planner.Recorrido = ruta["_rec"]
        salida: datetime = ruta["_salida"]
        nodes = [0] + [e.nodo for e in rec.envios] + [0]
        route = osrm.route([self.puntos[n] for n in nodes])
        legs_paths = self._legs_paths(route, nodes)
        referencia = datetime.fromisoformat(plan["referencia"])
        paradas = self._paradas(rec, salida, legs_paths, referencia)
        siguiente = next((s["id"] for s in paradas if datetime.fromisoformat(s["llegada"]) > referencia), "start")
        return {
            **self._sin_privados(ruta),
            # Outbound trip and deliveries; the last leg is the empty run back to Mataró.
            "geometria": [pt for path in legs_paths[:-1] for pt in path],
            "geometriaVuelta": legs_paths[-1] if len(legs_paths) > 1 else [],
            "geometriaFuente": "osrm" if route else "estimada",
            "paradas": paradas,
            "siguienteParada": siguiente if ruta["estado"] == "En ruta" else "start",
            "tramos": self._tramos(route) if route else [],
        }

    def red(self, plan: dict) -> list[dict]:
        """Trazado simplificado de todas las rutas (solo caché local, sin peticiones nuevas).

        Leer y simplificar los 45 trazados cuesta casi 2 s; se guarda por plan (los planes viven en
        `self._planes` mientras dura el proceso, así que su `id` no se reutiliza).
        """
        clave = id(plan)
        if clave not in self._redes:
            self._redes[clave] = self._trazar_red(plan)
        return self._redes[clave]

    def _trazar_red(self, plan: dict) -> list[dict]:
        red = []
        for ruta in plan["rutas"]:
            nodes = [0] + [e.nodo for e in ruta["_rec"].envios] + [0]
            route = osrm.route([self.puntos[n] for n in nodes], cache_only=True)
            coords = (route["geometry"]["coordinates"] if route
                      else [[self.puntos[n][1], self.puntos[n][0]] for n in nodes])
            line = shapely.LineString(coords).simplify(0.01)
            red.append({"id": ruta["id"], "nombre": ruta["nombre"], "camion": ruta["camion"],
                        "estado": ruta["estado"], "salida": ruta["salida"],
                        "linea": [[round(x, 3), round(y, 3)] for x, y in line.coords],
                        "entregas": [[e["lon"], e["lat"]] for e in ruta["entregas"]]})
        return red

    # ------------------------------------------------------------ comparación
    def comparacion(self, rid: str, p: PlanParams | None = None) -> dict | None:
        """Una ruta frente al orden de un navegador (tipo Google Maps) y frente a no planificar."""
        p = p or PlanParams()
        plan = self.plan(p)
        ruta = next((r for r in plan["rutas"] if r["id"] == rid), None)
        if ruta is None:
            return None
        m = self.matriz_para(p)
        alternativas = comparar.alternativas(ruta["_rec"], m, p)
        opciones = {
            clave: {**comparar.totales(recs), "paradas": self._paradas_comparadas(recs),
                    "lineas": [] if clave == "rutia" else self._lineas_comparadas(clave, recs)}
            for clave, recs in alternativas.items()
        }
        return {
            "ruta": rid,
            "mismoOrden": alternativas["navegador"][0] is ruta["_rec"],
            "base": [config.DEPOT["lon"], config.DEPOT["lat"]],
            "opciones": opciones,
            "plan": self._comparacion_plan(plan, m, p),
        }

    def _comparacion_plan(self, plan: dict, m: planner.Matriz, p: PlanParams) -> dict:
        """Las tres opciones aplicadas a todas las rutas del plan (se calcula una vez por plan)."""
        clave = id(plan)
        if clave not in self._comparaciones:
            juntas: dict[str, list[planner.Recorrido]] = {"rutia": [], "navegador": [], "directo": []}
            distintas = 0
            for ruta in plan["rutas"]:
                alternativas = comparar.alternativas(ruta["_rec"], m, p)
                distintas += alternativas["navegador"][0] is not ruta["_rec"]
                for k, recs in alternativas.items():
                    juntas[k] += recs
            self._comparaciones[clave] = {**{k: comparar.totales(v) for k, v in juntas.items()},
                                          "rutas": len(plan["rutas"]), "rutasDistintas": distintas}
        return self._comparaciones[clave]

    def _paradas_comparadas(self, recs: list[planner.Recorrido]) -> list[dict]:
        paradas = []
        for rec in recs:
            for ev in (e for e in rec.eventos if e.tipo == "entrega"):
                pedido = self.pedidos.loc[ev.envio.id_pedido]
                paradas.append({"pedido": data.pedido_codigo(ev.envio.id_pedido), "municipio": pedido["municipio"],
                                "lat": float(pedido["latitud"]), "lon": float(pedido["longitud"]),
                                "frescura": _round(ev.frescura, 3)})
        return paradas

    def _lineas_comparadas(self, clave: str, recs: list[planner.Recorrido]) -> list[list[list[float]]]:
        """Trazado por carretera de una alternativa (sin red, línea recta entre paradas)."""
        if clave == "directo":  # un camión por pedido: se dibuja la ida de cada uno
            tramos = [[0, rec.envios[0].nodo] for rec in recs]
        else:
            tramos = [[0, *(e.nodo for e in rec.envios), 0] for rec in recs]
        lineas = []
        for nodes in tramos:
            route = osrm.route([self.puntos[n] for n in nodes])
            coords = (route["geometry"]["coordinates"] if route
                      else [[self.puntos[n][1], self.puntos[n][0]] for n in nodes])
            line = shapely.LineString(coords).simplify(0.002)
            lineas.append([[round(x, 5), round(y, 5)] for x, y in line.coords])
        return lineas

    def _legs_paths(self, route: dict | None, nodes: list[int]) -> list[list[list[float]]]:
        if route:
            paths = []
            for leg in route["legs"]:
                coords = [pt for step in leg["steps"] for pt in step["geometry"]["coordinates"]]
                line = shapely.LineString(coords).simplify(0.00005) if len(coords) > 2 else shapely.LineString(coords)
                paths.append([[round(x, 6), round(y, 6)] for x, y in line.coords])
            return paths
        return [[[self.puntos[a][1], self.puntos[a][0]], [self.puntos[b][1], self.puntos[b][0]]]
                for a, b in zip(nodes, nodes[1:])]

    @staticmethod
    def _punto_en(path: list[list[float]], fraccion: float) -> list[float]:
        if len(path) < 2:
            return path[0]
        seg = [float(haversine_km(a[1], a[0], b[1], b[0])) for a, b in zip(path, path[1:])]
        target, acc = sum(seg) * fraccion, 0.0
        for (a, b), length in zip(zip(path, path[1:]), seg):
            if acc + length >= target and length > 0:
                f = (target - acc) / length
                return [round(a[0] + (b[0] - a[0]) * f, 6), round(a[1] + (b[1] - a[1]) * f, 6)]
            acc += length
        return path[-1]

    def _cerca_de(self, lon: float, lat: float) -> str:
        idx, _ = self.municipios.nearest(lat, lon, poblacion_minima=1000)
        return str(self.municipios.frame.at[idx, "nombre"])

    def _paradas(self, rec: planner.Recorrido, salida: datetime, paths: list, referencia: datetime) -> list[dict]:
        paradas, n_entrega, n_pausa = [], 0, 0
        depot = [config.DEPOT["lon"], config.DEPOT["lat"]]
        for ev in rec.eventos:
            llegada, fin = salida + timedelta(seconds=ev.inicio), salida + timedelta(seconds=ev.fin)
            base = {"llegada": iso(llegada), "salida": iso(fin), "minutos": int(round((ev.fin - ev.inicio) / 60)),
                    "combustible": int(round(ev.combustible)),
                    "conduccionRestante": int(round(ev.conduccion_restante)),
                    "completada": fin <= referencia}
            if ev.tipo == "salida":
                paradas.append({**base, "id": "start", "tipo": "base", "titulo": "Base de Mataró",
                                "detalle": "Salida de la base", "at": depot})
            elif ev.tipo == "llegada":
                vacio = f"{rec.km_vacio:.0f} km de vuelta en vacío".replace(".", ",")
                casa = " · jornada de 10 h para dormir en casa" if rec.ampliaciones else ""
                paradas.append({**base, "id": "end", "tipo": "base", "titulo": "Regreso a la base",
                                "detalle": f"{vacio}{casa}", "at": depot})
            elif ev.tipo == "entrega":
                n_entrega += 1
                pedido = self.pedidos.loc[ev.envio.id_pedido]
                vida = ev.envio.caducidad_dias * ev.frescura
                paradas.append({**base, "id": f"e{n_entrega}", "tipo": "entrega", "numero": n_entrega,
                                "titulo": str(pedido["municipio"]),
                                "detalle": f"{pedido['cliente']} · llega con {vida:.1f} de {ev.envio.caducidad_dias} días de vida útil".replace(".", ","),
                                "pedido": data.pedido_codigo(ev.envio.id_pedido),
                                "idPedido": int(ev.envio.id_pedido), "frescura": _round(ev.frescura, 3),
                                "at": [round(float(pedido["longitud"]), 6), round(float(pedido["latitud"]), 6)]})
            else:
                n_pausa += 1
                at = self._punto_en(paths[ev.tramo], ev.fraccion)
                lugar = self._cerca_de(at[0], at[1])
                if ev.tipo == "repostaje":
                    titulo, detalle, tipo = "Repostaje", "Parada de 20 min: el gasóleo no llega a la próxima pausa", "repostaje"
                elif ev.tipo == "descanso":
                    # The day ends when driving or amplitude runs out, often mid-afternoon.
                    titulo = ("Descanso nocturno" if llegada.hour >= 19 else "Fin de jornada") \
                        + (" y repostaje" if ev.repostaje else "")
                    detalle, tipo = f"Descanso diario hasta las {fin:%H:%M}", "descanso"
                else:
                    titulo = "Pausa" + (" y repostaje" if ev.repostaje else "")
                    detalle, tipo = "Pausa reglamentaria de 45 min", "repostaje" if ev.repostaje else "pausa"
                paradas.append({**base, "id": f"p{n_pausa}", "tipo": tipo, "titulo": titulo,
                                "detalle": f"{detalle} · cerca de {lugar}", "at": at})
        return paradas

    @staticmethod
    def _tramos(route: dict) -> list[dict]:
        """Pasos de maniobra por tramo, en el formato que espera la navegación de la web."""
        tramos = []
        for leg in route["legs"]:
            steps = []
            for i, step in enumerate(leg["steps"]):
                man = step["maneuver"]
                coords = step["geometry"]["coordinates"]
                path = (list(shapely.LineString(coords).simplify(0.00003).coords) if len(coords) > 2 else coords)
                record = {
                    "type": man["type"], "modifier": man.get("modifier"),
                    "at": [round(c, 6) for c in man["location"]], "bearing": man.get("bearing_after", 0),
                    "distance": round(step["distance"], 1), "seconds": round(step["duration"], 1),
                    "path": [[round(x, 6), round(y, 6)] for x, y in path],
                    "name": step.get("name") or None, "ref": step.get("ref") or None,
                    "destination": step.get("destinations") or None,
                }
                if man["type"] in ("roundabout", "rotary", "roundabout turn"):
                    record["exit"] = man.get("exit")
                    if len(path) >= 2:
                        (x1, y1), (x2, y2) = path[-2], path[-1]
                        exit_heading = bearing(y1, x1, y2, x2)
                        record["roundaboutBearing"] = round((exit_heading - man.get("bearing_before", 0)) % 360)
                steps.append({k: v for k, v in record.items() if v is not None})
            tramos.append({"steps": steps})
        return tramos
