"""Idioma de las respuestas de la API: español (por defecto), inglés y catalán.

La web envía `Accept-Language: es | en | ca`; también se acepta una cabecera de navegador como
`en-GB,en;q=0.9` (gana la primera etiqueta primaria admitida, por orden de peso) y, si no hay
ninguna, se usa el español.

Todo se traduce en la frontera de la respuesta: el motor, la caché de planes, la de evaluación
(evaluacion.json) y la de OSRM trabajan siempre en español y no se tocan. Con `es` se devuelve el
mismo objeto, sin copiarlo, así que la salida en español es idéntica byte a byte.

No se traducen: estados que la web usa como clave ('En ruta', 'Entregado'…), ids, claves JSON, claves
de método o de parámetro y datos de la base (clientes, productos, provincias, municipios).
"""

from __future__ import annotations

import re
from typing import Annotated, Any

from fastapi import Depends, Request

IDIOMAS = ("es", "en", "ca")
DEFECTO = "es"
_COL = {"en": 0, "ca": 1}


# ------------------------------------------------------------------ elección
def parse_idioma(cabecera: str | None) -> str:
    """Primer idioma admitido de una cabecera Accept-Language (con pesos q); español si ninguno."""
    candidatos: list[tuple[float, int, str]] = []
    for orden, parte in enumerate((cabecera or "").split(",")):
        etiqueta, *params = (x.strip() for x in parte.split(";"))
        if not etiqueta or etiqueta == "*":
            continue
        peso = 1.0
        for param in params:
            if param.lower().startswith("q="):
                try:
                    peso = float(param[2:])
                except ValueError:
                    peso = 0.0
        if peso > 0:
            candidatos.append((-peso, orden, etiqueta.replace("_", "-").split("-")[0].lower()))
    for *_, primaria in sorted(candidatos):
        if primaria in IDIOMAS:
            return primaria
    return DEFECTO


def idioma_de(request: Request) -> str:
    return parse_idioma(request.headers.get("accept-language"))


Idioma = Annotated[str, Depends(idioma_de)]


# -------------------------------------------------------------------- números
def _num(texto: str, idioma: str) -> str:
    """Un número escrito a la española ('2,5', '1148') pasado al formato del idioma ('2.5', '1,148')."""
    if idioma == "es":
        return texto
    entero, coma, decimales = texto.partition(",")
    grupos = f"{int(entero):,}"
    if idioma == "ca":
        return grupos.replace(",", ".") + coma + decimales
    return grupos + ("." + decimales if coma else "")


def _de_ca(nombre: str) -> str:
    """'de Mataró' / 'd’Écija' (elisió davant de vocal o h)."""
    return ("d’" if nombre[:1].lower() in "aeiouhàáèéíïòóúü" else "de ") + nombre


# --------------------------------------------------------------- frases fijas
_FIJAS: dict[str, tuple[str, str]] = {}


def _t(es: str, en: str, ca: str) -> None:
    _FIJAS[es] = (en, ca)


# Errores (HTTPException.detail)
_t("El motor aún se está cargando", "The engine is still loading", "El motor encara s’està carregant")
_t("El consumo en vacío no puede ser mayor que el de plena carga.",
   "Consumption when empty cannot be higher than consumption at full load.",
   "El consum en buit no pot ser més gran que el de càrrega plena.")

_t("Aún no hay nada aprendido: ejecuta scripts/aprender.py",
   "Nothing has been learned yet: run scripts/aprender.py",
   "Encara no s’ha après res: executa scripts/aprender.py")

# Progreso de la evaluación
_t("plan real", "actual plan", "pla real")
_t("sensibilidad", "sensitivity analysis", "sensibilitat")
_t("prueba de estrés", "stress test", "prova d’estrès")

# Fases de convergencia
_t("Un viaje por pedido", "One trip per order", "Un viatge per comanda")
_t("Ahorros de Clarke-Wright", "Clarke-Wright savings", "Estalvis de Clarke-Wright")
_t("Búsqueda local (VND)", "Local search (VND)", "Cerca local (VND)")

# Paradas de la ruta
_t("Base de Mataró", "Mataró base", "Base de Mataró")
_t("Salida de la base", "Departure from the base", "Sortida de la base")
_t("Regreso a la base", "Return to the base", "Tornada a la base")
_t("Repostaje", "Refuelling", "Repostatge")
_t("Parada de 20 min: el gasóleo no llega a la próxima pausa",
   "20 min stop: the diesel will not last until the next break",
   "Parada de 20 min: el gasoil no arriba a la pròxima pausa")
_t("Pausa reglamentaria de 45 min", "Statutory 45 min break", "Pausa reglamentària de 45 min")
for _es, _en, _ca in (("Descanso nocturno", "Overnight rest", "Descans nocturn"),
                      ("Fin de jornada", "End of shift", "Final de jornada"),
                      ("Pausa", "Break", "Pausa")):
    _t(_es, _en, _ca)
    _t(_es + " y repostaje", _en + " and refuelling", _ca + " i repostatge")

# Cumplimiento normativo (cuadrante.verificar)
for _es, _en, _ca in (
        ("Conducción seguida", "Continuous driving", "Conducció contínua"),
        ("Trabajo sin pausa", "Work without a break", "Treball sense pausa"),
        ("Conducción diaria", "Daily driving", "Conducció diària"),
        ("Descanso diario", "Daily rest", "Descans diari"),
        ("Conducción semanal", "Weekly driving", "Conducció setmanal"),
        ("Conducción en dos semanas", "Driving over two weeks", "Conducció en dues setmanes"),
        ("Descanso semanal en casa", "Weekly rest at home", "Descans setmanal a casa"),
        ("Trabajo semanal", "Weekly working time", "Treball setmanal"),
        ("Reserva de gasóleo", "Diesel reserve", "Reserva de gasoil"),
        ("Vida útil al entregar", "Shelf life on delivery", "Vida útil en lliurar"),
        ("Carga del camión", "Truck load", "Càrrega del camió"),
        # normas
        ("Operación", "Operations", "Operació"),
        ("Regla del tercio", "Two-thirds rule", "Regla dels dos terços"),
        ("Ficha del vehículo", "Vehicle specification", "Fitxa del vehicle"),
        ("CE 561/2006 · art. 8.6 y Reg. 2020/1054", "EC 561/2006 · art. 8.6 and Reg. 2020/1054",
         "CE 561/2006 · art. 8.6 i Reg. 2020/1054"),
        # límites
        ("9 h · 10 h dos veces por semana", "9 h · 10 h twice a week", "9 h · 10 h dues vegades per setmana"),
        ("45 h tras 6 días como mucho", "45 h after 6 days at most", "45 h després de 6 dies com a màxim"),
        # notas
        ("Después, pausa de 45 min fuera del volante.", "Then a 45 min break away from the wheel.",
         "Després, pausa de 45 min fora del volant."),
        ("Cuenta conducción, descargas y repostajes.", "Counts driving, unloading and refuelling.",
         "Compta conducció, descàrregues i repostatges."),
        ("1 jornada de hasta 10 h, para dormir en casa.", "1 working day of up to 10 h, to sleep at home.",
         "1 jornada de fins a 10 h, per dormir a casa."),
        ("Ninguna jornada pasa de 9 h.", "No working day exceeds 9 h.", "Cap jornada passa de 9 h."),
        ("Sin conducir de noche: se arranca como pronto a la hora de salida.",
         "No night driving: the earliest restart is at the departure time.",
         "Sense conduir de nit: s’arrenca, com a molt aviat, a l’hora de sortida."),
        ("Siempre en la base, nunca en la cabina.", "Always at the base, never in the cab.",
         "Sempre a la base, mai a la cabina."),
        ("Se reposta en las pausas solo si no se llega a la base.",
         "Refuelling happens during breaks only if the base cannot be reached.",
         "Es reposta a les pauses només si no s’arriba a la base."),
):
    _t(_es, _en, _ca)

# Calidad de datos
_t("Fuera de España", "Outside Spain", "Fora d’Espanya")
_t("Cada punto se cruza con los límites municipales oficiales (GISCO LAU 2024). Si cae en el mar, fuera de "
   "España o en otra provincia, se recoloca en el municipio de su provincia con al menos 1.000 habitantes "
   "más cercano al punto original.",
   "Each point is checked against the official municipal boundaries (GISCO LAU 2024). If it falls in the sea, "
   "outside Spain or in another province, it is relocated to the municipality in its own province, with at "
   "least 1,000 inhabitants, that is closest to the original point.",
   "Cada punt es creua amb els límits municipals oficials (GISCO LAU 2024). Si cau al mar, fora d’Espanya o "
   "en una altra província, es recol·loca al municipi de la seva província amb almenys 1.000 habitants més "
   "proper al punt original.")
_t("CIF con dígito de control incorrecto", "CIF with an incorrect check digit",
   "CIF amb dígit de control incorrecte")
_t("Códigos postales que no corresponden a su provincia", "Postcodes that do not match their province",
   "Codis postals que no corresponen a la seva província")
_t("Coordenadas fuera de su provincia (corregidas)", "Coordinates outside their province (corrected)",
   "Coordenades fora de la seva província (corregides)")
_t("Líneas duplicadas fusionadas en la capa silver", "Duplicate lines merged in the silver layer",
   "Línies duplicades fusionades a la capa silver")
_t("Líneas que superan 500 unidades tras fusionar", "Lines exceeding 500 units after merging",
   "Línies que superen 500 unitats després de fusionar")
_t("Fabricación igual o mayor que la vida útil", "Production time equal to or longer than shelf life",
   "Fabricació igual o superior a la vida útil")
_t("Pedidos con la misma fecha y hora", "Orders with the same date and time",
   "Comandes amb la mateixa data i hora")

# Modelo: pasos y restricciones
for _es, _en, _ca in (
        ("Fabricación sincronizada", "Synchronised production", "Fabricació sincronitzada"),
        ("Matriz real de carreteras", "Real road-distance matrix", "Matriu real de carreteres"),
        ("Simulación de cada ruta", "Simulation of each route", "Simulació de cada ruta"),
        ("Gasóleo según la carga", "Diesel by load", "Gasoil segons la càrrega"),
        ("Cuadrante de conductores", "Driver roster", "Quadrant de conductors"),
        ("Cada línea empieza a fabricarse para terminar justo antes de cargar el camión: nada sale antes de "
         "estar hecho y la vida útil empieza a contar en la salida.",
         "Each line starts production so that it finishes just before the truck is loaded: nothing leaves "
         "before it is made, and shelf life starts counting at departure.",
         "Cada línia comença a fabricar-se per acabar just abans de carregar el camió: res no surt abans "
         "d’estar fet i la vida útil comença a comptar a la sortida."),
        ("Parte de un viaje por pedido y une viajes mientras el ahorro sea positivo, sin superar la capacidad "
         "ni la frescura mínima.",
         "Starts from one trip per order and merges trips while the saving is positive, without exceeding "
         "capacity or the minimum freshness.",
         "Parteix d’un viatge per comanda i uneix viatges mentre l’estalvi sigui positiu, sense superar la "
         "capacitat ni la frescor mínima."),
        ("Reordena paradas y recoloca o intercambia pedidos entre rutas cercanas mientras baje el coste total.",
         "Reorders stops and relocates or swaps orders between nearby routes for as long as the total cost "
         "falls.",
         "Reordena parades i recol·loca o intercanvia comandes entre rutes properes mentre baixi el cost "
         "total."),
        ("Ida, entregas y vuelta a la base con pausas, noches, repostajes y descargas. La jornada solo se "
         "alarga a 10 h si así el conductor duerme en casa.",
         "Outbound leg, deliveries and return to the base, with breaks, nights away, refuelling stops and "
         "unloading. The working day is extended to 10 h only if that lets the driver sleep at home.",
         "Anada, lliuraments i tornada a la base amb pauses, nits, repostatges i descàrregues. La jornada "
         "només s’allarga a 10 h si així el conductor dorm a casa."),
        ("Cada ruta sale con el camión libre y el conductor descansado que menos ha conducido, con descanso "
         "semanal de 45 h en casa como mucho cada seis días.",
         "Each route leaves with a free truck and the rested driver who has driven the least, with a 45 h "
         "weekly rest at home no later than every six days.",
         "Cada ruta surt amb el camió lliure i el conductor descansat que menys ha conduït, amb descans "
         "setmanal de 45 h a casa com a màxim cada sis dies."),
        ("Pausa de 45 min tras 4 h 30 al volante o 6 h de trabajo (CE 561/2006 y Directiva 2002/15/CE).",
         "45 min break after 4 h 30 at the wheel or 6 h of work (EC 561/2006 and Directive 2002/15/EC).",
         "Pausa de 45 min després de 4 h 30 al volant o 6 h de treball (CE 561/2006 i Directiva 2002/15/CE)."),
        ("Conducción diaria de 9 h (10 h solo para volver a casa), 11 h de descanso y sin conducir de noche.",
         "Daily driving of 9 h (10 h only to get home), 11 h of rest and no night driving.",
         "Conducció diària de 9 h (10 h només per tornar a casa), 11 h de descans i sense conduir de nit."),
        ("56 h de conducción por semana, 90 h en dos semanas y 60 h de trabajo por semana.",
         "56 h of driving per week, 90 h over two weeks and 60 h of work per week.",
         "56 h de conducció per setmana, 90 h en dues setmanes i 60 h de treball per setmana."),
        ("Descanso semanal de 45 h en casa como mucho tras seis días de trabajo.",
         "Weekly rest of 45 h at home after six working days at most.",
         "Descans setmanal de 45 h a casa com a màxim després de sis dies de treball."),
        ("Vida útil restante en destino de al menos dos tercios para el producto más perecedero.",
         "At least two-thirds of shelf life remaining at destination for the most perishable product.",
         "Vida útil restant a destinació d’almenys dos terços per al producte més perible."),
):
    _t(_es, _en, _ca)

# Evaluación: métodos, familias, sensibilidad
for _es, _en, _ca in (
        ("Referencia", "Baseline", "Referència"),
        ("Constructiva", "Constructive", "Constructiva"),
        ("Metaheurística", "Metaheuristic", "Metaheurística"),
        ("Modelo", "Model", "Model"),
        ("Vecino más cercano", "Nearest neighbour", "Veí més proper"),
        ("Barrido angular", "Angular sweep", "Escombratge angular"),
        ("Destruir y reconstruir (LNS)", "Destroy and repair (LNS)", "Destruir i reconstruir (LNS)"),
        ("Cada pedido sale en su propio camión y vuelve. Es el reparto sin planificar.",
         "Each order leaves in its own truck and returns. This is delivery without planning.",
         "Cada comanda surt en el seu propi camió i torna. És el repartiment sense planificar."),
        ("Desde la base va siempre al pedido pendiente más cercano que aún cabe y llega fresco; cuando no cabe "
         "ninguno, vuelve y sale otro camión.",
         "From the base it always goes to the nearest pending order that still fits and arrives fresh; when "
         "none fits, the truck returns and another one sets out.",
         "Des de la base va sempre a la comanda pendent més propera que encara hi cap i arriba fresca; quan "
         "no n’hi cap cap, torna i en surt un altre camió."),
        ("Ordena los destinos por su ángulo alrededor de Mataró, llena camiones en ese orden y después ordena "
         "las paradas de cada uno (Gillett y Miller, 1974).",
         "Sorts the destinations by their angle around Mataró, fills trucks in that order and then sequences "
         "the stops of each one (Gillett and Miller, 1974).",
         "Ordena els destins pel seu angle al voltant de Mataró, omple camions en aquest ordre i després "
         "ordena les parades de cadascun (Gillett i Miller, 1974)."),
        ("Ahorros de Clarke y Wright (1964) sin búsqueda local: la primera fase de Rutia.",
         "Clarke and Wright savings (1964) without local search: the first phase of Rutia.",
         "Estalvis de Clarke i Wright (1964) sense cerca local: la primera fase de Rutia."),
        ("Ahorros de Clarke-Wright seguidos de búsqueda local de vecindad variable (VND). Es el modelo que "
         "genera el plan.",
         "Clarke-Wright savings followed by variable neighbourhood descent (VND) local search. This is the "
         "model that generates the plan.",
         "Estalvis de Clarke-Wright seguits de cerca local de veïnatge variable (VND). És el model que "
         "genera el pla."),
        ("Precio del gasóleo", "Diesel price", "Preu del gasoil"),
        ("Consumo a plena carga", "Consumption at full load", "Consum a càrrega plena"),
        ("Consumo en vacío", "Consumption when empty", "Consum en buit"),
        ("Gasto del equipo de frío", "Reefer unit consumption", "Consum de l’equip de fred"),
        ("Coste del conductor", "Driver cost", "Cost del conductor"),
        ("Coste fijo por salida", "Fixed cost per departure", "Cost fix per sortida"),
        ("Dieta por noche fuera", "Per diem per night away", "Dieta per nit fora"),
        ("Palets por camión", "Pallets per truck", "Palets per camió"),
        ("Frescura mínima exigida", "Minimum freshness required", "Frescor mínima exigida"),
        ("palets", "pallets", "palets"),
):
    _t(_es, _en, _ca)


# ------------------------------------------------------------------ plantillas
_NUM = r"\d+(?:,\d+)?"
_PLANTILLAS: list[tuple[re.Pattern[str], str, str]] = []


def _p(patron: str, en: str, ca: str) -> None:
    """Plantilla con números: los grupos `n…` se reformatean según el idioma; el resto va tal cual."""
    _PLANTILLAS.append((re.compile(patron.replace("NUM", _NUM), re.DOTALL), en, ca))


_p(r"Llega con un (?P<n1>NUM) % de vida útil, por debajo del (?P<n2>NUM) % exigido, incluso en viaje directo\.",
   "Arrives with {n1}% of its shelf life, below the required {n2}%, even on a direct trip.",
   "Arriba amb un {n1} % de vida útil, per sota del {n2} % exigit, fins i tot en viatge directe.")
_p(r"(?P<n1>NUM) km de vuelta en vacío",
   "{n1} km return leg empty", "{n1} km de tornada en buit")
_p(r"(?P<n1>NUM) km de vuelta en vacío · jornada de 10 h para dormir en casa",
   "{n1} km return leg empty · 10 h day to sleep at home",
   "{n1} km de tornada en buit · jornada de 10 h per dormir a casa")
_p(r"(?P<c>.+) · llega con (?P<n1>NUM) de (?P<n2>\d+) días de vida útil",
   "{c} · arrives with {n1} of {n2} days of shelf life",
   "{c} · arriba amb {n1} de {n2} dies de vida útil")
_p(r"Descanso diario hasta las (?P<h>\d{2}:\d{2})", "Daily rest until {h}", "Descans diari fins a les {h}")
_p(r"escenario (?P<n1>\d+) de (?P<n2>\d+)", "scenario {n1} of {n2}", "escenari {n1} de {n2}")

# Normas
_p(r"CE (?P<r>\d+/\d+) · art\. (?P<a>[\d.]+)", "EC {r} · art. {a}", "CE {r} · art. {a}")
_p(r"Directiva (?P<r>\d+/\d+)/CE · art\. (?P<a>[\d.]+)", "Directive {r}/EC · art. {a}",
   "Directiva {r}/CE · art. {a}")

# Límites y valores
_p(r"(?P<n1>NUM) %", "{n1}%", "{n1} %")
_p(r"(?P<n1>NUM) palets", "{n1} pallets", "{n1} palets")
_p(r"(?P<n1>NUM) palets como máximo", "{n1} pallets maximum", "{n1} palets com a màxim")
_p(r"(?P<n1>NUM) % del depósito", "{n1}% of the tank", "{n1} % del dipòsit")
_p(r"(?P<n1>NUM) % como mínimo", "{n1}% minimum", "{n1} % com a mínim")
_p(r"tras (?P<n1>NUM) días como mucho", "after {n1} days at most", "després de {n1} dies com a màxim")
_p(r"(?P<n1>\d+) jornadas de hasta 10 h, todas para dormir en casa\.",
   "{n1} working days of up to 10 h, all to sleep at home.",
   "{n1} jornades de fins a 10 h, totes per dormir a casa.")

# Modelo
_p(r"Distancias y tiempos de camión entre la base y los (?P<n1>\d+) destinos con pedidos, calculados con "
   r"OSRM sobre OpenStreetMap\.",
   "Truck distances and journey times between the base and the {n1} destinations with orders, calculated "
   "with OSRM on OpenStreetMap.",
   "Distàncies i temps de camió entre la base i els {n1} destins amb comandes, calculats amb OSRM sobre "
   "OpenStreetMap.")
_p(r"El camión gasta (?P<n1>NUM) L/100 km vacío y (?P<n2>NUM) con (?P<n3>\d+) palets; en cada tramo se "
   r"interpola con lo que queda a bordo\. El equipo de frío suma (?P<n4>NUM) L/h hasta la última descarga\. "
   r"Descargar pronto lo pesado abarata el resto del viaje\.",
   "The truck burns {n1} L/100 km empty and {n2} with {n3} pallets; on each leg the figure is interpolated "
   "according to the load still on board. The reefer unit adds {n4} L/h until the last drop. Unloading the "
   "heavy loads early makes the rest of the trip cheaper.",
   "El camió gasta {n1} L/100 km buit i {n2} amb {n3} palets; a cada tram s’interpola segons el que queda "
   "a bord. L’equip de fred suma {n4} L/h fins a l’última descàrrega. Descarregar aviat el més pesat "
   "abarateix la resta del viatge.")
_p(r"Capacidad del camión: (?P<n1>\d+) palets enteros\.",
   "Truck capacity: {n1} whole pallets.", "Capacitat del camió: {n1} palets sencers.")
_p(r"Repostaje en una pausa cuando el gasóleo no llega a la base; nunca por debajo del (?P<n1>NUM) %\.",
   "Refuel during a break when the diesel will not reach the base; never below {n1}%.",
   "Repostatge en una pausa quan el gasoil no arriba a la base; mai per sota del {n1} %.")

# Evaluación
_p(r"Parte de un viaje por pedido; en cada iteración retira de 4 a 20 pedidos y los vuelve a colocar donde "
   r"menos cuestan, aceptando a veces empeorar \(recocido simulado\)\. (?P<n1>\d+) iteraciones por pedido\.",
   "Starts from one trip per order; at each iteration it removes 4 to 20 orders and reinserts them where "
   "they cost least, sometimes accepting a worse solution (simulated annealing). {n1} iterations per order.",
   "Parteix d’un viatge per comanda; a cada iteració retira de 4 a 20 comandes i les torna a col·locar on "
   "costen menys, acceptant de vegades empitjorar (recuit simulat). {n1} iteracions per comanda.")

# Calidad: motivo de la corrección de coordenadas
_p(r"Cae en (?P<a>.+?) \((?P<b>[^()]+)\), no en (?P<c>.+)",
   "Falls in {a} ({b}), not in {c}", "Cau a {a} ({b}), no a {c}")
_p(r"En el mar, a (?P<n1>NUM) km de la costa de (?P<c>.+)",
   "At sea, {n1} km off the coast of {c}", "Al mar, a {n1} km de la costa {cd}")

# Errores
_p(r"No existe la ruta (?P<x>.+)", "Route {x} does not exist", "No existeix la ruta {x}")
_p(r"No existe el pedido (?P<x>.+)", "Order {x} does not exist", "No existeix la comanda {x}")
_p(r"No existe el producto (?P<x>.+)", "Product {x} does not exist", "No existeix el producte {x}")
_p(r"La ruta de (?P<x>.+) no cabe en (?P<n1>\d+) días con esta plantilla",
   "The route for {x} does not fit within {n1} days with this driver roster",
   "La ruta de {x} no cap en {n1} dies amb aquesta plantilla")
_p(r"La evaluación ha fallado: (?P<x>.+)", "The evaluation failed: {x}", "L’avaluació ha fallat: {x}")


# ------------------------------------------------------------------- frase
_CERCA = " · cerca de "


def frase(texto: Any, idioma: str) -> Any:
    """Traduce una frase en español al idioma pedido; lo que no se reconoce se devuelve igual."""
    if idioma not in _COL or not isinstance(texto, str) or not texto:
        return texto
    col = _COL[idioma]
    if (fila := _FIJAS.get(texto)) is not None:
        return fila[col]
    if _CERCA in texto:  # paradas de pausa: «… · cerca de <municipio>»
        base, _, lugar = texto.rpartition(_CERCA)
        cerca = f" · near {lugar}" if idioma == "en" else f" · a prop {_de_ca(lugar)}"
        return frase(base, idioma) + cerca
    for patron, en, ca in _PLANTILLAS:
        if (m := patron.fullmatch(texto)) is None:
            continue
        valores = {k: (_num(v, idioma) if k.startswith("n") else v) for k, v in m.groupdict().items()}
        if "c" in valores:
            valores["cd"] = _de_ca(valores["c"])
        return (en if idioma == "en" else ca).format(**valores)
    return texto


# --------------------------------------------------------------- cargas útiles
# Claves cuyo contenido es voluminoso y no lleva prosa (geometría, entregas, series): no se recorren.
_SIN_PROSA = {"tramos", "geometria", "geometriaVuelta", "entregas", "lineasDetalle", "instancias", "traza",
              "curvas", "items", "linea", "porPedido", "mapa", "puntos", "histograma", "rejilla"}
_TEXTO = {"alerta", "motivo", "metodo", "progreso"}


def _filas(filas: Any, campos: tuple[str, ...], idioma: str) -> Any:
    if not isinstance(filas, list):
        return filas
    return [{k: (frase(v, idioma) if k in campos else v) for k, v in f.items()} if isinstance(f, dict) else f
            for f in filas]


def _campo(clave: str, valor: Any, idioma: str) -> Any:
    if clave in _SIN_PROSA:
        return valor
    if clave in _TEXTO:
        return frase(valor, idioma)
    if clave == "paradas":
        return _filas(valor, ("titulo", "detalle"), idioma)
    if clave == "cumplimiento":
        return _filas(valor, ("regla", "norma", "limite", "valor", "nota"), idioma)
    if clave == "convergencia":
        return _filas(valor, ("fase",), idioma)
    if clave == "pasos":
        return _filas(valor, ("titulo", "texto"), idioma)
    if clave == "restricciones" and isinstance(valor, list):
        return [frase(x, idioma) for x in valor]
    if clave == "datos" and isinstance(valor, list):  # calidad.datos (en /resumen es un dict)
        return _filas(valor, ("indicador",), idioma)
    if clave == "metodos" and isinstance(valor, list):  # evaluación (planReal.metodos es un dict)
        return _filas(valor, ("nombre", "familia", "descripcion"), idioma)
    if clave == "sensibilidad" and isinstance(valor, dict):
        return {**valor, "parametros": _filas(valor.get("parametros"), ("nombre", "unidad"), idioma)}
    return _recorrer(valor, idioma)


def _recorrer(obj: Any, idioma: str) -> Any:
    if isinstance(obj, dict):
        return {k: _campo(k, v, idioma) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_recorrer(x, idioma) for x in obj]
    return obj


def traducir(payload: Any, idioma: str) -> Any:
    """Copia de `payload` con la prosa traducida. En español devuelve el mismo objeto, sin tocarlo."""
    if idioma not in _COL:
        return payload
    return _recorrer(payload, idioma)
