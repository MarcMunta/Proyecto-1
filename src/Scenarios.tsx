import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Calculator, Download, FileUp, Minus, Plus } from 'lucide-react';
import {
  ApiError, ESTATICO, URL_PLANTILLA, erroresImportacion, generarEscenario, importarEscenario, useApi,
  type AvisoEscenario, type EntrenamientoDemo, type ErrorImportacion, type ParametrosEscenario, type PeticionEscenario, type ResultadoEscenario,
} from './api';
import land from './data/land.json';
import { contar, euros, fechaHora, km, num, pct } from './format';
import { textos, useIdioma, useTextos, type Idioma } from './i18n';
import { FleetBody, Objetivo } from './Insights';
import { Compliance } from './Planner';
import { DataTable, Fact, Failure, Loading, PageTitle, StripHead } from './ui';
import './insights.css';

/* Escenarios de cualquier tamaño, de entrenamiento (generados) o reales (importados de un CSV):
   el mismo modelo que el plan real, con reparto en España, Portugal y Andorra. */

const T = textos({
  es: {
    titulo: 'Escenarios',
    intro: 'Planifica cualquier escenario con el mismo modelo que el plan real: uno de entrenamiento a la escala del enunciado (500 pedidos de unas 100 líneas, con todas las capitales de provincia, Portugal y Andorra) o uno real importado de un CSV.',
    generar: 'Generar escenario de entrenamiento',
    importar: 'Importar escenario real',
    modo: 'Origen del escenario',
    datos: 'Pedidos del escenario',
    pedidos: 'Pedidos', lineas: 'Líneas por pedido (media)', maxUnidades: 'Unidades máx. por línea', extra: 'Destinos de la BBDD además de las capitales', semilla: 'Semilla aleatoria',
    u: 'u.', destinos: 'destinos', pedidosU: 'pedidos', lineasU: 'líneas',
    extranjeros: 'Reparto también en Portugal y Andorra',
    extranjerosAyuda: 'Las 18 capitales de distrito de Portugal continental y Andorra la Vella',
    plan: 'Flota y supuestos',
    camiones: 'Camiones', conductores: 'Conductores', personas: 'personas',
    literal: 'Supuestos literales del enunciado',
    literalAyuda: 'Coste por kilómetro y velocidad media constantes, en lugar del modelo de gasóleo, conductor y normas de velocidad',
    costeKm: 'Coste por km', velocidad: 'Velocidad media',
    bajar: (l: string) => `Bajar ${l}`, subir: (l: string) => `Subir ${l}`, rango: (a: string, b: string) => `De ${a} a ${b}`,
    calcular: 'Planificar escenario', calculando: 'Planificando…',
    esperando: 'Planificando el escenario… con 500 pedidos tarda unos segundos.',
    plantilla: 'Descargar plantilla CSV',
    csvTexto: 'Una fila por línea de pedido, separada por punto y coma o coma: id_pedido, fecha_pedido, id_cliente, id_producto, cantidad y el destino, con id_destino de la BBDD o con nombre_destino, pais, latitud y longitud.',
    elegir: 'Elegir archivo CSV', soltar: 'o arrástralo aquí',
    leido: (nombre: string, filas: string) => `${nombre} · ${filas} líneas de pedido`,
    vacio: 'El archivo no tiene filas.', grande: 'El archivo es demasiado grande (máximo 15 MB).',
    sinArchivo: 'Elige un archivo CSV para importar.',
    errores: (n: number) => `${n} ${n === 1 ? 'fila no es válida' : 'filas no son válidas'}: corrígelas y vuelve a importar.`,
    erroresTabla: 'Filas con errores', fila: 'Fila', campo: 'Campo', motivo: 'Motivo',
    motivos: {
      no_entero: 'no es un número entero', fecha_invalida: 'fecha no válida', producto_desconocido: 'el producto no está en el catálogo',
      fuera_de_rango: 'la cantidad debe ir de 1 a 500', destino_desconocido: 'el destino no está en la BBDD', sin_destino: 'falta el destino (id_destino o latitud y longitud)',
      fuera_de_la_peninsula: 'las coordenadas están fuera de España, Portugal y Andorra', pedido_con_dos_destinos: 'un pedido solo puede ir a un destino',
      vacio: 'el archivo está vacío', demasiados_pedidos: 'más de 1.000 pedidos',
    } as Record<string, string>,
    noCalculado: 'No se ha podido planificar el escenario.',
    // Informe
    informe: (origen: string) => `Escenario ${origen}`,
    generado: 'generado', importado: 'importado',
    estimada: 'Distancias estimadas: línea recta × 1,3 a 72 km/h (los destinos nuevos no tienen trazado por carretera en caché).',
    rDatos: 'Datos', rLineas: 'Líneas', rLineasValor: (n: string, media: string) => `${n} · ${media} por pedido`,
    rUnidades: 'Unidades', rUnidadesValor: (u: string, max: string) => `${u} · máx. ${max} por línea`,
    rPalets: 'Palets', rDestinos: 'Destinos', rDestinosValor: (d: string, c: string) => `${d} · ${c} capitales`,
    rImporte: 'Importe de venta',
    rPlan: 'Plan', rRutas: 'Rutas', rRutasValor: (r: string, o: string) => `${r} · ocupación ${o}`,
    rDistancia: 'Distancia', rCoste: 'Coste', rCosteValor: (c: string, a: string) => `${c} · −${a} frente a un viaje por pedido`,
    rCo2: 'CO₂', rFrescura: 'Frescura', rFrescuraValor: (min: string, media: string) => `mín. ${min} · media ${media}`,
    rCalendario: 'Calendario', rCalendarioValor: (a: string, b: string) => `${a} → ${b}`,
    rInfactibles: 'Entregas bajo el umbral',
    fases: 'Coste en cada fase', faseValor: (c: string, r: number) => `${c} · ${r} rutas`,
    paises: 'Reparto por país', pais: 'País', pedidosCol: 'Pedidos', destinosCol: 'Destinos', frescMin: 'Frescura mín.', frescMedia: 'Frescura media',
    flota: 'Flota mínima para este escenario',
    tiempos: 'Tiempo de cálculo', fase: 'Fase', ms: 'Tiempo',
    fasesNombre: { preparacion: 'Preparar envíos y distancias', clarkeWright: 'Ahorros de Clarke-Wright', vnd: 'Búsqueda local (VND)', cuadrante: 'Cuadrante de conductores', flota: 'Curva de flota', total: 'Total' },
    avisos: 'Avisos',
    aviso: (a: AvisoEscenario): string => a.tipo === 'pedido_mayor_que_camion'
      ? `El pedido ${a.pedido} (${num(a.unidades)} u., ${num(a.palets)} palets) no cabe en un camión: el enunciado pide un único vehículo, así que va en ${a.cargas} cargas completas.`
      : a.tipo === 'plantilla_insuficiente' ? 'Con esta plantilla el cuadrante no cabe en un año: añade camiones o conductores.'
      : `${a.rutas} rutas no cumplen la frescura mínima ni yendo directas.`,
    mapa: 'Destinos y rutas del escenario', base: 'Base (Mataró)',
    mapaAria: (d: number, r: number) => `Mapa con ${d} destinos y ${r} rutas desde Mataró.`,
    precalculados: 'Escenarios precalculados',
    demoNota: 'Demo estática: aquí el modelo no puede volver a planificar. Elige un escenario ya calculado (con cualquier plazo objetivo) o arranca la API local para probar otros valores.',
    demoImportar: 'Demo estática: aquí solo se puede importar la plantilla tal cual, con 10 camiones y 14 conductores. Para planificar tu propio CSV, arranca la API local.',
    presets: {
      enunciado: '500 pedidos × 100 líneas', 'pedidos-1000': '1.000 pedidos', 'pedidos-100': '100 pedidos', 'flota-40': '40 camiones',
      espana: 'Solo España', literal: 'Enunciado: 1,10 €/km y 70 km/h',
    } as Record<string, string>,
  },
  en: {
    titulo: 'Scenarios',
    intro: 'Plan any scenario with the same model as the actual plan: a training scenario at the scale of the brief (500 orders of about 100 lines, with every provincial capital, Portugal and Andorra) or a real one imported from a CSV.',
    generar: 'Generate a training scenario',
    importar: 'Import a real scenario',
    modo: 'Scenario source',
    datos: 'Scenario orders',
    pedidos: 'Orders', lineas: 'Lines per order (average)', maxUnidades: 'Max units per line', extra: 'Database destinations besides the capitals', semilla: 'Random seed',
    u: 'units', destinos: 'destinations', pedidosU: 'orders', lineasU: 'lines',
    extranjeros: 'Deliver to Portugal and Andorra too',
    extranjerosAyuda: 'The 18 district capitals of mainland Portugal and Andorra la Vella',
    plan: 'Fleet and assumptions',
    camiones: 'Trucks', conductores: 'Drivers', personas: 'people',
    literal: 'Literal assumptions of the brief',
    literalAyuda: 'Constant cost per kilometre and average speed, instead of the diesel, driver and speed-rule model',
    costeKm: 'Cost per km', velocidad: 'Average speed',
    bajar: (l: string) => `Decrease ${l}`, subir: (l: string) => `Increase ${l}`, rango: (a: string, b: string) => `From ${a} to ${b}`,
    calcular: 'Plan scenario', calculando: 'Planning…',
    esperando: 'Planning the scenario… with 500 orders it takes a few seconds.',
    plantilla: 'Download CSV template',
    csvTexto: 'One row per order line, separated by semicolons or commas: id_pedido, fecha_pedido, id_cliente, id_producto, cantidad and the destination, either id_destino from the database or nombre_destino, pais, latitud and longitud.',
    elegir: 'Choose CSV file', soltar: 'or drop it here',
    leido: (nombre: string, filas: string) => `${nombre} · ${filas} order lines`,
    vacio: 'The file has no rows.', grande: 'The file is too large (15 MB maximum).',
    sinArchivo: 'Choose a CSV file to import.',
    errores: (n: number) => `${n} ${n === 1 ? 'row is not valid' : 'rows are not valid'}: fix them and import again.`,
    erroresTabla: 'Rows with errors', fila: 'Row', campo: 'Field', motivo: 'Reason',
    motivos: {
      no_entero: 'not a whole number', fecha_invalida: 'invalid date', producto_desconocido: 'the product is not in the catalogue',
      fuera_de_rango: 'the quantity must be from 1 to 500', destino_desconocido: 'the destination is not in the database', sin_destino: 'missing destination (id_destino or latitude and longitude)',
      fuera_de_la_peninsula: 'the coordinates are outside Spain, Portugal and Andorra', pedido_con_dos_destinos: 'an order can only go to one destination',
      vacio: 'the file is empty', demasiados_pedidos: 'more than 1,000 orders',
    } as Record<string, string>,
    noCalculado: 'The scenario could not be planned.',
    informe: (origen: string) => `${origen} scenario`,
    generado: 'Generated', importado: 'Imported',
    estimada: 'Estimated distances: straight line × 1.3 at 72 km/h (the new destinations have no cached road geometry).',
    rDatos: 'Data', rLineas: 'Lines', rLineasValor: (n: string, media: string) => `${n} · ${media} per order`,
    rUnidades: 'Units', rUnidadesValor: (u: string, max: string) => `${u} · max ${max} per line`,
    rPalets: 'Pallets', rDestinos: 'Destinations', rDestinosValor: (d: string, c: string) => `${d} · ${c} capitals`,
    rImporte: 'Sales value',
    rPlan: 'Plan', rRutas: 'Routes', rRutasValor: (r: string, o: string) => `${r} · load factor ${o}`,
    rDistancia: 'Distance', rCoste: 'Cost', rCosteValor: (c: string, a: string) => `${c} · −${a} versus one trip per order`,
    rCo2: 'CO₂', rFrescura: 'Freshness', rFrescuraValor: (min: string, media: string) => `min ${min} · average ${media}`,
    rCalendario: 'Schedule', rCalendarioValor: (a: string, b: string) => `${a} → ${b}`,
    rInfactibles: 'Deliveries below the threshold',
    fases: 'Cost at each stage', faseValor: (c: string, r: number) => `${c} · ${r} routes`,
    paises: 'Deliveries by country', pais: 'Country', pedidosCol: 'Orders', destinosCol: 'Destinations', frescMin: 'Min freshness', frescMedia: 'Average freshness',
    flota: 'Minimum fleet for this scenario',
    tiempos: 'Computation time', fase: 'Stage', ms: 'Time',
    fasesNombre: { preparacion: 'Prepare shipments and distances', clarkeWright: 'Clarke-Wright savings', vnd: 'Local search (VND)', cuadrante: 'Driver roster', flota: 'Fleet curve', total: 'Total' },
    avisos: 'Warnings',
    aviso: (a: AvisoEscenario): string => a.tipo === 'pedido_mayor_que_camion'
      ? `Order ${a.pedido} (${num(a.unidades)} units, ${num(a.palets)} pallets) does not fit in one truck: the brief asks for a single vehicle, so it goes in ${a.cargas} full loads.`
      : a.tipo === 'plantilla_insuficiente' ? 'With this staff the roster does not fit in a year: add trucks or drivers.'
      : `${a.rutas} routes do not meet the minimum freshness even when going direct.`,
    mapa: 'Scenario destinations and routes', base: 'Base (Mataró)',
    mapaAria: (d: number, r: number) => `Map with ${d} destinations and ${r} routes from Mataró.`,
    precalculados: 'Precomputed scenarios',
    demoNota: 'Static demo: the model cannot re-plan here. Pick a scenario that has already been calculated (with any target lead time), or start the local API to try other values.',
    demoImportar: 'Static demo: only the unmodified template can be imported here, with 10 trucks and 14 drivers. To plan your own CSV, start the local API.',
    presets: {
      enunciado: '500 orders × 100 lines', 'pedidos-1000': '1,000 orders', 'pedidos-100': '100 orders', 'flota-40': '40 trucks',
      espana: 'Spain only', literal: 'Brief: €1.10/km and 70 km/h',
    } as Record<string, string>,
  },
  ca: {
    titulo: 'Escenaris',
    intro: 'Planifica qualsevol escenari amb el mateix model que el pla real: un d’entrenament a l’escala de l’enunciat (500 comandes d’unes 100 línies, amb totes les capitals de província, Portugal i Andorra) o un de real importat d’un CSV.',
    generar: 'Genera un escenari d’entrenament',
    importar: 'Importa un escenari real',
    modo: 'Origen de l’escenari',
    datos: 'Comandes de l’escenari',
    pedidos: 'Comandes', lineas: 'Línies per comanda (mitjana)', maxUnidades: 'Unitats màx. per línia', extra: 'Destinacions de la BBDD a més de les capitals', semilla: 'Llavor aleatòria',
    u: 'u.', destinos: 'destinacions', pedidosU: 'comandes', lineasU: 'línies',
    extranjeros: 'Repartiment també a Portugal i Andorra',
    extranjerosAyuda: 'Les 18 capitals de districte de Portugal continental i Andorra la Vella',
    plan: 'Flota i supòsits',
    camiones: 'Camions', conductores: 'Conductors', personas: 'persones',
    literal: 'Supòsits literals de l’enunciat',
    literalAyuda: 'Cost per quilòmetre i velocitat mitjana constants, en lloc del model de gasoil, conductor i normes de velocitat',
    costeKm: 'Cost per km', velocidad: 'Velocitat mitjana',
    bajar: (l: string) => `Baixar ${l}`, subir: (l: string) => `Pujar ${l}`, rango: (a: string, b: string) => `De ${a} a ${b}`,
    calcular: 'Planifica l’escenari', calculando: 'Planificant…',
    esperando: 'Planificant l’escenari… amb 500 comandes triga uns segons.',
    plantilla: 'Descarrega la plantilla CSV',
    csvTexto: 'Una fila per línia de comanda, separada per punt i coma o coma: id_pedido, fecha_pedido, id_cliente, id_producto, cantidad i la destinació, amb id_destino de la BBDD o amb nombre_destino, pais, latitud i longitud.',
    elegir: 'Tria un fitxer CSV', soltar: 'o arrossega’l aquí',
    leido: (nombre: string, filas: string) => `${nombre} · ${filas} línies de comanda`,
    vacio: 'El fitxer no té files.', grande: 'El fitxer és massa gran (màxim 15 MB).',
    sinArchivo: 'Tria un fitxer CSV per importar.',
    errores: (n: number) => `${n} ${n === 1 ? 'fila no és vàlida' : 'files no són vàlides'}: corregeix-les i torna a importar.`,
    erroresTabla: 'Files amb errors', fila: 'Fila', campo: 'Camp', motivo: 'Motiu',
    motivos: {
      no_entero: 'no és un nombre enter', fecha_invalida: 'data no vàlida', producto_desconocido: 'el producte no és al catàleg',
      fuera_de_rango: 'la quantitat ha d’anar d’1 a 500', destino_desconocido: 'la destinació no és a la BBDD', sin_destino: 'falta la destinació (id_destino o latitud i longitud)',
      fuera_de_la_peninsula: 'les coordenades són fora d’Espanya, Portugal i Andorra', pedido_con_dos_destinos: 'una comanda només pot anar a una destinació',
      vacio: 'el fitxer és buit', demasiados_pedidos: 'més de 1.000 comandes',
    } as Record<string, string>,
    noCalculado: 'No s’ha pogut planificar l’escenari.',
    informe: (origen: string) => `Escenari ${origen}`,
    generado: 'generat', importado: 'importat',
    estimada: 'Distàncies estimades: línia recta × 1,3 a 72 km/h (les destinacions noves no tenen traçat per carretera en memòria cau).',
    rDatos: 'Dades', rLineas: 'Línies', rLineasValor: (n: string, media: string) => `${n} · ${media} per comanda`,
    rUnidades: 'Unitats', rUnidadesValor: (u: string, max: string) => `${u} · màx. ${max} per línia`,
    rPalets: 'Palets', rDestinos: 'Destinacions', rDestinosValor: (d: string, c: string) => `${d} · ${c} capitals`,
    rImporte: 'Import de venda',
    rPlan: 'Pla', rRutas: 'Rutes', rRutasValor: (r: string, o: string) => `${r} · ocupació ${o}`,
    rDistancia: 'Distància', rCoste: 'Cost', rCosteValor: (c: string, a: string) => `${c} · −${a} respecte a un viatge per comanda`,
    rCo2: 'CO₂', rFrescura: 'Frescor', rFrescuraValor: (min: string, media: string) => `mín. ${min} · mitjana ${media}`,
    rCalendario: 'Calendari', rCalendarioValor: (a: string, b: string) => `${a} → ${b}`,
    rInfactibles: 'Lliuraments sota el llindar',
    fases: 'Cost en cada fase', faseValor: (c: string, r: number) => `${c} · ${r} rutes`,
    paises: 'Repartiment per país', pais: 'País', pedidosCol: 'Comandes', destinosCol: 'Destinacions', frescMin: 'Frescor mín.', frescMedia: 'Frescor mitjana',
    flota: 'Flota mínima per a aquest escenari',
    tiempos: 'Temps de càlcul', fase: 'Fase', ms: 'Temps',
    fasesNombre: { preparacion: 'Preparar enviaments i distàncies', clarkeWright: 'Estalvis de Clarke-Wright', vnd: 'Cerca local (VND)', cuadrante: 'Quadrant de conductors', flota: 'Corba de flota', total: 'Total' },
    avisos: 'Avisos',
    aviso: (a: AvisoEscenario): string => a.tipo === 'pedido_mayor_que_camion'
      ? `La comanda ${a.pedido} (${num(a.unidades)} u., ${num(a.palets)} palets) no cap en un camió: l’enunciat demana un únic vehicle, així que va en ${a.cargas} càrregues completes.`
      : a.tipo === 'plantilla_insuficiente' ? 'Amb aquesta plantilla el quadrant no hi cap en un any: afegeix camions o conductors.'
      : `${a.rutas} rutes no compleixen la frescor mínima ni anant directes.`,
    mapa: 'Destinacions i rutes de l’escenari', base: 'Base (Mataró)',
    mapaAria: (d: number, r: number) => `Mapa amb ${d} destinacions i ${r} rutes des de Mataró.`,
    precalculados: 'Escenaris precalculats',
    demoNota: 'Demo estàtica: aquí el model no pot tornar a planificar. Tria un escenari ja calculat (amb qualsevol termini objectiu) o engega l’API local per provar altres valors.',
    demoImportar: 'Demo estàtica: aquí només es pot importar la plantilla tal qual, amb 10 camions i 14 conductors. Per planificar el teu CSV, engega l’API local.',
    presets: {
      enunciado: '500 comandes × 100 línies', 'pedidos-1000': '1.000 comandes', 'pedidos-100': '100 comandes', 'flota-40': '40 camions',
      espana: 'Només Espanya', literal: 'Enunciat: 1,10 €/km i 70 km/h',
    } as Record<string, string>,
  },
});

const PAISES: Record<string, Record<Idioma, string>> = {
  España: { es: 'España', en: 'Spain', ca: 'Espanya' },
  Portugal: { es: 'Portugal', en: 'Portugal', ca: 'Portugal' },
  Andorra: { es: 'Andorra', en: 'Andorra', ca: 'Andorra' },
};
const CLASE_PAIS: Record<string, string> = { España: 'es', Portugal: 'pt', Andorra: 'ad' };
const MAX_BYTES = 15 * 1024 * 1024;
const milis = (valor: number) => (valor >= 1000 ? `${num(valor / 1000, 1)} s` : `${num(valor)} ms`);

type Estado = { estado: 'quieto' } | { estado: 'calculando' } | { estado: 'error'; error: ApiError } | { estado: 'listo'; datos: ResultadoEscenario };

export function ScenariosPage() {
  const t = useTextos(T);
  const [modo, setModo] = useState<'generar' | 'importar'>('generar');
  const [estado, setEstado] = useState<Estado>({ estado: 'quieto' });
  const controller = useRef<AbortController | null>(null);
  const tabs = useId();
  const resultado = useRef<HTMLDivElement>(null);

  // Demo estática: los escenarios precalculados se eligen arriba y el informe sale debajo del formulario.
  useEffect(() => {
    if (ESTATICO && (estado.estado === 'listo' || estado.estado === 'error')) resultado.current?.scrollIntoView({ block: 'start' });
  }, [estado]);

  async function ejecutar(tarea: (signal: AbortSignal) => Promise<ResultadoEscenario>) {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setEstado({ estado: 'calculando' });
    try {
      const datos = await tarea(abort.signal);
      if (!abort.signal.aborted) setEstado({ estado: 'listo', datos });
    } catch (error) {
      if (abort.signal.aborted) return;
      setEstado({ estado: 'error', error: error instanceof ApiError ? error : new ApiError(t.noCalculado, 0) });
    }
  }

  return <>
    <PageTitle title={t.titulo}>{t.intro}</PageTitle>
    <div className="scenario-tabs" role="tablist" aria-label={t.modo}>
      {(['generar', 'importar'] as const).map((clave) => (
        <button key={clave} type="button" role="tab" id={`${tabs}-${clave}`} aria-selected={modo === clave} aria-controls={`${tabs}-panel`}
          onClick={() => setModo(clave)}>{clave === 'generar' ? t.generar : t.importar}</button>
      ))}
    </div>
    <div id={`${tabs}-panel`} role="tabpanel" aria-labelledby={`${tabs}-${modo}`}>
      {modo === 'generar'
        ? <GenerateForm ocupado={estado.estado === 'calculando'} onSubmit={(peticion) => ejecutar((signal) => generarEscenario(peticion, signal))} />
        : <ImportForm ocupado={estado.estado === 'calculando'} onSubmit={(filas, parametros) => ejecutar((signal) => importarEscenario(filas, parametros, signal))} />}
    </div>
    <div ref={resultado} className="scenario-output" aria-live="polite">
      {estado.estado === 'calculando' && <section className="sheet"><Loading label={t.esperando} /></section>}
      {estado.estado === 'error' && <ScenarioError error={estado.error} />}
      {estado.estado === 'listo' && <ScenarioReport datos={estado.datos} />}
    </div>
  </>;
}

function ScenarioError({ error }: { error: ApiError }) {
  const t = useTextos(T);
  const filas = erroresImportacion(error);
  if (ESTATICO && error.status === 501) return <p className="scenario-demo-note">{error.message}</p>;
  if (!filas) return <section className="sheet"><Failure error={error} /></section>;
  return (
    <section className="sheet import-errors" role="alert">
      <strong>{t.errores(filas.length)}</strong>
      <DataTable label={t.erroresTabla} columns={[{ label: t.fila, numeric: true }, { label: t.campo }, { label: t.motivo }]}
        rows={filas.map((e: ErrorImportacion, i) => ({ id: `${e.fila}-${i}`, cells: [num(e.fila), e.campo, t.motivos[e.motivo] ?? e.motivo] }))} />
    </section>
  );
}

// ------------------------------------------------------------- formularios
/** `nudge` es el salto de los botones −/+; `step`, la precisión que acepta el campo. */
type Campo = { label: string; unit?: string; min: number; max: number; step: number; nudge?: number };

function NumField({ campo, value, onChange }: { campo: Campo; value: string; onChange: (value: string) => void }) {
  const t = useTextos(T);
  const id = useId();
  const { label, unit, min, max, step, nudge } = campo;
  const numero = Number(value);
  const bump = (direccion: 1 | -1) => {
    const salto = nudge ?? step;
    const base = value.trim() !== '' && Number.isFinite(numero) ? numero : min;
    const siguiente = Math.min(max, Math.max(min, Math.round((base + direccion * salto) / salto) * salto));
    onChange(String(Number(siguiente.toFixed((String(salto).split('.')[1] ?? '').length))));
  };
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <span className="field-input">
        <button type="button" className="field-step" tabIndex={-1} aria-label={t.bajar(label.toLowerCase())}
          disabled={Number.isFinite(numero) && numero <= min} onClick={() => bump(-1)}><Minus size={16} aria-hidden="true" /></button>
        <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} required aria-describedby={`${id}-rango`}
          value={value} onChange={(event) => onChange(event.target.value)} />
        {unit && <span className="field-unit">{unit}</span>}
        <button type="button" className="field-step" tabIndex={-1} aria-label={t.subir(label.toLowerCase())}
          disabled={Number.isFinite(numero) && numero >= max} onClick={() => bump(1)}><Plus size={16} aria-hidden="true" /></button>
      </span>
      <span id={`${id}-rango`} className="field-hint">{t.rango(num(min), num(max))}</span>
    </div>
  );
}

/** Flota, plazo objetivo y supuestos literales: comunes a generar e importar. */
function usePlanFields() {
  const t = useTextos(T);
  const [flota, setFlota] = useState('10');
  const [conductores, setConductores] = useState('14');
  const [objetivo, setObjetivo] = useState(7);
  const [literal, setLiteral] = useState(false);
  const [costeKm, setCosteKm] = useState('1.1');
  const [velocidad, setVelocidad] = useState('70');
  const nombre = useId();
  const parametros = (): ParametrosEscenario => ({
    flota: Number(flota), conductores: Number(conductores), objetivo_dias: objetivo,
    coste_km: literal ? Number(costeKm) : null, velocidad_kmh: literal ? Number(velocidad) : null,
  });
  const campos = (
    <section className="sheet" aria-labelledby={`${nombre}-plan`}>
      <StripHead id={`${nombre}-plan`} title={t.plan} />
      <Objetivo valor={objetivo} onChange={setObjetivo} nombre={nombre} />
      <div className="scenario-form">
        <NumField campo={{ label: t.camiones, min: 1, max: 300, step: 1 }} value={flota} onChange={setFlota} />
        <NumField campo={{ label: t.conductores, unit: t.personas, min: 1, max: 500, step: 1 }} value={conductores} onChange={setConductores} />
        <label className="toggle">
          <input type="checkbox" checked={literal} onChange={(event) => setLiteral(event.target.checked)} />
          <span>{t.literal}<small>{t.literalAyuda}</small></span>
        </label>
        {literal && <>
          <NumField campo={{ label: t.costeKm, unit: '€/km', min: 0.2, max: 5, step: 0.01, nudge: 0.05 }} value={costeKm} onChange={setCosteKm} />
          <NumField campo={{ label: t.velocidad, unit: 'km/h', min: 40, max: 90, step: 1 }} value={velocidad} onChange={setVelocidad} />
        </>}
      </div>
    </section>
  );
  /** Pone los campos como en una petición ya hecha (escenarios precalculados de la demo). */
  const rellenar = (p: ParametrosEscenario) => {
    setFlota(String(p.flota));
    setConductores(String(p.conductores));
    setObjetivo(p.objetivo_dias);
    setLiteral(p.coste_km != null);
    if (p.coste_km != null) setCosteKm(String(p.coste_km));
    if (p.velocidad_kmh != null) setVelocidad(String(p.velocidad_kmh));
  };
  return { parametros, campos, rellenar };
}

function GenerateForm({ ocupado, onSubmit }: { ocupado: boolean; onSubmit: (peticion: PeticionEscenario) => void }) {
  const t = useTextos(T);
  const [valores, setValores] = useState({ pedidos: '500', lineas: '100', maxUnidades: '500', extra: '100', semilla: '2026' });
  const [extranjeros, setExtranjeros] = useState(true);
  const plan = usePlanFields();
  const set = (clave: keyof typeof valores) => (valor: string) => setValores((actual) => ({ ...actual, [clave]: valor }));
  const peticion = (): PeticionEscenario => ({
    ...plan.parametros(), pedidos: Number(valores.pedidos), lineas_media: Number(valores.lineas), max_unidades: Number(valores.maxUnidades),
    destinos_extra: Number(valores.extra), semilla: Number(valores.semilla), extranjeros,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(peticion());
  };
  // Demo estática: sin API no se puede volver a planificar; se ofrecen escenarios ya calculados.
  const presets = useApi<EntrenamientoDemo[]>(ESTATICO ? '/escenarios/precalculados' : null);
  const elegir = (cuerpo: PeticionEscenario) => {
    setValores({
      pedidos: String(cuerpo.pedidos), lineas: String(cuerpo.lineas_media), maxUnidades: String(cuerpo.max_unidades),
      extra: String(cuerpo.destinos_extra), semilla: String(cuerpo.semilla),
    });
    setExtranjeros(cuerpo.extranjeros);
    plan.rellenar(cuerpo);
    onSubmit(cuerpo);
  };
  const actual: Record<string, unknown> = { ...peticion() };
  return (
    <form onSubmit={submit}>
      {ESTATICO && presets.estado === 'listo' && (
        <section className="sheet scenario-presets" aria-labelledby="escenarios-precalculados">
          <StripHead id="escenarios-precalculados" title={t.precalculados} />
          <p className="sheet-text">{t.demoNota}</p>
          <div className="scenario-preset-list">
            {presets.datos.map(({ id, cuerpo }) => (
              <button key={id} type="button" className="scenario-preset" disabled={ocupado}
                aria-pressed={Object.entries(cuerpo).every(([clave, valor]) => clave === 'objetivo_dias' || actual[clave] === valor)}
                onClick={() => elegir({ ...cuerpo, objetivo_dias: plan.parametros().objetivo_dias })}>
                {t.presets[id] ?? id}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="sheet" aria-labelledby="escenario-datos">
        <StripHead id="escenario-datos" title={t.datos} />
        <div className="scenario-form">
          <NumField campo={{ label: t.pedidos, unit: t.pedidosU, min: 10, max: 1000, step: 1, nudge: 10 }} value={valores.pedidos} onChange={set('pedidos')} />
          <NumField campo={{ label: t.lineas, unit: t.lineasU, min: 1, max: 300, step: 1, nudge: 5 }} value={valores.lineas} onChange={set('lineas')} />
          <NumField campo={{ label: t.maxUnidades, unit: t.u, min: 1, max: 500, step: 1, nudge: 25 }} value={valores.maxUnidades} onChange={set('maxUnidades')} />
          <NumField campo={{ label: t.extra, unit: t.destinos, min: 0, max: 1500, step: 1, nudge: 10 }} value={valores.extra} onChange={set('extra')} />
          <NumField campo={{ label: t.semilla, min: 0, max: 1_000_000, step: 1 }} value={valores.semilla} onChange={set('semilla')} />
          <label className="toggle">
            <input type="checkbox" checked={extranjeros} onChange={(event) => setExtranjeros(event.target.checked)} />
            <span>{t.extranjeros}<small>{t.extranjerosAyuda}</small></span>
          </label>
        </div>
      </section>
      {plan.campos}
      <div className="scenario-actions scenario-submit">
        <button type="submit" className="button button--ink" disabled={ocupado}>
          <Calculator size={17} aria-hidden="true" /> {ocupado ? t.calculando : t.calcular}
        </button>
      </div>
    </form>
  );
}

/** CSV mínimo: separador «;» o «,», comillas dobles y BOM. Devuelve una fila por línea con su cabecera. */
export function leerCsv(texto: string): Record<string, string>[] {
  const limpio = texto.replace(/^﻿/, '');
  const primera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((x) => x.trim() !== '')) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x.trim() !== '')) filas.push(fila);
  const [cabecera, ...resto] = filas;
  if (!cabecera) return [];
  const claves = cabecera.map((h) => h.trim().toLowerCase());
  return resto.map((valores) => Object.fromEntries(claves.map((clave, j) => [clave, (valores[j] ?? '').trim()])));
}

function ImportForm({ ocupado, onSubmit }: { ocupado: boolean; onSubmit: (filas: Record<string, string>[], parametros: ParametrosEscenario) => void }) {
  const t = useTextos(T);
  const plan = usePlanFields();
  const [archivo, setArchivo] = useState<{ nombre: string; filas: Record<string, string>[] } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [encima, setEncima] = useState(false);

  async function leer(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) { setArchivo(null); setAviso(t.grande); return; }
    const filas = leerCsv(await file.text());
    if (!filas.length) { setArchivo(null); setAviso(t.vacio); return; }
    setAviso(null);
    setArchivo({ nombre: file.name, filas });
  }
  const soltar = (event: DragEvent) => { event.preventDefault(); setEncima(false); void leer(event.dataTransfer.files[0]); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!archivo) { setAviso(t.sinArchivo); return; }
    onSubmit(archivo.filas, plan.parametros());
  };
  return (
    <form onSubmit={submit}>
      <section className="sheet" aria-labelledby="escenario-csv">
        <StripHead id="escenario-csv" title={t.importar}>
          <a className="button button--quiet" href={URL_PLANTILLA} download="rutia-escenario.csv"><Download size={16} aria-hidden="true" /> {t.plantilla}</a>
        </StripHead>
        <p className="sheet-text">{t.csvTexto}</p>
        {ESTATICO && <p className="ledger-note">{t.demoImportar}</p>}
        <div className="dropzone" data-over={encima || undefined}
          onDragOver={(event) => { event.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)} onDrop={soltar}>
          <span className="button button--quiet file-pick">
            <FileUp size={16} aria-hidden="true" /> {t.elegir}
            <input type="file" accept=".csv,text/csv" aria-label={t.elegir} onChange={(event) => void leer(event.target.files?.[0])} />
          </span>
          <p>{archivo ? <span className="dropzone-file">{t.leido(archivo.nombre, num(archivo.filas.length))}</span> : t.soltar}</p>
          {aviso && <p role="alert" className="import-errors"><strong>{aviso}</strong></p>}
        </div>
      </section>
      {plan.campos}
      <div className="scenario-actions scenario-submit">
        <button type="submit" className="button button--ink" disabled={ocupado}>
          <Calculator size={17} aria-hidden="true" /> {ocupado ? t.calculando : t.calcular}
        </button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------------ informe
function ScenarioReport({ datos }: { datos: ResultadoEscenario }) {
  const t = useTextos(T);
  const { idioma } = useIdioma();
  const { datos: d, plan } = datos;
  const pais = (nombre: string) => PAISES[nombre]?.[idioma] ?? nombre;
  const maxFase = Math.max(...datos.convergencia.map((f) => f.coste));
  return <>
    <section className="sheet" aria-labelledby="escenario-informe">
      <StripHead id="escenario-informe" title={t.informe(datos.origen === 'generado' ? t.generado : t.importado)}>
        <span>{Object.entries(d.paises).map(([nombre, n]) => `${pais(nombre)} ${num(n)}`).join(' · ')}</span>
      </StripHead>
      <div className="scenario-head">
        <div>
          <h3 className="sheet-subhead">{t.rDatos}</h3>
          <dl className="facts-grid">
            <Fact label={t.pedidos} value={num(d.pedidos)} />
            <Fact label={t.rLineas} value={t.rLineasValor(num(d.lineas), num(d.lineasMedia, 1))} />
            <Fact label={t.rUnidades} value={t.rUnidadesValor(num(d.unidades), num(d.maxUnidadesLinea))} />
            <Fact label={t.rPalets} value={num(d.palets)} />
            <Fact label={t.rDestinos} value={t.rDestinosValor(num(d.destinos), num(d.capitales))} />
            <Fact label={t.rImporte} value={euros(d.importe)} />
          </dl>
          <h3 className="sheet-subhead">{t.rPlan}</h3>
          <dl className="facts-grid">
            <Fact label={t.rRutas} value={t.rRutasValor(num(plan.rutas), pct(plan.ocupacionMedia))} />
            <Fact label={t.rDistancia} value={km(plan.km)} />
            <Fact label={t.rCoste} value={t.rCosteValor(euros(plan.coste), pct(datos.ahorroPct / 100, 1))} />
            <Fact label={t.rCo2} value={`${num(plan.co2Kg / 1000, 1)} t`} />
            <Fact label={t.rFrescura} value={t.rFrescuraValor(pct(plan.frescuraMin, 1), pct(plan.frescuraMedia, 1))} />
            <Fact label={t.rInfactibles} value={num(plan.infactibles)} />
            {plan.ultimaLlegada && <Fact label={t.rCalendario} value={t.rCalendarioValor(fechaHora(plan.primeraSalida), fechaHora(plan.ultimaLlegada))} />}
          </dl>
        </div>
        <ScenarioMap datos={datos} pais={pais} />
      </div>
      {datos.matriz === 'estimada' && <p className="ledger-note">{t.estimada}</p>}
      {datos.avisos.length > 0 && (
        <div className="alarm-list" role="note">
          <strong>{t.avisos}</strong>
          <ul>{datos.avisos.slice(0, 12).map((a, i) => <li key={i}>{t.aviso(a)}</li>)}</ul>
        </div>
      )}
      <h3 className="sheet-subhead">{t.fases}</h3>
      <ol className="phase-bars">
        {datos.convergencia.map((f) => (
          <li key={f.fase}><span>{f.fase}</span><b>{t.faseValor(euros(f.coste), f.rutas)}</b><i style={{ inlineSize: `${(f.coste / maxFase) * 100}%` }} aria-hidden="true" /></li>
        ))}
      </ol>
      <h3 className="sheet-subhead">{t.paises}</h3>
      <DataTable label={t.paises} columns={[
        { label: t.pais }, { label: t.pedidosCol, numeric: true }, { label: t.destinosCol, numeric: true },
        { label: t.frescMin, numeric: true }, { label: t.frescMedia, numeric: true },
      ]} rows={datos.porPais.map((p) => ({ id: p.pais, cells: [pais(p.pais), num(p.pedidos), num(p.destinos), pct(p.frescuraMin, 1), pct(p.frescuraMedia, 1)] }))} />
      {datos.cumplimiento.length > 0 && <Compliance reglas={datos.cumplimiento} rutas={plan.rutas} conductores={datos.flota.actual.conductores} />}
    </section>
    <section className="sheet" aria-labelledby="escenario-flota">
      <StripHead id="escenario-flota" title={t.flota} />
      <FleetBody datos={datos.flota} />
    </section>
    <section className="sheet" aria-labelledby="escenario-tiempos">
      <StripHead id="escenario-tiempos" title={t.tiempos}><span>{milis(datos.tiempos.total)}</span></StripHead>
      <DataTable label={t.tiempos} columns={[{ label: t.fase }, { label: t.ms, numeric: true }]}
        rows={(Object.keys(t.fasesNombre) as (keyof typeof datos.tiempos)[]).map((clave) => ({ id: clave, cells: [t.fasesNombre[clave], milis(datos.tiempos[clave])] }))} />
    </section>
  </>;
}

// --------------------------------------------------------------------- mapa
const LON: [number, number] = [-9.9, 3.7];
const LAT: [number, number] = [35.8, 44.1];
const ANCHO = 560;
const KX = Math.cos((40 * Math.PI) / 180);
const ESCALA = ANCHO / ((LON[1] - LON[0]) * KX);
const ALTO = Math.round((LAT[1] - LAT[0]) * ESCALA);
const px = ([lon, lat]: [number, number]) => [(lon - LON[0]) * KX * ESCALA, (LAT[1] - lat) * ESCALA] as const;

type Poligono = [number, number][][];
let tierra: string | null = null;
/** Silueta de la península (la misma tierra que el mapa local), proyectada una sola vez. */
function siluetaTierra() {
  if (tierra) return tierra;
  const partes: string[] = [];
  for (const feature of (land as { features: { geometry: { type: string; coordinates: unknown } }[] }).features) {
    const poligonos = (feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates) as Poligono[];
    for (const poligono of poligonos) {
      for (const anillo of poligono) {
        partes.push(anillo.map((p, i) => { const [x, y] = px(p); return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`; }).join('') + 'Z');
      }
    }
  }
  tierra = partes.join('');
  return tierra;
}

function ScenarioMap({ datos, pais }: { datos: ResultadoEscenario; pais: (nombre: string) => string }) {
  const t = useTextos(T);
  const { mapa } = datos;
  const silueta = useMemo(siluetaTierra, []);
  const [bx, by] = px(mapa.base);
  const rutas = useMemo(() => mapa.rutas.map((ruta) => {
    const puntos = [mapa.base, ...ruta, mapa.base].map((p) => px(p));
    return puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  }), [mapa]);
  const paises = [...new Set(mapa.destinos.map((d) => d.pais))];
  return (
    <figure className="scenario-map chart-figure">
      <figcaption className="sheet-subhead">{t.mapa}</figcaption>
      <ul className="chart-legend">
        <li><span className="key key--dot key--base" aria-hidden="true" />{t.base}</li>
        {paises.map((p) => <li key={p}><span className={`key key--dot key--${CLASE_PAIS[p] ?? 'es'}`} aria-hidden="true" />{pais(p)}</li>)}
      </ul>
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={t.mapaAria(mapa.destinos.length, mapa.rutas.length)}>
        <rect className="sea" width={ANCHO} height={ALTO} rx={12} />
        <path className="land" d={silueta} />
        {rutas.map((d, i) => <path key={i} className="route-line" d={d} />)}
        {mapa.destinos.map((d) => {
          const [x, y] = px(d.at);
          return <circle key={d.id} className={`dest dest--${CLASE_PAIS[d.pais] ?? 'otro'}`} cx={x} cy={y} r={d.capital ? 4.2 : 2.8}><title>{`${d.nombre} · ${pais(d.pais)}`}</title></circle>;
        })}
        <circle className="base" cx={bx} cy={by} r={6} />
        <text className="base-label halo" x={bx - 10} y={by - 10} textAnchor="end">Mataró</text>
      </svg>
    </figure>
  );
}

