/**
 * Capa de la demo estática: con `npm run build:pages` la web no llama a /api y responde con las
 * instantáneas de demo-api/ (ver scripts/snapshot_api.py). Solo la carga src/api.ts en ese modo.
 */
import { ApiError } from '../api';
import { textos, type Idioma } from '../i18n';
import { crearDemo, FalloDemo } from './consultas';

const T = textos({
  es: {
    sinDatos: 'No se han podido cargar los datos de la demo. Comprueba la conexión y vuelve a intentarlo.',
    codigo: (status: number) => `La API respondió con el código ${status}.`,
    ruta: (x: string) => `No existe la ruta ${x}`,
    pedido: (x: string) => `No existe el pedido ${x}`,
    producto: (x: string) => `No existe el producto ${x}`,
    escenario: 'Esta demo estática solo trae los escenarios precalculados. Para calcular otros valores, arranca la API local de Rutia.',
    importar: 'Esta demo estática solo puede importar la plantilla sin cambios, con 10 camiones y 14 conductores. Para planificar otro CSV, arranca la API local de Rutia.',
  },
  en: {
    sinDatos: 'The demo data could not be loaded. Check your connection and try again.',
    codigo: (status: number) => `The API answered with status ${status}.`,
    ruta: (x: string) => `Route ${x} does not exist`,
    pedido: (x: string) => `Order ${x} does not exist`,
    producto: (x: string) => `Product ${x} does not exist`,
    escenario: 'This static demo only includes the precomputed scenarios. To calculate other values, start the local Rutia API.',
    importar: 'This static demo can only import the unmodified template, with 10 trucks and 14 drivers. To plan another CSV, start the local Rutia API.',
  },
  ca: {
    sinDatos: 'No s’han pogut carregar les dades de la demo. Comprova la connexió i torna-ho a provar.',
    codigo: (status: number) => `L’API ha respost amb el codi ${status}.`,
    ruta: (x: string) => `No existeix la ruta ${x}`,
    pedido: (x: string) => `No existeix la comanda ${x}`,
    producto: (x: string) => `No existeix el producte ${x}`,
    escenario: 'Aquesta demo estàtica només inclou els escenaris precalculats. Per calcular altres valors, engega l’API local de Rutia.',
    importar: 'Aquesta demo estàtica només pot importar la plantilla sense canvis, amb 10 camions i 14 conductors. Per planificar un altre CSV, engega l’API local de Rutia.',
  },
});

let idiomaPeticion: Idioma = 'es';

const responder = crearDemo(async (archivo) => {
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.BASE_URL}demo-api/${archivo}`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new ApiError(T[idiomaPeticion].sinDatos, 0);
  }
  if (!response.ok) throw new ApiError(T[idiomaPeticion].sinDatos, response.status);
  return response.json();
});

/** Lo mismo que `request` de src/api.ts, pero desde las instantáneas. */
export async function pedirDemo<T>(path: string, idioma: Idioma, init?: RequestInit): Promise<T> {
  if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  idiomaPeticion = idioma;
  const t = T[idioma];
  try {
    const datos = await responder(path, idioma, init?.method ?? 'GET', typeof init?.body === 'string' ? init.body : undefined);
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return datos as T;
  } catch (error) {
    if (!(error instanceof FalloDemo)) throw error;
    const mensaje = error.motivo === 'ruta' ? t.ruta(error.dato)
      : error.motivo === 'pedido' ? t.pedido(error.dato)
      : error.motivo === 'producto' ? t.producto(error.dato)
      : error.motivo === 'escenario' ? t.escenario
      : error.motivo === 'importar' ? t.importar
      : error.motivo === 'texto' ? error.dato
      : t.codigo(error.status);
    throw new ApiError(mensaje, error.status);
  }
}
