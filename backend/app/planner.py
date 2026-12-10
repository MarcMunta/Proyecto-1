"""Motor de planificación de reparto en frío.

Problema: repartir los pedidos de BDIADelivery desde Mataró con camiones frigoríficos,
sin superar su capacidad, con conductores que trabajan dentro de la ley (CE 561/2006 y
Directiva 2002/15/CE), sin quedarse sin gasóleo y entregando cada pedido con al menos
`frescura_minima` de la vida útil de su producto más perecedero.

Método (heurística de búsqueda, sin datos de entrenamiento):
1. Fabricación sincronizada: cada línea termina de fabricarse justo antes de la salida
   del camión, así que la vida útil empieza a contar al cargar. Ningún camión sale antes
   de que su pedido más lento esté fabricado.
2. Simulación de cada ruta: pausas, descansos nocturnos, repostajes, descargas y regreso
   a la base. La jornada solo se alarga a 10 h si así el conductor duerme en casa.
3. Ahorros de Clarke-Wright: se parte de un viaje por pedido y se fusionan viajes
   mientras el ahorro en tiempo sea positivo y la ruta siga siendo factible.
4. Búsqueda local de vecindad variable (VND): orden óptimo de paradas, recolocación e
   intercambio de pedidos entre rutas, mientras baje el coste total.
5. Cuadrante (módulo `cuadrante`): cada ruta va al camión y al conductor libres antes,
   con descanso diario y semanal en casa y límites semanales de conducción y trabajo.
"""

from __future__ import annotations

import itertools
import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta

import numpy as np
import pandas as pd

from . import config
from .config import PlanParams

DIA = 86400.0
CONDUCTORES = [
    "Lucía Ferrer", "Álex Riera", "Marta Soler", "Jordi Vidal", "Nerea Campos",
    "Iván Morales", "Carla Puig", "Sergio Navas", "Elena Ruiz", "Pau Casals",
    "Laia Font", "Hugo Serrano", "Irene Vega", "Marc Roig", "Sofía Lara",
]


@dataclass(frozen=True)
class Envio:
    id: str
    id_pedido: int
    nodo: int
    unidades: int
    palets: int
    caducidad_dias: int
    fabricacion_dias: int
    listo: datetime
    fecha_pedido: datetime | None = None


@dataclass
class Matriz:
    dist: np.ndarray  # metros
    dur: np.ndarray   # segundos
    fuente: str = "estimada"


@dataclass
class Jornada:
    """Un día de trabajo del conductor dentro de la ruta (segundos desde la salida)."""
    inicio: float
    fin: float = 0.0
    conduccion: float = 0.0
    trabajo: float = 0.0     # conducción, descargas y repostajes
    ampliada: bool = False   # conducción diaria alargada a 10 h para llegar a casa


@dataclass
class Evento:
    tipo: str            # salida | entrega | pausa | descanso | repostaje | llegada
    inicio: float        # segundos desde la salida
    fin: float
    tramo: int           # índice del tramo (0 = base → primera parada)
    fraccion: float      # posición dentro del tramo (0..1)
    combustible: float   # litros al llegar al evento
    conduccion_restante: float  # segundos de conducción que quedan en la jornada
    envio: Envio | None = None
    frescura: float | None = None
    repostaje: bool = False


@dataclass
class Recorrido:
    envios: list[Envio]
    eventos: list[Evento]
    km: float
    conduccion_s: float
    servicio_s: float
    duracion_s: float
    noches: int
    litros: float
    coste: float
    co2_kg: float
    frescura_min: float
    unidades: int
    palets: int
    factible: bool
    jornadas: list[Jornada] = field(default_factory=list)
    descarga_s: float = 0.0
    repostajes: int = 0
    litros_repostados: float = 0.0
    combustible_min: float = 0.0          # litros en el peor momento
    conduccion_continua_max: float = 0.0  # tramo más largo al volante sin pausa
    trabajo_sin_pausa_max: float = 0.0
    km_vacio: float = 0.0                 # de la última entrega a la base
    litros_traccion: float = 0.0          # motor, según la carga a bordo en cada tramo
    litros_frio: float = 0.0              # equipo de frío mientras queda mercancía

    @property
    def ampliaciones(self) -> int:
        return sum(j.ampliada for j in self.jornadas)


def preparar_envios(pedidos: pd.DataFrame, nodo_por_destino: dict[int, int], params: PlanParams) -> list[Envio]:
    """Un envío por pedido, en un único camión (como pide el enunciado).

    La fabricación empieza el día siguiente al pedido y el pedido está listo cuando acaba su
    producto más lento. Solo un pedido mayor que un camión entero, que no se puede servir con un
    único vehículo, se divide en cargas completas (y la API lo avisa).
    """
    envios = []
    for row in pedidos.itertuples(index=False):
        fecha = pd.Timestamp(row.fecha_pedido)
        inicio_fab = fecha.normalize() + pd.Timedelta(days=1)
        listo = (inicio_fab + pd.Timedelta(days=int(row.fabricacion_max_dias))).to_pydatetime()
        restantes, parte = int(row.unidades), 1
        partes = math.ceil(restantes / params.capacidad)
        while restantes > 0:
            unidades = min(restantes, params.capacidad)
            code = f"P-{int(row.id_pedido):04d}" + (f"/{parte}" if partes > 1 else "")
            envios.append(Envio(code, int(row.id_pedido), nodo_por_destino[int(row.id_destino)], unidades,
                                math.ceil(unidades / params.unidades_por_palet), int(row.caducidad_min_dias),
                                int(row.fabricacion_max_dias), listo, fecha.to_pydatetime()))
            restantes -= unidades
            parte += 1
    return envios


def consumo_traccion(p: PlanParams, palets: int) -> float:
    """L/100 km del camión con `palets` a bordo: lineal entre vacío y lleno.

    El gasto por rodadura y por pendientes crece con la masa; a velocidad de camión el peso
    domina y la relación es casi lineal. Así cada entrega abarata los tramos siguientes y la
    vuelta en vacío es la parte más barata del viaje.
    """
    carga = min(1.0, max(0.0, palets / p.palets_por_camion))
    return p.consumo_vacio_l_100km + (p.consumo_lleno_l_100km - p.consumo_vacio_l_100km) * carga


def simular(envios: list[Envio], m: Matriz, p: PlanParams) -> Recorrido:
    """Recorre la ruta con pausas, descansos, repostajes, descargas y regreso a la base.

    Tiempos en segundos desde la salida. Reglas aplicadas en cada momento:
    - pausa de 45 min tras 4 h 30 de conducción o 6 h de trabajo seguidas;
    - fin de jornada a las 9 h de conducción o 13 h de amplitud, con 11 h de descanso
      y sin volver a conducir antes de la hora de salida del día siguiente;
    - la jornada solo se alarga a 10 h (una vez por ruta) si así el conductor duerme en casa;
    - se reposta en una pausa cuando el depósito no llega a la base con reserva y está
      por debajo de la mitad, y en parada propia si no llegaría a la siguiente pausa;
    - el motor gasta según los palets que quedan a bordo (`consumo_traccion`) y el equipo
      de frío, desde su propio depósito, mientras queda mercancía.
    """
    nodes = [0] + [e.nodo for e in envios] + [0]
    legs = list(zip(nodes, nodes[1:]))
    tramos_m = [float(m.dist[a, b]) for a, b in legs]
    resto_m = [sum(tramos_m[i:]) for i in range(len(tramos_m))] + [0.0]
    a_bordo = sum(e.palets for e in envios)
    l_per_m = consumo_traccion(p, a_bordo) / 100_000
    traccion = fin_carga = 0.0
    reserva = config.RESERVA_COMBUSTIBLE * p.deposito_l

    t = driving = descarga = 0.0
    since_break = work_since_break = 0.0
    fuel = fuel_min = p.deposito_l
    repostajes, repostado = 0, 0.0
    max_cont = max_work = 0.0
    jornada = Jornada(0.0)
    jornadas = [jornada]
    limite = config.CONDUCCION_DIARIA_S
    eventos = [Evento("salida", 0, 0, 0, 0.0, fuel, limite)]
    frescuras, noches, metros = [], 0, 0.0

    def repostar(tramo: int, frac: float) -> bool:
        """En una pausa: solo si el gasóleo no llega a la base con reserva y queda menos de medio depósito."""
        nonlocal fuel, repostajes, repostado
        falta_m = tramos_m[tramo] * (1 - frac) + resto_m[tramo + 1]
        if fuel < falta_m * l_per_m + reserva and fuel <= 0.5 * p.deposito_l:
            repostado += p.deposito_l - fuel
            repostajes += 1
            fuel = p.deposito_l
            return True
        return False

    def pausa(tramo: int, frac: float, forzar_repostaje: bool = False) -> None:
        nonlocal t, since_break, work_since_break, fuel, repostajes, repostado
        fuel_antes = fuel
        refuel = repostar(tramo, frac)
        if forzar_repostaje and not refuel:
            repostado += p.deposito_l - fuel
            repostajes += 1
            fuel, refuel = p.deposito_l, True
        eventos.append(Evento("pausa", t, t + config.PAUSA_S, tramo, frac, fuel_antes,
                              limite - jornada.conduccion, repostaje=refuel))
        t += config.PAUSA_S
        since_break = work_since_break = 0.0

    def descanso(tramo: int, frac: float) -> None:
        """Descanso diario de 11 h; no se vuelve a arrancar antes de la hora de salida del día siguiente."""
        nonlocal t, since_break, work_since_break, jornada, limite, noches
        fuel_antes = fuel
        refuel = repostar(tramo, frac)
        wake = max(t + config.DESCANSO_DIARIO_S, math.ceil((t + 1) / DIA) * DIA)
        jornada.fin = t
        eventos.append(Evento("descanso", t, wake, tramo, frac, fuel_antes, 0.0, repostaje=refuel))
        t = wake
        noches += 1
        jornada = Jornada(t)
        jornadas.append(jornada)
        since_break = work_since_break = 0.0
        limite = config.CONDUCCION_DIARIA_S

    for tramo, (a, b) in enumerate(legs):
        dur, dist, done = float(m.dur[a, b]), tramos_m[tramo], 0.0
        while dur - done > 1:
            frac = done / dur if dur else 1.0
            queda = dur - done
            # Primero el fin de jornada: si toca dormir, no se para antes 45 min para nada.
            if jornada.conduccion >= limite - 1 or t - jornada.inicio >= config.JORNADA_MAX_S - 1:
                pausa_extra = config.PAUSA_S if (
                    since_break + queda > config.CONDUCCION_CONTINUA_S
                    or work_since_break + queda > config.TRABAJO_SIN_PAUSA_S) else 0.0
                if (b == 0 and not any(j.ampliada for j in jornadas)
                        and jornada.conduccion + queda <= config.CONDUCCION_DIARIA_AMPLIADA_S
                        and t - jornada.inicio + queda + pausa_extra <= config.JORNADA_MAX_S):
                    jornada.ampliada = True
                    limite = config.CONDUCCION_DIARIA_AMPLIADA_S
                    continue
                descanso(tramo, frac)
                continue
            if (since_break >= config.CONDUCCION_CONTINUA_S - 1
                    or work_since_break >= config.TRABAJO_SIN_PAUSA_S - 1):
                pausa(tramo, frac)
                continue
            chunk = min(queda, config.CONDUCCION_CONTINUA_S - since_break, limite - jornada.conduccion,
                        config.JORNADA_MAX_S - (t - jornada.inicio),
                        config.TRABAJO_SIN_PAUSA_S - work_since_break)
            consumo = dist * (chunk / dur) * l_per_m
            if fuel - consumo < reserva:
                if work_since_break + config.REPOSTAJE_S > config.TRABAJO_SIN_PAUSA_S:
                    pausa(tramo, frac, forzar_repostaje=True)  # se aprovecha la pausa para repostar
                    continue
                eventos.append(Evento("repostaje", t, t + config.REPOSTAJE_S, tramo, frac, fuel,
                                      limite - jornada.conduccion, repostaje=True))
                repostado += p.deposito_l - fuel
                repostajes += 1
                fuel = p.deposito_l
                t += config.REPOSTAJE_S
                jornada.trabajo += config.REPOSTAJE_S
                work_since_break += config.REPOSTAJE_S
                continue
            t += chunk
            done += chunk
            driving += chunk
            jornada.conduccion += chunk
            jornada.trabajo += chunk
            since_break += chunk
            work_since_break += chunk
            fuel -= consumo
            traccion += consumo
            fuel_min = min(fuel_min, fuel)
            max_cont = max(max_cont, since_break)
            max_work = max(max_work, work_since_break)
        metros += dist
        if b == 0:
            jornada.fin = t
            eventos.append(Evento("llegada", t, t, tramo, 1.0, fuel, limite - jornada.conduccion))
            break
        envio = envios[tramo]
        unload = (p.descarga_fija_min + p.descarga_min_palet * envio.palets) * 60
        if t - jornada.inicio + unload > config.JORNADA_MAX_S:
            descanso(tramo, 1.0)   # llega al final del día: duerme junto al cliente y descarga por la mañana
        elif work_since_break + unload > config.TRABAJO_SIN_PAUSA_S:
            pausa(tramo, 1.0)      # nadie descarga con más de 6 h de trabajo encima
        frescura = 1 - t / (envio.caducidad_dias * DIA)
        frescuras.append(frescura)
        eventos.append(Evento("entrega", t, t + unload, tramo, 1.0, fuel,
                              limite - jornada.conduccion, envio, frescura))
        t += unload
        descarga += unload
        jornada.trabajo += unload
        work_since_break += unload
        max_work = max(max_work, work_since_break)
        a_bordo -= envio.palets
        l_per_m = consumo_traccion(p, a_bordo) / 100_000
        fin_carga = t

    km = metros / 1000
    frio = p.frio_l_h * fin_carga / 3600
    litros = traccion + frio
    servicio = driving + descarga + sum(e.fin - e.inicio for e in eventos if e.tipo in ("pausa", "repostaje"))
    unidades = sum(e.unidades for e in envios)
    palets = sum(e.palets for e in envios)
    if p.coste_km is not None:   # supuesto literal del enunciado: el km cuesta siempre lo mismo
        coste = km * p.coste_km
    else:
        coste = (litros * p.precio_gasoleo + servicio / 3600 * p.coste_conductor_h
                 + p.coste_fijo_salida + noches * p.dieta_noche)
    frescura_min = min(frescuras) if frescuras else 1.0
    return Recorrido(envios, eventos, km, driving, servicio, t, noches, litros, coste, litros * p.co2_kg_l,
                     frescura_min, unidades, palets,
                     unidades <= p.capacidad and palets <= p.palets_por_camion
                     and frescura_min >= p.frescura_minima - 1e-9,
                     jornadas=jornadas, descarga_s=descarga, repostajes=repostajes,
                     litros_repostados=repostado, combustible_min=fuel_min,
                     conduccion_continua_max=max_cont, trabajo_sin_pausa_max=max_work,
                     km_vacio=tramos_m[-1] / 1000 if envios else 0.0,
                     litros_traccion=traccion, litros_frio=frio)


@dataclass
class Resultado:
    recorridos: list[Recorrido]
    convergencia: list[dict] = field(default_factory=list)
    individuales: list[Recorrido] = field(default_factory=list)


def _totales(fase: str, recorridos: list[Recorrido]) -> dict:
    return {"fase": fase, "rutas": len(recorridos), "coste": round(sum(r.coste for r in recorridos), 2),
            "km": round(sum(r.km for r in recorridos), 1)}


def _mejor_orden(r: Recorrido, m: Matriz, p: PlanParams) -> Recorrido:
    envios = r.envios
    if len(envios) < 2:
        return r
    best = r
    if len(envios) <= 6:
        candidates = (list(order) for order in itertools.permutations(envios))
    else:  # 2-opt
        candidates = (envios[:i] + envios[i:j][::-1] + envios[j:]
                      for i in range(len(envios)) for j in range(i + 2, len(envios) + 1))
    for order in candidates:
        sim = simular(order, m, p)
        if sim.factible and sim.coste < best.coste - 0.01:
            best = sim
    return best


VECINDAD_S = 3 * 3600  # solo se prueban movimientos entre rutas a menos de 3 h por carretera


def _cercanas(a: Recorrido, b: Recorrido, m: Matriz) -> bool:
    na = [e.nodo for e in a.envios]
    nb = [e.nodo for e in b.envios]
    return float(m.dur[np.ix_(na, nb)].min()) <= VECINDAD_S


def _ruta_de(rutas: list[Recorrido], envio: Envio) -> int:
    return next(i for i, r in enumerate(rutas) if any(x.id == envio.id for x in r.envios))


def _recolocar(rutas: list[Recorrido], m: Matriz, p: PlanParams) -> bool:
    """Mueve cada pedido a la mejor posición de otra ruta cercana si baja el coste total."""
    mejora = False
    for e in [x for r in rutas for x in r.envios]:
        a_idx = _ruta_de(rutas, e)
        a = rutas[a_idx]
        rest = [x for x in a.envios if x.id != e.id]
        sim_a = simular(rest, m, p) if rest else None
        base_a = a.coste - (sim_a.coste if sim_a else 0.0)
        single = simular([e], m, p)
        best = None
        for b_idx, b in enumerate(rutas):
            if b_idx == a_idx or b.unidades + e.unidades > p.capacidad or not _cercanas(single, b, m):
                continue
            for pos in range(len(b.envios) + 1):
                sim_b = simular(b.envios[:pos] + [e] + b.envios[pos:], m, p)
                gain = base_a - (sim_b.coste - b.coste)
                if sim_b.factible and gain > 0.5 and (best is None or gain > best[0]):
                    best = (gain, b_idx, sim_b)
        if best:
            _, b_idx, sim_b = best
            rutas[b_idx] = sim_b
            if sim_a:
                rutas[a_idx] = sim_a
            else:
                rutas.pop(a_idx)
            mejora = True
    return mejora


def _intercambiar(rutas: list[Recorrido], m: Matriz, p: PlanParams) -> bool:
    """Intercambia dos pedidos de rutas cercanas si ambas siguen siendo factibles y más baratas."""
    mejora = False
    for ai, bi in itertools.combinations(range(len(rutas)), 2):
        a, b = rutas[ai], rutas[bi]
        if not _cercanas(a, b, m):
            continue
        done = False
        for i, e in enumerate(a.envios):
            for j, f in enumerate(b.envios):
                if (a.unidades - e.unidades + f.unidades > p.capacidad
                        or b.unidades - f.unidades + e.unidades > p.capacidad):
                    continue
                sim_a = simular(a.envios[:i] + [f] + a.envios[i + 1:], m, p)
                if not sim_a.factible:
                    continue
                sim_b = simular(b.envios[:j] + [e] + b.envios[j + 1:], m, p)
                if sim_b.factible and sim_a.coste + sim_b.coste < a.coste + b.coste - 0.5:
                    rutas[ai], rutas[bi] = sim_a, sim_b
                    mejora = done = True
                    break
            if done:
                break
    return mejora


def ahorro(m: Matriz, a: int, b: int, lam: float = 1.0, mu: float = 0.0) -> float:
    """Ahorro de ir de `a` a `b` sin pasar por la base (Paessens, 1988).

    s = d(a,0) + d(0,b) − λ·d(a,b) + μ·|d(a,0) − d(0,b)|. Con λ = 1 y μ = 0 es el ahorro
    clásico de Clarke y Wright (1964); λ < 1 favorece unir destinos algo más separados y μ > 0
    premia unir un destino cercano con uno lejano. λ y μ se aprenden (módulo `aprendizaje`).
    """
    ida, vuelta = m.dur[a, 0], m.dur[0, b]
    return ida + vuelta - lam * m.dur[a, b] + mu * abs(ida - vuelta)


def ahorros(envios: list[Envio], individuales: list[Recorrido], m: Matriz, p: PlanParams) -> list[Recorrido]:
    """Ahorros de Clarke-Wright (versión asimétrica: fin de una ruta → inicio de otra)."""
    rutas: dict[int, Recorrido] = dict(enumerate(individuales))
    owner = {e.id: i for i, e in enumerate(envios)}
    savings = sorted(
        ((ahorro(m, a.nodo, b.nodo, p.ahorro_lambda, p.ahorro_mu), a.id, b.id)
         for a in envios for b in envios if a is not b),
        reverse=True,
    )
    for saving, i, j in savings:
        if saving <= 0:
            break
        ri, rj = owner[i], owner[j]
        if ri == rj:
            continue
        a, b = rutas[ri], rutas[rj]
        if a.envios[-1].id != i or b.envios[0].id != j or a.unidades + b.unidades > p.capacidad:
            continue
        sim = simular(a.envios + b.envios, m, p)
        if sim.factible and sim.coste < a.coste + b.coste:
            rutas[ri] = sim
            del rutas[rj]
            for e in b.envios:
                owner[e.id] = ri
    return list(rutas.values())


def busqueda_local(lista: list[Recorrido], m: Matriz, p: PlanParams, max_iter: int = 200) -> list[Recorrido]:
    """Búsqueda local de vecindad variable: orden de paradas, recolocación e intercambio."""
    lista = [_mejor_orden(r, m, p) for r in lista]
    for _ in range(max_iter):
        moved = _recolocar(lista, m, p)
        swapped = _intercambiar(lista, m, p)
        if not (moved or swapped):
            break
    return [_mejor_orden(r, m, p) for r in lista]


def optimizar(envios: list[Envio], m: Matriz, p: PlanParams, max_iter: int = 200) -> Resultado:
    individuales = [simular([e], m, p) for e in envios]
    convergencia = [_totales("Un viaje por pedido", individuales)]
    lista = ahorros(envios, individuales, m, p)
    convergencia.append(_totales("Ahorros de Clarke-Wright", lista))
    lista = busqueda_local(lista, m, p, max_iter)
    convergencia.append(_totales("Búsqueda local (VND)", lista))
    return Resultado(lista, convergencia, individuales)


def siguiente_salida(momento: datetime, hora: int) -> datetime:
    salida = momento.replace(hour=hora, minute=0, second=0, microsecond=0)
    return salida if salida >= momento else salida + timedelta(days=1)
