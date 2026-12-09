import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { useApi, type Calidad, type ClaveIndicador, type CoordenadaCorregida } from './api';
import { contar, coordenada, num, pct } from './format';
import { Cargado, Code, Fact, PageTitle, Select, StripHead } from './ui';
import { textos, useTextos } from './i18n';
import './quality.css';

type Accion = 'corregido' | 'fusionado' | 'vaciado' | 'marcado' | 'pendiente';
type Impacto = 'alto' | 'medio' | 'bajo' | 'nulo';
type Indicador = Calidad['datos'][number];
interface Zona { numero: number; provincia: string; detectada: string; items: CoordenadaCorregida[] }

// Qué hizo Rutia con cada indicador y qué cambia en el plan. Los textos viven en T, junto a la clave que llega de la API.
const ACCIONES: Record<Accion, { tono: 'hecho' | 'marcado' | 'pendiente' }> = {
  corregido: { tono: 'hecho' },
  fusionado: { tono: 'hecho' },
  vaciado: { tono: 'marcado' },
  marcado: { tono: 'marcado' },
  pendiente: { tono: 'pendiente' },
};
const IMPACTOS: Record<Impacto, { orden: number }> = {
  alto: { orden: 0 },
  medio: { orden: 1 },
  bajo: { orden: 2 },
  nulo: { orden: 3 },
};
const RESUMEN: Record<ClaveIndicador, { accion: Accion; impacto: Impacto }> = {
  coordenadas: { accion: 'corregido', impacto: 'alto' },
  lineas_fusionadas: { accion: 'fusionado', impacto: 'nulo' },
  lineas_500: { accion: 'marcado', impacto: 'nulo' },
  fabricacion_caducidad: { accion: 'marcado', impacto: 'nulo' },
  pedidos_hora: { accion: 'pendiente', impacto: 'nulo' },
  cif: { accion: 'marcado', impacto: 'nulo' },
  codigo_postal: { accion: 'vaciado', impacto: 'nulo' },
};
type Detalle = Record<ClaveIndicador, { detalle: string; efecto: string }>;
type Etiquetas<K extends string> = Record<K, string>;

const T = textos({
  es: {
    accion: { corregido: 'Corregido', fusionado: 'Fusionado', vaciado: 'Vaciado y marcado', marcado: 'Marcado', pendiente: 'Sin corregir' } as Etiquetas<Accion>,
    impacto: { alto: 'Alto', medio: 'Medio', bajo: 'Bajo', nulo: 'Ninguno' } as Etiquetas<Impacto>,
    resumen: {
      coordenadas: {
        detalle: 'Cada punto se recoloca en el municipio de su provincia más cercano. El original se conserva.',
        efecto: 'Los pedidos de estos destinos usan el punto corregido en la matriz de carreteras.',
      },
      lineas_fusionadas: {
        detalle: 'Las líneas repetidas de un mismo pedido se suman en una sola. Las unidades totales no cambian.',
        efecto: 'Ninguno: el plan trabaja con las unidades totales de cada pedido, que son las mismas.',
      },
      lineas_500: {
        detalle: 'Se conservan y se marcan. No se recortan.',
        efecto: 'Ninguno: el plan pasa las unidades de cada pedido a palets y parte en cargas completas los pedidos que no caben en un camión.',
      },
      fabricacion_caducidad: {
        detalle: 'Se marcan los productos cuya fabricación dura lo mismo o más que su vida útil. No se cambian sus tiempos.',
        efecto: 'Ninguno: la fabricación solo decide cuándo puede salir el camión; la vida útil cuenta desde la salida.',
      },
      pedidos_hora: {
        detalle: 'Se conservan tal cual: los datos no permiten recuperar la hora real de cada pedido.',
        efecto: 'Ninguno: la fabricación empieza el día siguiente al pedido, así que la hora no se usa.',
      },
      cif: {
        detalle: 'Se conserva el cliente y su CIF se marca como no válido.',
        efecto: 'Ninguno en el plan: la planificación no usa el CIF.',
      },
      codigo_postal: {
        detalle: 'Se vacían los códigos que no corresponden a su provincia y se marcan. El original sigue en bronze.',
        efecto: 'Ninguno en el plan: las rutas se calculan con coordenadas, no con códigos postales.',
      },
    } as Detalle,
    titulo: 'Calidad de datos',
    intro: 'Qué estaba mal en la base de datos, qué ha hecho Rutia con cada problema y qué cambia en el plan.',
    aptos: 'Datos aptos para planificar, con avisos',
    listos: 'Datos listos para planificar',
    veredicto: (recolocadas: number, abiertos: number, afectan: number) =>
      `${contar(recolocadas, 'coordenada fuera de provincia está recolocada', 'coordenadas fuera de provincia están recolocadas')}, y las líneas repetidas se han fusionado. Quedan ${contar(abiertos, 'indicador marcado o sin corregir', 'indicadores marcados o sin corregir')}${afectan ? `, y ${contar(afectan, 'afecta', 'afectan')} al plan.` : ', y ninguno afecta al plan.'}`,
    destinosRevisados: 'Destinos revisados',
    recolocados: 'Recolocados',
    pedidosAfectados: 'Pedidos afectados',
    pedidosEnDestinos: (pedidos: number, destinos: number) => `${contar(pedidos, 'pedido', 'pedidos')} en ${contar(destinos, 'destino', 'destinos')}`,
    indicadoresAbiertos: 'Indicadores abiertos',
    deTotal: (a: number, b: number) => `${num(a)} de ${num(b)}`,
    todos: 'Todos',
    conEfecto: 'Con efecto en el plan',
    sinEfecto: 'Sin efecto en el plan',
    queEstabaMal: 'Qué estaba mal y qué ha hecho Rutia',
    indicadoresEnTablas: (i: number, tb: number) => `${contar(i, 'indicador', 'indicadores')} en ${contar(tb, 'tabla', 'tablas')}`,
    filtrarIndicadores: 'Filtrar indicadores por efecto en el plan',
    indicadoresLimpieza: 'Indicadores de limpieza',
    capIndicadores: 'Indicadores de limpieza con casos, acción de Rutia y efecto en el plan',
    colIndicador: 'Indicador',
    colCasos: 'Casos',
    colHecho: 'Qué ha hecho Rutia',
    colEfecto: 'Efecto en el plan',
    tabla: 'Tabla',
    de: 'de',
    destinosRecolocados: 'Destinos recolocados',
    resumenRecolocados: (a: number, b: number, c: number) => `${num(a)} de ${num(b)} destinos · ${num(c)} con pedidos`,
    mostrarDestinos: 'Mostrar destinos',
    conPedidos: 'Con pedidos',
    ordenarPor: 'Ordenar por',
    ordKm: 'Desplazamiento (mayor primero)',
    ordProvincia: 'Provincia',
    ordDestino: 'Número de destino',
    listaRecolocados: 'Lista de destinos recolocados',
    capRecolocados: 'Destinos recolocados: dónde caían, dónde quedan, desplazamiento y pedidos afectados',
    colDestino: 'Destino',
    colCaia: 'Dónde caía',
    colQueda: 'Dónde queda',
    colDesplazamiento: 'Desplazamiento',
    colPedidos: 'Pedidos',
    resaltar: (id: number, zona?: number) => `Destino ${id}, zona ${zona}: resaltar en el gráfico`,
    fueraDeEspana: 'Fuera de España',
    sinPedidos: 'Sin pedidos',
    comoComprobado: 'Cómo se ha comprobado',
    fuentes: 'Fuentes: GISCO LAU 2024 © EuroGeographics, padrón del INE y OSRM sobre OpenStreetMap.',
    destinosMedidos: 'Destinos con pedidos medidos',
    masAlejado: 'Punto más alejado de una vía',
    el95: 'El 95 % queda a menos de',
    masDe1Km: 'A más de 1 km de una vía',
    destinoUno: 'destino',
    destinoVarios: 'destinos',
    mapaSituacion: 'Mapa de situación',
    fronteras: 'Fronteras entre provincias',
    situacionAria: (n: number, zonas: string) => `Situación de las ${n} zonas con coordenadas corregidas: ${zonas}.`,
    caian: (detectada: string, n: number) => `caían en ${detectada} · ${contar(n, 'destino', 'destinos')}`,
    zonaAria: (numero: number, provincia: string, movidos: string) => `Zona ${numero}, ${provincia}: ${movidos}.`,
    destinoMovido: (id: number, km: string, municipio: string) => `destino ${id} movido ${km} km a ${municipio}`,
  },
  en: {
    accion: { corregido: 'Corrected', fusionado: 'Merged', vaciado: 'Cleared and flagged', marcado: 'Flagged', pendiente: 'Not corrected' } as Etiquetas<Accion>,
    impacto: { alto: 'High', medio: 'Medium', bajo: 'Low', nulo: 'None' } as Etiquetas<Impacto>,
    resumen: {
      coordenadas: {
        detalle: 'Each point is moved to the nearest municipality in its own province. The original is kept.',
        efecto: 'Orders for these destinations use the corrected point in the road matrix.',
      },
      lineas_fusionadas: {
        detalle: 'Repeated lines within the same order are added together into one. Total units do not change.',
        efecto: 'None: the plan works with the total units of each order, which stay the same.',
      },
      lineas_500: {
        detalle: 'They are kept and flagged. They are not trimmed.',
        efecto: 'None: the plan converts each order’s units into pallets and splits orders that do not fit in one truck into full loads.',
      },
      fabricacion_caducidad: {
        detalle: 'Products whose manufacturing takes as long as, or longer than, their shelf life are flagged. Their times are not changed.',
        efecto: 'None: manufacturing only decides when the truck can leave; shelf life counts from departure.',
      },
      pedidos_hora: {
        detalle: 'They are kept as they are: the data does not allow the real time of each order to be recovered.',
        efecto: 'None: manufacturing starts the day after the order, so the time is not used.',
      },
      cif: {
        detalle: 'The customer is kept and its CIF (tax ID) is flagged as invalid.',
        efecto: 'None for the plan: planning does not use the CIF.',
      },
      codigo_postal: {
        detalle: 'Postcodes that do not belong to their province are cleared and flagged. The original remains in bronze.',
        efecto: 'None for the plan: routes are calculated from coordinates, not postcodes.',
      },
    } as Detalle,
    titulo: 'Data quality',
    intro: 'What was wrong in the database, what Rutia has done about each problem and what changes in the plan.',
    aptos: 'Data fit for planning, with warnings',
    listos: 'Data ready for planning',
    veredicto: (recolocadas: number, abiertos: number, afectan: number) =>
      `${contar(recolocadas, 'out-of-province coordinate has been relocated', 'out-of-province coordinates have been relocated')}, and repeated lines have been merged. ${contar(abiertos, 'indicator remains', 'indicators remain')} flagged or uncorrected${afectan ? `, and ${contar(afectan, 'affects', 'affect')} the plan.` : ', and none affects the plan.'}`,
    destinosRevisados: 'Destinations reviewed',
    recolocados: 'Relocated',
    pedidosAfectados: 'Orders affected',
    pedidosEnDestinos: (pedidos: number, destinos: number) => `${contar(pedidos, 'order', 'orders')} in ${contar(destinos, 'destination', 'destinations')}`,
    indicadoresAbiertos: 'Open indicators',
    deTotal: (a: number, b: number) => `${num(a)} of ${num(b)}`,
    todos: 'All',
    conEfecto: 'With an effect on the plan',
    sinEfecto: 'Without an effect on the plan',
    queEstabaMal: 'What was wrong and what Rutia has done',
    indicadoresEnTablas: (i: number, tb: number) => `${contar(i, 'indicator', 'indicators')} in ${contar(tb, 'table', 'tables')}`,
    filtrarIndicadores: 'Filter indicators by effect on the plan',
    indicadoresLimpieza: 'Cleaning indicators',
    capIndicadores: 'Cleaning indicators with cases, Rutia’s action and effect on the plan',
    colIndicador: 'Indicator',
    colCasos: 'Cases',
    colHecho: 'What Rutia has done',
    colEfecto: 'Effect on the plan',
    tabla: 'Table',
    de: 'of',
    destinosRecolocados: 'Relocated destinations',
    resumenRecolocados: (a: number, b: number, c: number) => `${num(a)} of ${num(b)} destinations · ${num(c)} with orders`,
    mostrarDestinos: 'Show destinations',
    conPedidos: 'With orders',
    ordenarPor: 'Sort by',
    ordKm: 'Displacement (largest first)',
    ordProvincia: 'Province',
    ordDestino: 'Destination number',
    listaRecolocados: 'List of relocated destinations',
    capRecolocados: 'Relocated destinations: where they fell, where they end up, displacement and affected orders',
    colDestino: 'Destination',
    colCaia: 'Where it fell',
    colQueda: 'Where it ends up',
    colDesplazamiento: 'Displacement',
    colPedidos: 'Orders',
    resaltar: (id: number, zona?: number) => `Destination ${id}, zone ${zona}: highlight on the chart`,
    fueraDeEspana: 'Outside Spain',
    sinPedidos: 'No orders',
    comoComprobado: 'How it was checked',
    fuentes: 'Sources: GISCO LAU 2024 © EuroGeographics, INE municipal register and OSRM on OpenStreetMap.',
    destinosMedidos: 'Destinations with orders measured',
    masAlejado: 'Point furthest from a road',
    el95: '95% are within',
    masDe1Km: 'More than 1 km from a road',
    destinoUno: 'destination',
    destinoVarios: 'destinations',
    mapaSituacion: 'Location map',
    fronteras: 'Borders between provinces',
    situacionAria: (n: number, zonas: string) => `Location of the ${n} zones with corrected coordinates: ${zonas}.`,
    caian: (detectada: string, n: number) => `fell in ${detectada} · ${contar(n, 'destination', 'destinations')}`,
    zonaAria: (numero: number, provincia: string, movidos: string) => `Zone ${numero}, ${provincia}: ${movidos}.`,
    destinoMovido: (id: number, km: string, municipio: string) => `destination ${id} moved ${km} km to ${municipio}`,
  },
  ca: {
    accion: { corregido: 'Corregit', fusionado: 'Fusionat', vaciado: 'Buidat i marcat', marcado: 'Marcat', pendiente: 'Sense corregir' } as Etiquetas<Accion>,
    impacto: { alto: 'Alt', medio: 'Mitjà', bajo: 'Baix', nulo: 'Cap' } as Etiquetas<Impacto>,
    resumen: {
      coordenadas: {
        detalle: 'Cada punt es recol·loca al municipi més proper de la seva província. L’original es conserva.',
        efecto: 'Les comandes d’aquestes destinacions fan servir el punt corregit a la matriu de carreteres.',
      },
      lineas_fusionadas: {
        detalle: 'Les línies repetides d’una mateixa comanda se sumen en una de sola. Les unitats totals no canvien.',
        efecto: 'Cap: el pla treballa amb les unitats totals de cada comanda, que són les mateixes.',
      },
      lineas_500: {
        detalle: 'Es conserven i es marquen. No es retallen.',
        efecto: 'Cap: el pla passa les unitats de cada comanda a palets i parteix en càrregues completes les comandes que no caben en un camió.',
      },
      fabricacion_caducidad: {
        detalle: 'Es marquen els productes la fabricació dels quals dura tant com la seva vida útil o més. No se’n canvien els temps.',
        efecto: 'Cap: la fabricació només decideix quan pot sortir el camió; la vida útil compta des de la sortida.',
      },
      pedidos_hora: {
        detalle: 'Es conserven tal qual: les dades no permeten recuperar l’hora real de cada comanda.',
        efecto: 'Cap: la fabricació comença el dia següent a la comanda, així que l’hora no s’utilitza.',
      },
      cif: {
        detalle: 'Es conserva el client i el seu CIF es marca com a no vàlid.',
        efecto: 'Cap en el pla: la planificació no fa servir el CIF.',
      },
      codigo_postal: {
        detalle: 'Es buiden els codis que no corresponen a la seva província i es marquen. L’original continua a bronze.',
        efecto: 'Cap en el pla: les rutes es calculen amb coordenades, no amb codis postals.',
      },
    } as Detalle,
    titulo: 'Qualitat de dades',
    intro: 'Què estava malament a la base de dades, què ha fet Rutia amb cada problema i què canvia al pla.',
    aptos: 'Dades aptes per planificar, amb avisos',
    listos: 'Dades a punt per planificar',
    veredicto: (recolocadas: number, abiertos: number, afectan: number) =>
      `${contar(recolocadas, 'coordenada fora de província està recol·locada', 'coordenades fora de província estan recol·locades')}, i les línies repetides s’han fusionat. Queden ${contar(abiertos, 'indicador marcat o sense corregir', 'indicadors marcats o sense corregir')}${afectan ? `, i ${contar(afectan, 'afecta', 'afecten')} el pla.` : ', i cap afecta el pla.'}`,
    destinosRevisados: 'Destinacions revisades',
    recolocados: 'Recol·locades',
    pedidosAfectados: 'Comandes afectades',
    pedidosEnDestinos: (pedidos: number, destinos: number) => `${contar(pedidos, 'comanda', 'comandes')} en ${contar(destinos, 'destinació', 'destinacions')}`,
    indicadoresAbiertos: 'Indicadors oberts',
    deTotal: (a: number, b: number) => `${num(a)} de ${num(b)}`,
    todos: 'Tots',
    conEfecto: 'Amb efecte en el pla',
    sinEfecto: 'Sense efecte en el pla',
    queEstabaMal: 'Què estava malament i què ha fet Rutia',
    indicadoresEnTablas: (i: number, tb: number) => `${contar(i, 'indicador', 'indicadors')} en ${contar(tb, 'taula', 'taules')}`,
    filtrarIndicadores: 'Filtra els indicadors per efecte en el pla',
    indicadoresLimpieza: 'Indicadors de neteja',
    capIndicadores: 'Indicadors de neteja amb casos, acció de Rutia i efecte en el pla',
    colIndicador: 'Indicador',
    colCasos: 'Casos',
    colHecho: 'Què ha fet Rutia',
    colEfecto: 'Efecte en el pla',
    tabla: 'Taula',
    de: 'de',
    destinosRecolocados: 'Destinacions recol·locades',
    resumenRecolocados: (a: number, b: number, c: number) => `${num(a)} de ${num(b)} destinacions · ${num(c)} amb comandes`,
    mostrarDestinos: 'Mostra les destinacions',
    conPedidos: 'Amb comandes',
    ordenarPor: 'Ordena per',
    ordKm: 'Desplaçament (el més gran primer)',
    ordProvincia: 'Província',
    ordDestino: 'Número de destinació',
    listaRecolocados: 'Llista de destinacions recol·locades',
    capRecolocados: 'Destinacions recol·locades: on queien, on queden, desplaçament i comandes afectades',
    colDestino: 'Destinació',
    colCaia: 'On queia',
    colQueda: 'On queda',
    colDesplazamiento: 'Desplaçament',
    colPedidos: 'Comandes',
    resaltar: (id: number, zona?: number) => `Destinació ${id}, zona ${zona}: ressalta al gràfic`,
    fueraDeEspana: 'Fora d’Espanya',
    sinPedidos: 'Sense comandes',
    comoComprobado: 'Com s’ha comprovat',
    fuentes: 'Fonts: GISCO LAU 2024 © EuroGeographics, padró de l’INE i OSRM sobre OpenStreetMap.',
    destinosMedidos: 'Destinacions amb comandes mesurades',
    masAlejado: 'Punt més allunyat d’una via',
    el95: 'El 95 % queda a menys de',
    masDe1Km: 'A més d’1 km d’una via',
    destinoUno: 'destinació',
    destinoVarios: 'destinacions',
    mapaSituacion: 'Mapa de situació',
    fronteras: 'Fronteres entre províncies',
    situacionAria: (n: number, zonas: string) => `Situació de les ${n} zones amb coordenades corregides: ${zonas}.`,
    caian: (detectada: string, n: number) => `queien a ${detectada} · ${contar(n, 'destinació', 'destinacions')}`,
    zonaAria: (numero: number, provincia: string, movidos: string) => `Zona ${numero}, ${provincia}: ${movidos}.`,
    destinoMovido: (id: number, km: string, municipio: string) => `destinació ${id} moguda ${km} km a ${municipio}`,
  },
});

const ACCION_ABIERTA: Accion[] = ['marcado', 'vaciado', 'pendiente'];

/** Agrupa las correcciones por provincia del registro: cada grupo es una frontera concreta. */
function zonas(corregidas: CoordenadaCorregida[]): Zona[] {
  const grupos = new Map<string, CoordenadaCorregida[]>();
  for (const c of corregidas) grupos.set(c.provincia, [...(grupos.get(c.provincia) ?? []), c]);
  return [...grupos.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'es'))
    .map(([provincia, items], index) => {
      const detectadas = [...new Set(items.map((c) => /\(([^)]+)\)/.exec(c.motivo)?.[1]).filter(Boolean))];
      return { numero: index + 1, provincia, detectada: detectadas.join(', '), items };
    });
}

type Orden = 'km' | 'provincia' | 'destino';
const COMPARA: Record<Orden, (a: CoordenadaCorregida, b: CoordenadaCorregida) => number> = {
  km: (a, b) => b.correccion_km - a.correccion_km,
  provincia: (a, b) => a.provincia.localeCompare(b.provincia, 'es') || a.id_destino - b.id_destino,
  destino: (a, b) => a.id_destino - b.id_destino,
};

export function QualityPage() {
  const [intento, setIntento] = useState(0);
  const carga = useApi<Calidad>('/calidad', intento);
  const t = useTextos(T);
  return (
    <>
      <PageTitle title={t.titulo}>
        {t.intro}
      </PageTitle>
      <Cargado carga={carga} onRetry={() => setIntento((v) => v + 1)} tall>
        {(datos) => <QualityBody datos={datos} />}
      </Cargado>
    </>
  );
}

function QualityBody({ datos }: { datos: Calidad }) {
  const { coordenadas } = datos;
  return <>
    <Veredicto datos={datos} />
    <Indicadores indicadores={datos.datos} />
    <Recolocados corregidas={coordenadas.corregidas} revisadas={coordenadas.revisadas} />
    <Metodo coordenadas={coordenadas} />
  </>;
}

function Veredicto({ datos }: { datos: Calidad }) {
  const t = useTextos(T);
  const { coordenadas } = datos;
  const corregidas = coordenadas.corregidas;
  const abiertos = datos.datos.filter((i) => ACCION_ABIERTA.includes(RESUMEN[i.clave].accion));
  const enPlan = abiertos.filter((i) => RESUMEN[i.clave].impacto !== 'nulo');
  const pedidosAfectados = corregidas.reduce((total, c) => total + c.pedidos.length, 0);
  const destinosConPedido = corregidas.filter((c) => c.con_pedido).length;
  return (
    <section className="sheet quality-verdict" aria-labelledby="veredicto">
      <h2 id="veredicto" className="quality-verdict-title">
        {enPlan.length ? t.aptos : t.listos}
      </h2>
      <p className="quality-verdict-text">
        {t.veredicto(corregidas.length, abiertos.length, enPlan.length)}
      </p>
      <dl className="quality-facts">
        <Fact label={t.destinosRevisados} value={num(coordenadas.revisadas)} />
        <Fact label={t.recolocados} value={`${num(corregidas.length)} (${pct(corregidas.length / Math.max(1, coordenadas.revisadas), 1)})`} />
        <Fact label={t.pedidosAfectados} value={t.pedidosEnDestinos(pedidosAfectados, destinosConPedido)} />
        <Fact label={t.indicadoresAbiertos} value={t.deTotal(abiertos.length, datos.datos.length)} />
      </dl>
    </section>
  );
}

type FiltroIndicador = 'todos' | 'plan' | 'sin';

function Indicadores({ indicadores }: { indicadores: Indicador[] }) {
  const [filtro, setFiltro] = useState<FiltroIndicador>('todos');
  const t = useTextos(T);
  const conEfecto = indicadores.filter((i) => RESUMEN[i.clave].impacto !== 'nulo').length;
  const tablas = new Set(indicadores.map((i) => i.tabla)).size;
  const filas = indicadores
    .filter((i) => filtro === 'todos' || (filtro === 'plan') === (RESUMEN[i.clave].impacto !== 'nulo'))
    .sort((a, b) => IMPACTOS[RESUMEN[a.clave].impacto].orden - IMPACTOS[RESUMEN[b.clave].impacto].orden);
  const opciones: { id: FiltroIndicador; texto: string; n: number }[] = [
    { id: 'todos', texto: t.todos, n: indicadores.length },
    { id: 'plan', texto: t.conEfecto, n: conEfecto },
    { id: 'sin', texto: t.sinEfecto, n: indicadores.length - conEfecto },
  ];
  return (
    <section className="sheet" aria-labelledby="indicadores">
      <StripHead id="indicadores" title={t.queEstabaMal}>
        <span>{t.indicadoresEnTablas(indicadores.length, tablas)}</span>
      </StripHead>
      <div className="quality-toggle" role="group" aria-label={t.filtrarIndicadores}>
        {opciones.map((o) => (
          <button key={o.id} type="button" aria-pressed={filtro === o.id} onClick={() => setFiltro(o.id)}>
            {o.texto} <span>{num(o.n)}</span>
          </button>
        ))}
      </div>
      <div className="table-region" role="region" aria-label={t.indicadoresLimpieza} tabIndex={0}>
        <table className="quality-table quality-table--indicadores">
          <caption className="sr-only">{t.capIndicadores}</caption>
          <thead><tr>
            <th scope="col">{t.colIndicador}</th><th scope="col">{t.colCasos}</th><th scope="col">{t.colHecho}</th><th scope="col">{t.colEfecto}</th>
          </tr></thead>
          <tbody>
            {filas.map((item) => {
              const r = RESUMEN[item.clave];
              const ratio = item.valor / Math.max(1, item.total);
              const accion = ACCIONES[r.accion];
              return (
                <tr key={item.clave}>
                  <th scope="row">
                    <span className="quality-row-title">{item.indicador}</span>
                    <small>{t.tabla} <Code>{item.tabla}</Code></small>
                  </th>
                  <td data-label={t.colCasos}>
                    <span className="quality-figure">{num(item.valor)} <span>{t.de} {num(item.total)}</span> · {pct(ratio, ratio < 0.01 ? 2 : 1)}</span>
                    <span className="quality-bar" aria-hidden="true"><span style={{ inlineSize: `${Math.max(ratio * 100, 0.6)}%` }} /></span>
                  </td>
                  <td data-label={t.colHecho}>
                    <span className={`quality-chip quality-chip--${accion.tono}`}>{t.accion[r.accion]}</span>
                    <p>{t.resumen[item.clave].detalle}</p>
                  </td>
                  <td data-label={t.colEfecto}>
                    <span className={`quality-impact quality-impact--${r.impacto}`}>{t.impacto[r.impacto]}</span>
                    <p>{t.resumen[item.clave].efecto}</p>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Recolocados({ corregidas, revisadas }: { corregidas: CoordenadaCorregida[]; revisadas: number }) {
  const [solo, setSolo] = useState<'todos' | 'pedido'>('todos');
  const [orden, setOrden] = useState<Orden>('km');
  const [active, set] = useState<number | null>(null);
  const t = useTextos(T);
  const conPedido = corregidas.filter((c) => c.con_pedido).length;
  const visibles = useMemo(
    () => corregidas.filter((c) => solo === 'todos' || c.con_pedido).sort(COMPARA[orden]),
    [corregidas, solo, orden],
  );
  const grupos = useMemo(() => zonas(visibles), [visibles]);
  const zonaDe = new Map(grupos.flatMap((zona) => zona.items.map((c) => [c.id_destino, zona.numero] as const)));

  return (
    <section className="sheet quality-relocated" aria-labelledby="recolocados">
      <StripHead id="recolocados" title={t.destinosRecolocados}>
        <span>{t.resumenRecolocados(corregidas.length, revisadas, conPedido)}</span>
      </StripHead>
      <div className="quality-controls">
        <div className="quality-toggle" role="group" aria-label={t.mostrarDestinos}>
          <button type="button" aria-pressed={solo === 'todos'} onClick={() => setSolo('todos')}>
            {t.todos} <span>{num(corregidas.length)}</span>
          </button>
          <button type="button" aria-pressed={solo === 'pedido'} onClick={() => setSolo('pedido')}>
            {t.conPedidos} <span>{num(conPedido)}</span>
          </button>
        </div>
        <Select className="select--inline" showLabel label={t.ordenarPor} value={orden} onChange={(value) => setOrden(value as Orden)}
          options={[
            { value: 'km', label: t.ordKm },
            { value: 'provincia', label: t.ordProvincia },
            { value: 'destino', label: t.ordDestino },
          ]} />
      </div>

      {/* The map and the zone panels share one grid: one row when they fit, otherwise rows of half. */}
      <div className="quality-visual" style={{ '--cards': grupos.length + 1, '--half': Math.ceil((grupos.length + 1) / 2) } as CSSProperties}>
        <Locator zonas={grupos} />
        <ol className="quality-zones" role="list">
          {grupos.map((zona) => <li key={zona.numero}><ZonePanel zona={zona} active={{ id: active, set }} /></li>)}
        </ol>
      </div>

      <div className="table-region" role="region" aria-label={t.listaRecolocados} tabIndex={0}>
        <table className="quality-table quality-table--destinos">
          <caption className="sr-only">{t.capRecolocados}</caption>
          <thead><tr>
            <th scope="col">{t.colDestino}</th><th scope="col">{t.colCaia}</th><th scope="col">{t.colQueda}</th>
            <th scope="col" className="numeric">{t.colDesplazamiento}</th><th scope="col">{t.colPedidos}</th>
          </tr></thead>
          <tbody>
            {visibles.map((c) => (
              <tr key={c.id_destino} data-active={active === c.id_destino || undefined}
                onPointerEnter={() => set(c.id_destino)} onPointerLeave={() => set(null)}>
                <th scope="row">
                  <button type="button" className="quality-row-select" onFocus={() => set(c.id_destino)} onBlur={() => set(null)}
                    aria-label={t.resaltar(c.id_destino, zonaDe.get(c.id_destino))}>
                    <span className="quality-zone-number" aria-hidden="true">{zonaDe.get(c.id_destino)}</span>
                    <Code>#{c.id_destino}</Code>
                  </button>
                  <small>{c.provincia}</small>
                </th>
                <td data-label={t.colCaia}><span className="quality-stack"><strong>{c.municipio_detectado ?? t.fueraDeEspana}</strong><small>{c.motivo}</small></span></td>
                <td data-label={t.colQueda}><span className="quality-stack"><strong>{c.municipio}</strong><small>{coordenada(c.latitud, c.longitud)}</small></span></td>
                <td className="numeric" data-label={t.colDesplazamiento}>{num(c.correccion_km, 1)} km</td>
                <td data-label={t.colPedidos}>
                  {c.pedidos.length ? (
                    <ul className="quality-orders">
                      {c.pedidos.map((codigo) => (
                        <li key={codigo}><a className="quality-order-link" href={`#pedidos/${codigo}`}><Code>{codigo}</Code></a></li>
                      ))}
                    </ul>
                  ) : <span className="quality-muted">{t.sinPedidos}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Metodo({ coordenadas }: { coordenadas: Calidad['coordenadas'] }) {
  const acceso = coordenadas.accesoCarretera;
  const t = useTextos(T);
  return (
    <section className="sheet" aria-labelledby="metodo">
      <StripHead id="metodo" title={t.comoComprobado} />
      <div className="quality-method">
        <div>
          <p className="sheet-text">{coordenadas.metodo}</p>
          <p className="quality-sources">{t.fuentes}</p>
        </div>
        <dl className="quality-facts quality-facts--stack">
          <Fact label={t.destinosMedidos} value={num(acceso.destinos)} />
          <Fact label={t.masAlejado} value={`${num(acceso.maxM)} m`} />
          <Fact label={t.el95} value={`${num(acceso.p95M)} m`} />
          <Fact label={t.masDe1Km} value={contar(acceso.masDe1Km, t.destinoUno, t.destinoVarios)} />
        </dl>
      </div>
    </section>
  );
}

// Mapa de situación: península y Baleares, equirectangular a 40° N.
const VIEW = { west: -9.6, east: 4.6, north: 44.1, south: 35.8 };
const K = Math.cos((40 * Math.PI) / 180);
const S = 30;
const locate = (lon: number, lat: number): [number, number] => [(lon - VIEW.west) * K * S, (VIEW.north - lat) * S];

function landPath(land: FeatureCollection<Polygon | MultiPolygon>) {
  const parts: string[] = [];
  for (const feature of land.features) {
    const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    for (const polygon of polygons) for (const ring of polygon) {
      parts.push(ring.map(([lon, lat], index) => {
        const [x, y] = locate(lon, lat);
        return `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }).join('') + 'Z');
    }
  }
  return parts.join('');
}

const MARKER_R = 13;

/** Pushes apart markers closer than `gap`, so neighbouring zones (Ourense and Pontevedra) stay readable. */
function spread(points: [number, number][], gap: number) {
  const out = points.map(([x, y]) => [x, y] as [number, number]);
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const dx = out[j][0] - out[i][0];
      const dy = out[j][1] - out[i][1];
      const distance = Math.hypot(dx, dy);
      if (distance >= gap) continue;
      const [ux, uy] = distance > 0.01 ? [dx / distance, dy / distance] : [1, 0];
      const push = (gap - distance) / 2;
      out[i] = [out[i][0] - ux * push, out[i][1] - uy * push];
      out[j] = [out[j][0] + ux * push, out[j][1] + uy * push];
    }
  }
  return out;
}

function Locator({ zonas: lista }: { zonas: Zona[] }) {
  const [land, setLand] = useState<string | null>(null);
  const t = useTextos(T);
  useEffect(() => {
    let alive = true;
    import('./data/land.json').then((module) => {
      if (alive) setLand(landPath(module.default as unknown as FeatureCollection<Polygon | MultiPolygon>));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const width = (VIEW.east - VIEW.west) * K * S;
  const height = (VIEW.north - VIEW.south) * S;
  const markers = spread(lista.map((zona) => {
    const lon = zona.items.reduce((sum, c) => sum + c.longitud, 0) / zona.items.length;
    const lat = zona.items.reduce((sum, c) => sum + c.latitud, 0) / zona.items.length;
    return locate(lon, lat);
  }), MARKER_R * 2 + 3);
  return (
    <figure className="quality-locator">
      <figcaption>
        <strong>{t.mapaSituacion}</strong>
        <small>{t.fronteras}</small>
      </figcaption>
      <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} role="img"
        aria-label={t.situacionAria(lista.length, lista.map((z) => `${z.numero}, ${z.provincia}`).join('; '))}>
        {land && <path className="quality-land" d={land} />}
        {lista.map((zona, index) => {
          const [x, y] = markers[index];
          return (
            <g key={zona.numero} className="quality-locator-zone" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
              <circle r={MARKER_R} />
              <text y="5">{zona.numero}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

type Active = { id: number | null; set: (id: number | null) => void };
const W = 240;
const H = 170;
/** Rough advance of one character of the 12 px bold label, in viewBox units. */
const LABEL_CHAR = 6.9;

type Point = [number, number];

/**
 * Places a town name next to its point, on the side the arrows arrive from the least:
 * past the arrowhead, so the name never sits on its own arrows, and inside the panel.
 */
function placeLabel([x, y]: Point, origins: Point[], text: string) {
  const ox = origins.reduce((sum, [px]) => sum + px, 0) / origins.length;
  const oy = origins.reduce((sum, [, py]) => sum + py, 0) / origins.length;
  const dx = x - ox;
  const dy = y - oy;
  const width = text.length * LABEL_CHAR;
  const start = dx >= 0;
  const fits = start ? x + 8 + width <= W - 4 : x - 8 - width >= 4;
  // Arrows mostly vertical, or no room past the arrowhead: the name goes above or below instead.
  if (Math.abs(dy) > Math.abs(dx) * 1.5 || !fits) {
    const below = dy >= 0 ? y + 17 <= H - 4 : y - 9 < 12;
    return {
      x: Math.min(Math.max(x, width / 2 + 4), W - width / 2 - 4),
      y: below ? y + 17 : y - 9,
      anchor: 'middle' as const,
    };
  }
  return { x: start ? x + 8 : x - 8, y: Math.min(Math.max(y + 4, 12), H - 4), anchor: start ? 'start' as const : 'end' as const };
}
const KM_LON = 111.32;
const KM_LAT = 110.57;

function ZonePanel({ zona, active }: { zona: Zona; active: Active }) {
  const arrow = useId();
  const t = useTextos(T);
  const frame = useMemo(() => {
    const points = zona.items.flatMap((c) => [[c.lon_original, c.lat_original], [c.longitud, c.latitud]]);
    const lons = points.map(([lon]) => lon);
    const lats = points.map(([, lat]) => lat);
    const lon0 = (Math.min(...lons) + Math.max(...lons)) / 2;
    const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2;
    const k = Math.cos((lat0 * Math.PI) / 180);
    const km = ([lon, lat]: number[]) => [(lon - lon0) * KM_LON * k, (lat0 - lat) * KM_LAT];
    const spanX = Math.max(10, ...points.map((p) => Math.abs(km(p)[0]) * 2));
    const spanY = Math.max(8, ...points.map((p) => Math.abs(km(p)[1]) * 2));
    const scale = Math.min((W * 0.8) / spanX, (H * 0.68) / spanY);
    const at = (lon: number, lat: number): [number, number] => {
      const [x, y] = km([lon, lat]);
      return [W / 2 + x * scale, H / 2 + y * scale];
    };
    return { at, scale };
  }, [zona.items]);
  const destinos = new Map<string, { c: CoordenadaCorregida; origins: Point[] }>();
  for (const c of zona.items) {
    const key = `${c.latitud},${c.longitud}`;
    const entry = destinos.get(key) ?? { c, origins: [] };
    entry.origins.push(frame.at(c.lon_original, c.lat_original));
    destinos.set(key, entry);
  }

  return (
    <figure className="quality-zone" data-dim={(active.id !== null && !zona.items.some((c) => c.id_destino === active.id)) || undefined}>
      <figcaption>
        <span className="quality-zone-number" aria-hidden="true">{zona.numero}</span>
        <strong>{zona.provincia}</strong>
        <small>{t.caian(zona.detectada, zona.items.length)}</small>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={t.zonaAria(zona.numero, zona.provincia, zona.items.map((c) => t.destinoMovido(c.id_destino, num(c.correccion_km, 1), c.municipio)).join('; '))}>
        <defs>
          <marker id={arrow} viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path className="quality-arrowhead" d="M0 0.5L8 4L0 7.5Z" />
          </marker>
        </defs>
        {zona.items.map((c) => {
          const [x1, y1] = frame.at(c.lon_original, c.lat_original);
          const [x2, y2] = frame.at(c.longitud, c.latitud);
          const length = Math.hypot(x2 - x1, y2 - y1) || 1;
          const trim = Math.min(6, length / 3);
          return (
            <g key={c.id_destino} className="quality-move" data-active={active.id === c.id_destino || undefined}
              onPointerEnter={() => active.set(c.id_destino)} onPointerLeave={() => active.set(null)}>
              <line x1={x1} y1={y1} x2={x2 - ((x2 - x1) / length) * trim} y2={y2 - ((y2 - y1) / length) * trim} markerEnd={`url(#${arrow})`} />
              <circle className="quality-from" cx={x1} cy={y1} r={4.5} />
            </g>
          );
        })}
        {[...destinos.entries()].map(([key, { c, origins }]) => {
          const at = frame.at(c.longitud, c.latitud);
          const name = c.municipio.split(' / ')[0];
          const label = placeLabel(at, origins, name);
          return (
            <g key={key}>
              <circle className="quality-to" cx={at[0]} cy={at[1]} r={4.5} />
              <text className="quality-target-label" x={label.x} y={label.y} textAnchor={label.anchor}>{name}</text>
            </g>
          );
        })}
        <g className="quality-scale" transform={`translate(10 ${H - 12})`} aria-hidden="true">
          <line x1={0} x2={10 * frame.scale} y1={0} y2={0} />
          <text x={10 * frame.scale + 5} y={3.5}>10 km</text>
        </g>
      </svg>
    </figure>
  );
}
