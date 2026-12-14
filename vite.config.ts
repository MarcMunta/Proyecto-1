import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// La API de Rutia (FastAPI) escucha en el puerto 8000; Vite la publica bajo /api.
const api = { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true } };

// Instantáneas de la API para la demo estática (las genera scripts/snapshot_api.py).
const DEMO_API = fileURLToPath(new URL('./demo-api', import.meta.url));

/** Demo estática: sirve demo-api/ en `vite --mode pages` y lo copia al compilar, junto a .nojekyll. */
function demoEstatica(base: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'rutia-demo-estatica',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    buildStart() {
      if (!existsSync(join(DEMO_API, 'indice.json'))) this.error('Falta demo-api/: genera las instantáneas con «python scripts/snapshot_api.py».');
    },
    configureServer(server) {
      server.middlewares.use(`${base}demo-api`, (req, res, next) => {
        const file = resolve(DEMO_API, `.${decodeURIComponent((req.url ?? '/').split('?')[0])}`);
        if (!file.startsWith(DEMO_API + sep) || !existsSync(file)) return next();
        res.setHeader('Content-Type', `${file.endsWith('.csv') ? 'text/csv' : 'application/json'}; charset=utf-8`);
        res.end(readFileSync(file));
      });
    },
    writeBundle() {
      cpSync(DEMO_API, join(outDir, 'demo-api'), { recursive: true });
      writeFileSync(join(outDir, '.nojekyll'), ''); // GitHub Pages: publicar tal cual, sin Jekyll
    },
  };
}

export default defineConfig(({ mode }) => {
  // `--mode pages` (npm run build:pages): web sin servidor para GitHub Pages, con los datos de demo-api/.
  const estatico = mode === 'pages' || loadEnv(mode, process.cwd(), 'VITE_').VITE_RUTIA_STATIC === '1';
  const base = estatico ? process.env.RUTIA_BASE ?? (mode === 'pages' ? '/Proyecto-1/' : '/') : '/';
  return {
    base,
    define: {
      'import.meta.env.VITE_RUTIA_STATIC': JSON.stringify(estatico ? '1' : ''),
      // La demo pública nunca lleva token de Mapbox: usa Leaflet con OpenStreetMap.
      ...(estatico ? { 'import.meta.env.VITE_MAPBOX_ACCESS_TOKEN': 'undefined' } : {}),
    },
    plugins: estatico ? [demoEstatica(base)] : [],
    server: { proxy: estatico ? undefined : api },
    preview: { proxy: estatico ? undefined : api },
  };
});
