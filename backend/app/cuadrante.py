"""Cuadrante de camiones y conductores, y verificación del plan contra la normativa.

Cada ruta sale a la hora de salida de un día concreto con un camión y un conductor.
Entre rutas se respetan, para cada conductor:
- 11 h de descanso diario en casa (CE 561/2006, art. 8.2);
- un descanso semanal de 45 h en casa como mucho tras seis periodos de 24 h (art. 8.6;
  el Reglamento 2020/1054 prohíbe tomarlo en la cabina);
- 56 h de conducción por semana y 90 h en dos semanas seguidas (art. 6.2 y 6.3);
- dos jornadas ampliadas a 10 h por semana como mucho (art. 6.1);
- 60 h de trabajo por semana (Directiva 2002/15/CE, art. 4).
Entre los conductores que pueden salir se elige al que menos ha conducido en los últimos
14 días, para repartir la carga. Después se mide el plan entero contra cada regla.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from . import config
from .config import PlanParams
from .planner import CONDUCTORES, Recorrido, siguiente_salida

DIA = timedelta(days=1)
SEMANA = timedelta(days=7)
DESCANSO_DIARIO = timedelta(seconds=config.DESCANSO_DIARIO_S)
DESCANSO_SEMANAL = timedelta(seconds=config.DESCANSO_SEMANAL_S)
HORIZONTE_DIAS = 365


def lunes(momento: datetime) -> date:
    return (momento - timedelta(days=momento.weekday())).date()


@dataclass(frozen=True)
class JornadaReal:
    inicio: datetime
    fin: datetime
    conduccion: float   # segundos
    trabajo: float
    ampliada: bool


@dataclass
class Turno:
    indice: int          # posición de la ruta en la lista de recorridos
    camion: str
    salida: datetime
    llegada: datetime
    jornadas: list[JornadaReal]


@dataclass
class Conductor:
    nombre: str
    turnos: list[Turno] = field(default_factory=list)
    fin_descanso_semanal: datetime | None = None

    def por_semana(self, extra: list[JornadaReal] = ()) -> tuple[dict, dict, dict]:
        conduccion, trabajo, ampliadas = defaultdict(float), defaultdict(float), defaultdict(int)
        for j in [j for t in self.turnos for j in t.jornadas] + list(extra):
            semana = lunes(j.inicio)
            conduccion[semana] += j.conduccion
            trabajo[semana] += j.trabajo
            ampliadas[semana] += j.ampliada
        return conduccion, trabajo, ampliadas

    def conduccion_reciente(self, momento: datetime) -> float:
        return sum(j.conduccion for t in self.turnos for j in t.jornadas if j.inicio >= momento - 2 * SEMANA)


@dataclass
class Cuadrante:
    asignacion: list[tuple[Recorrido, str, str, datetime]]   # (ruta, camión, conductor, salida) por salida
    conductores: list[Conductor]
    inicio: datetime


def _jornadas(rec: Recorrido, salida: datetime) -> list[JornadaReal]:
    return [JornadaReal(salida + timedelta(seconds=j.inicio), salida + timedelta(seconds=j.fin),
                        j.conduccion, j.trabajo, j.ampliada) for j in rec.jornadas]


def _admite(c: Conductor, salida: datetime, llegada: datetime, jornadas: list[JornadaReal]) -> bool:
    """¿Puede este conductor hacer la ruta sin saltarse ninguna regla entre rutas?"""
    inicio_periodo = salida
    if c.turnos:
        libre = salida - c.turnos[-1].llegada
        if libre < DESCANSO_DIARIO:
            return False
        if libre < DESCANSO_SEMANAL:
            inicio_periodo = c.fin_descanso_semanal or salida
    if llegada - inicio_periodo > config.DIAS_ENTRE_DESCANSOS_SEMANALES * DIA:
        return False
    conduccion, trabajo, ampliadas = c.por_semana(jornadas)
    for semana in {lunes(j.inicio) for j in jornadas}:
        if (conduccion[semana] > config.CONDUCCION_SEMANAL_S + 1 or trabajo[semana] > config.TRABAJO_SEMANAL_S + 1
                or ampliadas[semana] > config.AMPLIACIONES_SEMANA):
            return False
        vecinas = (semana - SEMANA, semana + SEMANA)
        if any(conduccion[semana] + conduccion.get(v, 0.0) > config.CONDUCCION_BISEMANAL_S + 1 for v in vecinas):
            return False
    return True


def asignar(recorridos: list[Recorrido], p: PlanParams) -> Cuadrante:
    """Lista de prioridades: primero lo que antes está fabricado y, a igualdad, las rutas más largas."""
    def listo(r: Recorrido) -> datetime:
        return max(e.listo for e in r.envios)

    inicio = siguiente_salida(min(listo(r) for r in recorridos), p.hora_salida)
    camiones = {f"CAM-{n + 1:02d}": inicio for n in range(p.flota)}
    plantilla = [Conductor(CONDUCTORES[n] if n < len(CONDUCTORES) else f"Conductor {n + 1}")
                 for n in range(p.conductores)]
    asignacion = []
    orden = sorted(enumerate(recorridos), key=lambda x: (listo(x[1]), -x[1].duracion_s, x[1].envios[0].id))
    for indice, rec in orden:
        salida = siguiente_salida(max(inicio, listo(rec)), p.hora_salida)
        for _ in range(HORIZONTE_DIAS):
            libres = [c for c, desde in camiones.items() if desde <= salida]
            if libres:
                llegada = salida + timedelta(seconds=rec.duracion_s)
                jornadas = _jornadas(rec, salida)
                aptos = [c for c in plantilla if _admite(c, salida, llegada, jornadas)]
                if aptos:
                    camion = min(libres, key=lambda c: (camiones[c], c))
                    ultimo = {c.nombre: (c.turnos[-1].llegada if c.turnos else inicio - DIA) for c in aptos}
                    conductor = min(aptos, key=lambda c: (round(c.conduccion_reciente(salida) / 3600),
                                                         ultimo[c.nombre], c.nombre))
                    if not conductor.turnos or salida - conductor.turnos[-1].llegada >= DESCANSO_SEMANAL:
                        conductor.fin_descanso_semanal = salida
                    conductor.turnos.append(Turno(indice, camion, salida, llegada, jornadas))
                    camiones[camion] = llegada + timedelta(seconds=config.LIMPIEZA_CARGA_S)
                    asignacion.append((rec, camion, conductor.nombre, salida))
                    break
            salida += DIA
        else:
            raise RuntimeError(f"La ruta de {rec.envios[0].id} no cabe en {HORIZONTE_DIAS} días con esta plantilla")
    asignacion.sort(key=lambda x: (x[3], x[1]))
    return Cuadrante(asignacion, plantilla, inicio)


# ------------------------------------------------------------- verificación
def duracion(segundos: float) -> str:
    minutos = int(round(segundos / 60))
    h, m = divmod(minutos, 60)
    return f"{h} h" if m == 0 else f"{h} h {m:02d} min" if h else f"{m} min"


def _pct(valor: float) -> str:
    return f"{valor:.0%}".replace("%", " %")


def _descansos_semanales(c: Conductor, fin_plan: datetime) -> list[tuple[datetime, datetime]]:
    """Huecos de 45 h o más entre rutas (y tras la última): descansos semanales en casa."""
    huecos = [(a.llegada, b.salida) for a, b in zip(c.turnos, c.turnos[1:])]
    if c.turnos:
        huecos.append((c.turnos[-1].llegada, max(fin_plan, c.turnos[-1].llegada)))
    return [(a, b) for a, b in huecos if b - a >= DESCANSO_SEMANAL]


def _periodo_maximo(c: Conductor) -> timedelta:
    """Mayor tiempo seguido trabajando entre dos descansos semanales."""
    mayor, desde = timedelta(0), None
    for previo, turno in zip([None, *c.turnos], c.turnos):
        if previo is None or turno.salida - previo.llegada >= DESCANSO_SEMANAL:
            desde = turno.salida
        mayor = max(mayor, turno.llegada - desde)
    return mayor


def verificar(cuadrante: Cuadrante, p: PlanParams) -> list[dict]:
    """Mide el plan entero contra cada regla. Nada se da por supuesto: todo sale de la simulación."""
    recs = [rec for rec, *_ in cuadrante.asignacion]
    conductores = [c for c in cuadrante.conductores if c.turnos]
    jornadas = [j for c in conductores for t in c.turnos for j in t.jornadas]
    descansos_ruta = [e.fin - e.inicio for r in recs for e in r.eventos if e.tipo == "descanso"]
    descansos_base = [(b.salida - a.llegada).total_seconds()
                      for c in conductores for a, b in zip(c.turnos, c.turnos[1:])]
    semanal = bisemanal = trabajo = 0.0
    ampliadas = 0
    for c in conductores:
        cond, trab, ampl = c.por_semana()
        semanal = max(semanal, *cond.values())
        trabajo = max(trabajo, *trab.values())
        ampliadas = max(ampliadas, *ampl.values())
        bisemanal = max(bisemanal, *(cond[w] + cond.get(w + SEMANA, 0.0) for w in list(cond)))
    periodo = max(_periodo_maximo(c) for c in conductores)
    diaria = max(j.conduccion for j in jornadas)
    n_ampliadas = sum(j.ampliada for j in jornadas)
    continua = max(r.conduccion_continua_max for r in recs)
    sin_pausa = max(r.trabajo_sin_pausa_max for r in recs)
    gasoil = min(r.combustible_min for r in recs) / p.deposito_l
    frescura = min(r.frescura_min for r in recs)
    palets = max(r.palets for r in recs)
    descanso_min = min(descansos_ruta + descansos_base) if descansos_ruta + descansos_base else config.DESCANSO_DIARIO_S

    def regla(id_: str, nombre: str, norma: str, limite: str, valor: str, cumple: bool, nota: str = "") -> dict:
        return {"id": id_, "regla": nombre, "norma": norma, "limite": limite, "valor": valor,
                "cumple": bool(cumple), **({"nota": nota} if nota else {})}

    return [
        regla("continua", "Conducción seguida", "CE 561/2006 · art. 7", "4 h 30 min",
              duracion(continua), continua <= config.CONDUCCION_CONTINUA_S + 60,
              "Después, pausa de 45 min fuera del volante."),
        regla("sin_pausa", "Trabajo sin pausa", "Directiva 2002/15/CE · art. 5", "6 h",
              duracion(sin_pausa), sin_pausa <= config.TRABAJO_SIN_PAUSA_S + 60,
              "Cuenta conducción, descargas y repostajes."),
        regla("diaria", "Conducción diaria", "CE 561/2006 · art. 6.1", "9 h · 10 h dos veces por semana",
              duracion(diaria),
              diaria <= config.CONDUCCION_DIARIA_AMPLIADA_S + 60 and ampliadas <= config.AMPLIACIONES_SEMANA,
              (f"{n_ampliadas} jornadas de hasta 10 h, todas para dormir en casa." if n_ampliadas > 1
               else "1 jornada de hasta 10 h, para dormir en casa.") if n_ampliadas
              else "Ninguna jornada pasa de 9 h."),
        regla("descanso_diario", "Descanso diario", "CE 561/2006 · art. 8.2", "11 h",
              duracion(descanso_min), descanso_min >= config.DESCANSO_DIARIO_S - 60,
              "Sin conducir de noche: se arranca como pronto a la hora de salida."),
        regla("semanal", "Conducción semanal", "CE 561/2006 · art. 6.2", "56 h",
              duracion(semanal), semanal <= config.CONDUCCION_SEMANAL_S + 60),
        regla("bisemanal", "Conducción en dos semanas", "CE 561/2006 · art. 6.3", "90 h",
              duracion(bisemanal), bisemanal <= config.CONDUCCION_BISEMANAL_S + 60),
        regla("descanso_semanal", "Descanso semanal en casa", "CE 561/2006 · art. 8.6 y Reg. 2020/1054",
              "45 h tras 6 días como mucho",
              f"tras {periodo.total_seconds() / 86400:.1f} días como mucho".replace(".", ","),
              periodo <= config.DIAS_ENTRE_DESCANSOS_SEMANALES * DIA,
              "Siempre en la base, nunca en la cabina."),
        regla("trabajo_semanal", "Trabajo semanal", "Directiva 2002/15/CE · art. 4", "60 h",
              duracion(trabajo), trabajo <= config.TRABAJO_SEMANAL_S + 60),
        regla("gasoil", "Reserva de gasóleo", "Operación", f"{_pct(config.RESERVA_COMBUSTIBLE)} del depósito",
              f"{_pct(gasoil)} como mínimo", gasoil >= config.RESERVA_COMBUSTIBLE - 1e-6,
              "Se reposta en las pausas solo si no se llega a la base."),
        regla("frescura", "Vida útil al entregar", "Regla del tercio", _pct(p.frescura_minima),
              f"{_pct(frescura)} como mínimo", frescura >= p.frescura_minima - 1e-9),
        regla("capacidad", "Carga del camión", "Ficha del vehículo", f"{p.palets_por_camion} palets",
              f"{palets} palets como máximo", palets <= p.palets_por_camion),
    ]


def resumen(cuadrante: Cuadrante, ids: dict[int, str], fin_plan: datetime) -> dict:
    """Agenda de cada conductor para la interfaz: rutas, descansos semanales y horas por semana."""
    def iso(m: datetime) -> str:
        return m.replace(microsecond=0).isoformat()

    conductores = []
    for c in cuadrante.conductores:
        cond, trab, _ = c.por_semana()
        dias = {j.inicio.date() for t in c.turnos for j in t.jornadas}
        conductores.append({
            "nombre": c.nombre,
            "rutas": [{"ruta": ids[t.indice], "camion": t.camion, "salida": iso(t.salida), "llegada": iso(t.llegada),
                       "noches": max(len(t.jornadas) - 1, 0)} for t in c.turnos],
            "descansosSemanales": [{"inicio": iso(a), "fin": iso(b)} for a, b in _descansos_semanales(c, fin_plan)],
            "diasTrabajados": len(dias),
            "horasConduccion": round(sum(cond.values()) / 3600, 1),
            "horasTrabajo": round(sum(trab.values()) / 3600, 1),
            "semanas": [{"semana": w.isoformat(), "conduccion": round(cond[w] / 3600, 1),
                         "trabajo": round(trab[w] / 3600, 1)} for w in sorted(cond)],
        })
    return {"inicio": iso(cuadrante.inicio), "fin": iso(fin_plan), "conductores": conductores}
