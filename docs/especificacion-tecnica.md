# Especificación técnica y de implementación

Cómo está construido Rutia por dentro: tecnologías, modelo matemático, algoritmos, API, formatos de datos y convenciones del código. La vista de alto nivel está en [arquitectura.md](arquitectura.md).

## 1. Tecnologías

| Capa | Tecnología | Versión | Para qué |
| --- | --- | --- | --- |
| Lenguaje backend | Python | ≥ 3.12 (probado en 3.14) | Modelo, API, scripts |
| Entorno Python | uv | — | Dependencias reproducibles (`uv.lock`) |
| API | FastAPI + Uvicorn + Pydantic | ≥ 0.115 | Endpoints, validación, OpenAPI en `/docs` |
| Datos | DuckDB, pandas, PyArrow | ≥ 1.1 / 2.2 / 18 | Lectura de Parquet, tablas |
| Cálculo | NumPy, SciPy | ≥ 2.1 / 1.14 | Matrices, Monte Carlo, tests estadísticos |
| Geografía | Shapely, pyshp | ≥ 2.0 | Punto en polígono contra los municipios oficiales |
| Carreteras | OSRM (OpenStreetMap) vía httpx | — | Matriz de distancias y trazados, con caché |
| Lenguaje frontend | TypeScript | 6.0 (estricto) | Tipos de la API y de los textos de los tres idiomas |
| Interfaz | React | 19.3 | Componentes y estado |
| Empaquetado | Vite | 8.3 | Servidor de desarrollo con proxy `/api`, build |
| Mapas | Mapbox GL JS, Leaflet, SVG propio | — | 3D con token; OpenStreetMap sin token; base local sin conexión |
| Pruebas | pytest, FastAPI TestClient | ≥ 8.3 | 54 pruebas automáticas |

## 2. Estructura del código

```
backend/app/
  config.py         supuestos y límites legales (PlanParams, constantes)
  data.py           carga de la BBDD (silver/gold) con DuckDB
  geo.py            municipios oficiales, punto en polígono, corrección de coordenadas
  osrm.py           matriz y trazados por carretera; caché; matriz estimada
  planner.py        envíos, simulación de rutas, ahorros, VND
  cuadrante.py      asignación de camiones y conductores, verificación de normas
  flota.py          flota mínima e inversión
  incertidumbre.py  riesgo del plan (Monte Carlo)
  aprendizaje.py    ajuste de λ y μ con escenarios resueltos
  escenarios.py     escenarios generados e importados
  evaluacion.py     comparación con otros métodos y estadística
  comparar.py       cada ruta frente a un navegador y sin planificar
  service.py        Motor: orquesta y cachea
  i18n.py           traducción de los textos de la API
  api.py            endpoints, validación, cabeceras
backend/scripts/
  build_data.py     regenera datos derivados (municipios, gold, trazados)
  aprender.py       vuelve a entrenar λ y μ
  rendimiento.py    análisis de rendimiento
backend/tests/      test_backend.py, test_i18n.py, test_requisitos.py
src/                la web (ver arquitectura.md §4)
```

**Convenciones**: nombres del dominio en español (como el enunciado y la BBDD); docstring en cada módulo que explica el *porqué* y los supuestos; comentarios solo donde la intención no es obvia (artículo de la norma, unidad, caso límite); `from __future__ import annotations`, *dataclasses* inmutables para parámetros (`PlanParams` es `frozen` y sirve de clave de caché); TypeScript sin `any`; los textos de la interfaz viven junto a su pantalla en `textos({ es, en, ca })`.

## 3. Modelo matemático

### 3.1 Datos

- Nodos: base `0` (Mataró) y destinos `1…n`.
- `t(i,j)`, `d(i,j)`: tiempo (s) y distancia (m) por carretera de `i` a `j` (matriz asimétrica).
- Pedido `k`: destino `n_k`, unidades `u_k`, palets `q_k = ⌈u_k / 600⌉`, fecha `f_k`, fabricación `F_k` = máximo de los tiempos de fabricación de sus productos, caducidad `C_k` = mínimo de los días de caducidad de sus productos.
- Camión: `Q = 33` palets (19.800 unidades).

### 3.2 Caducidad

- **Literal (enunciado)**: el pedido `k` empieza a fabricarse el día `f_k + 1`, está completo en `f_k + 1 + máx_i F_i` y caduca en `f_k + 1 + mín_i (F_i + C_i)`, con `F_i` y `C_i` la fabricación y la caducidad de cada producto. En los 133 pedidos el margen `mín_i (F_i + C_i) − máx_i F_i` va de −7 a −3 días: caduca antes de estar fabricado. `GET /api/pedidos/{id}` lo devuelve en `caducidadLiteral` (`listo`, `caduca`, `margenDias`).
- **Fabricación sincronizada (la que usa el plan)**: cada línea termina de fabricarse justo antes de cargar; el pedido está **listo** en `f_k + 1 día + F_k` y la vida útil empieza a contar al cargar.
- **Frescura al entregar**: `φ_k = 1 − (llegada_k − carga) / C_k`.
- **Restricción**: `φ_k ≥ 2/3` para todo pedido (regla del tercio).

### 3.3 Coste de una ruta

Modo realista (por defecto):

```
coste = litros · precio_gasóleo + horas_de_servicio · coste_conductor + coste_fijo_salida + noches · dieta
litros = Σ_tramos km_tramo · consumo(palets_a_bordo) / 100 + frío_l_h · horas_hasta_última_descarga
consumo(p) = consumo_vacío + (consumo_lleno − consumo_vacío) · p / Q
```

Horas de servicio = conducción + descargas (15 min + 2 min por palet) + pausas y repostajes. CO₂ = litros × 2,68 kg/L.

Modo literal (`coste_km` y `velocidad_kmh`): `coste = km · coste_km` y `t(i,j) = d(i,j) / velocidad`.

### 3.4 Objetivo y restricciones

Minimizar `Σ coste(ruta)` sujeto a:

1. Cada pedido en exactamente una ruta (los mayores que un camión, en cargas completas).
2. `Σ q_k ≤ Q` en cada ruta.
3. `φ_k ≥ 2/3` en cada entrega.
4. Normas de conducción y trabajo (tabla 3.5), comprobadas por simulación.
5. Gasóleo nunca por debajo del 15 % del depósito de 500 L.
6. Cada ruta sale de Mataró y vuelve a Mataró, no antes de las 06:00 ni antes de que sus pedidos estén listos.

### 3.5 Normas (reglas de la simulación)

| Regla | Límite | Fuente |
| --- | --- | --- |
| Conducción continua | 4 h 30 min, luego 45 min de pausa | CE 561/2006 art. 7 |
| Trabajo sin pausa | 6 h | Directiva 2002/15/CE art. 5 |
| Conducción diaria | 9 h; 10 h dos veces por semana (solo para dormir en casa) | art. 6.1 |
| Jornada | 13 h (24 h − 11 h de descanso) | art. 8 |
| Descanso diario | 11 h | art. 8 |
| Conducción semanal / bisemanal | 56 h / 90 h | art. 6.2 y 6.3 |
| Trabajo semanal | 60 h | Directiva 2002/15/CE art. 4 |
| Descanso semanal | 45 h en casa, como mucho tras 6 periodos de 24 h; nunca en cabina | art. 8.6; Reglamento 2020/1054 |
| Repostaje | En una pausa si no llega a la base; 20 min si no coincide | Supuesto operativo |

## 4. Algoritmos

### 4.1 Planificación (`planner.optimizar`)

```
envíos ← preparar_envios(pedidos)                    # O(pedidos)
rutas ← [simular([e]) para e en envíos]              # un viaje por pedido
para (i, j) en ahorros ordenados de mayor a menor:   # O(n² log n)
    si i es el último de su ruta, j el primero de la suya, caben y s(i,j) > 0:
        r ← simular(ruta(i) + ruta(j))
        si r es factible y coste(r) < coste(ruta(i)) + coste(ruta(j)): unir
rutas ← VND(rutas)                                   # hasta 200 rondas
```

**VND** (vecindad variable):

1. *Orden de paradas* de cada ruta: todas las permutaciones si tiene ≤ 6 paradas; 2-opt si tiene más.
2. *Recolocar*: mover un pedido a la mejor posición de otra ruta a menos de 3 h por carretera.
3. *Intercambiar*: cambiar dos pedidos de rutas cercanas.
4. Repetir 2–3 mientras alguna mejore; terminar con 1.

Cada movimiento se evalúa con la simulación completa (normas, gasóleo, frescura), así que solo se aceptan soluciones factibles.

### 4.2 Simulación (`planner.simular`)

Recorre la ruta con un reloj: conduce cada tramo mientras le quede conducción continua, diaria y jornada; para a la pausa de 45 min, duerme 11 h donde se le acabe la jornada (o se estira a 10 h si así llega a casa), reposta en la pausa cuando el depósito no llega a la base con reserva, descarga, y apunta cada evento (`pausa`, `descanso`, `repostaje`, `entrega`, `llegada`). Las entregas detrás del punto más lejano se hacen a la vuelta.

### 4.3 Cuadrante (`cuadrante.asignar` y `verificar`)

Ordena las rutas por hora en que están listas; cada una va al camión que antes queda libre (más 1 h de limpieza de la caja) y al conductor descansado con menos conducción en los últimos 14 días que cumpla 56 h/90 h, 60 h y el descanso semanal en casa. `verificar` recalcula las 11 reglas sobre el cuadrante entero y devuelve el peor caso de cada una.

### 4.4 Flota mínima (`flota.analizar`)

Las rutas no dependen de la flota. Para cada tamaño `N` (1…20 y de 5 en 5 hasta el número de rutas) se repite el cuadrante con `max(N, ⌈1,4·N⌉)` conductores y se mide el plazo (de pedido listo a entregado). **Flota mínima** = el menor `N` con plazo máximo ≤ objetivo; **menor plazo** = el `N` a partir del cual ninguna ruta espera. Inversión = `N × 170.000 €`.

### 4.5 Incertidumbre (`incertidumbre.analizar`)

Para cada ruta, 300 muestras: cada tramo × `LogNormal(media 1,05, σ 0,12)`; con probabilidad 0,05 una incidencia `U(0,5 h, 3 h)` en un tramo al azar; descargas × `LogNormal(media 1, σ 0,25)`. Cada muestra se vuelve a simular con las mismas reglas. Se agregan por simulación (suma de rutas) y se dan media, P5, P50, P95, probabilidad de alguna entrega bajo el umbral, noches extra, retraso de la última entrega y rutas más expuestas. Semilla fija (2026).

### 4.6 Aprendizaje (`aprendizaje.entrenar`)

```
para (λ, μ) en {0,5…1,2} × {0; 0,2; 0,4; 0,6}:
    pérdida(λ, μ) = media_escenarios [ coste_VND(λ, μ) / coste_VND(1, 0) − 1 ]
(λ*, μ*) = argmin pérdida en entrenamiento (30 escenarios)
prueba: 12 escenarios reservados, Wilcoxon de una cola, tolerancia 0,1 %
adoptar si pérdida(λ*, μ*) < 0 y no empeora en prueba más de la tolerancia
```

Resultado guardado en `backend/data/aprendizaje.json`; `config.PlanParams` lo lee al arrancar.

### 4.7 Evaluación (`evaluacion.py`)

Métodos de referencia: un viaje por pedido; vecino más cercano; barrido angular (Gillett y Miller) con orden de paradas; LNS (retira de 4 a 20 pedidos y los vuelve a insertar, con aceptación por recocido simulado y 25 iteraciones por pedido); Clarke-Wright clásico. Estadística: Friedman, Nemenyi (q₀,₀₅ = 2,85), Wilcoxon de rangos con signo y Holm, r de rangos biserial, Shapiro-Wilk sobre las diferencias, bootstrap percentil con 10.000 remuestreos.

### 4.8 Comparación con un navegador (`comparar.py`)

`orden_navegador` reproduce lo que hace un navegador al «optimizar paradas»: el orden de los mismos destinos que minimiza **solo** el tiempo de conducción de la matriz, base → paradas → base (todas las permutaciones hasta 7 destinos; por encima, vecino más cercano y 2-opt). `alternativas` simula con `planner.simular` y los mismos `PlanParams` la ruta de Rutia, la del navegador y un viaje por pedido; `totales` suma camiones, km, horas, gasóleo, coste y frescura. `Motor.comparacion` guarda el resultado por ruta y los totales del plan completo por plan.

No se llama a la API de rutas de Google: necesita clave y facturación, y sus condiciones no permiten mostrar sus resultados sobre un mapa que no sea de Google. El enlace «Abrir en Google Maps» usa la URL pública `https://www.google.com/maps/dir/?api=1` con origen, destino y paradas, sin clave.

### 4.9 Complejidad

| Fase | Coste | Medido (500 pedidos) |
| --- | --- | --- |
| Ahorros | O(n² log n) ordenar + O(n²) simulaciones en el peor caso | 0,44 s |
| VND | O(iter · rutas · vecinos · paradas) simulaciones | 4,6 s |
| Cuadrante | O(rutas · conductores) | 0,02 s |
| Flota | un cuadrante por punto de la curva (51 con 172 rutas) | 3,9 s |

Detalle en [rendimiento.md](rendimiento.md).

## 5. API REST

Base `/api`. Todas las respuestas son JSON en UTF-8, con `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: strict-origin-when-cross-origin`. El idioma de los textos se elige con `Accept-Language` (es, en, ca). Documentación interactiva OpenAPI en `/docs`.

| Método | Ruta | Parámetros | Respuesta |
| --- | --- | --- | --- |
| GET | `/salud` | — | Estado |
| GET | `/resumen` | — | Cifras del plan, ahorro, hora de referencia |
| GET | `/modelo` | — | Parámetros, convergencia, normas, pasos, restricciones |
| GET | `/conductores` | — | Cuadrante y verificación |
| GET | `/rutas` | — | Rutas del plan |
| GET | `/rutas/{rid}` | `rid` | Trazado, paradas, eventos, indicaciones |
| GET | `/rutas/{rid}/comparar` | `rid` | La ruta frente a un navegador (orden más rápido) y sin planificar, con trazados y los totales del plan |
| GET | `/red` | — | Destinos para el mapa |
| GET | `/pedidos` | `q`, `estado`, `provincia`, `ruta`, `orden`, `pagina`, `tamano` (≤ 200) | Página de pedidos |
| GET | `/pedidos/{pid}` | `pid` | Ficha con líneas, lotes y entrega |
| GET | `/productos` | `q`, `categoria`, `con_pedidos`, `orden`, `pagina`, `tamano` (≤ 200) | Página de productos |
| GET | `/productos/{pid}` | `pid` | Ficha con lotes y pedidos |
| GET | `/calidad` | — | Correcciones y limpieza |
| GET | `/evaluacion` | — | Experimento completo (**202** con progreso mientras se calcula) |
| POST | `/plan/simular` | cuerpo `Simulacion` | Plan nuevo y actual (**422** si no cabe en las normas) |
| GET | `/flota` | `objetivo` (1–120 días, por defecto 7) | Curva, mínima, menor plazo, actual |
| GET | `/incertidumbre` | — | Riesgo del plan (Monte Carlo) |
| GET | `/aprendizaje` | — | Informe del aprendizaje (404 si no hay) |
| POST | `/escenarios/generar` | cuerpo `GenerarEscenario` | Informe del escenario |
| POST | `/escenarios/importar` | cuerpo `ImportarEscenario` | Informe, o **422** con errores por fila |
| GET | `/escenarios/plantilla` | — | Plantilla CSV (`text/plain`) |

### Cuerpos

`Simulacion` (todos opcionales; lo que falte queda como en el plan):

| Campo | Rango | Campo | Rango |
| --- | --- | --- | --- |
| `flota` | 1–40 | `consumo_vacio_l_100km` | 10–60 |
| `conductores` | 1–60 | `consumo_lleno_l_100km` | 10–60 |
| `palets_por_camion` | 10–40 | `frio_l_h` | 0–8 |
| `unidades_por_palet` | 100–1.500 | `coste_conductor_h` | 5–80 |
| `frescura_minima` | 0–0,95 | `coste_km` (literal) | 0,2–5 |
| `precio_gasoleo` | 0,5–4 | `velocidad_kmh` (literal) | 40–90 |

`GenerarEscenario`: `pedidos` 10–1.000 (500), `lineas_media` 1–300 (100), `max_unidades` 1–500 (500), `extranjeros` (true), `destinos_extra` 0–1.500 (100), `semilla` 0–1.000.000 (2026), y los comunes `flota` 1–300 (10), `conductores` 1–500 (14), `objetivo_dias` 1–120 (7), `coste_km`, `velocidad_kmh`.

`ImportarEscenario`: `filas` (1–150.000 objetos con las columnas del §6) y los comunes.

Ejemplo:

```http
POST /api/escenarios/generar
Content-Type: application/json
Accept-Language: es

{"pedidos": 500, "lineas_media": 100, "max_unidades": 500, "semilla": 2026, "objetivo_dias": 7}
```

Respuesta (resumida): `datos` (pedidos, líneas, unidades, destinos, capitales, países), `plan` (rutas, km, coste, frescura, infactibles…), `porPais`, `cumplimiento`, `flota`, `tiempos` (ms por fase), `mapa`, `avisos`, `ahorroPct`.

### Errores

| Código | Cuándo | Cuerpo |
| --- | --- | --- |
| 404 | Ruta, pedido o producto que no existe | `{"detail": "…"}` |
| 422 | Parámetros fuera de rango (Pydantic) | `{"detail": [{"loc", "msg", …}]}` |
| 422 | Escenario que no cabe en las normas | `{"detail": "<causa traducida>"}` |
| 422 | CSV con filas inválidas | `{"detail": {"errores": [{"fila", "campo", "motivo"}]}}` |

## 6. Formato del CSV de escenarios reales

Separador `;` o `,`, UTF-8 (con o sin BOM), una fila por línea de pedido, cabecera obligatoria. Máximo 15 MB en la web, 1.000 pedidos.

| Columna | Obligatoria | Regla |
| --- | --- | --- |
| `id_pedido` | Sí | Entero; todas las líneas de un pedido van al mismo destino |
| `fecha_pedido` | Sí | Fecha ISO (`2026-11-25 17:26:37`) |
| `id_cliente` | No | Entero |
| `id_destino` | Una de las dos formas | Identificador de un destino de la BBDD |
| `nombre_destino`, `pais`, `latitud`, `longitud` | Una de las dos formas | Destino nuevo: latitud 35,9–43,9, longitud −9,6–3,4 |
| `id_producto` | Sí | Debe existir en el catálogo |
| `cantidad` | Sí | Entero de 1 a 500 |

Motivos de rechazo: `no_entero`, `fecha_invalida`, `producto_desconocido`, `fuera_de_rango`, `destino_desconocido`, `sin_destino`, `fuera_de_la_peninsula`, `pedido_con_dos_destinos`, `vacio`, `demasiados_pedidos`. Se devuelven los 50 primeros con su fila (la 1 es la cabecera).

## 7. Datos persistentes

| Ruta | Contenido | Se regenera con |
| --- | --- | --- |
| `bbdd/bronze/*.parquet` | Tablas originales como texto + trazabilidad | Proceso de `bbdd/EXPLICACION.md` |
| `bbdd/silver/*.parquet` | Tablas limpias y tipadas | Proceso de `bbdd/EXPLICACION.md` |
| `bbdd/gold/destinos.parquet` | Destinos con coordenadas validadas | `scripts/build_data.py` |
| `backend/data/geo/` | Municipios GISCO LAU 2024 + padrón INE | `scripts/build_data.py` |
| `backend/data/cache/osrm*` | Matriz y trazados por carretera | Se rellena sola al pedirlos |
| `backend/data/cache/evaluacion*.json` | Experimento de evaluación | Se recalcula si cambian los parámetros |
| `backend/data/aprendizaje.json` | λ y μ aprendidos e informe | `scripts/aprender.py` |
| `docs/rendimiento.json` | Medidas de rendimiento | `scripts/rendimiento.py` |

## 8. Configuración

| Variable | Valores | Efecto |
| --- | --- | --- |
| `RUTIA_OSRM` | `1` (por defecto) / `0` | `0`: solo caché de carreteras, sin red |
| `RUTIA_EVAL` | sin definir / `rapida` | `rapida`: experimento reducido de 4 instancias (pruebas automáticas) |
| `VITE_MAPBOX_ACCESS_TOKEN` | token público `pk.…` en `.env.local` | Activa el mapa 3D; sin él, Leaflet + OSM |

## 9. Cómo ampliar

- **Un supuesto nuevo**: añadir el campo a `PlanParams` (`config.py`), usarlo en `planner.simular`, exponerlo en `Simulacion` (`api.py`) y en el formulario de `Planner.tsx` con sus tres idiomas.
- **Un método de comparación**: función en `evaluacion.py` que devuelva rutas simuladas y añadirla a la lista de métodos; la estadística y los gráficos lo recogen solos.
- **Un idioma**: añadir la clave al tipo `Idioma` (`i18n.tsx`) y TypeScript señalará cada texto que falta; en la API, a `i18n.py`.
