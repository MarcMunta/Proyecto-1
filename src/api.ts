import { useEffect, useState } from 'react';
import { idiomaActual, textos } from './i18n';

export type EstadoEntrega = 'Entregado' | 'En reparto' | 'En fabricación';
export type EstadoRuta = 'Programada' | 'En ruta' | 'Completada';
export type EstadoLote = 'Programado' | 'En fabricación' | 'Expedido';

export interface Entrega {
  numero: number;
  envio: string;
  idPedido: number;
  pedido: string;
  cliente: string;
  municipio: string;
  provincia: string;
  lat: number;
  lon: number;
  llegada: string;
  descargaMin: number;
  unidades: number;
  palets: number;
  frescura: number;
  /** Días de vida útil que le quedan al producto más perecedero al llegar. */
  vidaUtilDias: number;
  caducidadDias: number;
  /** Fabricación sincronizada: empieza a fabricarse para terminar justo al cargar. */
  fabricacionInicio: string;
  /** Si se entrega camino del punto más lejano o ya de vuelta a la base. */
  sentido: 'ida' | 'vuelta';
  estado: EstadoEntrega;
  ruta?: string;
  camion?: string;
  salida?: string;
}

export interface RutaResumen {
  id: string;
  camion: string;
  conductor: string;
  estado: EstadoRuta;
  nombre: string;
  corredor: string;
  provincias: string[];
  salida: string;
  llegada: string;
  km: number;
  horas: number;
  horasConduccion: number;
  noches: number;
  litros: number;
  /** Litros del equipo de frío, de la salida a la última descarga (incluidos en litros). */
  litrosFrio: number;
  co2Kg: number;
  coste: number;
  unidades: number;
  palets: number;
  ocupacion: number;
  frescuraMin: number;
  pausas: number;
  repostajes: number;
  litrosRepostados: number;
  combustibleMin: number;
  /** Kilómetros de la última entrega a la base, con el camión vacío. */
  kmVacio: number;
  /** La jornada de vuelta se alargó a 10 h para que el conductor duerma en casa. */
  jornadaAmpliada: boolean;
  horasTrabajo: number;
  entregas: Entrega[];
  alerta?: string;
}

export type TipoParada = 'base' | 'entrega' | 'pausa' | 'repostaje' | 'descanso';

export interface Parada {
  id: string;
  tipo: TipoParada;
  titulo: string;
  detalle: string;
  at: [number, number];
  llegada: string;
  salida: string;
  minutos: number;
  combustible: number;
  conduccionRestante: number;
  completada: boolean;
  numero?: number;
  pedido?: string;
  idPedido?: number;
  frescura?: number;
}

export interface Paso {
  type: string;
  modifier?: string;
  at: number[];
  bearing: number;
  distance: number;
  seconds: number;
  path: number[][];
  exit?: number;
  roundaboutBearing?: number;
  name?: string;
  ref?: string;
  destination?: string;
}

export interface RutaDetalle extends RutaResumen {
  geometria: [number, number][];
  /** Vuelta en vacío desde la última entrega hasta la base. */
  geometriaVuelta: [number, number][];
  geometriaFuente: 'osrm' | 'estimada';
  paradas: Parada[];
  siguienteParada: string;
  tramos: { steps: Paso[] }[];
}

/** Rutia, el orden de un navegador (tipo Google Maps) y un camión por pedido, con el mismo simulador. */
export type MetodoComparado = 'rutia' | 'navegador' | 'directo';

export interface TotalesComparados {
  camiones: number;
  km: number;
  horas: number;
  horasConduccion: number;
  litros: number;
  coste: number;
  frescuraMin: number;
  frescuraMedia: number;
  pausas: number;
  noches: number;
  /** Todas las entregas llegan con la frescura mínima exigida. */
  factible: boolean;
}

export interface OpcionComparada extends TotalesComparados {
  /** Entregas en el orden de esta opción. */
  paradas: { pedido: string; municipio: string; lat: number; lon: number; frescura: number }[];
  /** Trazado por carretera [lon, lat]; vacío para Rutia, que ya está en el mapa. */
  lineas: [number, number][][];
}

export interface ComparacionRuta {
  ruta: string;
  /** El navegador elige el mismo orden de paradas que Rutia. */
  mismoOrden: boolean;
  base: [number, number];
  opciones: Record<MetodoComparado, OpcionComparada>;
  /** Las tres opciones aplicadas a todas las rutas del plan. */
  plan: Record<MetodoComparado, TotalesComparados> & { rutas: number; rutasDistintas: number };
}

export interface Totales {
  rutas: number;
  km: number;
  horasConduccion: number;
  litros: number;
  litrosFrio: number;
  co2Kg: number;
  coste: number;
  noches: number;
}

export interface PlanResumen extends Totales {
  envios: number;
  flota: number;
  ocupacionMedia: number;
  frescuraMin: number;
  frescuraMedia: number;
  entregasSinFrescura: number;
  primeraSalida: string;
  ultimaLlegada: string;
  rutasPorEstado: Record<EstadoRuta, number>;
  conductores: number;
  plantilla: number;
  pausas: number;
  repostajes: number;
  jornadasAmpliadas: number;
  kmVacio: number;
  /** Palets de todos los envíos y viajes que harían falta con los camiones llenos. */
  palets: number;
  viajesMinimos: number;
  /** Palets del envío más pequeño y del más grande. */
  paletsEnvio: [number, number];
}

export interface Comparacion {
  sinOptimizar: Totales;
  ahorroKm: number;
  ahorroCoste: number;
  ahorroCo2Kg: number;
  ahorroPct: number;
}

export interface Resumen {
  referencia: string;
  datos: {
    pedidos: number; unidades: number; lineas: number; importe: number;
    clientes: number; clientesTotal: number; destinos: number; destinosTotal: number;
    productos: number; productosTotal: number; provincias: number;
  };
  plan: PlanResumen;
  comparacion: Comparacion;
  coordenadas: { revisadas: number; corregidas: number; corregidasConPedido: number };
  entregasHoy: Entrega[];
  proximasSalidas: RutaResumen[];
  rutasEnCurso: RutaResumen[];
  menorFrescura: Entrega[];
}

export interface Pagina<T> {
  total: number;
  pagina: number;
  tamano: number;
  items: T[];
}

export interface PedidoFila {
  id_pedido: number;
  codigo: string;
  fecha_pedido: string;
  id_cliente: number;
  cliente: string;
  id_destino: number;
  direccion: string;
  ciudad: string;
  municipio: string | null;
  provincia: string;
  latitud: number;
  longitud: number;
  estado_coordenadas: string;
  lineas: number;
  unidades: number;
  importe: number;
  fabricacion_max_dias: number;
  caducidad_min_dias: number;
  ruta: string;
  camion: string;
  salida: string;
  entrega: string;
  frescura: number;
  estado: EstadoEntrega;
  envios: number;
}

export interface LineaPedido {
  numero_linea: number;
  id_producto: number;
  producto: string;
  categoria: string;
  cantidad: number;
  precio_venta: number;
  importe: number;
  fabricacion_dias: number;
  caducidad_dias: number;
  inicio_fabricacion: string;
  caduca: string;
  n_lineas_origen: number;
}

export interface PedidoDetalle extends PedidoFila {
  entregas: Entrega[];
  /** Lectura literal del enunciado: cuándo estaría fabricado, cuándo caducaría y el margen (negativo: no llega). */
  caducidadLiteral: { listo: string; caduca: string; margenDias: number };
  lineasDetalle: LineaPedido[];
  categorias: { categoria: string; unidades: number; lineas: number; fabricacion_dias: number; caducidad_dias: number }[];
}

export interface ProductoFila {
  id_producto: number;
  nombre: string;
  categoria: string;
  precio_venta: number;
  tiempo_fabricacion_medio_dias: number;
  caducidad_dias: number;
  fabricacion_ge_caducidad: boolean;
  unidades_pedidas: number;
  pedidos: number;
}

export interface Lote {
  lote: string;
  salida: string;
  unidades: number;
  pedidos: string[];
  inicioFabricacion: string;
  caduca: string;
  estado: EstadoLote;
}

export interface ProductoDetalle extends ProductoFila {
  referencia: string;
  lotes: Lote[];
}

export interface CoordenadaCorregida {
  id_destino: number;
  direccion: string;
  ciudad: string;
  provincia: string;
  estado_coordenadas: string;
  motivo: string;
  lat_original: number;
  lon_original: number;
  latitud: number;
  longitud: number;
  municipio_detectado: string | null;
  municipio: string;
  correccion_km: number;
  con_pedido: boolean;
  /** Códigos de los pedidos de este destino (P-0048…); vacío si no tiene ninguno. */
  pedidos: string[];
}

export type ClaveIndicador = 'cif' | 'codigo_postal' | 'coordenadas' | 'lineas_fusionadas' | 'lineas_500' | 'fabricacion_caducidad' | 'pedidos_hora';

export interface Calidad {
  coordenadas: {
    revisadas: number;
    porEstado: Record<string, number>;
    corregidas: CoordenadaCorregida[];
    accesoCarretera: { destinos: number; maxM: number; p95M: number; masDe1Km: number };
    metodo: string;
  };
  datos: { clave: ClaveIndicador; tabla: string; indicador: string; valor: number; total: number }[];
}

export interface Parametros {
  /** Pesos aprendidos del ahorro (1 y 0 en el Clarke-Wright clásico). */
  ahorro_lambda?: number;
  ahorro_mu?: number;
  flota: number;
  conductores: number;
  palets_por_camion: number;
  unidades_por_palet: number;
  frescura_minima: number;
  hora_salida: number;
  consumo_vacio_l_100km: number;
  consumo_lleno_l_100km: number;
  frio_l_h: number;
  precio_gasoleo: number;
  coste_conductor_h: number;
  coste_fijo_salida: number;
  dieta_noche: number;
  co2_kg_l: number;
  deposito_l: number;
  descarga_fija_min: number;
  descarga_min_palet: number;
  capacidad_unidades: number;
}

export interface Ficha {
  parametros: Parametros;
  resumen: PlanResumen;
  comparacion: Comparacion;
  convergencia: { fase: string; rutas: number; coste: number; km: number }[];
  matriz: string;
  cumplimiento: Regla[];
}

/** Una regla de la normativa medida sobre el plan entero. */
export interface Regla {
  id: string;
  regla: string;
  norma: string;
  limite: string;
  valor: string;
  cumple: boolean;
  nota?: string;
}

export interface TurnoConductor {
  ruta: string;
  nombre: string;
  camion: string;
  salida: string;
  llegada: string;
  noches: number;
}

export interface Conductor {
  nombre: string;
  rutas: TurnoConductor[];
  descansosSemanales: { inicio: string; fin: string }[];
  diasTrabajados: number;
  horasConduccion: number;
  horasTrabajo: number;
  semanas: { semana: string; conduccion: number; trabajo: number }[];
}

export interface CuadranteConductores {
  inicio: string;
  fin: string;
  referencia: string;
  conductores: Conductor[];
  cumplimiento: Regla[];
}

export interface Modelo extends Ficha {
  pasos: { titulo: string; texto: string }[];
  restricciones: string[];
}

export type Escenario = Partial<Pick<Parametros,
  'flota' | 'conductores' | 'palets_por_camion' | 'unidades_por_palet' | 'frescura_minima' | 'precio_gasoleo'
  | 'consumo_vacio_l_100km' | 'consumo_lleno_l_100km' | 'frio_l_h' | 'coste_conductor_h'>> & {
  /** Supuestos literales del enunciado: el kilómetro cuesta siempre lo mismo… */
  coste_km?: number | null;
  /** …y el camión va siempre a la misma velocidad media. */
  velocidad_kmh?: number | null;
};

// ---------- Flota mínima (/api/flota) ----------
export interface PuntoFlota {
  camiones: number;
  conductores: number;
  inversion: number;
  /** false: con tan pocos camiones el cuadrante no cabe en un año. */
  cabe: boolean;
  /** Plazo de entrega desde que el pedido está fabricado, en días (peor pedido / media). */
  plazoMaxDias?: number;
  plazoMedioDias?: number;
  /** Desde que el cliente hace el pedido (incluye la fabricación). */
  desdePedidoMaxDias?: number | null;
  esperaMediaDias?: number;
  esperaMaxDias?: number;
  ultimaLlegada?: string;
}

export interface Flota {
  rutas: number;
  inversionCamion: number;
  conductoresPorCamion: number;
  objetivoDias: number;
  actual: PuntoFlota;
  puntos: PuntoFlota[];
  /** La flota más pequeña que entrega todo dentro del objetivo (null si ninguna lo consigue). */
  minima: PuntoFlota | null;
  /** La flota con la que ya no espera ninguna ruta. */
  menorPlazo: PuntoFlota;
  plazoMinimoPosible: number;
}

// ---------- Incertidumbre (/api/incertidumbre) ----------
export interface RiesgoRuta {
  id: string;
  frescuraPlan: number;
  probBajoUmbral: number;
  frescuraP5: number;
  probNocheExtra: number;
  retrasoMedioH: number;
  retrasoP95H: number;
  costeP95: number;
  costePlan: number;
}

export interface Riesgo {
  diseno: { muestras: number; sesgo: number; sigma_tramo: number; prob_incidencia: number; incidenciaH: [number, number]; sigma_descarga: number; semilla: number };
  plan: {
    coste: number; costeMedio: number; costeP5: number; costeP50: number; costeP95: number; sobrecosteMedioPct: number;
    probAlgunaBajoUmbral: number; entregasBajoUmbralMedia: number; entregas: number; nochesExtraMedia: number;
    frescuraMinP5: number; frescuraMinPlan: number; frescuraMinima: number;
    /** [desde, hasta, muestras] */
    histograma: [number, number, number][];
  };
  rutas: RiesgoRuta[];
}

// ---------- Aprendizaje (/api/aprendizaje) ----------
export interface Aprendizaje {
  generado: string;
  segundos: number;
  experiencia: { entrenamiento: number; sinteticos: number; reales: number; prueba: number; pedidosEntrenamiento: number };
  rejilla: { lambda: number; mu: number; entrenamientoPct: number }[];
  mejorEntrenamiento: { lambda: number; mu: number; entrenamientoPct: number };
  prueba: { escenarios: number; mejoraPct: number; gana: number; empata: number; pierde: number; pValor: number };
  real: { pedidos: number; costeClasico: number; costeAprendido: number; mejoraPct: number };
  adoptado: boolean;
  elegido: { lambda: number; mu: number };
  activo: { lambda: number; mu: number };
}

// ---------- Escenarios de entrenamiento o reales (/api/escenarios) ----------
export interface ParametrosEscenario {
  flota: number;
  conductores: number;
  objetivo_dias: number;
  coste_km?: number | null;
  velocidad_kmh?: number | null;
}

export interface PeticionEscenario extends ParametrosEscenario {
  pedidos: number;
  lineas_media: number;
  max_unidades: number;
  extranjeros: boolean;
  destinos_extra: number;
  semilla: number;
}

export type AvisoEscenario =
  | { tipo: 'pedido_mayor_que_camion'; pedido: number; unidades: number; palets: number; cargas: number }
  | { tipo: 'plantilla_insuficiente' }
  | { tipo: 'rutas_infactibles'; rutas: number };

export interface ResultadoEscenario {
  origen: 'generado' | 'importado';
  datos: {
    pedidos: number; lineas: number; unidades: number; lineasMedia: number; maxUnidadesLinea: number; palets: number;
    destinos: number; capitales: number; paises: Record<string, number>; importe: number;
  };
  matriz: string;
  plan: {
    rutas: number; km: number; coste: number; litros: number; co2Kg: number; noches: number; horasConduccion: number;
    ocupacionMedia: number; frescuraMin: number; frescuraMedia: number; entregas: number; infactibles: number;
    primeraSalida: string; ultimaLlegada?: string | null;
  };
  sinOptimizar: { rutas: number; km: number; coste: number };
  ahorroPct: number;
  convergencia: { fase: string; coste: number; rutas: number }[];
  cumplimiento: Regla[];
  porPais: { pais: string; pedidos: number; destinos: number; frescuraMin: number; frescuraMedia: number }[];
  flota: Flota;
  tiempos: Record<'preparacion' | 'clarkeWright' | 'vnd' | 'cuadrante' | 'flota' | 'total', number>;
  avisos: AvisoEscenario[];
  mapa: {
    base: [number, number];
    destinos: { id: number; nombre: string; pais: string; capital: boolean; at: [number, number] }[];
    rutas: [number, number][][];
  };
}

/** Error de una fila del CSV importado: el motivo es una clave que la web traduce. */
export interface ErrorImportacion { fila: number; campo: string; motivo: string }

export interface Simulacion extends Ficha {
  actual: Ficha;
  rutas: Omit<RutaResumen, 'entregas'>[];
}

// ---------- Evaluación del modelo (/api/evaluacion) ----------
export type ClaveMetodo = 'directo' | 'vecino' | 'barrido' | 'lns' | 'cw' | 'rutia';

/** Lo que cuesta y cómo queda un plan hecho con un método. */
export interface MedidaPlan {
  coste: number; km: number; rutas: number; ocupacion: number; noches: number; horas: number;
  kmVacio: number; frescuraMedia: number; infactibles: number; ms: number;
}

export interface MetodoEvaluado {
  clave: ClaveMetodo; nombre: string; familia: string; descripcion: string;
  /** Rango medio de Friedman: 1 = el más barato en todos los escenarios. */
  rangoMedio: number;
  /** Cuánto más caro que el mejor método de cada escenario, de media (0,08 = 8 %). */
  excesoMedio: number; excesoIc: [number, number];
  mejorEn: number;
  costeMedio: number; kmMedio: number; rutasMedias: number; ocupacionMedia: number; msMedio: number;
}

/** Rutia frente a otro método: Wilcoxon pareado unilateral con corrección de Holm. */
export interface ComparacionPareada {
  contra: ClaveMetodo;
  ahorroMedio: number; ahorroIc: [number, number]; ahorroEurosMedio: number;
  victorias: number; empates: number; derrotas: number;
  w: number; p: number; pHolm: number; significativa: boolean;
  /** Correlación biserial de rangos (tamaño del efecto), de −1 a 1. */
  r: number;
  /** Shapiro-Wilk sobre las diferencias: < 0,05 = no son normales. */
  shapiroP: number;
}

export interface CasoSensibilidad { valor: number; coste: number; rutas: number; km: number; infactibles: number }

export interface Evaluacion {
  version: number;
  generado: string;
  diseno: {
    instancias: number; pedidos: number; semilla: number; remuestreos: number; alfa: number;
    lnsPorPedido: number; estresIteraciones: number; variacion: number; pedidosTotales: number;
  };
  metodos: MetodoEvaluado[];
  instancias: { id: number; pedidos: number; palets: number; resultados: Record<ClaveMetodo, MedidaPlan> }[];
  friedman: { estadistico: number; gl: number; p: number; cd: number; q: number; n: number; k: number };
  pareadas: ComparacionPareada[];
  planReal: {
    metodos: Record<ClaveMetodo, MedidaPlan>;
    palets: number; viajesMinimos: number; frescuraMinima: number;
    /** Frescura de cada entrega del plan de Rutia, ordenada. */
    frescuras: number[];
  };
  sensibilidad: {
    base: { coste: number; rutas: number; km: number };
    variacion: number;
    parametros: { clave: string; nombre: string; unidad: string; base: number; bajo: CasoSensibilidad; alto: CasoSensibilidad }[];
  };
  estres: {
    iteraciones: number;
    rutia: number;
    curvas: { inicio: ClaveMetodo; costeInicial: number; costeFinal: number; rutasFinal: number; traza: [number, number][] }[];
  };
}

interface EvaluacionPendiente { estado: 'calculando'; progreso: string | null }

export class ApiError extends Error {
  /** `detalle`: el cuerpo de error de la API cuando no es un texto (por ejemplo, la lista de filas inválidas). */
  constructor(message: string, readonly status: number, readonly detalle?: unknown) {
    super(message);
  }
}

const ERRORES = textos({
  es: {
    sinConexion: 'No hay conexión con la API de Rutia. Arráncala desde la carpeta backend con «uv run uvicorn app.api:app».',
    codigo: (status: number) => `La API respondió con el código ${status}.`,
  },
  en: {
    sinConexion: 'Cannot reach the Rutia API. Start it from the backend folder with “uv run uvicorn app.api:app”.',
    codigo: (status: number) => `The API answered with status ${status}.`,
  },
  ca: {
    sinConexion: 'No hi ha connexió amb l’API de Rutia. Engega-la des de la carpeta backend amb «uv run uvicorn app.api:app».',
    codigo: (status: number) => `L’API ha respost amb el codi ${status}.`,
  },
});

/**
 * Demo estática (`npm run build:pages`, GitHub Pages): no hay API y las respuestas salen de las
 * instantáneas de demo-api/. En la compilación normal vale false y Vite quita ese código.
 */
export const ESTATICO = import.meta.env.VITE_RUTIA_STATIC === '1';

/** Escenario del Planificador ya calculado en la demo estática (cambios en las unidades del formulario). */
export interface EscenarioDemo { id: string; cambios: Record<string, number> }

/** Escenario de entrenamiento ya calculado en la demo estática: la petición completa que lo genera. */
export interface EntrenamientoDemo { id: string; cuerpo: PeticionEscenario }

/** Plantilla CSV de los escenarios importados. */
export const URL_PLANTILLA = ESTATICO ? `${import.meta.env.BASE_URL}demo-api/escenarios/plantilla.csv` : '/api/escenarios/plantilla';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const idioma = idiomaActual();
  if (ESTATICO) return (await import('./demo/estatico')).pedirDemo<T>(path, idioma, init);
  const errores = ERRORES[idioma];
  let response: Response;
  try {
    // La API traduce sus textos (explicaciones, avisos, errores) según Accept-Language.
    response = await fetch(`/api${path}`, { headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Language': idioma }, ...init });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(errores.sinConexion, 0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: unknown } | null;
    const detail = typeof body?.detail === 'string' ? body.detail
      : response.status >= 500 ? errores.sinConexion
      : errores.codigo(response.status);
    throw new ApiError(detail, response.status, body?.detail);
  }
  return response.json() as Promise<T>;
}

const cache = new Map<string, Promise<unknown>>();

/** GET con caché en memoria: el plan es determinista mientras la API sigue en marcha. */
export function get<T>(path: string): Promise<T> {
  const clave = `${idiomaActual()} ${path}`;
  let pending = cache.get(clave) as Promise<T> | undefined;
  if (!pending) {
    pending = request<T>(path);
    cache.set(clave, pending);
    pending.catch(() => cache.delete(clave));
  }
  return pending;
}

export function simular(escenario: Escenario, signal?: AbortSignal) {
  return request<Simulacion>('/plan/simular', { method: 'POST', body: JSON.stringify(escenario), signal });
}

export function generarEscenario(peticion: PeticionEscenario, signal?: AbortSignal) {
  return request<ResultadoEscenario>('/escenarios/generar', { method: 'POST', body: JSON.stringify(peticion), signal });
}

export function importarEscenario(filas: Record<string, string>[], parametros: ParametrosEscenario, signal?: AbortSignal) {
  return request<ResultadoEscenario>('/escenarios/importar', { method: 'POST', body: JSON.stringify({ ...parametros, filas }), signal });
}

/** Errores por fila de una importación rechazada (422), o null si el error es de otro tipo. */
export function erroresImportacion(error: ApiError): ErrorImportacion[] | null {
  const detalle = error.detalle as { errores?: ErrorImportacion[] } | undefined;
  return Array.isArray(detalle?.errores) ? detalle.errores : null;
}

export function query(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== false) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export type Carga<T> = { estado: 'cargando' } | { estado: 'error'; error: ApiError } | { estado: 'listo'; datos: T };

/** Carga una ruta GET de la API. Con `path` null la carga queda en espera. `intento` fuerza un reintento. */
export function useApi<T>(path: string | null, intento = 0): Carga<T> {
  const key = path && `${path}#${intento}`;
  const [state, setState] = useState<{ key: string | null; carga: Carga<T> }>({ key, carga: { estado: 'cargando' } });
  useEffect(() => {
    if (!path) return;
    let active = true;
    get<T>(path).then(
      (datos) => { if (active) setState({ key, carga: { estado: 'listo', datos } }); },
      (error: unknown) => {
        if (active) setState({ key, carga: { estado: 'error', error: error instanceof ApiError ? error : new ApiError(String(error), 0) } });
      },
    );
    return () => { active = false; };
  }, [path, key]);
  return state.key === key ? state.carga : { estado: 'cargando' };
}

// Una evaluación terminada por idioma: los números son los mismos, los textos no.
const evaluaciones = new Map<string, Evaluacion>();

/**
 * La evaluación tarda alrededor de un minuto la primera vez: la API responde 202 con el progreso
 * mientras calcula en segundo plano. Este hook pregunta cada dos segundos hasta tenerla.
 */
export function useEvaluacion(intento = 0): { carga: Carga<Evaluacion>; progreso: string | null } {
  const idioma = idiomaActual();
  const evaluacionLista = evaluaciones.get(idioma) ?? null;
  const [state, setState] = useState<{ intento: number; carga: Carga<Evaluacion>; progreso: string | null }>(() => ({
    intento, carga: evaluacionLista ? { estado: 'listo', datos: evaluacionLista } : { estado: 'cargando' }, progreso: null,
  }));
  useEffect(() => {
    if (evaluacionLista) return;
    let active = true;
    let timer: number | undefined;
    const preguntar = () => {
      request<Evaluacion | EvaluacionPendiente>('/evaluacion').then(
        (body) => {
          if (!active) return;
          if ('estado' in body) {
            setState({ intento, carga: { estado: 'cargando' }, progreso: body.progreso });
            timer = window.setTimeout(preguntar, 2000);
          } else {
            evaluaciones.set(idioma, body);
            setState({ intento, carga: { estado: 'listo', datos: body }, progreso: null });
          }
        },
        (error: unknown) => {
          if (active) setState({ intento, carga: { estado: 'error', error: error instanceof ApiError ? error : new ApiError(String(error), 0) }, progreso: null });
        },
      );
    };
    preguntar();
    return () => { active = false; window.clearTimeout(timer); };
  }, [intento, idioma, evaluacionLista]);
  if (evaluacionLista) return { carga: { estado: 'listo', datos: evaluacionLista }, progreso: null };
  return state.intento === intento ? state : { carga: { estado: 'cargando' }, progreso: null };
}
