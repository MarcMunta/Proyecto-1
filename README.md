# Rutia · Plan de reparto en frío

> **¿Llegas nuevo al proyecto?** Lee [CONTEXTO.md](CONTEXTO.md): explica todo lo que se ha hecho (datos, modelo, evaluación, web, decisiones y cronología) en un solo documento.
>
> **Demo en línea, sin instalar nada:** <https://marcmunta.github.io/Proyecto-1/>. Es una versión estática con resultados ya calculados; para planificar con otros valores, sigue el [arranque local](#arranque-local).

Rutia es la herramienta de planificación de IA Delivery SL para repartir productos refrigerados desde la base de Mataró. Lee la base de datos del proyecto (`bbdd/`), calcula el plan de rutas con un modelo de optimización y lo muestra en una web pensada para el planificador de tráfico.

- **Backend**: FastAPI + DuckDB sobre las capas `silver` y `gold` de la BBDD (`backend/`).
- **Modelo**: planificador heurístico de rutas con capacidad, frescura y tiempos de conducción que aprende los pesos de su fórmula de ahorros (`backend/app/planner.py`, `aprendizaje.py`), más flota mínima (`flota.py`), riesgo con Monte Carlo (`incertidumbre.py`) escenarios de España, Portugal y Andorra (`escenarios.py`) y la comparación de cada ruta con un navegador tipo Google Maps (`comparar.py`).
- **Web**: React + TypeScript + Vite (`src/`), con mapas Mapbox GL o Leaflet, en español, inglés y catalán.

**Resultado**: 45 rutas en lugar de 133 para los 133 pedidos, 67.511 € (−59,5 %), ninguna entrega por debajo de 2/3 de vida útil y las 11 normas del plan cumplidas (conducción, descansos, trabajo, gasóleo, vida útil y carga).

## Manuales

Están en la carpeta [Manual](Manual/README.md), también en PDF.

| Manual | Contenido |
| --- | --- |
| [Instalación y despliegue](Manual/1-instalacion-y-despliegue.md) | Instalar paso a paso, servidor, plan de despliegue, actualizar, volver atrás y mantenimiento |
| [Manual de uso](Manual/2-manual-de-uso.md) | Las ocho pantallas con capturas, diagramas y ejemplos |
| [Guía rápida](Manual/3-guia-rapida.md) | Una hoja para imprimir |

## Documentación

| Documento | Contenido |
| --- | --- |
| [docs/memoria.md](docs/memoria.md) | Memoria del proyecto siguiendo CRISP-DM y los 10 pasos de un proyecto de IA |
| [docs/requisitos.md](docs/requisitos.md) | Requisitos funcionales y no funcionales con su criterio de aceptación y su prueba |
| [docs/casos-de-uso.md](docs/casos-de-uso.md) | Actores, 16 casos de uso y escenarios de usuario |
| [docs/arquitectura.md](docs/arquitectura.md) | Diagramas C4, flujo de datos, secuencias y despliegue |
| [docs/especificacion-tecnica.md](docs/especificacion-tecnica.md) | Modelo matemático, algoritmos, API, formatos y cómo ampliarlo |
| [docs/pruebas.md](docs/pruebas.md) | Pruebas unitarias, de integración, de requisitos y de aceptación con sus resultados |
| [docs/rendimiento.md](docs/rendimiento.md) | Tiempos, escalabilidad, latencias y mejoras propuestas |
| [docs/seguridad-privacidad.md](docs/seguridad-privacidad.md) | Amenazas, controles, RGPD y paso a producción |
| [docs/guion-video.md](docs/guion-video.md) | Guion del vídeo de casos de uso |

## Arranque local

Paso a paso y con soluciones a los problemas habituales: [manual de instalación](Manual/1-instalacion-y-despliegue.md). Esto es el resumen para desarrollar, con dos terminales.

Hacen falta Node.js 20.19+ (o 22.12+) y [uv](https://docs.astral.sh/uv/) con Python 3.12+.

1. API, desde la carpeta `backend`:

   ```powershell
   uv sync
   uv run uvicorn app.api:app --host 127.0.0.1 --port 8000
   ```

   La primera petición calcula el plan y tarda unos segundos; después queda en memoria.

2. Web, desde la raíz del proyecto, en otra terminal:

   ```powershell
   npm.cmd ci
   npm.cmd run dev
   ```

   Abre <http://127.0.0.1:5173/>. Vite redirige `/api` al puerto 8000 (ver [vite.config.ts](vite.config.ts)). Si la API no está arrancada, cada pantalla lo indica y ofrece reintentar. La documentación interactiva de la API está en <http://127.0.0.1:8000/docs>; `/api/conductores` devuelve el cuadrante y la verificación de normas.

Comprobaciones:

```powershell
npm.cmd run build
```

```powershell
cd backend; $env:RUTIA_OSRM="0"; uv run pytest
```

Resultado esperado: 54 tests correctos (`RUTIA_OSRM=0` usa solo la caché de carreteras, sin internet).

## Idiomas

La web está en español (por defecto), inglés y catalán; el selector está en la barra superior y la elección se guarda en el navegador. Cada pantalla declara sus textos con `textos({ es, en, ca })` (`src/i18n.tsx`), y TypeScript exige los tres idiomas. La web manda `Accept-Language` y la API traduce sus explicaciones, avisos y errores (`backend/app/i18n.py`) sin tocar las cachés; los estados y los datos de la BBDD viajan en español.

## Pantallas

- **Plan**. Registro de salidas: cada camión es un canal y cada ruta un trazo a escala desde la salida hasta el regreso, con marcas en cada entrega y la línea roja de «ahora». Al pasar el puntero o el foco por un trazo se resalta y se lee la ruta. Debajo, las entregas de hoy, las próximas salidas, los pedidos más cerca del umbral de frescura y lo que ahorra el modelo.
- **Planificador IA**. Cómo decide el modelo, en tres dibujos con el coste de cada fase; las normas de conducción que cumple el plan (con el peor caso medido), el cuadrante de conductores con sus descansos semanales en casa, la **flota mínima e inversión** para un plazo de entrega y el **riesgo del plan** con 300 simulaciones. Permite probar un escenario (camiones, conductores, palets, frescura mínima, gasóleo, consumos en vacío y a plena carga, equipo de frío, coste del conductor o los supuestos literales del enunciado: coste por km y velocidad constantes) y compararlo con el plan actual.
- **Escenarios**. Genera un lote de entrenamiento (500 pedidos × 100 líneas a las capitales de España, Portugal y Andorra) o importa pedidos reales de un CSV, y lo planifica con el mismo modelo: rutas, mapa por país, normas, flota mínima y tiempo de cálculo. Las filas inválidas del CSV se listan con su motivo.
- **Evaluación**. Compara el modelo con otros cinco métodos en 30 escenarios con los tests de Friedman, Nemenyi y Wilcoxon-Holm, intervalos bootstrap, sensibilidad de cada supuesto, una prueba de estrés y lo que ha aprendido el modelo.
- **Rutas**. Mapa a pantalla completa, sin márgenes, con la barra de la app flotando encima. Muestra el trazado por carretera, las paradas (entregas, pausas, repostajes y descansos nocturnos), los kilómetros de vuelta en vacío y los datos de cada parada. **Comparar** dibuja encima lo que haría un navegador tipo Google Maps (mismas paradas, orden más rápido) o sin planificar (un camión por pedido), con la tabla de diferencias y un enlace para abrir la ruta en Google Maps.
- **Navegación**. Desde una ruta o un pedido, simula el trayecto del camión hasta la entrega con indicaciones giro a giro. El camión para en cada pausa, repostaje y fin de jornada del plan, en su punto de la carretera, y el reloj «Al volante» llega a cada parada con el tiempo exacto del plan (4 h 30 en la primera pausa). Los descansos largos se ven en unos segundos con su cuenta atrás.
- **Pedidos** y **Productos**. Búsqueda, filtros, orden y paginación sobre los 133 pedidos y los 10.000 productos, con su ficha de detalle (líneas, lotes de fabricación, entregas y frescura). Cada pedido dice cuándo empieza a fabricarse, cuántos días de vida útil le quedan al llegar, si se entrega a la ida o a la vuelta y cuándo caducaría con la fórmula literal del enunciado.
- **Calidad de datos**. Coordenadas corregidas, acceso por carretera y la limpieza aplicada a la BBDD.

La hora de referencia del plan es el mediodía del día de la primera salida (11 de diciembre de 2026 con los pedidos actuales): marca qué rutas están en curso, completadas o programadas.

## Modelo de planificación

El modelo es una búsqueda heurística sobre los pedidos reales de la BBDD que aprende de escenarios ya resueltos los dos pesos de su fórmula de ahorros.

1. **Fabricación sincronizada**. Cada línea termina de fabricarse justo antes de la salida, así que la vida útil empieza a contar al cargar el camión. La frescura en destino es la vida útil que le queda al producto más perecedero del pedido; el mínimo por defecto es 2/3 (regla del tercio).
2. **Ahorros de Clarke-Wright generalizados** (Paessens). Parte de un viaje por pedido y fusiona viajes por orden de ahorro `t(a,0) + t(0,b) − λ·t(a,b) + μ·|t(a,0) − t(0,b)|` mientras la ruta sigue siendo factible: 33 palets enteros por camión, frescura mínima y las normas de conducción. λ = 0,6 y μ = 0,4 se aprenden con `scripts/aprender.py`.
3. **Búsqueda local (VND)**. Reordena paradas y mueve o intercambia pedidos entre rutas mientras baje el coste total.
4. **Simulación de cada ruta**. Recorre la ida, las entregas y la vuelta a Mataró con pausas, descargas, repostajes y noches. Las entregas que quedan después del punto más lejano se hacen a la vuelta.
5. **Cuadrante de conductores**. Cada ruta sale en cuanto su pedido está fabricado, en el camión que antes queda libre y con el conductor descansado que menos ha conducido en las dos últimas semanas.

### Normas del conductor

Cada ruta y el cuadrante entero se comprueban contra el Reglamento CE 561/2006, el Reglamento 2020/1054 y la Directiva 2002/15/CE. El Planificador muestra el valor medido de cada regla en el peor caso.

| Regla | Límite |
| --- | --- |
| Conducción seguida | 4 h 30 min; después, pausa de 45 min |
| Trabajo sin pausa | 6 h, contando conducción, descargas y repostajes |
| Conducción diaria | 9 h; 10 h dos veces por semana, solo para dormir en casa |
| Jornada | 13 h desde que arranca hasta que descansa |
| Descanso diario | 11 h, sin conducir antes de la hora de salida (06:00) |
| Conducción semanal y en dos semanas | 56 h y 90 h |
| Trabajo semanal | 60 h |
| Descanso semanal | 45 h en casa como mucho tras seis días; nunca en la cabina |
| Gasóleo | Repostaje en una pausa si no llega a la base; nunca por debajo del 15 % del depósito |

La plantilla por defecto es de 14 conductores para 10 camiones, así los camiones siguen saliendo mientras unos conductores descansan. Si con la plantilla de un escenario el cuadrante no cabe dentro de las normas, la API responde 422; si un pedido no cumple la frescura ni yendo directo, el plan lo marca con una alerta.

Todo el género sale de Mataró, así que el último tramo de cada ruta vuelve en vacío. El plan lo mide (kilómetros de vuelta en vacío) para que se vea el margen de un futuro retorno con carga.

Las distancias y los tiempos salen de una matriz de carreteras de [OSRM](https://routing.openstreetmap.de/about.html) sobre OpenStreetMap, guardada en `backend/data/cache/osrm`. OSRM da tiempos de turismo, así que el plan los pasa a camión: un camión de más de 3,5 t va limitado a 90 km/h en autovía y 80 km/h en carretera, y en ningún tramo la media pasa de 80 km/h. Sin conexión, el modelo usa la distancia en línea recta con un factor de rodeo de 1,3. El gasóleo de tracción depende de la carga (24 L/100 km en vacío y 34 L/100 km con 33 palets, según los palets que quedan a bordo) y el equipo de frío gasta 2,5 L/h hasta la última descarga. La BBDD no incluye flota ni costes: los supuestos (10 camiones de 33 palets, consumos, precio del gasóleo, coste del conductor, dietas) están documentados en [config.py](backend/app/config.py) y se pueden cambiar en el Planificador.

## Coordenadas corregidas

Se comprobó cada destino contra los municipios oficiales (GISCO LAU 2024 y padrón del INE). 16 de los 1.500 destinos caían fuera de su provincia, todos cerca de una frontera provincial: Castellón y Teruel, Ourense y Lugo, Álava y el Condado de Treviño, Tarragona y Lleida, Pontevedra y Ourense. Cada uno se recoloca en el municipio poblado más cercano de su provincia, y el plan usa ya las coordenadas corregidas. El detalle está en la pantalla Calidad de datos y en `bbdd/gold/destinos.parquet`.

Para regenerar los datos derivados (municipios, destinos corregidos y trazados):

```powershell
uv run --directory backend python scripts/build_data.py
```

Las rutas a los ficheros de GISCO y del INE se configuran con `RUTIA_LAU_ZIP` y `RUTIA_PADRON_CSV`.

## Mapa

Si Mapbox no se puede iniciar, se carga un mapa 2D con Leaflet y [cartografía de OpenStreetMap](https://www.openstreetmap.org/copyright). Si las teselas no cargan, se mantiene el recorrido sobre una base vectorial local de [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/).

Para usar [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/), define `VITE_MAPBOX_ACCESS_TOKEN` con un token **público** (`pk.…`) en `.env.local` y reinicia Vite. La variable se expone al navegador, así que nunca uses un token secreto.

## Demo estática (GitHub Pages)

La web también se puede publicar sin servidor, por ejemplo en <https://marcmunta.github.io/Proyecto-1/>. En ese modo no llama a `/api`: lee instantáneas JSON de la API guardadas en [demo-api/](demo-api) y busca, filtra, ordena y pagina pedidos y productos en el navegador igual que la API ([src/demo/consultas.ts](src/demo/consultas.ts)). La barra superior lo indica con «Demo estática · datos precalculados».

1. Instantáneas (solo hace falta repetirlo si cambian los datos o el modelo). Arranca la API en un puerto libre, guarda todas las respuestas en los tres idiomas, para la API y compara lo guardado con la API real:

   ```powershell
   python scripts/snapshot_api.py
   ```

   Con `--api http://127.0.0.1:8000` usa una API ya arrancada; con `--sin-osrm`, la arranca con `RUTIA_OSRM=0` si falta la caché de carreteras. La comprobación sola es `node scripts/verify_demo_api.mjs --api <url>`.

2. Web, en `dist/` con la base `/Proyecto-1/` (otra con la variable `RUTIA_BASE`):

   ```powershell
   npm.cmd run build:pages
   npm.cmd run preview:pages
   ```

   `npm run build` sigue compilando la web normal, que usa la API. La demo nunca lleva token de Mapbox: usa Leaflet con OpenStreetMap. Las direcciones son con `#` (`#rutas/R-01`), así que recargar cualquier pantalla funciona en GitHub Pages.

En la demo funcionan igual que con la API el panel Comparar de cada ruta, la flota mínima con cualquier plazo objetivo, el riesgo del plan y la evaluación. Lo que no puede es volver a planificar, así que trae resultados ya calculados con el modelo:

- **Planificador:** ocho escenarios (7 o 12 camiones, 8 conductores, camiones de 24 palets, frescura mínima del 90 %, gasóleo a 1,80 €/L, conductor a 32 €/h y los supuestos literales del enunciado: 1,10 €/km y 70 km/h).
- **Escenarios:** seis de entrenamiento (500 pedidos × 100 líneas, 1.000 pedidos, 100 pedidos, 40 camiones, solo España y los supuestos literales) y la importación de la plantilla CSV sin cambios.

Con otros valores, la demo explica que hace falta la API local.

## Fuentes y atribuciones

- Límites municipales: GISCO LAU 2024 © EuroGeographics para los límites administrativos.
- Población municipal: padrón del INE.
- Carreteras y trazados: OSRM (FOSSGIS) con datos © colaboradores de OpenStreetMap.
- Base cartográfica de respaldo: Natural Earth.

## Prototipo anterior

La versión visual anterior («IA Delivery · Centro logístico», con datos de ejemplo) está guardada en [legacy/prototipo-ia-delivery](legacy/prototipo-ia-delivery) por si se quiere consultar.
