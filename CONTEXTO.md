# Rutia · Contexto completo del proyecto

Este documento explica **todo** lo que se ha hecho en el Proyecto 1, para que cualquiera pueda entenderlo, arrancarlo y seguir trabajando sin haber estado en las sesiones. Es independiente del resto de documentación: si solo vas a leer un archivo, lee este.

> Estado a 9 de diciembre de 2026: el backend, el modelo, la evaluación y la web están terminados y probados. La interfaz está en español, inglés y catalán.

## Índice

1. [Qué es Rutia](#1-qué-es-rutia)
2. [El proyecto en cifras](#2-el-proyecto-en-cifras)
3. [Cómo arrancarlo](#3-cómo-arrancarlo)
4. [Estructura del repositorio](#4-estructura-del-repositorio)
5. [Los datos: de la BBDD original a la capa gold](#5-los-datos-de-la-bbdd-original-a-la-capa-gold)
6. [El modelo de planificación](#6-el-modelo-de-planificación)
7. [Evaluación del modelo](#7-evaluación-del-modelo)
8. [La web, pantalla por pantalla](#8-la-web-pantalla-por-pantalla)
9. [Diseño de la interfaz](#9-diseño-de-la-interfaz)
10. [Idiomas](#10-idiomas)
11. [La API](#11-la-api)
12. [Cronología: cómo se llegó hasta aquí](#12-cronología-cómo-se-llegó-hasta-aquí)
13. [Decisiones importantes y por qué](#13-decisiones-importantes-y-por-qué)
14. [Límites conocidos y siguientes pasos](#14-límites-conocidos-y-siguientes-pasos)
15. [Glosario](#15-glosario)

---

## 1. Qué es Rutia

El enunciado del Proyecto 1 plantea una empresa ficticia, **IA Delivery SL**, que fabrica comida perecedera en **Mataró** y la reparte en camiones frigoríficos por la península. Nos dan su base de datos (**BDIADelivery**: clientes, destinos, productos, pedidos y líneas de pedido) y hay que planificar el reparto.

**Rutia** (ruta + IA) es la herramienta que hemos construido para eso. Tiene tres piezas:

- **Datos**: la BBDD original limpiada en capas *bronze → silver → gold* (Parquet), con las coordenadas de los destinos validadas contra los municipios oficiales.
- **Backend y modelo** (Python, FastAPI + DuckDB): calcula el plan de rutas con un modelo de optimización que respeta la capacidad de los camiones, la frescura de los productos y las normas europeas de conducción, y lo sirve por una API.
- **Web** (React + TypeScript + Vite): la herramienta del jefe de tráfico. Enseña el plan del día, cada ruta en un mapa (con una navegación simulada giro a giro), los pedidos y productos, la calidad de los datos, cómo decide el modelo y una evaluación estadística que compara el modelo con otros cinco métodos.

El usuario principal es el **jefe de tráfico** de la empresa; el secundario, el profesorado que evalúa el proyecto en una demo con proyector.

## 2. El proyecto en cifras

| Qué | Valor |
| --- | --- |
| Pedidos | 133 (819.617 unidades, 16.515 líneas, 1.435 palets) |
| Catálogo | 10.000 productos, 500 clientes, 1.500 destinos en 47 provincias |
| Destinos con coordenadas corregidas | 16 (4 de ellos con pedidos) |
| Plan del modelo | **46 rutas**, 68.149 km, **67.623 €**, 90 % de ocupación media |
| Sin planificar (un viaje por pedido) | 133 rutas, 183.521 km, 166.527 € |
| Ahorro | **59,4 %** del coste, 115.372 km y 82 t de CO₂ |
| Gasóleo del plan | 21.985 L (2.519 L para el equipo de frío) |
| Frescura | ninguna entrega por debajo de 2/3 de vida útil; mínima 80,7 %, media 89,3 % |
| Flota y plantilla | 10 camiones de 33 palets, 14 conductores |
| Primera salida / última llegada | 11/12/2026 06:00 · 23/12/2026 07:27 |
| Evaluación | 30 instancias × 6 métodos; Rutia es el mejor en 29 de 30 |

## 3. Cómo arrancarlo

Hace falta **Node.js 20.19+** (o 22.12+) y **[uv](https://docs.astral.sh/uv/)** con **Python 3.12+**. Los comandos están pensados para PowerShell en Windows (en macOS/Linux, `npm` en lugar de `npm.cmd`).

**1. API** (desde la carpeta `backend`):

```powershell
uv sync
uv run uvicorn app.api:app --host 127.0.0.1 --port 8000
```

La primera petición calcula el plan (unos segundos). La evaluación completa tarda alrededor de un minuto la primera vez y se guarda en `backend/data/cache/evaluacion.json`; si cambias los parámetros del modelo se recalcula sola.

**2. Web** (desde la raíz, en otra terminal):

```powershell
npm.cmd ci
npm.cmd run dev
```

Abre la dirección que indique Vite (normalmente <http://127.0.0.1:5173/>). Vite redirige `/api` al puerto 8000. La documentación interactiva de la API está en <http://127.0.0.1:8000/docs>.

**3. Mapa en 3D (opcional)**: crea `.env.local` en la raíz con `VITE_MAPBOX_ACCESS_TOKEN=pk.…` (un token **público** de Mapbox, cada uno el suyo) y reinicia Vite. Sin token, el mapa usa Leaflet con OpenStreetMap, y si tampoco hay conexión, una base vectorial local. `.env.local` está en `.gitignore`: **nunca subas un token**.

**Comprobaciones**:

```powershell
npm.cmd run build
```

```powershell
cd backend; $env:RUTIA_OSRM="0"; uv run pytest -q
```

`RUTIA_OSRM=0` hace que el backend use solo la caché de carreteras, sin pedir nada a internet.

**Regenerar los datos derivados** (municipios, destinos corregidos y trazados por carretera; necesita conexión):

```powershell
uv run --directory backend python scripts/build_data.py
```

## 4. Estructura del repositorio

```
├── CONTEXTO.md            este documento
├── README.md              resumen técnico y arranque
├── PRODUCT.md             para quién es y qué debe conseguir (brief de producto)
├── DESIGN.md              sistema de diseño de la web (colores, tipografía, componentes, movimiento)
├── bbdd/                  base de datos original y sus capas limpias
│   ├── BDIADelivery_MySQL/   volcado original (.sql y .bak), sin tocar
│   ├── Scripts/              scripts originales, sin tocar
│   ├── bronze/ silver/ gold/ capas Parquet (ver sección 5)
│   └── EXPLICACION.md        explicación de la limpieza
├── backend/
│   ├── app/
│   │   ├── api.py            endpoints FastAPI
│   │   ├── service.py        arma las respuestas a partir del plan (el «motor»)
│   │   ├── planner.py        el modelo: Clarke-Wright + VND + simulación de cada ruta
│   │   ├── cuadrante.py      asignación de camiones y conductores, descansos semanales
│   │   ├── evaluacion.py     comparación con otros métodos y tests estadísticos
│   │   ├── config.py         parámetros y supuestos documentados (flota, costes, normas)
│   │   ├── i18n.py           traducción de los textos de la API (es/en/ca)
│   │   ├── data.py, geo.py   lectura de la BBDD con DuckDB, geografía
│   │   └── osrm.py           distancias y trazados por carretera (con caché)
│   ├── data/geo/          municipios oficiales (Parquet)
│   ├── data/cache/        caché de OSRM (solo los trazados del plan van en el repo) y de la evaluación
│   ├── scripts/build_data.py
│   └── tests/             38 tests: test_backend.py (modelo, API, normas) y test_i18n.py (idiomas)
├── src/                   la web (React 19 + TypeScript)
│   ├── App.tsx            barra superior, pestañas, selector de idioma, transiciones
│   ├── Panel.tsx, PlanStrip.tsx   pantalla «Plan» y registro de salidas
│   ├── Planner.tsx        «Planificador IA»: cómo decide el modelo y escenarios
│   ├── Evaluation.tsx     «Evaluación»: métodos, tests y gráficos
│   ├── Routes.tsx, map/   «Rutas»: mapa Mapbox/Leaflet
│   ├── DrivingView.tsx    navegación simulada giro a giro
│   ├── data/              trazados, indicaciones giro a giro y simulación del camión
│   ├── Orders.tsx, Products.tsx, Quality.tsx   pedidos, productos y calidad de datos
│   ├── ui.tsx             componentes comunes (desplegable propio, fichas, tablas…)
│   ├── i18n.tsx           idiomas de la interfaz
│   ├── format.ts          números, fechas y moneda según el idioma
│   └── api.ts             tipos y llamadas a la API
├── public/                imágenes y curvas de nivel del fondo
└── legacy/                el prototipo visual anterior («IA Delivery · Centro logístico»)
```

## 5. Los datos: de la BBDD original a la capa gold

La BBDD llegó como volcado MySQL (6 tablas). Se organizó en tres capas (arquitectura *medallion*):

- **bronze**: las 6 tablas tal cual, como texto, con columnas de trazabilidad (`_source_file`, `_source_line`, `_ingested_at`).
- **silver**: las mismas tablas limpias y tipadas. Es lo que usa el backend.
- **gold**: destinos con coordenadas validadas y municipio real.

### Limpieza (bronze → silver)

- Columnas a `snake_case`, tipos correctos, sin espacios sobrantes. No había nulos ni filas duplicadas, y todas las relaciones entre tablas cuadran.
- **Clientes**: CIF, teléfono y email normalizados y marcados como válidos o no. **El 90 % de los CIF no pasan el dígito de control**: se conservan, marcados.
- **Destinos**: **el 98,8 % de los códigos postales no son de su provincia**: se vacían y se marcan (`cp_valido = False`); el original sigue en bronze.
- **Productos**: se añade `categoria` («Yogur Natural 25» → «Yogur Natural») y se marca el 10,7 % que tarda en fabricarse tanto o más de lo que dura.
- **Líneas de pedido**: el mismo producto aparecía varias veces en un pedido (1.174 líneas, 6,6 %). Se juntan sumando cantidades: 17.689 → 16.515 líneas, **sin perder ninguna unidad** (819.617 antes y después).

Problemas que no se pueden arreglar: todos los pedidos tienen la misma fecha (25/11/2026 17:26:37); solo hay destinos en España (el enunciado habla también de Portugal y Andorra); las direcciones son inventadas («Calle 1», «Ciudad 1»); no hay datos de vehículos, costes ni de la ubicación del almacén. Todo lo que falta se cubre con **supuestos documentados** en `backend/app/config.py`.

### Coordenadas corregidas (silver → gold)

Cada destino se cruzó con los límites municipales oficiales (Eurostat GISCO LAU 2024) y el padrón del INE. **16 de 1.500 destinos caían fuera de su provincia**, siempre cerca de una frontera provincial (Castellón/Teruel, Ourense/Lugo, Álava/Condado de Treviño, Tarragona/Lleida, Pontevedra/Ourense). Cada uno se recoloca en el municipio de su provincia con al menos 1.000 habitantes más cercano; las coordenadas originales se guardan. Detalle en `bbdd/gold/LEEME.md`, `bbdd/gold/coordenadas_corregidas.csv` y en la pantalla *Calidad de datos*.

## 6. El modelo de planificación

No es un modelo entrenado con datos: es una **búsqueda heurística** (investigación operativa) sobre los pedidos reales. Resuelve un problema de rutas de vehículos con capacidad, ventanas de frescura y normas de conducción.

### Los pasos

1. **Fabricación sincronizada**. Cada línea se fabrica para terminar justo antes de cargar el camión, así la vida útil empieza a contar en la salida.
2. **Matriz real de carreteras**. Distancias y tiempos entre Mataró y los 127 destinos con pedidos, calculados con **OSRM** sobre OpenStreetMap y pasados a tiempos de camión (máximo 90 km/h en autovía, 80 km/h en carretera, media nunca por encima de 80 km/h). Sin conexión: línea recta × 1,3.
3. **Ahorros de Clarke-Wright** (1964). Parte de un viaje por pedido y fusiona viajes mientras ahorren y la ruta siga siendo factible.
4. **Búsqueda local de vecindad variable (VND)**. Reordena paradas y mueve o intercambia pedidos entre rutas mientras baje el coste total.
5. **Simulación de cada ruta**. Recorre ida, entregas y vuelta a Mataró con pausas, descargas, repostajes y noches. Las entregas que quedan detrás del punto más lejano se hacen a la vuelta.
6. **Cuadrante de conductores**. Cada ruta sale en cuanto su pedido está fabricado, en el camión que antes queda libre, con el conductor descansado que menos ha conducido en las dos últimas semanas.

### Restricciones

- **Capacidad**: 33 palets enteros por camión (600 unidades por palet).
- **Frescura**: al cliente le debe quedar al menos **2/3 de la vida útil** del producto más perecedero del pedido (la «regla del tercio» de la distribución alimentaria).
- **Normas de conducción**, comprobadas en cada ruta y en el cuadrante entero (Reglamento CE 561/2006, Reglamento 2020/1054 y Directiva 2002/15/CE):

| Regla | Límite |
| --- | --- |
| Conducción seguida | 4 h 30 min; después, pausa de 45 min |
| Trabajo sin pausa | 6 h (conducción, descargas y repostajes) |
| Conducción diaria | 9 h; 10 h dos veces por semana, solo para dormir en casa |
| Jornada | 13 h |
| Descanso diario | 11 h, sin conducir antes de las 06:00 |
| Conducción semanal / en dos semanas | 56 h / 90 h |
| Trabajo semanal | 60 h |
| Descanso semanal | 45 h en casa como mucho tras seis días; nunca en la cabina |
| Gasóleo | repostaje en una pausa si no llega a la base; nunca por debajo del 15 % del depósito |

Si en un escenario no cabe una ruta dentro de las normas, la API responde **422** y la web lo explica.

### Coste y gasóleo

El coste de cada ruta es **gasóleo + horas del conductor + coste fijo por salida + dietas por noche fuera**. El gasóleo depende de la carga:

- **Tracción**: se interpola entre **24 L/100 km en vacío** y **34 L/100 km con los 33 palets** según los palets que quedan a bordo, que bajan en cada entrega. Por eso descargar pronto lo pesado abarata el resto del viaje, y el VND lo tiene en cuenta al ordenar paradas.
- **Equipo de frío**: **2,5 L/h** desde la salida hasta la última descarga, de su propio depósito.

Supuestos (todos en `config.py` y editables en la web): gasóleo 1,45 €/L, conductor 24 €/h, 140 € fijos por salida, 55 € de dieta por noche, 2,68 kg de CO₂ por litro, depósito de 500 L, descarga de 15 min + 2 min por palet.

Como todo sale de Mataró, el último tramo de cada ruta vuelve **en vacío** (32.613 km en el plan). El plan lo mide para que se vea el margen de un futuro retorno con carga.

## 7. Evaluación del modelo

Pantalla *Evaluación* y `backend/app/evaluacion.py`. La pregunta: ¿el modelo es mejor que otras formas de planificar, y es una diferencia real o suerte?

### Diseño del experimento

- **30 instancias** de 40 pedidos sacadas de los 133 reales (semilla 2026), más el **plan real** completo.
- **6 métodos** resuelven cada instancia con las mismas reglas y la misma simulación:

| Método | Familia | Idea | Rango medio | Exceso sobre el mejor |
| --- | --- | --- | --- | --- |
| Rutia (Clarke-Wright + VND) | Modelo | el modelo de la sección 6 | **1,03** | 0,2 % |
| Clarke-Wright | Constructiva | solo la primera fase de Rutia | 2,20 | 1,8 % |
| Destruir y reconstruir (LNS) | Metaheurística | retira 4–20 pedidos y los recoloca, con recocido simulado | 3,33 | 7,1 % |
| Vecino más cercano | Constructiva | siempre al pedido pendiente más cercano | 3,43 | 7,8 % |
| Barrido angular (Gillett y Miller) | Constructiva | ordena por ángulo alrededor de Mataró | 5,00 | 21,0 % |
| Un viaje por pedido | Referencia | reparto sin planificar | 6,00 | 129,9 % |

### Tests estadísticos

- **Friedman** (¿hay diferencias entre los 6 métodos?): χ² = 139,8 con 5 gl, p ≈ 2·10⁻²⁸. Sí las hay.
- **Nemenyi** (¿qué métodos se separan?): diferencia crítica de rangos 1,38.
- **Wilcoxon de rangos con signo + corrección de Holm** (Rutia contra cada método, por parejas), con tamaño del efecto r e intervalos de confianza bootstrap (10.000 remuestreos):

| Rutia contra | Ahorro medio | IC 95 % | Gana / empata / pierde | Significativa |
| --- | --- | --- | --- | --- |
| Un viaje por pedido | 56,4 % | 56,1–56,7 % | 30 / 0 / 0 | sí |
| Barrido angular | 17,1 % | 15,8–18,3 % | 30 / 0 / 0 | sí |
| Vecino más cercano | 7,0 % | 5,9–8,1 % | 30 / 0 / 0 | sí |
| LNS | 6,3 % | 4,8–7,7 % | 29 / 0 / 1 | sí |
| Clarke-Wright | 1,7 % | 1,4–1,9 % | 30 / 0 / 0 | sí |

En el **plan real** (133 pedidos): Rutia 67.623 €, LNS 68.337 €, Clarke-Wright 68.606 €, vecino 71.448 €, barrido 81.673 €, un viaje por pedido 166.527 €.

### Sensibilidad y estrés

- **Sensibilidad**: cada supuesto se mueve ±20 %. El coste es sensible sobre todo al **precio del gasóleo** (61.243–73.822 €) y al **coste del conductor** (62.382–72.702 €); la **capacidad del camión** es la única que cambia el número de rutas (58 rutas con 26 palets, 45 con 40). La frescura mínima no cambia nada en ese rango: no es la restricción que manda.
- **Estrés**: 2.000 iteraciones de búsqueda local partiendo de soluciones peores (un viaje por pedido, vecino más cercano). Ninguna baja del coste de Rutia: el plan está cerca de un óptimo local robusto.

### Límites honestos (también en la web)

El modelo de gasóleo es lineal y con valores típicos, sin telemetría para calibrarlo; las instancias salen de los mismos 133 pedidos; los tiempos de OSRM son de turismo convertidos a camión; no hay tráfico ni ventanas horarias de cliente porque la BBDD no las trae.

## 8. La web, pantalla por pantalla

- **Plan**: registro de salidas tipo cronograma (cada camión es un canal, cada ruta un trazo con sus entregas y la línea roja de «ahora»), entregas de hoy, próximas salidas, pedidos más cerca del umbral de frescura y lo que ahorra el modelo. La hora del plan es el 11/12/2026 a las 12:00.
- **Planificador IA**: cómo decide el modelo paso a paso, coste en cada fase, cumplimiento de cada norma con el peor caso medido, el cuadrante de conductores, los supuestos y un **simulador de escenarios** (camiones, conductores, palets, frescura mínima, gasóleo, consumos, equipo de frío, coste del conductor) que replanifica los 133 pedidos y lo compara con el plan actual.
- **Evaluación**: la sección 7 con gráficos (rangos medios con la diferencia crítica, distribución de costes, ahorro con intervalos, convergencia, sensibilidad tipo tornado, estrés) y su tabla de datos.
- **Rutas**: mapa a pantalla completa con el trazado por carretera, paradas (entregas, pausas, repostajes, noches), kilómetros de vuelta en vacío, gasóleo y frío de la ruta.
- **Navegación**: simula el trayecto del camión hasta una entrega con indicaciones giro a giro; se detiene en cada pausa, repostaje y noche del plan con el tiempo exacto.
- **Pedidos** y **Productos**: búsqueda, filtros, orden y paginación sobre 133 pedidos y 10.000 productos, con ficha de detalle (líneas, lotes de fabricación, entregas, frescura).
- **Calidad de datos**: coordenadas corregidas sobre un mapa, accesibilidad por carretera y la limpieza aplicada.

## 9. Diseño de la interfaz

Todo está documentado en `DESIGN.md`. Lo esencial:

- Estética de **cartografía y registrador de frío**: fondo de curvas de nivel, violeta de ruta (`#4a2a86`) para lo que está en marcha, azul de mar para lo programado, verde para lo hecho y ámbar para lo que aún se fabrica. Tipografía Figtree.
- **Controles propios**: desplegable accesible (patrón combobox de WAI-ARIA: teclado completo, búsqueda por letra sin acentos, se abre hacia arriba si no cabe), interruptores, campos numéricos con botones −/+ y rango visible, y marca de «cambiado» en el simulador.
- **Movimiento**: la píldora de la pestaña activa se desliza; al cambiar de sección la página entra con un fundido corto (View Transitions); fichas y desplegables entran y salen animados; los `<details>` se abren con altura animada. Con «reducir movimiento» del sistema operativo todo queda estático.
- **Accesibilidad**: navegación completa con teclado, foco visible, textos alternativos en gráficos, tablas con equivalente de datos, contraste AA, enlace «saltar al contenido».
- **Responsive**: por debajo de 1.280 px se oculta el nombre de la empresa; por debajo de 1.100 px las pestañas pasan a una segunda fila desplazable; las tablas se convierten en fichas en móvil.

## 10. Idiomas

La web está en **español** (por defecto), **inglés** y **catalán**. El selector está en la barra superior (botón con el código del idioma); la elección se recuerda en el navegador y cambia `<html lang>`.

- Cada pantalla define sus textos junto a su código con `textos({ es, en, ca })` (`src/i18n.tsx`); TypeScript obliga a que los tres idiomas tengan las mismas claves.
- Números, fechas y moneda cambian con el idioma (`src/format.ts`: es-ES, en-GB, ca-ES).
- La web envía `Accept-Language` en cada petición y la **API traduce sus textos** (explicaciones del modelo, avisos, calidad de datos, evaluación, errores). Los estados («En ruta», «Programada»…) viajan siempre en español porque son claves, y la web los traduce al pintarlos.
- Los datos de la BBDD (nombres de clientes, productos, provincias) no se traducen.

Para añadir un texto: añádelo a los tres idiomas del objeto `T` de su pantalla; si falta en alguno, `npx tsc` falla.

## 11. La API

| Endpoint | Qué devuelve |
| --- | --- |
| `GET /api/salud` | estado de la API |
| `GET /api/resumen` | cifras del plan y hora de referencia |
| `GET /api/modelo` | parámetros, convergencia, cumplimiento de normas, pasos y restricciones |
| `GET /api/conductores` | cuadrante de conductores y verificación de normas |
| `GET /api/rutas`, `/api/rutas/{id}` | rutas, con trazado, paradas e indicaciones |
| `GET /api/pedidos`, `/api/pedidos/{id}` | pedidos con búsqueda, filtros, orden y paginación |
| `GET /api/productos`, `/api/productos/{id}` | catálogo y lotes de fabricación |
| `GET /api/calidad` | correcciones y limpieza de datos |
| `GET /api/red` | red de destinos para el mapa |
| `GET /api/evaluacion` | evaluación completa (202 con progreso mientras se calcula) |
| `POST /api/plan/simular` | replanifica con otros parámetros (422 si no cabe en las normas) |

## 12. Cronología: cómo se llegó hasta aquí

1. **Prototipo inicial** («IA Delivery · Centro logístico»): una maqueta visual con datos de ejemplo. Se guarda en `legacy/` como referencia.
2. **Limpieza de la BBDD** (1 de diciembre): análisis de calidad, capas bronze y silver, 33 comprobaciones con DuckDB.
3. **Backend y cambio de marca a Rutia** (2 de diciembre): API FastAPI + DuckDB, modelo Clarke-Wright + VND, conexión de la web a datos reales, nueva identidad visual.
4. **Coordenadas**: se detectan destinos fuera de su provincia y se crea la capa gold con los municipios oficiales.
5. **Mapa**: Mapbox GL con trazados reales de OSRM y alternativas sin conexión (Leaflet, base vectorial local); navegación simulada giro a giro.
6. **Normas de conducción, gasóleo y vueltas**: pausas, descansos, repostajes, cuadrante de 14 conductores, entregas a la vuelta y kilómetros en vacío.
7. **Calidad de datos** rediseñada y casos especiales (destinos de A Coruña y Pontevedra que se sirven a la vuelta).
8. **Evaluación del modelo** (3 de diciembre): 6 métodos, Friedman, Nemenyi, Wilcoxon-Holm, bootstrap, sensibilidad, estrés y gráficos.
9. **Consumo según la carga** (9 de diciembre): el gasóleo pasa de un consumo fijo (32 L/100 km) a depender de los palets a bordo, más el equipo de frío. El plan pasa a 67.623 €.
10. **Pulido de la interfaz**: desplegable propio en lugar del nativo, interruptores, campos numéricos con −/+, transiciones entre secciones, fichas animadas.
11. **Idiomas**: español, inglés y catalán en la web y en la API.
12. **Repositorio en GitHub** y este documento de contexto.

## 13. Decisiones importantes y por qué

- **Heurística en lugar de solver exacto o red neuronal**: con 133 pedidos, normas de conducción por tramos y frescura por producto, un solver exacto no termina en tiempo razonable y no hay histórico para entrenar nada. Clarke-Wright + VND es un estándar del sector, explicable y rápido (27 ms por instancia de 40 pedidos).
- **Supuestos explícitos**: la BBDD no trae flota ni costes; cada valor inventado está en `config.py`, se ve en la web y se puede cambiar en el simulador.
- **Regla del tercio** como frescura mínima: es la práctica habitual en distribución alimentaria y da un criterio objetivo.
- **No inventar datos**: las direcciones falsas no se «arreglan»; se usa el municipio real que sale de las coordenadas corregidas. Los CIF y códigos postales inválidos se marcan, no se borran.
- **Funciona sin conexión**: caché de OSRM, base cartográfica local y mapas alternativos, para que la demo no dependa de internet.
- **Evaluar con estadística**: no basta con decir «ahorra un 59 %»; se compara con cinco métodos sobre 30 instancias y con tests no paramétricos adecuados para comparar algoritmos (Demšar, 2006).
- **Traducir en el borde**: los cálculos y las cachés no dependen del idioma; la traducción se aplica al responder, así no se recalcula nada al cambiar de idioma.

## 14. Límites conocidos y siguientes pasos

- Todos los pedidos tienen la misma fecha: el plan es un único lote, no un flujo diario.
- No hay destinos en Portugal ni Andorra.
- Tiempos de carretera de turismo convertidos a camión; sin tráfico ni ventanas horarias de cliente.
- Consumo lineal con valores típicos, sin calibrar con telemetría.
- Siguientes pasos posibles: retornos con carga (ya se miden los km en vacío), ventanas horarias, varios almacenes, replanificación diaria con pedidos nuevos.

## 15. Glosario

- **Frescura**: fracción de la vida útil que le queda al producto al llegar (1 = recién hecho).
- **Regla del tercio**: el cliente debe recibir al menos 2/3 de la vida útil.
- **Clarke-Wright**: algoritmo de ahorros que une viajes cuando hacerlo cuesta menos que hacerlos por separado.
- **VND**: búsqueda local de vecindad variable; prueba cambios pequeños (reordenar, mover, intercambiar) y se queda con los que mejoran.
- **LNS**: búsqueda de vecindad grande; destruye parte de la solución y la reconstruye.
- **OSRM**: motor de rutas sobre OpenStreetMap.
- **Friedman / Nemenyi / Wilcoxon-Holm**: tests no paramétricos para comparar varios algoritmos sobre las mismas instancias.
- **Bronze / silver / gold**: capas de datos en bruto, limpios y enriquecidos.
- **Equipo de frío**: el grupo frigorífico del semirremolque, con su propio gasóleo.
