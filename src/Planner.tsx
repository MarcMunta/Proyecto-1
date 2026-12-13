import { useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Calculator, Check, Minus, Plus, Warehouse, X } from 'lucide-react';
import {
  ApiError, ESTATICO, simular, useApi,
  type CuadranteConductores, type EscenarioDemo, type EstadoRuta, type Ficha, type Modelo, type Parametros, type PlanResumen, type Regla, type Simulacion,
} from './api';
import { contar, diaCorto, duracion, euros, fechaHora, hora, km, ms, num, pct } from './format';
import { textos, useTextos } from './i18n';
import { Cargado, Code, Detalle, Failure, Fact, Loading, PageTitle, Status, StripHead } from './ui';
import { FleetSection, RiskSection } from './Insights';

type CampoKey = 'flota' | 'conductores' | 'palets_por_camion' | 'unidades_por_palet' | 'frescura_minima' | 'precio_gasoleo'
  | 'consumo_vacio_l_100km' | 'consumo_lleno_l_100km' | 'frio_l_h' | 'coste_conductor_h';
type Etiqueta = { label: string; unit: string };

const T = textos({
  es: {
    ruta: 'ruta', rutas: 'rutas', conductor: 'conductor', conductores: 'conductores', dia: 'día', dias: 'días',
    noche: 'noche', noches: 'noches', camion: 'camión', camiones: 'camiones', viaje: 'viaje', viajes: 'viajes',
    palet: 'palet', palets: 'palets',
    titulo: 'Planificador IA',
    verEvaluacion: 'Ver la evaluación del modelo',
    intro: (envios: string, rutas: string) => `De ${envios} pedidos a ${rutas} rutas: así lo decide la IA.`,
    comoDecide: 'Cómo decide el modelo',
    matriz: (m: string) => `Matriz de carreteras: ${m}`,
    idea: 'Prueba muchas formas de juntar los pedidos en camiones y se queda con la más barata que encuentra, dentro de las normas.',
    fases: [
      { titulo: 'Un camión por pedido', texto: 'El punto de partida, sin optimizar.' },
      { titulo: 'Juntar pedidos', texto: 'Si caben en el mismo camión y sale más barato, viajan juntos.' },
      { titulo: 'Mejorar las paradas', texto: 'Cambia el orden y mueve pedidos mientras baje el coste.' },
    ],
    dibujo: 'Dibujo de ejemplo con cinco pedidos. Las cifras son las del plan real.',
    aprende: (): ReactNode => <>El <a href="#evaluacion">machine learning</a> solo afina el paso 2: qué viajes se juntan primero.</>,
    verPasos: (n: number) => `Ver los ${n} pasos técnicos`,
    enTotal: (p: string) => `−${p}\u00a0% de coste`,
    supuestos: 'Supuestos del plan',
    sinFlota: 'La BBDD no trae flota ni costes: son valores documentados',
    flota: 'Flota',
    flotaValor: (n: number) => `${n} camiones frigoríficos`,
    conductoresFact: 'Conductores',
    conductoresValor: (n: number) => `${n} en plantilla, con turnos de descanso`,
    capacidad: 'Capacidad',
    capacidadValor: (palets: number, u: string) => `${palets} palets · ${u} u.`,
    unidadesPalet: 'Unidades por palet',
    salidaDiaria: 'Salida diaria',
    salidaValor: (h: string) => `${h}:00 desde Mataró`,
    frescuraMinima: 'Frescura mínima',
    consumoCamion: 'Consumo del camión',
    consumoValor: (vacio: string, lleno: string) => `${vacio} L/100 km vacío · ${lleno} lleno`,
    equipoFrio: 'Equipo de frío',
    frioValor: (v: string) => `${v} L/h mientras hay carga`,
    precioGasoleo: 'Precio del gasóleo',
    costeConductor: 'Coste del conductor',
    costeFijo: 'Coste fijo por salida',
    dieta: 'Dieta por noche',
    deposito: 'Depósito',
    depositoValor: (l: string) => `${l} L · reserva del 15 %`,
    descarga: 'Descarga',
    descargaValor: (fija: number, palet: number) => `${fija} min + ${palet} min/palet`,
    normas: 'Normas que cumple el plan',
    normasCuenta: (cumplidas: number, total: number) => `${cumplidas} de ${total}`,
    verNormas: 'Ver la ley y el límite de cada una',
    peorCaso: (rutas: string, conductores: string) => `Cada cifra es el peor caso entre ${rutas} y ${conductores}.`,
    normasResumen: (cumplidas: number, total: number, rutas: string, conductores: string) =>
      `${cumplidas} de ${total} · peor caso en ${rutas} y ${conductores}`,
    cumple: ': cumple',
    noCumple: ': no cumple',
    limite: (l: string) => `límite ${l}`,
    cargandoCuadrante: 'Cargando el cuadrante de conductores…',
    cuadrante: 'Cuadrante de conductores',
    leyenda: 'Leyenda',
    rutaEnCurso: 'Ruta en curso',
    rutaProgramada: 'Ruta programada',
    descansoSemanal: 'Descanso semanal en casa',
    ahora: 'Ahora',
    ahoraHora: (h: string) => `Ahora · ${h}`,
    conductorCol: 'Conductor',
    alVolante: (dias: string, horas: string) => `${dias} · ${horas} h al volante`,
    enCasa: (d: string) => `En casa · ${d}`,
    turnoAria: (ruta: string, conductor: string, sale: string, vuelve: string, noches: string) =>
      `${ruta} con ${conductor}: sale ${sale}, vuelve ${vuelve}, ${noches} fuera.`,
    turnoLectura: (conductor: string, ruta: string, nombre: string, camion: string, sale: string, vuelve: string, noches: string): ReactNode => <>
      <strong>{conductor}</strong> · <Code>{ruta}</Code> {nombre} en {camion} · sale {sale},
      vuelve {vuelve} · {noches} fuera
    </>,
    cuadranteAyuda: (conductores: string, camiones: string) =>
      `${conductores} para ${camiones}: unos conducen mientras otros descansan. Nadie pasa de seis días sin 45 h seguidas en casa.`,
    campos: {
      flota: { label: 'Camiones', unit: 'camiones' },
      conductores: { label: 'Conductores', unit: 'personas' },
      palets_por_camion: { label: 'Palets por camión', unit: 'palets' },
      unidades_por_palet: { label: 'Unidades por palet', unit: 'u.' },
      frescura_minima: { label: 'Frescura mínima', unit: '%' },
      precio_gasoleo: { label: 'Precio del gasóleo', unit: '€/L' },
      consumo_vacio_l_100km: { label: 'Consumo en vacío', unit: 'L/100 km' },
      consumo_lleno_l_100km: { label: 'Consumo a plena carga', unit: 'L/100 km' },
      frio_l_h: { label: 'Equipo de frío', unit: 'L/h' },
      coste_conductor_h: { label: 'Coste del conductor', unit: '€/h' },
    } as Record<CampoKey, Etiqueta>,
    bajar: (l: string) => `Bajar ${l}`,
    subir: (l: string) => `Subir ${l}`,
    rango: (min: string, max: string) => `De ${min} a ${max}`,
    cargaViajes: 'Carga y vueltas',
    cargaFrase: (palets: string, viajes: string, min: string) => `${palets} palets en ${viajes}. Con menos de ${min} no cabrían.`,
    llenado: 'Camión lleno al salir',
    kmCarga: 'Kilómetros con carga',
    vacio: (p: string) => `vacío ${p}`,
    vueltaFrase: 'La vuelta es en vacío: los datos no traen mercancía de regreso.',
    verCarga: 'Ver palets, gasóleo y reparto',
    paletsRepartir: 'Palets a repartir',
    capacidadCamion: 'Capacidad por camión',
    viajesLlenos: 'Viajes con los camiones llenos',
    comoMinimo: (n: string) => `${n} como mínimo`,
    viajesPlan: 'Viajes del plan',
    viajesPlanValor: (n: string, carga: string) => `${n} · carga media ${carga}`,
    vueltaVacio: 'Vuelta en vacío',
    vueltaValor: (vacio: string, total: string, p: string) => `${vacio} de ${total} (${p})`,
    gasoleoPlan: 'Gasóleo del plan',
    gasoleoValor: (l: string, p: string) => `${l} L · ${p} para el frío`,
    entreYY: (a: number, b: number) => `entre ${a} y ${b}`,
    notaCarga: (menor: number, mayor: number, porCamion: string, capacidad: number) =>
      `Cada envío ocupa entre ${menor} y ${mayor} palets y no se parte: en un camión caben ${porCamion}. `
      + `Dos destinos cercanos, como A Coruña y Pontevedra, solo comparten camión si suman ${capacidad} palets o menos. `
      + 'Lo más pesado se descarga pronto, porque un camión lleno gasta más que uno vacío.',
    escenarioNoCalculado: 'El escenario no se ha podido calcular.',
    literal: 'Supuestos literales del enunciado',
    literalAyuda: 'Coste por kilómetro y velocidad media constantes, en lugar del modelo de gasóleo, conductor y normas de velocidad',
    costeKm: 'Coste por km', velocidad: 'Velocidad media',
    probar: 'Probar un escenario',
    replanifica: 'El modelo vuelve a planificar los 133 pedidos con estos valores',
    calculando: 'Calculando…',
    calcular: 'Calcular escenario',
    restablecer: 'Restablecer',
    planificando: 'Planificando de nuevo los envíos… puede tardar unos segundos.',
    masOpciones: (n: number) => `Más opciones (${n})`,
    costariaMas: (e: string) => `Costaría ${e} más que el plan actual.`,
    costariaMenos: (e: string) => `Costaría ${e} menos que el plan actual.`,
    costariaIgual: 'Costaría lo mismo que el plan actual.',
    verIndicadores: 'Ver el resto de indicadores',
    verSupuestos: (n: number) => `Ver los ${n} valores`,
    comparacion: 'Comparación del escenario',
    indicador: 'Indicador',
    planActual: 'Plan actual',
    escenario: 'Escenario',
    cambio: 'Cambio',
    fRutas: 'Rutas',
    fDistancia: 'Distancia',
    fCosteTotal: 'Coste total',
    fHorasVolante: 'Horas al volante',
    fNochesFuera: 'Noches fuera',
    fKmVacio: 'Km de vuelta en vacío',
    fRepostajes: 'Repostajes',
    fNormas: 'Normas cumplidas',
    fOcupacion: 'Ocupación media',
    fFrescura: 'Frescura mínima',
    fUmbral: 'Entregas bajo el umbral',
    deTotal: (v: string, total: number) => `${v} de ${total}`,
    notaEscenario: (ultima: string, actual: string, conductores: string, flota: string, media: string) =>
      `Última llegada a la base: ${ultima} (plan actual: ${actual}). `
      + `Con ${conductores} conductores y ${flota} camiones, el plan sigue dentro de la ley: si faltan personas, las salidas se retrasan en lugar de saltarse descansos. `
      + `Duración media por ruta: ${media}.`,
    alertas: (n: number) => `${n} ${n === 1 ? 'ruta no cumple' : 'rutas no cumplen'} la frescura mínima ni yendo directas`,
    precalculados: 'Escenarios precalculados',
    demoNota: 'Demo estática: aquí el modelo no puede volver a planificar. Elige un escenario ya calculado o arranca la API local para probar otros valores.',
    presets: {
      'flota-7': '7 camiones', 'flota-12': '12 camiones', 'conductores-8': '8 conductores', 'palets-24': 'Camiones de 24 palets',
      enunciado: 'Enunciado: 1,10 €/km y 70 km/h', 'frescura-90': 'Frescura mínima del 90 %', 'gasoleo-180': 'Gasóleo a 1,80 €/L', 'conductor-32': 'Conductor a 32 €/h',
    } as Record<string, string>,
  },
  en: {
    ruta: 'route', rutas: 'routes', conductor: 'driver', conductores: 'drivers', dia: 'day', dias: 'days',
    noche: 'night', noches: 'nights', camion: 'truck', camiones: 'trucks', viaje: 'trip', viajes: 'trips',
    palet: 'pallet', palets: 'pallets',
    titulo: 'AI planner',
    verEvaluacion: 'View the model evaluation',
    intro: (envios: string, rutas: string) => `From ${envios} orders to ${rutas} routes: this is how the AI decides.`,
    comoDecide: 'How the model decides',
    matriz: (m: string) => `Road matrix: ${m}`,
    idea: 'It tries many ways of grouping the orders into trucks and keeps the cheapest one it finds, within the rules.',
    fases: [
      { titulo: 'One truck per order', texto: 'The starting point, not optimised.' },
      { titulo: 'Group orders', texto: 'If they fit in the same truck and it is cheaper, they travel together.' },
      { titulo: 'Improve the stops', texto: 'It changes the sequence and moves orders while the cost keeps falling.' },
    ],
    dibujo: 'Example drawing with five orders. The figures are those of the real plan.',
    aprende: (): ReactNode => <><a href="#evaluacion">Machine learning</a> only fine-tunes step 2: which trips are joined first.</>,
    verPasos: (n: number) => `See the ${n} technical steps`,
    enTotal: (p: string) => `−${p}% in cost`,
    supuestos: 'Plan assumptions',
    sinFlota: 'The database holds no fleet or cost data: these are documented values',
    flota: 'Fleet',
    flotaValor: (n: number) => `${n} refrigerated trucks`,
    conductoresFact: 'Drivers',
    conductoresValor: (n: number) => `${n} on staff, with rest rotas`,
    capacidad: 'Capacity',
    capacidadValor: (palets: number, u: string) => `${palets} pallets · ${u} units`,
    unidadesPalet: 'Units per pallet',
    salidaDiaria: 'Daily departure',
    salidaValor: (h: string) => `${h}:00 from Mataró`,
    frescuraMinima: 'Minimum freshness',
    consumoCamion: 'Truck fuel consumption',
    consumoValor: (vacio: string, lleno: string) => `${vacio} L/100 km empty · ${lleno} loaded`,
    equipoFrio: 'Reefer unit',
    frioValor: (v: string) => `${v} L/h while carrying a load`,
    precioGasoleo: 'Diesel price',
    costeConductor: 'Driver cost',
    costeFijo: 'Fixed cost per departure',
    dieta: 'Overnight allowance',
    deposito: 'Fuel tank',
    depositoValor: (l: string) => `${l} L · 15 % reserve`,
    descarga: 'Unloading',
    descargaValor: (fija: number, palet: number) => `${fija} min + ${palet} min/pallet`,
    normas: 'Rules the plan meets',
    normasCuenta: (cumplidas: number, total: number) => `${cumplidas} of ${total}`,
    verNormas: 'See the law and the limit for each one',
    peorCaso: (rutas: string, conductores: string) => `Each figure is the worst case across ${rutas} and ${conductores}.`,
    normasResumen: (cumplidas: number, total: number, rutas: string, conductores: string) =>
      `${cumplidas} of ${total} · worst case across ${rutas} and ${conductores}`,
    cumple: ': met',
    noCumple: ': not met',
    limite: (l: string) => `limit ${l}`,
    cargandoCuadrante: 'Loading the driver roster…',
    cuadrante: 'Driver roster',
    leyenda: 'Key',
    rutaEnCurso: 'Route in progress',
    rutaProgramada: 'Scheduled route',
    descansoSemanal: 'Weekly rest at home',
    ahora: 'Now',
    ahoraHora: (h: string) => `Now · ${h}`,
    conductorCol: 'Driver',
    alVolante: (dias: string, horas: string) => `${dias} · ${horas} h driving`,
    enCasa: (d: string) => `At home · ${d}`,
    turnoAria: (ruta: string, conductor: string, sale: string, vuelve: string, noches: string) =>
      `${ruta} with ${conductor}: departs ${sale}, returns ${vuelve}, ${noches} away.`,
    turnoLectura: (conductor: string, ruta: string, nombre: string, camion: string, sale: string, vuelve: string, noches: string): ReactNode => <>
      <strong>{conductor}</strong> · <Code>{ruta}</Code> {nombre} in {camion} · departs {sale},
      returns {vuelve} · {noches} away
    </>,
    cuadranteAyuda: (conductores: string, camiones: string) =>
      `${conductores} for ${camiones}: some drive while others rest. No one goes beyond six days without 45 hours in a row at home.`,
    campos: {
      flota: { label: 'Trucks', unit: 'trucks' },
      conductores: { label: 'Drivers', unit: 'people' },
      palets_por_camion: { label: 'Pallets per truck', unit: 'pallets' },
      unidades_por_palet: { label: 'Units per pallet', unit: 'units' },
      frescura_minima: { label: 'Minimum freshness', unit: '%' },
      precio_gasoleo: { label: 'Diesel price', unit: '€/L' },
      consumo_vacio_l_100km: { label: 'Empty consumption', unit: 'L/100 km' },
      consumo_lleno_l_100km: { label: 'Fully loaded consumption', unit: 'L/100 km' },
      frio_l_h: { label: 'Reefer unit', unit: 'L/h' },
      coste_conductor_h: { label: 'Driver cost', unit: '€/h' },
    } as Record<CampoKey, Etiqueta>,
    bajar: (l: string) => `Decrease ${l}`,
    subir: (l: string) => `Increase ${l}`,
    rango: (min: string, max: string) => `From ${min} to ${max}`,
    cargaViajes: 'Loads and return legs',
    cargaFrase: (palets: string, viajes: string, min: string) => `${palets} pallets in ${viajes}. With fewer than ${min} they would not fit.`,
    llenado: 'How full trucks leave',
    kmCarga: 'Kilometres with a load',
    vacio: (p: string) => `empty ${p}`,
    vueltaFrase: 'Trucks come back empty: the data has no return loads.',
    verCarga: 'See pallets, diesel and loading',
    paletsRepartir: 'Pallets to deliver',
    capacidadCamion: 'Capacity per truck',
    viajesLlenos: 'Trips with full trucks',
    comoMinimo: (n: string) => `${n} at minimum`,
    viajesPlan: 'Trips in the plan',
    viajesPlanValor: (n: string, carga: string) => `${n} · average load ${carga}`,
    vueltaVacio: 'Empty return leg',
    vueltaValor: (vacio: string, total: string, p: string) => `${vacio} of ${total} (${p})`,
    gasoleoPlan: 'Diesel in the plan',
    gasoleoValor: (l: string, p: string) => `${l} L · ${p} for refrigeration`,
    entreYY: (a: number, b: number) => `between ${a} and ${b}`,
    notaCarga: (menor: number, mayor: number, porCamion: string, capacidad: number) =>
      `Each shipment takes between ${menor} and ${mayor} pallets and cannot be split: a truck fits ${porCamion}. `
      + `Two nearby destinations, such as A Coruña and Pontevedra, only share a truck if they add up to ${capacidad} pallets or fewer. `
      + 'The heaviest goods are unloaded early, because a full truck burns more than an empty one.',
    escenarioNoCalculado: 'The scenario could not be calculated.',
    literal: 'Literal assumptions of the brief',
    literalAyuda: 'Constant cost per kilometre and average speed, instead of the diesel, driver and speed-rule model',
    costeKm: 'Cost per km', velocidad: 'Average speed',
    probar: 'Try a scenario',
    replanifica: 'The model replans all 133 orders with these values',
    calculando: 'Calculating…',
    calcular: 'Calculate scenario',
    restablecer: 'Reset',
    planificando: 'Replanning the shipments… this may take a few seconds.',
    masOpciones: (n: number) => `More options (${n})`,
    costariaMas: (e: string) => `It would cost ${e} more than the current plan.`,
    costariaMenos: (e: string) => `It would cost ${e} less than the current plan.`,
    costariaIgual: 'It would cost the same as the current plan.',
    verIndicadores: 'See the other indicators',
    verSupuestos: (n: number) => `See the ${n} values`,
    comparacion: 'Scenario comparison',
    indicador: 'Indicator',
    planActual: 'Current plan',
    escenario: 'Scenario',
    cambio: 'Change',
    fRutas: 'Routes',
    fDistancia: 'Distance',
    fCosteTotal: 'Total cost',
    fHorasVolante: 'Driving hours',
    fNochesFuera: 'Nights away',
    fKmVacio: 'Empty return km',
    fRepostajes: 'Refuelling stops',
    fNormas: 'Rules met',
    fOcupacion: 'Average load factor',
    fFrescura: 'Minimum freshness',
    fUmbral: 'Deliveries below the threshold',
    deTotal: (v: string, total: number) => `${v} of ${total}`,
    notaEscenario: (ultima: string, actual: string, conductores: string, flota: string, media: string) =>
      `Last arrival at the base: ${ultima} (current plan: ${actual}). `
      + `With ${conductores} drivers and ${flota} trucks, the plan stays within the law: if there are too few people, departures are delayed rather than skipping rest periods. `
      + `Average duration per route: ${media}.`,
    alertas: (n: number) => `${n} ${n === 1 ? 'route does' : 'routes do'} not meet the minimum freshness even when going direct`,
    precalculados: 'Precomputed scenarios',
    demoNota: 'Static demo: the model cannot re-plan here. Pick a scenario that has already been calculated, or start the local API to try other values.',
    presets: {
      'flota-7': '7 trucks', 'flota-12': '12 trucks', 'conductores-8': '8 drivers', 'palets-24': '24-pallet trucks',
      enunciado: 'Brief: €1.10/km and 70 km/h', 'frescura-90': '90 % minimum freshness', 'gasoleo-180': 'Diesel at €1.80/L', 'conductor-32': 'Driver at €32/h',
    } as Record<string, string>,
  },
  ca: {
    ruta: 'ruta', rutas: 'rutes', conductor: 'conductor', conductores: 'conductors', dia: 'dia', dias: 'dies',
    noche: 'nit', noches: 'nits', camion: 'camió', camiones: 'camions', viaje: 'viatge', viajes: 'viatges',
    palet: 'palet', palets: 'palets',
    titulo: 'Planificador IA',
    verEvaluacion: 'Mostra l’avaluació del model',
    intro: (envios: string, rutas: string) => `De ${envios} comandes a ${rutas} rutes: així ho decideix la IA.`,
    comoDecide: 'Com decideix el model',
    matriz: (m: string) => `Matriu de carreteres: ${m}`,
    idea: 'Prova moltes maneres d’ajuntar les comandes en camions i es queda amb la més barata que troba, dins de les normes.',
    fases: [
      { titulo: 'Un camió per comanda', texto: 'El punt de partida, sense optimitzar.' },
      { titulo: 'Ajuntar comandes', texto: 'Si caben al mateix camió i surt més barat, viatgen juntes.' },
      { titulo: 'Millorar les parades', texto: 'Canvia l’ordre i mou comandes mentre baixi el cost.' },
    ],
    dibujo: 'Dibuix d’exemple amb cinc comandes. Les xifres són les del pla real.',
    aprende: (): ReactNode => <>El <a href="#evaluacion">machine learning</a> només afina el pas 2: quins viatges s’ajunten primer.</>,
    verPasos: (n: number) => `Mostra els ${n} passos tècnics`,
    enTotal: (p: string) => `−${p}\u00a0% de cost`,
    supuestos: 'Supòsits del pla',
    sinFlota: 'La BBDD no inclou flota ni costos: són valors documentats',
    flota: 'Flota',
    flotaValor: (n: number) => `${n} camions frigorífics`,
    conductoresFact: 'Conductors',
    conductoresValor: (n: number) => `${n} en plantilla, amb torns de descans`,
    capacidad: 'Capacitat',
    capacidadValor: (palets: number, u: string) => `${palets} palets · ${u} u.`,
    unidadesPalet: 'Unitats per palet',
    salidaDiaria: 'Sortida diària',
    salidaValor: (h: string) => `${h}:00 des de Mataró`,
    frescuraMinima: 'Frescor mínima',
    consumoCamion: 'Consum del camió',
    consumoValor: (vacio: string, lleno: string) => `${vacio} L/100 km buit · ${lleno} ple`,
    equipoFrio: 'Equip de fred',
    frioValor: (v: string) => `${v} L/h mentre hi ha càrrega`,
    precioGasoleo: 'Preu del gasoil',
    costeConductor: 'Cost del conductor',
    costeFijo: 'Cost fix per sortida',
    dieta: 'Dieta per nit',
    deposito: 'Dipòsit',
    depositoValor: (l: string) => `${l} L · reserva del 15 %`,
    descarga: 'Descàrrega',
    descargaValor: (fija: number, palet: number) => `${fija} min + ${palet} min/palet`,
    normas: 'Normes que compleix el pla',
    normasCuenta: (cumplidas: number, total: number) => `${cumplidas} de ${total}`,
    verNormas: 'Mostra la llei i el límit de cadascuna',
    peorCaso: (rutas: string, conductores: string) => `Cada xifra és el pitjor cas entre ${rutas} i ${conductores}.`,
    normasResumen: (cumplidas: number, total: number, rutas: string, conductores: string) =>
      `${cumplidas} de ${total} · pitjor cas en ${rutas} i ${conductores}`,
    cumple: ': compleix',
    noCumple: ': no compleix',
    limite: (l: string) => `límit ${l}`,
    cargandoCuadrante: 'Carregant el quadrant de conductors…',
    cuadrante: 'Quadrant de conductors',
    leyenda: 'Llegenda',
    rutaEnCurso: 'Ruta en curs',
    rutaProgramada: 'Ruta programada',
    descansoSemanal: 'Descans setmanal a casa',
    ahora: 'Ara',
    ahoraHora: (h: string) => `Ara · ${h}`,
    conductorCol: 'Conductor',
    alVolante: (dias: string, horas: string) => `${dias} · ${horas} h al volant`,
    enCasa: (d: string) => `A casa · ${d}`,
    turnoAria: (ruta: string, conductor: string, sale: string, vuelve: string, noches: string) =>
      `${ruta} amb ${conductor}: surt ${sale}, torna ${vuelve}, ${noches} fora.`,
    turnoLectura: (conductor: string, ruta: string, nombre: string, camion: string, sale: string, vuelve: string, noches: string): ReactNode => <>
      <strong>{conductor}</strong> · <Code>{ruta}</Code> {nombre} amb {camion} · surt {sale},
      torna {vuelve} · {noches} fora
    </>,
    cuadranteAyuda: (conductores: string, camiones: string) =>
      `${conductores} per a ${camiones}: uns condueixen mentre els altres descansen. Ningú passa de sis dies sense 45 h seguides a casa.`,
    campos: {
      flota: { label: 'Camions', unit: 'camions' },
      conductores: { label: 'Conductors', unit: 'persones' },
      palets_por_camion: { label: 'Palets per camió', unit: 'palets' },
      unidades_por_palet: { label: 'Unitats per palet', unit: 'u.' },
      frescura_minima: { label: 'Frescor mínima', unit: '%' },
      precio_gasoleo: { label: 'Preu del gasoil', unit: '€/L' },
      consumo_vacio_l_100km: { label: 'Consum en buit', unit: 'L/100 km' },
      consumo_lleno_l_100km: { label: 'Consum a plena càrrega', unit: 'L/100 km' },
      frio_l_h: { label: 'Equip de fred', unit: 'L/h' },
      coste_conductor_h: { label: 'Cost del conductor', unit: '€/h' },
    } as Record<CampoKey, Etiqueta>,
    bajar: (l: string) => `Baixar ${l}`,
    subir: (l: string) => `Pujar ${l}`,
    rango: (min: string, max: string) => `De ${min} a ${max}`,
    cargaViajes: 'Càrrega i tornades',
    cargaFrase: (palets: string, viajes: string, min: string) => `${palets} palets en ${viajes}. Amb menys de ${min} no hi cabrien.`,
    llenado: 'Camió ple en sortir',
    kmCarga: 'Quilòmetres amb càrrega',
    vacio: (p: string) => `buit ${p}`,
    vueltaFrase: 'La tornada és en buit: les dades no inclouen mercaderia de retorn.',
    verCarga: 'Mostra palets, gasoil i repartiment',
    paletsRepartir: 'Palets a repartir',
    capacidadCamion: 'Capacitat per camió',
    viajesLlenos: 'Viatges amb els camions plens',
    comoMinimo: (n: string) => `${n} com a mínim`,
    viajesPlan: 'Viatges del pla',
    viajesPlanValor: (n: string, carga: string) => `${n} · càrrega mitjana ${carga}`,
    vueltaVacio: 'Tornada en buit',
    vueltaValor: (vacio: string, total: string, p: string) => `${vacio} de ${total} (${p})`,
    gasoleoPlan: 'Gasoil del pla',
    gasoleoValor: (l: string, p: string) => `${l} L · ${p} per al fred`,
    entreYY: (a: number, b: number) => `entre ${a} i ${b}`,
    notaCarga: (menor: number, mayor: number, porCamion: string, capacidad: number) =>
      `Cada enviament ocupa entre ${menor} i ${mayor} palets i no es parteix: en un camió en caben ${porCamion}. `
      + `Dues destinacions properes, com A Coruña i Pontevedra, només comparteixen camió si sumen ${capacidad} palets o menys. `
      + 'El més pesant es descarrega aviat, perquè un camió ple gasta més que un de buit.',
    escenarioNoCalculado: 'No s’ha pogut calcular l’escenari.',
    literal: 'Supòsits literals de l’enunciat',
    literalAyuda: 'Cost per quilòmetre i velocitat mitjana constants, en lloc del model de gasoil, conductor i normes de velocitat',
    costeKm: 'Cost per km', velocidad: 'Velocitat mitjana',
    probar: 'Prova un escenari',
    replanifica: 'El model torna a planificar les 133 comandes amb aquests valors',
    calculando: 'Calculant…',
    calcular: 'Calcula l’escenari',
    restablecer: 'Restableix',
    planificando: 'Tornant a planificar els enviaments… pot trigar uns segons.',
    masOpciones: (n: number) => `Més opcions (${n})`,
    costariaMas: (e: string) => `Costaria ${e} més que el pla actual.`,
    costariaMenos: (e: string) => `Costaria ${e} menys que el pla actual.`,
    costariaIgual: 'Costaria el mateix que el pla actual.',
    verIndicadores: 'Mostra la resta d’indicadors',
    verSupuestos: (n: number) => `Mostra els ${n} valors`,
    comparacion: 'Comparació de l’escenari',
    indicador: 'Indicador',
    planActual: 'Pla actual',
    escenario: 'Escenari',
    cambio: 'Canvi',
    fRutas: 'Rutes',
    fDistancia: 'Distància',
    fCosteTotal: 'Cost total',
    fHorasVolante: 'Hores al volant',
    fNochesFuera: 'Nits fora',
    fKmVacio: 'Km de tornada en buit',
    fRepostajes: 'Repostatges',
    fNormas: 'Normes complertes',
    fOcupacion: 'Ocupació mitjana',
    fFrescura: 'Frescor mínima',
    fUmbral: 'Lliuraments sota el llindar',
    deTotal: (v: string, total: number) => `${v} de ${total}`,
    notaEscenario: (ultima: string, actual: string, conductores: string, flota: string, media: string) =>
      `Última arribada a la base: ${ultima} (pla actual: ${actual}). `
      + `Amb ${conductores} conductors i ${flota} camions, el pla continua dins de la llei: si falten persones, les sortides s’endarrereixen en lloc de saltar-se descansos. `
      + `Durada mitjana per ruta: ${media}.`,
    alertas: (n: number) => `${n} ${n === 1 ? 'ruta no compleix' : 'rutes no compleixen'} la frescor mínima ni anant directes`,
    precalculados: 'Escenaris precalculats',
    demoNota: 'Demo estàtica: aquí el model no pot tornar a planificar. Tria un escenari ja calculat o engega l’API local per provar altres valors.',
    presets: {
      'flota-7': '7 camions', 'flota-12': '12 camions', 'conductores-8': '8 conductors', 'palets-24': 'Camions de 24 palets',
      enunciado: 'Enunciat: 1,10 €/km i 70 km/h', 'frescura-90': 'Frescor mínima del 90 %', 'gasoleo-180': 'Gasoli a 1,80 €/L', 'conductor-32': 'Conductor a 32 €/h',
    } as Record<string, string>,
  },
});

export function Planner() {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const modelo = useApi<Modelo>('/modelo', intento);
  return (
    <Cargado carga={modelo} onRetry={() => setIntento((value) => value + 1)} tall>
      {(datos) => <>
        <PageTitle title={t.titulo} action={<a className="button button--quiet" href="#evaluacion">{t.verEvaluacion}</a>}>
          {t.intro(num(datos.resumen.envios), num(datos.resumen.rutas))}
        </PageTitle>
        <section className="sheet" aria-labelledby="como">
          <StripHead id="como" title={t.comoDecide}>
            <span className="strip-figure">{t.enTotal(num(datos.comparacion.ahorroPct, 1))}</span>
          </StripHead>
          <p className="answer">{t.idea}</p>
          <Phases fases={datos.convergencia} />
          <p className="ledger-note">
            {t.dibujo}
            {((datos.parametros.ahorro_lambda ?? 1) !== 1 || (datos.parametros.ahorro_mu ?? 0) !== 0) && <>{' '}{t.aprende()}</>}
          </p>
          <Detalle label={t.verPasos(datos.pasos.length)}>
            <ol className="steps">
              {datos.pasos.map((paso) => (
                <li key={paso.titulo}><strong>{paso.titulo}</strong><p>{paso.texto}</p></li>
              ))}
            </ol>
            <p className="ledger-note">{t.matriz(datos.matriz === 'osrm' ? 'OSRM' : datos.matriz)}</p>
          </Detalle>
        </section>
        <div className="planner-grid">
          <Loads resumen={datos.resumen} capacidad={datos.parametros.palets_por_camion} />
          <Rules reglas={datos.cumplimiento} rutas={datos.resumen.rutas} conductores={datos.resumen.conductores} />
        </div>
        <DriverRoster />
        <FleetSection />
        <RiskSection />
        <Scenario parametros={datos.parametros} />
        <section className="sheet" aria-labelledby="supuestos">
          <StripHead id="supuestos" title={t.supuestos}>
            <span>{t.sinFlota}</span>
          </StripHead>
          <Detalle label={t.verSupuestos(14)}>
            <dl className="facts-grid">
              <Fact label={t.flota} value={t.flotaValor(datos.parametros.flota)} />
              <Fact label={t.conductoresFact} value={t.conductoresValor(datos.parametros.conductores)} />
              <Fact label={t.capacidad} value={t.capacidadValor(datos.parametros.palets_por_camion, num(datos.parametros.capacidad_unidades))} />
              <Fact label={t.unidadesPalet} value={num(datos.parametros.unidades_por_palet)} />
              <Fact label={t.salidaDiaria} value={t.salidaValor(String(datos.parametros.hora_salida).padStart(2, '0'))} />
              <Fact label={t.frescuraMinima} value={pct(datos.parametros.frescura_minima, 1)} />
              <Fact label={t.consumoCamion} value={t.consumoValor(num(datos.parametros.consumo_vacio_l_100km), num(datos.parametros.consumo_lleno_l_100km))} />
              <Fact label={t.equipoFrio} value={t.frioValor(num(datos.parametros.frio_l_h, 1))} />
              <Fact label={t.precioGasoleo} value={`${euros(datos.parametros.precio_gasoleo, true)}/L`} />
              <Fact label={t.costeConductor} value={`${euros(datos.parametros.coste_conductor_h)}/h`} />
              <Fact label={t.costeFijo} value={euros(datos.parametros.coste_fijo_salida)} />
              <Fact label={t.dieta} value={euros(datos.parametros.dieta_noche)} />
              <Fact label={t.deposito} value={t.depositoValor(num(datos.parametros.deposito_l))} />
              <Fact label={t.descarga} value={t.descargaValor(datos.parametros.descarga_fija_min, datos.parametros.descarga_min_palet)} />
            </dl>
          </Detalle>
        </section>
      </>}
    </Cargado>
  );
}

/** Cada regla medida sobre el plan: el valor es el peor caso de todas las rutas y conductores. */
export function Compliance({ reglas, rutas, conductores }: { reglas: Regla[]; rutas: number; conductores: number }) {
  const t = useTextos(T);
  const cumplidas = reglas.filter((regla) => regla.cumple).length;
  return <>
    <h3 className="sheet-subhead">
      {t.normas}
      <span>{t.normasResumen(cumplidas, reglas.length, contar(rutas, t.ruta, t.rutas), contar(conductores, t.conductor, t.conductores))}</span>
    </h3>
    <RuleList reglas={reglas} />
  </>;
}

/** En el planificador basta con saber qué normas se cumplen; la ley y el límite van plegados. */
function Rules({ reglas, rutas, conductores }: { reglas: Regla[]; rutas: number; conductores: number }) {
  const t = useTextos(T);
  return (
    <section className="sheet" aria-labelledby="normas">
      <StripHead id="normas" title={t.normas}>
        <span className="strip-figure">{t.normasCuenta(reglas.filter((regla) => regla.cumple).length, reglas.length)}</span>
      </StripHead>
      <ul className="rule-names">
        {reglas.map((regla) => (
          <li key={regla.id} data-cumple={regla.cumple}>
            <RuleMark cumple={regla.cumple} />
            <span>{regla.regla}<span className="sr-only">{regla.cumple ? t.cumple : t.noCumple}</span></span>
          </li>
        ))}
      </ul>
      <Detalle label={t.verNormas}>
        <p className="ledger-note">{t.peorCaso(contar(rutas, t.ruta, t.rutas), contar(conductores, t.conductor, t.conductores))}</p>
        <RuleList reglas={reglas} />
      </Detalle>
    </section>
  );
}

function RuleMark({ cumple }: { cumple: boolean }) {
  return (
    <span className="compliance-mark" aria-hidden="true">
      {cumple ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
    </span>
  );
}

function RuleList({ reglas }: { reglas: Regla[] }) {
  const t = useTextos(T);
  return (
    <ul className="compliance">
      {reglas.map((regla) => (
        <li key={regla.id} data-cumple={regla.cumple}>
          <RuleMark cumple={regla.cumple} />
          <span className="compliance-rule">
            <strong>{regla.regla}<span className="sr-only">{regla.cumple ? t.cumple : t.noCumple}</span></strong>
            <small>{regla.norma}{regla.nota && ` · ${regla.nota}`}</small>
          </span>
          <span className="compliance-value"><strong>{regla.valor}</strong><small>{t.limite(regla.limite)}</small></span>
        </li>
      ))}
    </ul>
  );
}

const DAY = 86_400_000;
const startOfDay = (time: number) => { const d = new Date(time); d.setHours(0, 0, 0, 0); return d.getTime(); };
const estadoRuta = (salida: string, llegada: string, referencia: string): EstadoRuta =>
  ms(llegada) <= ms(referencia) ? 'Completada' : ms(salida) <= ms(referencia) ? 'En ruta' : 'Programada';

/** Cuadrante: cada conductor es un canal; sus rutas y sus descansos semanales en casa, a escala. */
function DriverRoster() {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const carga = useApi<CuadranteConductores>('/conductores', intento);
  return (
    <Cargado carga={carga} onRetry={() => setIntento((value) => value + 1)} label={t.cargandoCuadrante}>
      {(datos) => <RosterChart datos={datos} />}
    </Cargado>
  );
}

function RosterChart({ datos }: { datos: CuadranteConductores }) {
  const t = useTextos(T);
  const [active, setActive] = useState<string | null>(null);
  const headingId = useId();
  const readoutId = useId();
  const chart = useMemo(() => {
    const start = startOfDay(ms(datos.inicio));
    const end = startOfDay(ms(datos.fin)) + DAY;
    const days = Math.round((end - start) / DAY);
    const x = (iso: string) => Math.min(1, Math.max(0, (ms(iso) - start) / (end - start)));
    const scale = Array.from({ length: days }, (_, index) => new Date(start + index * DAY).toISOString());
    return { x, days, scale };
  }, [datos]);
  const enRuta = datos.conductores.filter((c) => c.rutas.length).length;
  const turnos = datos.conductores.flatMap((c) => c.rutas.map((ruta) => ({ ...ruta, conductor: c.nombre })));
  const focus = turnos.find((turno) => turno.ruta === active);

  return (
    <section className="recorder roster" aria-labelledby={headingId}>
      <header className="recorder-head">
        <h2 id={headingId}>{t.cuadrante}</h2>
        <ul className="recorder-legend" aria-label={t.leyenda}>
          <li><i className="legend-trace legend-trace--road" aria-hidden="true" />{t.rutaEnCurso}</li>
          <li><i className="legend-trace" aria-hidden="true" />{t.rutaProgramada}</li>
          <li><i className="legend-rest" aria-hidden="true" />{t.descansoSemanal}</li>
          <li><i className="legend-now" aria-hidden="true" />{t.ahora}</li>
        </ul>
      </header>
      <div className="recorder-scroll">
        <div className="recorder-chart" style={{ '--days': chart.days, '--now': chart.x(datos.referencia) } as CSSProperties}>
          <div className="recorder-row recorder-row--scale" aria-hidden="true">
            <span className="channel-label">{t.conductorCol}</span>
            <span className="channel-track recorder-scale">
              {chart.scale.map((day) => <span key={day} className="scale-day">{diaCorto(day)}</span>)}
            </span>
          </div>
          <ol className="recorder-channels">
            {datos.conductores.map((conductor) => (
              <li key={conductor.nombre} className="recorder-row" data-active={focus?.conductor === conductor.nombre || undefined}>
                <span className="channel-label">
                  <strong>{conductor.nombre}</strong>
                  <small>{t.alVolante(contar(conductor.diasTrabajados, t.dia, t.dias), num(conductor.horasConduccion))}</small>
                </span>
                <span className="channel-track">
                  {conductor.descansosSemanales.map((descanso) => {
                    const left = chart.x(descanso.inicio);
                    const horas = (ms(descanso.fin) - ms(descanso.inicio)) / 3_600_000;
                    return (
                      <span key={descanso.inicio} className="rest-span"
                        style={{ insetInlineStart: `${left * 100}%`, inlineSize: `${(chart.x(descanso.fin) - left) * 100}%` }}>
                        <span className="trace-label">{t.enCasa(duracion(horas))}</span>
                      </span>
                    );
                  })}
                  {conductor.rutas.map((turno) => {
                    const left = chart.x(turno.salida);
                    return (
                      <a key={turno.ruta} href={`#rutas/${turno.ruta}`} className="trace"
                        data-estado={estadoRuta(turno.salida, turno.llegada, datos.referencia)}
                        aria-describedby={readoutId}
                        aria-label={t.turnoAria(turno.ruta, conductor.nombre, fechaHora(turno.salida), fechaHora(turno.llegada), contar(turno.noches, t.noche, t.noches))}
                        style={{ insetInlineStart: `${left * 100}%`, inlineSize: `${(chart.x(turno.llegada) - left) * 100}%` }}
                        onPointerEnter={() => setActive(turno.ruta)} onPointerLeave={() => setActive(null)}
                        onFocus={() => setActive(turno.ruta)} onBlur={() => setActive(null)}>
                        <span className="trace-label"><b>{turno.ruta}</b> {turno.camion}</span>
                      </a>
                    );
                  })}
                </span>
              </li>
            ))}
          </ol>
          <div className="recorder-now" aria-hidden="true"><span>{t.ahoraHora(hora(datos.referencia))}</span></div>
        </div>
      </div>
      <p className="recorder-readout" id={readoutId} aria-live="polite">
        {focus
          ? t.turnoLectura(focus.conductor, focus.ruta, focus.nombre, focus.camion, fechaHora(focus.salida), fechaHora(focus.llegada),
            `${focus.noches} ${focus.noches === 1 ? t.noche : t.noches}`)
          : t.cuadranteAyuda(contar(enRuta, t.conductor, t.conductores), contar(new Set(turnos.map((x) => x.camion)).size, t.camion, t.camiones))}
      </p>
    </section>
  );
}

// Dibujo de cada fase: los mismos cinco pedidos, de un viaje por pedido a dos rutas bien ordenadas.
type Punto = readonly [number, number];
const BASE: Punto = [206, 64];
const PEDIDOS: Punto[] = [[26, 34], [74, 12], [94, 66], [36, 98], [96, 114]];
const [A, B, C, D, E] = PEDIDOS;

/** Ida y vuelta al mismo pedido: dos curvas algo abiertas para que se vean los dos viajes. */
function idaYVuelta([px, py]: Punto) {
  const [bx, by] = BASE;
  const largo = Math.hypot(px - bx, py - by);
  const curva = (lado: number) => `${(bx + px) / 2 + (lado * 9 * (py - by)) / largo},${(by + py) / 2 - (lado * 9 * (px - bx)) / largo}`;
  return `M${bx},${by}Q${curva(1)} ${px},${py}Q${curva(-1)} ${bx},${by}`;
}
const vuelta = (...paradas: Punto[]) => `M${[BASE, ...paradas, BASE].map((punto) => punto.join(',')).join('L')}`;
const DIBUJOS = [PEDIDOS.map(idaYVuelta), [vuelta(A, C, B), vuelta(D, E)], [vuelta(C, A, B), vuelta(D, E)]];

function Phases({ fases }: { fases: Ficha['convergencia'] }) {
  const t = useTextos(T);
  const max = Math.max(...fases.map((fase) => fase.coste));
  return (
    <ol className="phases">
      {fases.map((fase, index) => (
        <li key={fase.fase} data-final={index === fases.length - 1 || undefined}>
          <svg className="phase-art" viewBox="0 0 232 128" aria-hidden="true">
            {DIBUJOS[index]?.map((trazo) => <path key={trazo} d={trazo} />)}
            {PEDIDOS.map(([x, y]) => <circle key={x} cx={x} cy={y} r={6} />)}
            <circle className="phase-base" cx={BASE[0]} cy={BASE[1]} r={16} />
            <Warehouse x={BASE[0] - 9} y={BASE[1] - 9} width={18} height={18} />
          </svg>
          <div className="phase-text">
            <strong>{t.fases[index]?.titulo ?? fase.fase}</strong>
            <p>{t.fases[index]?.texto}</p>
          </div>
          <p className="phase-figure"><strong>{euros(fase.coste)}</strong> {contar(fase.rutas, t.viaje, t.viajes)}</p>
          <span className="phase-bar" style={{ inlineSize: `${(fase.coste / max) * 100}%` }} aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

/** `nudge` es el salto de los botones −/+; `step` sigue siendo la precisión que acepta el campo. */
type Campo = { key: CampoKey; min: number; max: number; step: number; scale?: number; nudge?: number };
const campos: Campo[] = [
  { key: 'flota', min: 1, max: 40, step: 1 },
  { key: 'conductores', min: 1, max: 60, step: 1 },
  { key: 'palets_por_camion', min: 10, max: 40, step: 1 },
  { key: 'unidades_por_palet', min: 100, max: 1500, step: 50 },
  { key: 'frescura_minima', min: 0, max: 95, step: 0.01, scale: 100, nudge: 1 },
  { key: 'precio_gasoleo', min: 0.5, max: 4, step: 0.01, nudge: 0.05 },
  { key: 'consumo_vacio_l_100km', min: 10, max: 60, step: 0.1, nudge: 1 },
  { key: 'consumo_lleno_l_100km', min: 10, max: 60, step: 0.1, nudge: 1 },
  { key: 'frio_l_h', min: 0, max: 8, step: 0.1, nudge: 0.5 },
  { key: 'coste_conductor_h', min: 5, max: 80, step: 1 },
];
/** Los mandos que se entienden sin explicación; los demás van en «Más opciones». */
const PRINCIPALES = new Set<CampoKey>(['flota', 'conductores', 'frescura_minima', 'precio_gasoleo']);

/** Campo numérico con botones −/+ (fuera del orden de tabulación: el teclado ya sube y baja con las flechas). */
function NumberField({ campo, value, changed, onChange }: { campo: Campo; value: string; changed: boolean; onChange: (value: string) => void }) {
  const t = useTextos(T);
  const { key, min, max, step, nudge } = campo;
  const { label, unit } = t.campos[key];
  const id = useId();
  const numero = Number(value);
  const bump = (direccion: 1 | -1) => {
    const salto = nudge ?? step;
    const base = value.trim() !== '' && Number.isFinite(numero) ? numero : min;
    const siguiente = Math.min(max, Math.max(min, Math.round((base + direccion * salto) / salto) * salto));
    const decimales = (String(salto).split('.')[1] ?? '').length;
    onChange(String(Number(siguiente.toFixed(decimales))));
  };
  return (
    <div className="field" data-changed={changed || undefined}>
      <label className="field-label" htmlFor={id}>{label}</label>
      <span className="field-input">
        <button type="button" className="field-step" tabIndex={-1} aria-label={t.bajar(label.toLowerCase())}
          disabled={Number.isFinite(numero) && numero <= min} onClick={() => bump(-1)}><Minus size={16} aria-hidden="true" /></button>
        <input id={id} type="number" name={key} inputMode="decimal" min={min} max={max} step={step} required
          aria-describedby={`${id}-rango`} value={value} onChange={(event) => onChange(event.target.value)} />
        <span className="field-unit">{unit}</span>
        <button type="button" className="field-step" tabIndex={-1} aria-label={t.subir(label.toLowerCase())}
          disabled={Number.isFinite(numero) && numero >= max} onClick={() => bump(1)}><Plus size={16} aria-hidden="true" /></button>
      </span>
      <span id={`${id}-rango`} className="field-hint">{t.rango(num(min), num(max))}</span>
    </div>
  );
}

/** Campo de los supuestos literales (coste por km y velocidad constantes): mismo aspecto que el resto. */
function LiteralField({ label, unit, min, max, step, nudge = step, value, onChange }: {
  label: string; unit: string; min: number; max: number; step: number; nudge?: number; value: string; onChange: (value: string) => void;
}) {
  const t = useTextos(T);
  const id = useId();
  const numero = Number(value);
  const bump = (direccion: 1 | -1) => {
    const base = value.trim() !== '' && Number.isFinite(numero) ? numero : min;
    const siguiente = Math.min(max, Math.max(min, Math.round((base + direccion * nudge) / nudge) * nudge));
    onChange(String(Number(siguiente.toFixed((String(nudge).split('.')[1] ?? '').length))));
  };
  return (
    <div className="field" data-changed>
      <label className="field-label" htmlFor={id}>{label}</label>
      <span className="field-input">
        <button type="button" className="field-step" tabIndex={-1} aria-label={t.bajar(label.toLowerCase())}
          disabled={Number.isFinite(numero) && numero <= min} onClick={() => bump(-1)}><Minus size={16} aria-hidden="true" /></button>
        <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} required
          aria-describedby={`${id}-rango`} value={value} onChange={(event) => onChange(event.target.value)} />
        <span className="field-unit">{unit}</span>
        <button type="button" className="field-step" tabIndex={-1} aria-label={t.subir(label.toLowerCase())}
          disabled={Number.isFinite(numero) && numero >= max} onClick={() => bump(1)}><Plus size={16} aria-hidden="true" /></button>
      </span>
      <span id={`${id}-rango`} className="field-hint">{t.rango(num(min), num(max))}</span>
    </div>
  );
}

/** Why the plan cannot merge more routes and why every truck comes back empty. */
function Loads({ resumen, capacidad }: { resumen: PlanResumen; capacidad: number }) {
  const t = useTextos(T);
  const [menor, mayor] = resumen.paletsEnvio;
  const porCamion = Math.floor(capacidad / menor) === Math.floor(capacidad / mayor)
    ? `${Math.floor(capacidad / mayor)}` : t.entreYY(Math.floor(capacidad / mayor), Math.floor(capacidad / menor));
  return (
    <section className="sheet" aria-labelledby="carga">
      <StripHead id="carga" title={t.cargaViajes} />
      <p className="answer">{t.cargaFrase(num(resumen.palets), contar(resumen.rutas, t.viaje, t.viajes), num(resumen.viajesMinimos))}</p>
      <dl className="levels">
        <Level label={t.llenado} parte={resumen.ocupacionMedia} />
        <Level label={t.kmCarga} parte={1 - resumen.kmVacio / resumen.km} resto={t.vacio(pct(resumen.kmVacio / resumen.km))} />
      </dl>
      <p className="ledger-note">{t.vueltaFrase}</p>
      <Detalle label={t.verCarga}>
        <dl className="facts-grid">
          <Fact label={t.paletsRepartir} value={num(resumen.palets)} />
          <Fact label={t.capacidadCamion} value={contar(capacidad, t.palet, t.palets)} />
          <Fact label={t.viajesLlenos} value={t.comoMinimo(num(resumen.viajesMinimos))} />
          <Fact label={t.viajesPlan} value={t.viajesPlanValor(num(resumen.rutas), pct(resumen.ocupacionMedia))} />
          <Fact label={t.vueltaVacio} value={t.vueltaValor(km(resumen.kmVacio), km(resumen.km), pct(resumen.kmVacio / resumen.km))} />
          <Fact label={t.gasoleoPlan} value={t.gasoleoValor(num(resumen.litros), pct(resumen.litrosFrio / resumen.litros))} />
        </dl>
        <p className="ledger-note">{t.notaCarga(menor, mayor, porCamion, capacidad)}</p>
      </Detalle>
    </section>
  );
}

/** Una proporción como barra llena, con su cifra al lado. */
function Level({ label, parte, resto }: { label: string; parte: number; resto?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong>{pct(parte)}</strong>{resto && <small>{resto}</small>}
        <span className="level-track" aria-hidden="true"><span style={{ inlineSize: `${parte * 100}%` }} /></span>
      </dd>
    </div>
  );
}

/** Coste por km y velocidad constantes, como texto de sus campos; null = el modelo completo. */
type Literal = { costeKm: string; velocidad: string } | null;

function Scenario({ parametros }: { parametros: Parametros }) {
  const t = useTextos(T);
  const initial = Object.fromEntries(campos.map(({ key, scale }) => [key, String(Math.round(parametros[key] * (scale ?? 1) * 100) / 100)]));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [literal, setLiteral] = useState(false);
  const [costeKm, setCosteKm] = useState('1.1');
  const [velocidad, setVelocidad] = useState('70');
  const [state, setState] = useState<{ estado: 'quieto' } | { estado: 'calculando' } | { estado: 'error'; error: ApiError } | { estado: 'listo'; datos: Simulacion }>({ estado: 'quieto' });
  const controller = useRef<AbortController | null>(null);
  // Un campo no válido dentro del desplegable cerrado no puede recibir el foco: se abre y se vuelve a avisar.
  const mostrarInvalido = (event: FormEvent<HTMLFormElement>) => {
    const formulario = event.currentTarget;
    const plegado = (event.target as HTMLElement).closest('details');
    if (!plegado || plegado.open) return;
    event.preventDefault();
    plegado.open = true;
    // Dos fotogramas: hasta que el contenido abierto no se ha pintado, el campo no admite el foco.
    requestAnimationFrame(() => requestAnimationFrame(() => formulario.reportValidity()));
  };
  const mando = (campo: Campo) => (
    <NumberField key={campo.key} campo={campo} value={values[campo.key]} changed={values[campo.key] !== initial[campo.key]}
      onChange={(value) => setValues((actual) => ({ ...actual, [campo.key]: value }))} />
  );
  const cambiados = literal || campos.some(({ key }) => values[key] !== initial[key]);
  // Demo estática: sin API no se puede volver a planificar; se ofrecen escenarios ya calculados.
  const presets = useApi<EscenarioDemo[]>(ESTATICO ? '/plan/escenarios' : null);
  const conCambios = (escenario: EscenarioDemo) =>
    Object.fromEntries(campos.map(({ key }) => [key, key in escenario.cambios ? String(escenario.cambios[key]) : initial[key]]));
  /** Supuestos literales de un escenario precalculado (coste por km y velocidad), o null. */
  const literalDe = ({ cambios }: EscenarioDemo): Literal =>
    (cambios.coste_km === undefined ? null : { costeKm: String(cambios.coste_km), velocidad: String(cambios.velocidad_kmh) });

  function submit(event: FormEvent) {
    event.preventDefault();
    void calcular(values, literal ? { costeKm, velocidad } : null);
  }

  function elegir(valores: Record<string, string>, supuestos: Literal) {
    setValues(valores);
    setLiteral(supuestos !== null);
    if (supuestos) { setCosteKm(supuestos.costeKm); setVelocidad(supuestos.velocidad); }
    void calcular(valores, supuestos);
  }

  async function calcular(valores: Record<string, string>, supuestos: Literal) {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const body = {
      ...Object.fromEntries(campos.map(({ key, scale }) => [key, Number(valores[key]) / (scale ?? 1)])),
      coste_km: supuestos ? Number(supuestos.costeKm) : null,
      velocidad_kmh: supuestos ? Number(supuestos.velocidad) : null,
    };
    setState({ estado: 'calculando' });
    try {
      const datos = await simular(body, abort.signal);
      if (!abort.signal.aborted) setState({ estado: 'listo', datos });
    } catch (error) {
      if (abort.signal.aborted) return;
      setState({ estado: 'error', error: error instanceof ApiError ? error : new ApiError(t.escenarioNoCalculado, 0) });
    }
  }

  return (
    <section className="sheet scenario" aria-labelledby="escenario">
      <StripHead id="escenario" title={t.probar}>
        {!ESTATICO && <span>{t.replanifica}</span>}
      </StripHead>
      {ESTATICO && presets.estado === 'listo' && (
        <div className="scenario-presets">
          <p className="ledger-note">{t.demoNota}</p>
          <div className="scenario-preset-list" role="group" aria-label={t.precalculados}>
            {presets.datos.filter((escenario) => Object.keys(escenario.cambios).length > 0).map((escenario) => {
              const valores = conCambios(escenario);
              const supuestos = literalDe(escenario);
              const activo = campos.every(({ key }) => values[key] === valores[key]) && literal === (supuestos !== null)
                && (!supuestos || (costeKm === supuestos.costeKm && velocidad === supuestos.velocidad));
              return (
                <button key={escenario.id} type="button" className="scenario-preset" aria-pressed={activo}
                  onClick={() => elegir(valores, supuestos)}>
                  {t.presets[escenario.id] ?? Object.entries(escenario.cambios).map(([key, value]) => `${t.campos[key as CampoKey]?.label ?? key} ${num(value)}`).join(' · ')}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <form className="scenario-form" onSubmit={submit} onInvalidCapture={mostrarInvalido}>
        {campos.filter(({ key }) => PRINCIPALES.has(key)).map(mando)}
        <Detalle label={t.masOpciones(campos.length - PRINCIPALES.size + 1)}>
          <div className="scenario-form">
            {campos.filter(({ key }) => !PRINCIPALES.has(key)).map(mando)}
            <label className="toggle">
              <input type="checkbox" checked={literal} onChange={(event) => setLiteral(event.target.checked)} />
              <span>{t.literal}<small>{t.literalAyuda}</small></span>
            </label>
            {literal && <>
              <LiteralField label={t.costeKm} unit="€/km" min={0.2} max={5} step={0.01} nudge={0.05} value={costeKm} onChange={setCosteKm} />
              <LiteralField label={t.velocidad} unit="km/h" min={40} max={90} step={1} value={velocidad} onChange={setVelocidad} />
            </>}
          </div>
        </Detalle>
        <div className="scenario-actions">
          <button type="submit" className="button button--ink" disabled={state.estado === 'calculando'}>
            <Calculator size={17} aria-hidden="true" /> {state.estado === 'calculando' ? t.calculando : t.calcular}
          </button>
          <button type="button" className="button button--quiet" disabled={!cambiados && state.estado === 'quieto'}
            onClick={() => { setValues(initial); setLiteral(false); setState({ estado: 'quieto' }); }}>
            {t.restablecer}
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {state.estado === 'calculando' && <Loading label={t.planificando} />}
        {state.estado === 'error' && (ESTATICO && state.error.status === 501
          ? <p className="scenario-demo-note">{state.error.message}</p>
          : <Failure error={state.error} />)}
        {state.estado === 'listo' && <ScenarioResult datos={state.datos} />}
      </div>
    </section>
  );
}

type Fila = { label: string; actual: number; escenario: number; format: (value: number) => string; better: 'lower' | 'higher' };
const cumple = (ficha: Ficha) => ficha.cumplimiento.filter((regla) => regla.cumple).length;

function ScenarioResult({ datos }: { datos: Simulacion }) {
  const t = useTextos(T);
  const a = datos.actual.resumen;
  const b = datos.resumen;
  const rows: Fila[] = [
    { label: t.fCosteTotal, actual: a.coste, escenario: b.coste, format: (v) => euros(v), better: 'lower' },
    { label: t.fRutas, actual: a.rutas, escenario: b.rutas, format: (v) => num(v), better: 'lower' },
    { label: t.fDistancia, actual: a.km, escenario: b.km, format: km, better: 'lower' },
    { label: t.fUmbral, actual: a.entregasSinFrescura, escenario: b.entregasSinFrescura, format: (v) => num(v), better: 'lower' },
    { label: t.fNormas, actual: cumple(datos.actual), escenario: cumple(datos), format: (v) => t.deTotal(num(v), datos.cumplimiento.length), better: 'higher' },
    { label: 'CO₂', actual: a.co2Kg / 1000, escenario: b.co2Kg / 1000, format: (v) => `${num(v, 1)} t`, better: 'lower' },
    { label: t.fHorasVolante, actual: a.horasConduccion, escenario: b.horasConduccion, format: (v) => num(v), better: 'lower' },
    { label: t.fNochesFuera, actual: a.noches, escenario: b.noches, format: (v) => num(v), better: 'lower' },
    { label: t.fKmVacio, actual: a.kmVacio, escenario: b.kmVacio, format: km, better: 'lower' },
    { label: t.fRepostajes, actual: a.repostajes, escenario: b.repostajes, format: (v) => num(v), better: 'lower' },
    { label: t.fOcupacion, actual: a.ocupacionMedia, escenario: b.ocupacionMedia, format: (v) => pct(v), better: 'higher' },
    { label: t.fFrescura, actual: a.frescuraMin, escenario: b.frescuraMin, format: (v) => pct(v), better: 'higher' },
  ];
  const alertas = datos.rutas.filter((ruta) => ruta.alerta);
  const diferencia = b.coste - a.coste;
  return (
    <div className="scenario-result">
      <p className="answer">{Math.abs(diferencia) < 0.5 ? t.costariaIgual
        : diferencia > 0 ? t.costariaMas(euros(diferencia)) : t.costariaMenos(euros(-diferencia))}</p>
      <Comparison rows={rows.slice(0, 5)} label={t.comparacion} />
      {alertas.length > 0 && (
        <div className="alarm-list" role="note">
          <strong>{t.alertas(alertas.length)}</strong>
          <ul>{alertas.slice(0, 8).map((ruta) => <li key={ruta.id}><Code>{ruta.id}</Code> {ruta.nombre} · <Status label={pct(ruta.frescuraMin)} tone="red" /> {ruta.alerta}</li>)}</ul>
        </div>
      )}
      <Detalle label={t.verIndicadores}>
        <Comparison rows={rows.slice(5)} label={t.verIndicadores} />
        <p className="ledger-note">
          {t.notaEscenario(fechaHora(b.ultimaLlegada), fechaHora(a.ultimaLlegada), num(datos.parametros.conductores), num(datos.parametros.flota),
            duracion(datos.rutas.reduce((sum, ruta) => sum + ruta.horas, 0) / Math.max(1, datos.rutas.length)))}
        </p>
      </Detalle>
    </div>
  );
}

function Comparison({ rows, label: titulo }: { rows: Fila[]; label: string }) {
  const t = useTextos(T);
  return (
    <div className="table-region" role="region" aria-label={titulo} tabIndex={0}>
      <table>
        <thead><tr><th scope="col">{t.indicador}</th><th scope="col" className="numeric">{t.planActual}</th><th scope="col" className="numeric">{t.escenario}</th><th scope="col" className="numeric">{t.cambio}</th></tr></thead>
        <tbody>
          {rows.map(({ label, actual, escenario, format, better }) => {
            const diff = escenario - actual;
            const good = diff === 0 ? undefined : (better === 'lower') === diff < 0;
            return (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td className="numeric">{format(actual)}</td>
                <td className="numeric"><strong>{format(escenario)}</strong></td>
                <td className={`numeric delta${good === undefined ? '' : good ? ' delta--good' : ' delta--bad'}`}>
                  {diff === 0 ? '=' : `${diff > 0 ? '+' : '−'}${format(Math.abs(diff))}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
