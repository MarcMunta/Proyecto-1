// Comprueba que la demo estática responde igual que la API real.
//
// Usa el mismo código que la web (src/demo/consultas.ts, cargado con el soporte de TypeScript de
// Node 22.18+ / 23.6+) sobre los ficheros de demo-api/ y compara cada respuesta con la API en marcha:
// pantallas en los tres idiomas, rutas, fichas, listados con búsquedas, filtros, órdenes y páginas,
// errores, comparaciones, flota mínima y escenarios (del Planificador, de entrenamiento e importados).
//
//   node scripts/verify_demo_api.mjs --api http://127.0.0.1:8000
//
// La llama scripts/snapshot_api.py al terminar.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { crearDemo, desempaquetar, FalloDemo } from '../src/demo/consultas.ts';

const argumento = process.argv.indexOf('--api');
const API = (argumento > 0 ? process.argv[argumento + 1] : 'http://127.0.0.1:8000').replace(/\/$/, '');
const DEMO = fileURLToPath(new URL('../demo-api/', import.meta.url));
const IDIOMAS = ['es', 'en', 'ca'];

const leer = async (archivo) => JSON.parse(await readFile(DEMO + archivo, 'utf8'));
const responder = crearDemo(leer);
const fallos = [];
let comprobadas = 0;

async function api(ruta, idioma = 'es', cuerpo) {
  const response = await fetch(`${API}/api${ruta}`, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Language': idioma },
    body: cuerpo,
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function demo(ruta, idioma = 'es', cuerpo) {
  try {
    return { status: 200, body: await responder(ruta, idioma, cuerpo ? 'POST' : 'GET', cuerpo) };
  } catch (error) {
    if (error instanceof FalloDemo) return { status: error.status, body: null };
    throw error;
  }
}

/** Los tiempos de cálculo de un escenario cambian en cada ejecución: no se comparan. */
const sinTiempos = (body) => (body && typeof body === 'object' && 'tiempos' in body ? { ...body, tiempos: null } : body);

/** Misma respuesta: mismo código y, si es 200, el mismo JSON (también el orden de las claves). */
async function comparar(ruta, idioma = 'es', cuerpo) {
  const [real, estatica] = await Promise.all([api(ruta, idioma, cuerpo), demo(ruta, idioma, cuerpo)]);
  comprobadas++;
  const igual = real.status === estatica.status
    && (real.status !== 200 || JSON.stringify(sinTiempos(real.body)) === JSON.stringify(sinTiempos(estatica.body)));
  if (!igual) fallos.push(`${cuerpo ? 'POST' : 'GET'} ${ruta} [${idioma}]: API ${real.status}, demo ${estatica.status}`);
}

const consulta = (params) => {
  const texto = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')).toString();
  return texto ? `?${texto}` : '';
};

const indice = desempaquetar(await leer('indice.json'));
const rutas = indice.rutas;

// Pantallas y detalle de cada ruta, en los tres idiomas.
for (const idioma of IDIOMAS) {
  for (const nombre of ['resumen', 'rutas', 'calidad', 'conductores', 'modelo', 'evaluacion']) await comparar(`/${nombre}`, idioma);
  for (const id of rutas) await comparar(`/rutas/${id}`, idioma);
  await comparar(`/rutas/${rutas[0].toLowerCase()}`, idioma);
  await comparar('/rutas/R-999', idioma);
}

// Cada ruta frente a un navegador, flota mínima con varios plazos, riesgo y aprendizaje.
for (const id of rutas) await comparar(`/rutas/${id}/comparar`);
await comparar(`/rutas/${rutas[0].toLowerCase()}/comparar`);
await comparar('/rutas/R-999/comparar');
await comparar('/flota');
for (const dias of [1, 3, 5, 7, 10, 14, 7.5, 120, 0, 121, 'abc']) await comparar(`/flota?objetivo=${dias}`);
await comparar('/incertidumbre');
await comparar('/aprendizaje');

// Pedidos: fichas, listados y errores.
const { body: todosPedidos } = await api('/pedidos?tamano=200');
for (const pedido of todosPedidos.items) await comparar(`/pedidos/${pedido.codigo}`);
for (const ruta of ['/pedidos/1', '/pedidos/p-0002', '/pedidos/P-9999', '/pedidos/abc']) await comparar(ruta);
const ordenesPedidos = ['codigo', 'entrega', 'unidades', 'importe', 'frescura', 'provincia'].flatMap((o) => [o, `-${o}`]);
const busquedasPedidos = ['', 'p-01', 'madrid', 'león', 'LEON', 'coruña', 'r-1', '  distribuciones 15 ', 'á', '·', 'zzz', 'Ciudad Real'];
const estados = ['', 'Entregado', 'En reparto', 'En fabricación'];
const provincias = ['', ...todosPedidos.provincias.slice(0, 6), 'Cáceres', 'Ninguna'];
for (const orden of ordenesPedidos) {
  for (let pagina = 1; pagina <= 7; pagina++) await comparar(`/pedidos${consulta({ orden, pagina, tamano: 25 })}`);
  for (const q of busquedasPedidos) await comparar(`/pedidos${consulta({ q, orden, tamano: 25 })}`);
}
for (const estado of estados) {
  for (const provincia of provincias) await comparar(`/pedidos${consulta({ estado, provincia, orden: '-entrega', tamano: 25 })}`);
}
await comparar('/pedidos?ruta=r-05&tamano=200');
await comparar('/pedidos?orden=cliente');
await comparar('/pedidos?tamano=500');
await comparar('/pedidos?pagina=0');

// Productos: fichas (todas las que tienen pedidos y una muestra sin ellos), listados y errores.
const productos = desempaquetar(await leer('productos.json'));
const ids = productos.items.map((fila) => [fila.id_producto, fila.pedidos]);
const conPedidos = ids.filter(([, n]) => n > 0).map(([id]) => id);
const sinPedidos = ids.filter(([, n]) => n === 0).map(([id]) => id).filter((_, i) => i % 45 === 0);
for (const id of [...conPedidos, ...sinPedidos]) await comparar(`/productos/${id}`);
for (const ruta of ['/productos/0', '/productos/10001', '/productos/abc', '/productos/007']) await comparar(ruta);
const ordenesProductos = ['id_producto', 'nombre', 'precio_venta', 'caducidad_dias', 'tiempo_fabricacion_medio_dias', 'unidades_pedidas'].flatMap((o) => [o, `-${o}`]);
const busquedasProductos = ['', 'leche', 'JAMON', 'jamón cocido', '155', 'queso 2', 'pizza refrigerada 99', 'ñ', 'zzz'];
for (const orden of ordenesProductos) {
  for (const pagina of [1, 2, 37, 400, 401]) await comparar(`/productos${consulta({ orden, pagina, tamano: 25 })}`);
  for (const q of busquedasProductos) await comparar(`/productos${consulta({ q, orden, tamano: 25 })}`);
  await comparar(`/productos${consulta({ con_pedidos: true, orden, pagina: 3, tamano: 25 })}`);
}
for (const categoria of productos.categorias) {
  await comparar(`/productos${consulta({ categoria, tamano: 25 })}`);
  await comparar(`/productos${consulta({ categoria, con_pedidos: true, q: '1', orden: 'nombre', tamano: 25 })}`);
}
await comparar('/productos?orden=pedidos');
await comparar('/productos?con_pedidos=quizas');

// Escenarios del Planificador y uno que no está precalculado.
for (const idioma of IDIOMAS) {
  for (const escenario of indice.escenarios) await comparar('/plan/simular', idioma, JSON.stringify(escenario.cuerpo));
}
const otro = await demo('/plan/simular', 'es', JSON.stringify({ ...indice.escenarios[0].cuerpo, flota: 9 }));
comprobadas++;
if (otro.status !== 501) fallos.push(`Un escenario sin precalcular debería dar 501 y da ${otro.status}`);

const otroLiteral = await demo('/plan/simular', 'es', JSON.stringify({ ...indice.escenarios[0].cuerpo, coste_km: 2, velocidad_kmh: 70 }));
comprobadas++;
if (otroLiteral.status !== 501) fallos.push(`Unos supuestos literales sin precalcular deberían dar 501 y dan ${otroLiteral.status}`);

// Escenarios de entrenamiento (con otros plazos objetivo) y la plantilla CSV importada.
for (const { cuerpo } of indice.entrenamiento) {
  for (const idioma of IDIOMAS) await comparar('/escenarios/generar', idioma, JSON.stringify(cuerpo));
  await comparar('/escenarios/generar', 'es', JSON.stringify({ ...cuerpo, objetivo_dias: 14 }));
}
const { cuerpo: parametros, filas } = indice.importacion;
for (const idioma of IDIOMAS) await comparar('/escenarios/importar', idioma, JSON.stringify({ ...parametros, filas }));
await comparar('/escenarios/importar', 'es', JSON.stringify({ ...parametros, objetivo_dias: 3, filas }));
for (const [ruta, cuerpo] of [
  ['/escenarios/generar', { ...indice.entrenamiento[0].cuerpo, semilla: 1 }],
  ['/escenarios/importar', { ...parametros, filas: filas.slice(1) }],
]) {
  const respuesta = await demo(ruta, 'es', JSON.stringify(cuerpo));
  comprobadas++;
  if (respuesta.status !== 501) fallos.push(`${ruta} sin precalcular debería dar 501 y da ${respuesta.status}`);
}

if (fallos.length) {
  console.error(`demo-api: ${fallos.length} de ${comprobadas} respuestas no coinciden con la API:`);
  for (const fallo of fallos.slice(0, 40)) console.error(`  ${fallo}`);
  process.exit(1);
}
console.log(`demo-api: ${comprobadas} respuestas iguales que la API.`);
