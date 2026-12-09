import { defineConfig } from 'vite';

// La API de Rutia (FastAPI) escucha en el puerto 8000; Vite la publica bajo /api.
const api = { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true } };

export default defineConfig({
  server: { proxy: api },
  preview: { proxy: api },
});
