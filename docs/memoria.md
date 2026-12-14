# Memoria del proyecto · Rutia

**Proyecto 1 · Plataforma de distribución de mercancías perecederas** para IA Delivery SL.
Metodología: **CRISP-DM** (secciones 1 a 6) y los **diez pasos para abordar un proyecto de IA** (sección 7).

| Documento | Contenido |
| --- | --- |
| **memoria.md** (este) | El proyecto de principio a fin, fase a fase, y la respuesta al enunciado |
| [requisitos.md](requisitos.md) | Requisitos funcionales y no funcionales con criterio de aceptación y prueba |
| [casos-de-uso.md](casos-de-uso.md) | Actores, diagrama, 16 casos de uso y escenarios de usuario |
| [arquitectura.md](arquitectura.md) | Diagramas C4, flujo de datos, secuencias, despliegue y decisiones |
| [especificacion-tecnica.md](especificacion-tecnica.md) | Modelo matemático, algoritmos, API y formatos |
| [pruebas.md](pruebas.md) | Pruebas unitarias, de integración y de aceptación con sus resultados |
| [rendimiento.md](rendimiento.md) | Tiempos y escalabilidad medidos, cuellos de botella y mejoras |
| [seguridad-privacidad.md](seguridad-privacidad.md) | Protección de datos, RGPD y medidas aplicadas |
| [Manual/](../Manual/README.md) | Instalación y despliegue, manual de uso con capturas y guía rápida |
| [guion-video.md](guion-video.md) | Guion del vídeo de demostración |

## Resumen

IA Delivery SL fabrica alimentos perecederos en Mataró y quiere dejar de externalizar el reparto. **Rutia** lee sus pedidos, calcula las rutas de reparto en frío que cumplen la capacidad de los camiones, la frescura de cada producto y las normas europeas de conducción, y responde a la pregunta del enunciado: **cuál es la flota propia mínima y cuánto cuesta**.

| Pregunta | Respuesta (pedidos reales, 133) |
| --- | --- |
| ¿Cuántas rutas y cuánto cuestan? | **45 rutas**, 68.019 km, **67.511 €** (gasóleo, conductor, salidas y dietas) |
| ¿Cuánto ahorra frente a no planificar? | **59,5 %**: 99.016 €, 115.502 km y 81,9 t de CO₂ menos que un viaje por pedido |
| ¿Llega todo fresco? | Sí: ninguna entrega por debajo de 2/3 de vida útil; mínima 80,0 %, media 89,2 % |
| ¿Cumple las normas de conducción? | 11 de 11 reglas en cada ruta y en el cuadrante de 14 conductores |
| **¿Flota mínima e inversión?** | **16 camiones, 23 conductores y 2,72 M€** para entregar en 7 días como mucho; el mínimo absoluto es 1 camión (170.000 €) pero el último pedido tardaría 115 días |
| ¿Y si hay retrasos? | Coste esperado 69.468 € (+2,9 %); en el 0 % de 300 simulaciones queda alguna entrega bajo 2/3 |
| ¿Es el mejor método? | Sí: mejor rango medio de 6 métodos (1,17), significativo frente a todos (Holm, p ≤ 3,5·10⁻⁷) |
| ¿Escala al tamaño del enunciado? | 500 pedidos × 100 líneas con España, Portugal y Andorra en unos 9 s (172 rutas) |

---

## 1. Comprensión del negocio

### 1.1 Antecedentes

IA Delivery SL produce y vende alimentos perecederos desde Mataró a centros logísticos de España, Portugal y Andorra. El transporte está externalizado y la empresa se plantea una flota propia. Necesita una herramienta que, con los pedidos, el catálogo y los destinos, calcule las rutas óptimas y la inversión mínima.

### 1.2 Objetivos de negocio y criterios de éxito

| Objetivo de negocio | Criterio de éxito | Resultado |
| --- | --- | --- |
| Servir cada pedido entero, con un solo vehículo y lo antes posible | 100 % de pedidos planificados, ninguno partido entre rutas salvo los que no caben en un camión | 133 de 133 |
| Que nada caduque por el camino | 0 entregas por debajo de la frescura mínima | 0 |
| Determinar la flota propia mínima y su inversión | Cifra justificada y su curva de alternativas | 16 camiones / 2,72 M€ para 7 días; curva 1–45 |
| Reducir el coste de transporte | Ahorro frente al reparto sin planificar | 59,5 % |
| Que el jefe de tráfico entienda y confíe en el plan | Cada decisión explicada en la web | Pantallas Plan, Planificador IA y Evaluación |

### 1.3 Evaluación de la situación

- **Recursos**: la BBDD BDIADelivery (volcado MySQL con scripts), un portátil, herramientas libres (Python, DuckDB, FastAPI, React, OSRM sobre OpenStreetMap, datos oficiales de municipios de Eurostat GISCO y del INE).
- **Requisitos**: los del enunciado, desarrollados en [requisitos.md](requisitos.md) (22 funcionales, 13 no funcionales).
- **Supuestos** (la BBDD no los trae; todos en `backend/app/config.py` y editables en la web): base en Mataró, camiones frigoríficos de 33 palets de 600 unidades, 170.000 € por camión, gasóleo 1,45 €/L, consumo de 24 a 34 L/100 km según la carga, equipo de frío 2,5 L/h, conductor 24 €/h, 140 € por salida, 55 € de dieta por noche, frescura mínima de 2/3.
- **Restricciones**: capacidad homogénea, un conductor por camión, ida y vuelta a Mataró, normas de conducción (CE 561/2006, 2020/1054, Directiva 2002/15/CE).
- **Riesgos y contingencias**:

| Riesgo | Contingencia |
| --- | --- |
| Datos incompletos o erróneos | Limpieza por capas, validación contra fuentes oficiales, supuestos explícitos |
| La fórmula literal de caducidad hace imposible cualquier entrega | Fabricación sincronizada con la salida (sección 3.4) |
| Sin internet el día de la demo | Caché de carreteras, mapa local, matriz estimada de respaldo |
| El modelo parece bueno pero no lo es | Evaluación estadística frente a cinco métodos |
| Supuestos de coste discutibles | Simulador *what-if*, modo literal y análisis de sensibilidad |

- **Terminología**: glosario en [CONTEXTO.md](../CONTEXTO.md) §15.
- **Costes y beneficios**: el desarrollo usa solo software libre; el beneficio medido es un 59,5 % de ahorro de transporte sobre el lote real y una decisión de inversión justificada.

### 1.4 Objetivos de IA y criterios de éxito técnicos

Formulado como problema de IA, es un **problema de rutas de vehículos con capacidad, caducidades y normas de conducción** (variante de CVRP con restricciones de tiempo), más un problema de dimensionado de flota.

| Objetivo técnico | Criterio |
| --- | --- |
| Plan factible | Capacidad, frescura y 11 normas cumplidas en todas las rutas |
| Plan bueno | Mejor rango medio que métodos constructivos y metaheurísticos de referencia, con significación estadística |
| Plan rápido | < 1 s para los 133 pedidos; < 30 s para 500 × 100 |
| Aprende | Ajusta sus parámetros con escenarios resueltos y lo valida en escenarios reservados |
| Robusto | Mide el riesgo ante tiempos inciertos |

### 1.5 Plan del proyecto

| Semana | Hito | Herramientas |
| --- | --- | --- |
| 1 | Análisis y limpieza de la BBDD (bronze, silver) | DuckDB, pandas, Parquet |
| 1 | Validación de coordenadas (gold) | GISCO LAU 2024, padrón INE, Shapely |
| 2 | Modelo de rutas, normas, cuadrante y API | Python, NumPy, FastAPI, OSRM |
| 2 | Web y mapas | React, TypeScript, Vite, Mapbox GL, Leaflet |
| 2 | Evaluación estadística | SciPy |
| 3 | Flota mínima, escenarios grandes, modo literal, aprendizaje, incertidumbre | — |
| 3 | Documentación, manual y vídeo | — |

La cronología real está en [CONTEXTO.md](../CONTEXTO.md) §12.

## 2. Comprensión de los datos

### 2.1 Recogida

El volcado `BDIADelivery_MySQL` (6 tablas: provincias, clientes, destinos, productos, pedidos y líneas de pedido) y sus scripts originales se guardan sin tocar en `bbdd/`. Se cargan en la capa **bronze** como texto, con trazabilidad por fila (`_source_file`, `_source_line`, `_ingested_at`).

### 2.2 Descripción

| Tabla | Filas | Campos clave |
| --- | --- | --- |
| Provincias | 47 | código INE, nombre |
| Clientes | 500 | CIF, teléfono, email |
| Destinos | 1.500 | nombre, provincia, latitud, longitud, código postal |
| Productos | 10.000 | nombre, precio, tiempo medio de fabricación, días de caducidad |
| Pedidos | 133 | fecha, cliente, destino |
| Líneas de pedido | 17.689 (16.515 tras juntar duplicados) | pedido, producto, cantidad |

### 2.3 Exploración

- 819.617 unidades = **1.435 palets**: al menos 44 viajes de camión lleno.
- Todos los pedidos tienen la **misma fecha** (25/11/2026 17:26:37): es un lote, no un flujo diario.
- Solo hay destinos en **España** (47 provincias peninsulares); el enunciado habla también de Portugal y Andorra.
- En **los 133 pedidos** algún producto caduca antes de que acabe de fabricarse el más lento (entre 3 y 7 días antes): la fórmula literal del enunciado los hace todos inviables. La ficha de cada pedido muestra esa caducidad literal.

### 2.4 Calidad

33 comprobaciones automáticas con DuckDB (nulos, duplicados, integridad referencial, rangos, formatos). Hallazgos:

| Problema | Alcance | Tratamiento |
| --- | --- | --- |
| CIF con dígito de control inválido | 90 % | Se conservan y se marcan |
| Código postal de otra provincia | 98,8 % | Se vacían y se marcan; el original sigue en bronze |
| Productos que tardan en fabricarse más de lo que duran | 10,7 % | Se marcan |
| Mismo producto repetido en un pedido | 1.174 líneas (6,6 %) | Se suman sin perder unidades |
| Destino fuera de su provincia | 16 de 1.500 | Se recolocan en su provincia (capa gold) |
| Direcciones inventadas («Calle 1») | todas | No se inventan; se usa el municipio real de las coordenadas |

## 3. Preparación de los datos

### 3.1 Selección

Se usan todas las tablas. Para planificar solo intervienen los 127 destinos con pedidos y los productos que aparecen en alguna línea; el resto alimenta las pantallas de consulta y los escenarios de entrenamiento.

### 3.2 Limpieza (bronze → silver)

Nombres en `snake_case`, tipos correctos, espacios recortados, CIF, teléfonos y emails normalizados y validados, líneas duplicadas sumadas (17.689 → 16.515, 819.617 unidades antes y después). Detalle en `bbdd/EXPLICACION.md`.

### 3.3 Integración (silver → gold)

Cada destino se cruza con los polígonos municipales oficiales (GISCO LAU 2024) y el padrón del INE. Los 16 que caen fuera de su provincia (fronteras Castellón/Teruel, Ourense/Lugo, Álava/Treviño, Tarragona/Lleida, Pontevedra/Ourense) se mueven al municipio de su provincia con al menos 1.000 habitantes más cercano. Se guardan las coordenadas originales (`bbdd/gold/coordenadas_corregidas.csv`).

### 3.4 Construcción de atributos

| Atributo | Cómo se calcula |
| --- | --- |
| Palets por pedido | `ceil(unidades / 600)` |
| Caducidad literal | `min(fecha_pedido + 1 día + fabricación + caducidad)` de sus productos (RF-01b) |
| Fabricación sincronizada | Cada línea empieza a fabricarse para terminar justo antes de que salga su camión: la vida útil empieza a contar en la salida |
| Frescura al entregar | `1 − (llegada − fin de fabricación) / vida útil` del producto más perecedero |
| Categoría de producto | Nombre sin el número («Yogur Natural 25» → «Yogur Natural») |
| Matriz de carreteras | OSRM entre Mataró y los 127 destinos, pasada a tiempos de camión (≤ 80 km/h de media) |

### 3.5 Formato

Parquet por capa (`bbdd/bronze`, `silver`, `gold`), leído con DuckDB sin servidor de base de datos. Los escenarios importados usan un CSV propio documentado en [especificacion-tecnica.md](especificacion-tecnica.md) §6.

## 4. Modelado

### 4.1 Técnica elegida

**Búsqueda heurística con restricciones** (investigación operativa), no un modelo estadístico entrenado: no hay histórico de rutas para aprender de él y el problema es de decisión, no de predicción. Se compararon cuatro familias:

| Opción | Por qué sí o no |
| --- | --- |
| Solver exacto (programación entera) | Óptimo garantizado, pero no termina en tiempo razonable con normas de conducción por tramos y frescura por producto |
| Red neuronal / aprendizaje por refuerzo | Sin datos históricos ni simulador previo; difícil de explicar al jefe de tráfico |
| Metaheurística pura (LNS, recocido) | Buena calidad pero lenta; se usa como método de comparación |
| **Clarke-Wright generalizado + VND** | Estándar del sector, explicable paso a paso, rápida y de alta calidad. **Elegida** |

A esa base se le añaden tres capas de IA que pide el documento de pasos: **aprendizaje** de sus parámetros (4.5), **manejo de la incertidumbre** (4.6) y **razonamiento con reglas** sobre las normas (4.3).

### 4.2 Modelo de conocimiento

- **Grafo**: Mataró y los destinos como nodos; distancias y tiempos por carretera como aristas (matriz asimétrica).
- **Hechos**: pedidos, líneas, productos (fabricación y caducidad), destinos, capacidades.
- **Reglas de producción** (si-entonces), aplicadas al simular cada ruta: *si* se llevan 4 h 30 min conduciendo *entonces* pausa de 45 min; *si* no queda jornada para volver *entonces* noche fuera; *si* el depósito no llega a la base con reserva *entonces* repostar en la siguiente pausa; *si* la frescura al llegar es menor que 2/3 *entonces* la ruta no es factible.
- **Heurísticas**: ahorros de Clarke-Wright, vecindades de la búsqueda local.
- **Experiencia previa**: los pesos λ y μ aprendidos (`backend/data/aprendizaje.json`).

### 4.3 Inferencia

1. **Envíos**: un envío por pedido (o varias cargas completas si no cabe en un camión).
2. **Ahorros generalizados** (Paessens, 1988): `s(i,j) = t(i,0) + t(0,j) − λ·t(i,j) + μ·|t(i,0) − t(0,j)|`, con `t` el tiempo por carretera. Se unen viajes en orden de ahorro mientras la ruta resultante sea factible (capacidad, frescura y normas, comprobadas simulándola) y más barata que las dos por separado.
3. **VND**: reordena las paradas de cada ruta (todas las permutaciones hasta 6 paradas, 2-opt con más), mueve pedidos a otra ruta a menos de 3 h y los intercambia entre rutas, mientras baje el coste total.
4. **Simulación**: reloj de conducción con pausas, descansos, noches, repostajes y descargas; gasóleo según la carga a bordo; frescura de cada entrega.
5. **Cuadrante**: cada ruta sale en cuanto sus pedidos están listos, en el camión que antes queda libre, con el conductor descansado que menos ha conducido; se verifican 56 h/semana, 90 h/dos semanas, 60 h de trabajo y el descanso semanal en casa.

Formulación completa en [especificacion-tecnica.md](especificacion-tecnica.md).

### 4.4 Diseño de las pruebas del modelo

- **30 instancias** de 40 pedidos sacadas al azar de los 133 reales (semilla 2026) y el plan real completo.
- **6 métodos** con las mismas reglas y la misma simulación: un viaje por pedido, vecino más cercano, barrido angular (Gillett y Miller), destruir y reconstruir (LNS con recocido), Clarke-Wright clásico y Rutia.
- Estadística no paramétrica para comparar algoritmos (Demšar, 2006): Friedman, Nemenyi, Wilcoxon con corrección de Holm, tamaño del efecto r e intervalos bootstrap (10.000 remuestreos).
- Sensibilidad (±20 % en cada supuesto) y estrés (2.000 iteraciones de búsqueda local desde soluciones peores).

### 4.5 Parámetros y aprendizaje

El Clarke-Wright clásico fija λ = 1, μ = 0. Rutia los **aprende de la experiencia** (`backend/app/aprendizaje.py`):

- **Experiencia**: 30 escenarios de entrenamiento (12 generados a la escala del enunciado con capitales de España, Portugal y Andorra y 18 subconjuntos de pedidos reales; 1.440 pedidos).
- **Búsqueda**: rejilla de 32 parejas (λ ∈ {0,5 … 1,2}, μ ∈ {0; 0,2; 0,4; 0,6}); se minimiza el coste medio relativo al clásico **después** de la búsqueda local completa.
- **Validación**: 12 escenarios reales reservados (Wilcoxon de una cola) y el plan real.
- **Regla de adopción**: solo si mejora en entrenamiento y no empeora más de un 0,1 % en la prueba.

| Resultado | Valor |
| --- | --- |
| Mejor pareja | λ = 0,6, μ = 0,4 |
| Mejora en entrenamiento | 0,75 % |
| Mejora en prueba | 0,26 % (gana 6, empata 3, pierde 3; p = 0,150, no significativa) |
| Plan real | 67.623,08 € → **67.510,96 €** (−0,17 %) |
| Decisión | Adoptado (no empeora en prueba y mejora el plan real) |

La mejora es pequeña y se dice así en la web: el clásico ya es fuerte en este problema. Lo valioso es el mecanismo de **mejora continua**: `scripts/aprender.py` repite el proceso con más experiencia y el siguiente arranque planifica con lo nuevo.

### 4.6 Incertidumbre

El plan usa tiempos medios. `backend/app/incertidumbre.py` repite cada ruta **300 veces** con tiempos aleatorios (método de aproximación de Monte Carlo) y vuelve a aplicar todas las reglas:

- Cada tramo tarda su tiempo medio × un factor lognormal de media 1,05 y dispersión 0,12.
- Con probabilidad 5 % por ruta, una incidencia de 0,5 a 3 h en un tramo al azar.
- Las descargas, × un factor lognormal de dispersión 0,25.

| Resultado | Valor |
| --- | --- |
| Coste esperado | 69.468 € (+2,9 % sobre el plan) |
| Intervalo del 90 % | 68.707 – 70.233 € |
| Simulaciones con alguna entrega bajo 2/3 | **0 %** |
| Frescura mínima en el peor 5 % | 68,9 % |
| Noches extra | 7,1 de media |

El plan aguanta los retrasos sin perder frescura gracias al margen entre la frescura mínima del plan (80 %) y el umbral (66,7 %).

### 4.7 Evaluación técnica del modelo

| Método | Rango medio | Exceso sobre el mejor | Mejor en | Tiempo medio |
| --- | --- | --- | --- | --- |
| **Rutia** | **1,17** | **0,1 %** | **26 de 30** | 32 ms |
| Clarke-Wright | 2,10 | 2,0 % | 2 | 3 ms |
| LNS | 3,30 | 7,3 % | 2 | 1.221 ms |
| Vecino más cercano | 3,43 | 8,0 % | 0 | 1 ms |
| Barrido angular | 5,00 | 21,1 % | 0 | 3 ms |
| Un viaje por pedido | 6,00 | 130,3 % | 0 | 1 ms |

Friedman χ² = 136,7 (5 gl, p ≈ 9·10⁻²⁸); diferencia crítica de Nemenyi 1,38: Rutia se separa de todos salvo de Clarke-Wright, frente al que Wilcoxon-Holm sí da diferencia significativa.

| Rutia contra | Ahorro medio | IC 95 % | Gana / pierde | p (Holm) |
| --- | --- | --- | --- | --- |
| Un viaje por pedido | 56,5 % | 56,2–56,8 % | 30 / 0 | 4,7·10⁻⁹ |
| Barrido angular | 17,2 % | 16,0–18,4 % | 30 / 0 | 4,7·10⁻⁹ |
| Vecino más cercano | 7,2 % | 6,1–8,3 % | 30 / 0 | 4,7·10⁻⁹ |
| LNS | 6,5 % | 5,0–8,0 % | 28 / 2 | 9,3·10⁻⁹ |
| Clarke-Wright | 1,8 % | 1,3–2,4 % | 27 / 3 | 3,5·10⁻⁷ |

En el plan real: Rutia 67.511 €, LNS 68.337 €, Clarke-Wright 68.606 €, vecino 71.448 €, barrido 81.673 €, un viaje por pedido 166.527 €.

**Frente a un navegador** (RF-23): la pantalla Rutas compara cada ruta con las mismas paradas en el orden más rápido, como haría Google Maps, simuladas con las mismas normas. En todo el plan, el navegador cambia el orden en 30 de las 45 rutas: hace 96 km menos, pero gasta 233 L más de gasóleo y cuesta 354 € más (67.865 € frente a 67.511 €): ordenar solo por tiempo no ve que el camión gasta más con más palets a bordo ni las horas del equipo de frío. No se usa la API de Google (clave, facturación y condiciones que impiden mostrarla sobre otro mapa); el enlace «Abrir en Google Maps» abre la ruta en Google.

**Sensibilidad (±20 %; la capacidad, de 30 a 36 palets)**: el coste depende sobre todo del precio del gasóleo (60.891–73.893 €) y del coste del conductor (62.419–71.804 €); la capacidad del camión es la única que cambia el número de rutas (57 con 30 palets, 44 con 36); la frescura mínima no cambia nada en ese rango (no es la restricción que manda). **Estrés**: 2.000 iteraciones desde soluciones peores no bajan del coste de Rutia.

## 5. Evaluación

### 5.1 Resultados frente a los criterios de negocio

| Criterio (1.2) | ¿Se cumple? | Evidencia |
| --- | --- | --- |
| Cada pedido en un solo vehículo y lo antes posible | Sí | 133/133; cada ruta sale en cuanto sus pedidos están listos y hay camión |
| Nada caduca | Sí | 0 entregas bajo 2/3, también en 300 simulaciones con retrasos |
| Flota mínima e inversión | Sí | 16 camiones / 23 conductores / 2,72 M€ para 7 días; curva completa |
| Reducir costes | Sí | −59,5 % frente a no planificar; mejor que 5 métodos |
| Transparencia | Sí | Pasos, coste por fase, normas con peor caso, supuestos visibles |

### 5.2 La decisión de inversión

Las rutas no dependen del número de camiones: con menos camiones, las rutas esperan en la base (y su fabricación se retrasa con ellas, así que la frescura no cambia) y lo que se alarga es el **plazo de entrega**. Por eso la flota mínima depende del plazo que se quiera dar al cliente:

| Flota | Conductores | Inversión | Plazo máximo* | Plazo medio* |
| --- | --- | --- | --- | --- |
| 1 (mínimo absoluto) | 2 | 0,17 M€ | 115,4 días | — |
| 10 (supuesto actual) | 14 | 1,70 M€ | 11,6 días | 6,6 días |
| **16 (mínima para 7 días)** | **23** | **2,72 M€** | **6,7 días** | **3,8 días** |
| 45 (ninguna ruta espera) | 63 | 7,65 M€ | 1,7 días | 1,0 días |

\* Desde que el pedido está fabricado hasta que llega al cliente.

**Recomendación**: 16 camiones frigoríficos y 23 conductores (2,72 M€) si el compromiso con el cliente es una semana; la web recalcula la cifra para 3, 5, 10 o 14 días, y para cualquier escenario generado o importado (500 pedidos × 100 líneas: 70 camiones, 11,9 M€).

### 5.3 Revisión del proceso

- **Lo que funcionó**: separar datos en capas; supuestos en un único archivo; probar el modelo contra otros métodos con estadística desde el principio; funcionar sin conexión.
- **Lo que se corrigió por el camino**: el consumo fijo (32 L/100 km) pasó a depender de la carga; la fórmula literal de caducidad llevó a la fabricación sincronizada; la BBDD sin Portugal ni Andorra llevó al generador de escenarios con sus capitales.
- **Límites que quedan**: ver [CONTEXTO.md](../CONTEXTO.md) §14 y la pantalla Evaluación → «Límites honestos».

### 5.4 Siguientes pasos

Retornos con carga (ya se miden 32.203 km en vacío), ventanas horarias de cliente, varios almacenes, replanificación diaria con pedidos nuevos, calibrar el consumo con telemetría real.

## 6. Despliegue

### 6.1 Plan de despliegue

Monolito modular: una API FastAPI y una web estática. En la demo, en el portátil (sin internet si hace falta); en producción, la web en cualquier servidor estático o CDN y la API con Uvicorn detrás de un proxy inverso con HTTPS. Detalle en [arquitectura.md](arquitectura.md) §7 y arranque en el [README](../README.md).

### 6.2 Monitorización y mantenimiento

| Qué | Cómo |
| --- | --- |
| Calidad del plan | La pantalla Evaluación se recalcula sola si cambian los parámetros |
| Mejora del modelo | `uv run python scripts/aprender.py` con más escenarios; informe en Evaluación → Aprendizaje |
| Rendimiento | `uv run python scripts/rendimiento.py` (ver [rendimiento.md](rendimiento.md)) |
| Regresiones | 54 pruebas automáticas (`uv run pytest`) y `npm run build` |
| Datos nuevos | `scripts/build_data.py` regenera municipios, destinos corregidos y trazados |

### 6.3 Informe final y presentación

Este documento, el [manual de uso](../Manual/2-manual-de-uso.md) y el [vídeo](guion-video.md).

### 6.4 Lecciones aprendidas

1. Leer el enunciado al pie de la letra a veces da un problema imposible (la caducidad); hay que detectarlo con los datos, explicarlo y proponer una interpretación razonable, sin esconder la literal (está como modo en la web).
2. Un número sin comparación no convence: el ahorro del 59 % solo cobra sentido frente a otros cinco métodos y con su intervalo.
3. Los supuestos son parte del producto: si el jefe de tráfico no puede cambiarlos y ver el efecto, no se fía.

## 7. Los diez pasos de un proyecto de IA

| Paso | Qué pide | Cómo lo cumple Rutia |
| --- | --- | --- |
| 1. Definición del problema | Objetivo, condiciones iniciales y finales | Objetivo: plan de reparto y flota mínima. Inicial: 133 pedidos en Mataró sin fabricar. Final: todos entregados con ≥ 2/3 de vida útil, normas cumplidas, coste mínimo (§1) |
| 2. Modelo de conocimiento | Representación y base de conocimientos | Grafo de carreteras, reglas si-entonces de las normas, hechos de la BBDD, heurísticas y parámetros aprendidos (§4.2) |
| 3. Inferencia | Búsqueda, heurísticas, restricciones | Búsqueda de coste mínimo con heurística de ahorros + VND, sujeta a restricciones de capacidad, frescura y normas (§4.3) |
| 4. Aprendizaje | Supervisado, no supervisado o por refuerzo | Ajuste de λ y μ por minimización del riesgo empírico sobre escenarios resueltos, validado en escenarios reservados (§4.5) |
| 5. Interfaz amigable | Introducir datos, ver progreso, justificar | Web de 8 pantallas en 3 idiomas: formularios de escenarios e importación CSV, progreso de la evaluación, pasos del modelo, normas con su peor caso (manual) |
| 6. Procesamiento y optimización | Volumen, tiempo, escalabilidad | 133 pedidos en 0,27 s; 500 × 100 en ~9 s; 1.000 pedidos en 42 s ([rendimiento.md](rendimiento.md)) |
| 7. Adaptación y flexibilidad | Modularidad, generalización | Un módulo por responsabilidad; el mismo modelo sirve a la BBDD, a escenarios generados con Portugal y Andorra y a CSV importados; modo literal |
| 8. Evaluación y validación | Métricas, comparación, mejora continua | 6 métodos, comparación por ruta con un navegador, tests estadísticos, sensibilidad, estrés, 54 pruebas automáticas, reentrenamiento (§4.7) |
| 9. Incertidumbre | Lógica difusa, bayesiana o aproximación | Monte Carlo con 300 simulaciones por ruta (§4.6) |
| 10. Seguridad y privacidad | Protección de datos, RGPD | [seguridad-privacidad.md](seguridad-privacidad.md) |

## 8. Cumplimiento del enunciado

| El enunciado pide | Dónde |
| --- | --- |
| Pedidos con líneas, productos con fabricación y caducidad, destinos con GPS | RF-01 a RF-03 |
| Destinos de España, Portugal y Andorra, al menos uno por capital | Escenarios generados (66 capitales) e importados; la BBDD solo trae España |
| Escenarios de entrenamiento de ~500 pedidos × ~100 líneas, ≤ 500 unidades | Pantalla Escenarios → Generar (RF-04) |
| Escenarios reales | Pantalla Escenarios → Importar CSV (RF-05) |
| Coste por km y velocidad constantes | Modo literal (RF-10) |
| Capacidad homogénea, un conductor por camión | RF-07, RF-09 |
| Cada pedido en un solo vehículo, lo antes posible, antes de caducar | RF-06, RF-08 y fabricación sincronizada |
| Fecha de caducidad = pedido + fabricación + caducidad (fabricando desde el día siguiente) | RF-01b, Pedidos → ficha |
| Inversión de la flota propia mínima | RF-12, §5.2 |
| Documentación: RF/RNF, casos de uso, arquitectura, especificación, pruebas, rendimiento | Esta carpeta `docs/` |
| Código fuente comentado | `backend/app/*.py` y `src/*.tsx` (docstrings y comentarios del porqué) |
| Vídeo con casos de uso | [guion-video.md](guion-video.md) |
| Manual de usuario con ejemplos y capturas | [Manual/2-manual-de-uso.md](../Manual/2-manual-de-uso.md) |

## Referencias

- Clarke, G. y Wright, J. W. (1964). Scheduling of vehicles from a central depot to a number of delivery points. *Operations Research*, 12(4).
- Paessens, H. (1988). The savings algorithm for the vehicle routing problem. *European Journal of Operational Research*, 34(3).
- Gillett, B. E. y Miller, L. R. (1974). A heuristic algorithm for the vehicle-dispatch problem. *Operations Research*, 22(2).
- Mladenović, N. y Hansen, P. (1997). Variable neighborhood search. *Computers & Operations Research*, 24(11).
- Shaw, P. (1998). Using constraint programming and local search methods to solve vehicle routing problems (LNS). *CP-98*.
- Demšar, J. (2006). Statistical comparisons of classifiers over multiple data sets. *Journal of Machine Learning Research*, 7.
- Chapman, P. et al. (2000). *CRISP-DM 1.0: Step-by-step data mining guide*.
- Reglamento (CE) 561/2006, Reglamento (UE) 2020/1054 y Directiva 2002/15/CE (tiempos de conducción y trabajo).
- Reglamento (UE) 2016/679 (RGPD) y Ley Orgánica 3/2018 (LOPDGDD).
