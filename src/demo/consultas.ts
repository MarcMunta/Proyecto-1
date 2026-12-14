/**
 * Demo estática (GitHub Pages): responde a las rutas de la API con las instantáneas de `demo-api/`.
 *
 * No importa nada a propósito: lo usan la web (src/demo/estatico.ts, que lee con fetch) y la
 * comprobación de las instantáneas (scripts/verify_demo_api.mjs, que lee del disco y compara con la
 * API real). Las búsquedas, filtros, órdenes y páginas replican lo que hace backend/app/api.py con pandas.
 */

/** Lee un fichero de demo-api/ (ruta relativa, p. ej. `es/resumen.json`) y devuelve el JSON tal cual. */
export type Leer = (archivo: string) => Promise<unknown>;

export type MotivoFallo = 'ruta' | 'pedido' | 'producto' | 'escenario' | 'importar' | 'desconocida' | 'parametros' | 'texto';

/** Lo que la API habría respondido con un error: la web lo convierte en ApiError con el texto en su idioma. */
export class FalloDemo extends Error {
  readonly status: number;
  readonly motivo: MotivoFallo;
  readonly dato: string;
  constructor(status: number, motivo: MotivoFallo, dato = '') {
    super(`${status} ${motivo} ${dato}`.trim());
    this.status = status;
    this.motivo = motivo;
    this.dato = dato;
  }
}

/** Cuerpo de una petición POST tal como lo envía el formulario. */
type Cuerpo = Record<string, number | boolean | null>;

/** Escenario precalculado del Planificador: `cambios` en las unidades del formulario, `cuerpo` tal como lo envía. */
export interface EscenarioDemo {
  id: string;
  cambios: Record<string, number>;
  cuerpo: Cuerpo;
}

/** Punto de la curva de flota (los campos que usa la recomendación). */
interface PuntoFlota { cabe: boolean; plazoMaxDias?: number }

interface Indice {
  version: number;
  generado: string;
  referencia: string;
  rutas: string[];
  escenarios: EscenarioDemo[];
  /** Escenarios de entrenamiento (POST /escenarios/generar) ya calculados. */
  entrenamiento: { id: string; cuerpo: Cuerpo }[];
  /** La única importación calculada: la plantilla CSV tal cual, con estos parámetros. */
  importacion: { cuerpo: Cuerpo; filas: Record<string, string>[] };
}

type Fila = Record<string, unknown>;
interface Tabla { items: Fila[]; textos: string[] }

// ------------------------------------------------------------------ formato compacto
/** Polilínea con 6 decimales (la de Google con otra precisión): [[lon, lat], …] sin pérdida. */
export function decodificarTrazado(texto: string): number[][] {
  const puntos: number[][] = [];
  const previo = [0, 0];
  let i = 0;
  while (i < texto.length) {
    const punto: number[] = [];
    for (let eje = 0; eje < 2; eje++) {
      let valor = 0;
      let peso = 1;
      let byte: number;
      do {
        byte = texto.charCodeAt(i++) - 63;
        valor += (byte & 0x1f) * peso;
        peso *= 32;
      } while (byte >= 0x20);
      previo[eje] += valor % 2 ? -(valor + 1) / 2 : valor / 2;
      punto.push(previo[eje] / 1e6);
    }
    puntos.push(punto);
  }
  return puntos;
}

/** Deshace el formato de scripts/snapshot_api.py: tablas `$cols`/`$rows` y trazados `$p6`. */
export function desempaquetar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(desempaquetar);
  if (valor === null || typeof valor !== 'object') return valor;
  const objeto = valor as Record<string, unknown>;
  if (typeof objeto.$p6 === 'string') return decodificarTrazado(objeto.$p6);
  if (Array.isArray(objeto.$cols) && Array.isArray(objeto.$rows)) {
    const columnas = objeto.$cols as string[];
    return (objeto.$rows as unknown[][]).map((fila) => {
      const salida: Record<string, unknown> = {};
      columnas.forEach((columna, i) => { salida[columna] = desempaquetar(fila[i]); });
      return salida;
    });
  }
  const salida: Record<string, unknown> = {};
  for (const [clave, dato] of Object.entries(objeto)) salida[clave] = desempaquetar(dato);
  return salida;
}

// ------------------------------------------------------------------ búsqueda y orden
/** Como `norm` de la API: descompone (NFD), quita todo lo que no es ASCII y pasa a minúsculas. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[^\x00-\x7f]/g, '').toLowerCase();
}

/** Como `needle` de la API: el texto normalizado sin espacios a los lados (str.strip de Python). */
const aguja = (q: string) => normalizar(q).replace(/^[\t-\r\x1c-\x20]+|[\t-\r\x1c-\x20]+$/g, '');

const vacio = (valor: unknown) => valor === null || valor === undefined || (typeof valor === 'number' && Number.isNaN(valor));

function comparar(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** `sort_values(columna, kind="stable")` de pandas: empates en el orden original y vacíos al final. */
export function ordenar<T extends Fila>(filas: T[], orden: string): T[] {
  const descendente = orden.startsWith('-');
  const columna = descendente ? orden.slice(1) : orden;
  const conValor = filas.filter((fila) => !vacio(fila[columna]));
  const sinValor = filas.filter((fila) => vacio(fila[columna]));
  conValor.sort((a, b) => (descendente ? comparar(b[columna], a[columna]) : comparar(a[columna], b[columna])));
  return [...conValor, ...sinValor];
}

function entero(valor: string | null, defecto: number, minimo: number, maximo = Number.MAX_SAFE_INTEGER): number {
  if (valor === null) return defecto;
  if (!/^\s*[+-]?\d+\s*$/.test(valor)) throw new FalloDemo(422, 'parametros');
  const numero = Number(valor);
  if (numero < minimo || numero > maximo) throw new FalloDemo(422, 'parametros');
  return numero;
}

/** Booleano de una query de FastAPI (pydantic). */
function booleano(valor: string | null): boolean {
  if (valor === null) return false;
  const texto = valor.toLowerCase();
  if (['1', 'true', 'on', 'yes', 'y', 't'].includes(texto)) return true;
  if (['0', 'false', 'off', 'no', 'n', 'f'].includes(texto)) return false;
  throw new FalloDemo(422, 'parametros');
}

/** Filtra, ordena y pagina como los listados de la API (búsqueda, filtros exactos, orden estable, página). */
function listar(tabla: Tabla, params: URLSearchParams, ordenPorDefecto: string, patron: RegExp,
  filtros: (fila: Fila) => boolean) {
  const pagina = entero(params.get('pagina'), 1, 1);
  const tamano = entero(params.get('tamano'), 25, 1, 200);
  const orden = params.get('orden') ?? ordenPorDefecto;
  if (!patron.test(orden)) throw new FalloDemo(422, 'parametros');
  const q = params.get('q');
  const buscada = q ? aguja(q) : null;
  const filas = tabla.items.filter((fila, i) => (buscada === null || tabla.textos[i].includes(buscada)) && filtros(fila));
  const ordenadas = ordenar(filas, orden);
  return { total: ordenadas.length, pagina, tamano, items: ordenadas.slice((pagina - 1) * tamano, pagina * tamano) };
}

/** Mismos valores que un cuerpo ya calculado (null = supuesto sin usar). `salvo`: claves que no cuentan. */
function coincide(guardado: Cuerpo, datos: Record<string, unknown>, salvo?: string): boolean {
  return Object.entries(guardado).every(([clave, valor]) => clave === salvo || (typeof valor === 'number'
    ? typeof datos[clave] === 'number' && Math.abs((datos[clave] as number) - valor) < 1e-9
    : (datos[clave] ?? null) === valor));
}

/** Plazo objetivo en días, con los límites de la API. */
function plazo(valor: unknown): number {
  const dias = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  if (typeof dias !== 'number' || !(dias >= 1 && dias <= 120)) throw new FalloDemo(422, 'parametros');
  return dias;
}

/** La curva de flota con otro plazo objetivo: solo cambia la flota mínima (`recomendar` de backend/app/flota.py). */
function conObjetivo(flota: Record<string, unknown>, dias: number): Record<string, unknown> {
  const minima = (flota.puntos as PuntoFlota[]).find((p) => p.cabe && (p.plazoMaxDias ?? Infinity) <= dias + 1e-9) ?? null;
  return { ...flota, objetivoDias: dias, minima };
}

const ORDEN_PEDIDOS = /^-?(codigo|entrega|unidades|importe|frescura|provincia)$/;
const ORDEN_PRODUCTOS = /^-?(id_producto|nombre|precio_venta|caducidad_dias|tiempo_fabricacion_medio_dias|unidades_pedidas)$/;
const POR_IDIOMA = new Set(['resumen', 'rutas', 'calidad', 'conductores', 'modelo', 'evaluacion']);
const IDIOMAS = new Set(['es', 'en', 'ca']);

// ------------------------------------------------------------------ respuestas
/** Crea el sustituto de la API: cada fichero se lee una vez y se guarda ya desempaquetado. */
export function crearDemo(leer: Leer) {
  const cache = new Map<string, Promise<unknown>>();
  function cargar<T>(archivo: string): Promise<T> {
    let pendiente = cache.get(archivo);
    if (!pendiente) {
      pendiente = leer(archivo).then(desempaquetar);
      cache.set(archivo, pendiente);
      pendiente.catch(() => cache.delete(archivo));
    }
    return pendiente as Promise<T>;
  }

  const tablas = new Map<string, Promise<{ datos: Record<string, unknown>; tabla: Tabla }>>();
  /** Listado completo (pedidos.json o productos.json) con el texto de búsqueda ya normalizado. */
  function tabla(archivo: string, texto: (fila: Fila) => string) {
    let pendiente = tablas.get(archivo);
    if (!pendiente) {
      pendiente = cargar<Record<string, unknown>>(archivo).then((datos) => {
        const items = datos.items as Fila[];
        return { datos, tabla: { items, textos: items.map((fila) => normalizar(texto(fila))) } };
      });
      tablas.set(archivo, pendiente);
      pendiente.catch(() => tablas.delete(archivo));
    }
    return pendiente;
  }
  const pedidos = () => tabla('pedidos.json', (p) => `${p.codigo} ${p.cliente} ${p.municipio ?? ''} ${p.provincia} ${p.ruta}`);
  const productos = () => tabla('productos.json', (p) => `${p.nombre} ${p.categoria} ${p.id_producto}`);
  const indice = () => cargar<Indice>('indice.json');

  function leerCuerpo(cuerpo: string | undefined): Record<string, unknown> {
    try {
      return JSON.parse(cuerpo ?? '{}') as Record<string, unknown>;
    } catch {
      throw new FalloDemo(422, 'parametros');
    }
  }

  /** Datos comunes a los tres idiomas con las claves traducidas encima (en español, tal cual). */
  async function traducido(archivo: string, idioma: string): Promise<Record<string, unknown>> {
    const base = await cargar<Record<string, unknown>>(archivo);
    return idioma === 'es' ? base : { ...base, ...await cargar<Record<string, unknown>>(`${idioma}/${archivo}`) };
  }

  /** Escenario de entrenamiento o importado: el plan es el mismo con cualquier plazo objetivo. */
  async function escenario(ruta: string, cuerpo: string | undefined, idioma: string) {
    const datos = leerCuerpo(cuerpo);
    const dias = plazo(datos.objetivo_dias);
    const { entrenamiento, importacion } = await indice();
    let id: string;
    if (ruta === 'generar') {
      const hecho = entrenamiento.find((e) => coincide(e.cuerpo, datos, 'objetivo_dias'));
      if (!hecho) throw new FalloDemo(501, 'escenario');
      id = hecho.id;
    } else {
      if (!coincide(importacion.cuerpo, datos, 'objetivo_dias') || JSON.stringify(datos.filas) !== JSON.stringify(importacion.filas)) {
        throw new FalloDemo(501, 'importar');
      }
      id = 'plantilla';
    }
    const respuesta = await traducido(`escenarios/${id}.json`, idioma);
    return { ...respuesta, flota: conObjetivo(respuesta.flota as Record<string, unknown>, dias) };
  }

  async function simular(cuerpo: string | undefined, idioma: string) {
    const datos = leerCuerpo(cuerpo);
    const { escenarios } = await indice();
    const escenario = escenarios.find(({ cuerpo: guardado }) => coincide(guardado, datos));
    if (!escenario) throw new FalloDemo(501, 'escenario');
    const respuesta = await cargar<Record<string, unknown>>(`${idioma}/simulaciones/${escenario.id}.json`);
    if (typeof respuesta.$estado === 'number') throw new FalloDemo(respuesta.$estado, 'texto', String(respuesta.detail));
    return respuesta;
  }

  /** La respuesta que daría la API a `metodo ruta?query` con `Accept-Language: idioma`. */
  return async function responder(ruta: string, idioma: string, metodo = 'GET', cuerpo?: string): Promise<unknown> {
    const lengua = IDIOMAS.has(idioma) ? idioma : 'es';
    const [camino, busqueda = ''] = ruta.split('?');
    const params = new URLSearchParams(busqueda);
    const partes = camino.split('/').filter(Boolean).map((parte) => decodeURIComponent(parte));
    const [recurso, id, ...resto] = partes;

    if (metodo === 'POST') {
      if (camino === '/plan/simular') return simular(cuerpo, lengua);
      if (camino === '/escenarios/generar' || camino === '/escenarios/importar') return escenario(id, cuerpo, lengua);
      throw new FalloDemo(404, 'desconocida');
    }
    if (recurso === 'rutas' && resto.length === 1 && resto[0] === 'comparar') {
      if (!(await indice()).rutas.includes(id.toUpperCase())) throw new FalloDemo(404, 'ruta', id);
      return cargar(`comparar/${id.toUpperCase()}.json`);
    }
    if (resto.length) throw new FalloDemo(404, 'desconocida');
    if (camino === '/plan/escenarios') return (await indice()).escenarios;
    if (camino === '/escenarios/precalculados') return (await indice()).entrenamiento;
    if (camino === '/flota') {
      return conObjetivo(await cargar<Record<string, unknown>>('flota.json'), plazo(params.get('objetivo') ?? 7));
    }
    if (camino === '/incertidumbre' || camino === '/aprendizaje') return cargar(`${recurso}.json`);
    if (id === undefined && POR_IDIOMA.has(recurso)) return cargar(`${lengua}/${recurso}.json`);

    if (recurso === 'rutas' && id !== undefined) {
      const rid = id.toUpperCase();
      if (!(await indice()).rutas.includes(rid)) throw new FalloDemo(404, 'ruta', id);
      return traducido(`rutas/${rid}.json`, lengua); // por idioma solo cambian paradas y alerta
    }

    if (recurso === 'pedidos') {
      const { datos, tabla: filas } = await pedidos();
      if (id === undefined) {
        const estado = params.get('estado');
        const provincia = params.get('provincia');
        const rutaFiltro = params.get('ruta');
        const lista = listar(filas, params, 'codigo', ORDEN_PEDIDOS, (fila) => (!estado || fila.estado === estado)
          && (!provincia || fila.provincia === provincia) && (!rutaFiltro || fila.ruta === rutaFiltro.toUpperCase()));
        return { ...lista, provincias: datos.provincias };
      }
      const numero = id.toUpperCase().replace(/^P-/, '');
      if (!/^\s*[+-]?\d+\s*$/.test(numero)) throw new FalloDemo(404, 'pedido', id);
      const idPedido = Number(numero);
      if (!filas.items.some((fila) => fila.id_pedido === idPedido)) throw new FalloDemo(404, 'pedido', id);
      return cargar(`pedidos/${idPedido}.json`);
    }

    if (recurso === 'productos') {
      const { datos, tabla: filas } = await productos();
      if (id === undefined) {
        const categoria = params.get('categoria');
        const conPedidos = booleano(params.get('con_pedidos'));
        const lista = listar(filas, params, '-unidades_pedidas', ORDEN_PRODUCTOS,
          (fila) => (!categoria || fila.categoria === categoria) && (!conPedidos || (fila.pedidos as number) > 0));
        return { ...lista, categorias: datos.categorias };
      }
      if (!/^\s*[+-]?\d+\s*$/.test(id)) throw new FalloDemo(422, 'parametros');
      const idProducto = Number(id);
      const fila = filas.items.find((item) => item.id_producto === idProducto);
      if (!fila) throw new FalloDemo(404, 'producto', String(idProducto));
      // Solo los productos con pedidos tienen lotes: el resto es su fila del catálogo sin lotes.
      if ((fila.pedidos as number) > 0) return cargar(`productos/${idProducto}.json`);
      return { ...fila, referencia: datos.referencia, lotes: [] };
    }

    throw new FalloDemo(404, 'desconocida');
  };
}
