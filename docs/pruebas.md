# Pruebas y resultados

Cómo se ha comprobado que Rutia hace lo que dicen los [requisitos](requisitos.md): pruebas unitarias, de integración y de requisitos automáticas, validación estadística del modelo y pruebas de aceptación manuales en la aplicación real. La salida completa de la última ejecución está en [pruebas-salida.txt](pruebas-salida.txt).

## Índice

1. [Estrategia](#1-estrategia)
2. [Pruebas unitarias](#2-pruebas-unitarias)
3. [Pruebas de integración (API)](#3-pruebas-de-integración-api)
4. [Validación del modelo](#4-validación-del-modelo)
5. [Pruebas de requisitos automáticas](#5-pruebas-de-requisitos-automáticas)
6. [Pruebas de aceptación](#6-pruebas-de-aceptación)
7. [Interfaz web](#7-interfaz-web)
8. [Defectos encontrados y corregidos](#8-defectos-encontrados-y-corregidos)
9. [Cómo repetir las pruebas](#9-cómo-repetir-las-pruebas)

---

## 1. Estrategia

```mermaid
flowchart BT
    U["Unitarias · 21<br/>geometría, simulación, normas, gasóleo, cuadrante, estadística"]
    I["Integración · 17<br/>API FastAPI con TestClient, idiomas"]
    R["Requisitos · 16<br/>un test por requisito del enunciado"]
    V["Validación del modelo<br/>30 escenarios · Friedman · Wilcoxon-Holm"]
    A["Aceptación · A1–A10<br/>en la web real, a mano"]
    U --> I --> R --> V --> A
```

| Nivel | Qué comprueba | Herramienta | Dónde |
| --- | --- | --- | --- |
| Unitarias | Cada pieza por separado con datos pequeños hechos a mano: una ruta, un punto, una muestra | pytest | `backend/tests/test_backend.py` |
| Integración | La API completa sobre los datos reales: respuestas, filtros, errores, idiomas | pytest + `fastapi.testclient` | `test_backend.py`, `test_i18n.py` |
| Requisitos | Un test con nombre `test_rfXX_…` por requisito del enunciado | pytest | `backend/tests/test_requisitos.py` |
| Validación del modelo | Que el modelo es mejor que las alternativas, con significación estadística | `app/evaluacion.py` | Pantalla **Evaluación** |
| Aceptación | Que el jefe de tráfico puede hacer su trabajo en la web | Navegador (Playwright) | Sección 6 |
| Interfaz | Tipos, compilación, consola, móvil | `tsc`, `vite build` | Sección 7 |

Principios:

- **Sin red.** Todas las pruebas corren con `RUTIA_OSRM=0` (solo la caché de carreteras): son deterministas y no dependen de servicios externos.
- **Reproducibles.** Los generadores aleatorios llevan semilla fija (2026); el mismo código da el mismo resultado.
- **Rápidas.** `RUTIA_EVAL=rapida` usa una evaluación de 4 escenarios en los tests; la completa (30) se ejecuta en la web.
- **Sin dobles de prueba para el modelo.** Los tests de integración usan el plan real de 133 pedidos, no simulaciones del planificador.

## 2. Pruebas unitarias

| Test | Requisito | Comprueba |
| --- | --- | --- |
| `test_locate_finds_real_municipality` | RF-03 | Un punto se asigna al municipio real que lo contiene |
| `test_point_in_wrong_province_is_moved_inside_its_province` | RF-03, RF-21 | Un destino fuera de su provincia se recoloca dentro |
| `test_point_at_sea_is_moved_to_land` | RF-03, RF-21 | Un punto en el mar se lleva a tierra |
| `test_valid_point_keeps_its_coordinates` | RF-03 | Un punto correcto no se toca |
| `test_gold_layer_has_every_destination_inside_its_province` | RF-03, RF-21 | La capa *gold* no tiene ningún destino fuera de su provincia |
| `test_simulation_applies_breaks_and_daily_rest` | RF-09 | Pausa de 45 min tras 4 h 30 min y descanso diario de 11 h |
| `test_freshness_rule_rejects_slow_routes` | RF-08 | Una ruta que deja un pedido bajo la frescura mínima no se acepta |
| `test_optimizer_respects_capacity_and_merges_routes` | RF-06, RF-07 | El optimizador une rutas sin pasar de 33 palets |
| `test_large_orders_are_split_into_full_loads` | RF-06 | Un pedido de más de un camión se parte en cargas completas |
| `test_capacity_counts_whole_pallets` | RF-07 | La capacidad se cuenta en palets enteros por pedido |
| `test_daily_driving_stretches_to_10h_only_to_sleep_at_home` | RF-09 | Las 10 h diarias se usan solo para dormir en casa, como mucho dos veces por semana |
| `test_breaks_cover_work_time_and_fuel_never_runs_below_reserve` | RF-09, RF-11 | Las pausas cuentan el trabajo (Directiva 2002/15/CE) y el depósito nunca baja del 15 % |
| `test_fuel_depends_on_load_aboard_and_reefer_time` | RF-11 | El consumo depende de la carga a bordo y de las horas de frío |
| `test_heavy_drop_first_burns_less_fuel_on_the_same_loop` | RF-11 | Descargar antes lo pesado gasta menos en el mismo recorrido |
| `test_roster_gives_weekly_rest_at_home_and_respects_weekly_limits` | RF-09 | El cuadrante da 45 h de descanso semanal en casa y respeta 56 h/semana y 90 h/dos semanas |
| `test_holm_correction_is_step_down_and_monotone` | RF-16 | La corrección de Holm es escalonada y monótona |
| `test_rank_biserial_effect_size` | RF-16 | El tamaño del efecto (biserial de rangos) da los valores esperados |
| `test_comparison_detects_a_consistent_winner` | RF-16 | La comparación detecta un ganador consistente |
| `test_reference_methods_serve_every_order_once_within_capacity` | RF-16 | Los métodos de referencia sirven cada pedido una vez sin pasar de capacidad |
| `test_lns_never_returns_a_worse_plan` | RF-16 | LNS nunca devuelve un plan peor que el de partida |
| `test_header_parsing` | RF-22 | `Accept-Language` se interpreta bien: `en-GB`, `ca-ES@valencia`, pesos `q`, vacío o idioma no soportado → español |

> Los tests de los módulos de requisitos (`flota`, `incertidumbre`, `aprendizaje`, `escenarios`) están en la sección 5.

## 3. Pruebas de integración (API)

| Test | Requisito | Comprueba |
| --- | --- | --- |
| `test_resumen` | RF-01, RF-21 | El resumen trae los 133 pedidos, 819.617 unidades, 16 coordenadas corregidas y un ahorro de más del 30 % |
| `test_every_order_is_planned_once` | RF-01, RF-06, RF-08 | Los pedidos 1 a 133 están todos en el plan, ningún camión pasa del 100 % y ninguna entrega baja de 2/3 de vida útil |
| `test_route_detail_has_geometry_and_navigation` | RF-17, RF-18 | La ruta trae trazado por carretera, paradas de base a base y un tramo por entrega más la vuelta; 404 si no existe |
| `test_orders_search_and_detail` | RF-19 | Lista ordenada y ficha del pedido con todas sus líneas y su ruta; 404 si no existe |
| `test_products_paging_and_lots` | RF-02, RF-19 | Filtro por categoría y paginación; los lotes de fabricación suman las unidades pedidas |
| `test_quality_and_model` | RF-20, RF-21 | 16 coordenadas corregidas; la convergencia empieza en «Un viaje por pedido»; la red trae todas las rutas |
| `test_plan_complies_with_driver_rules` | RF-08, RF-09 | Todas las normas se cumplen; cada ruta tiene un conductor; la vida útil al llegar está entre 0 y la caducidad |
| `test_what_if_simulation` | RF-13 | El simulador aplica los cambios, marca las rutas que no cumplen con su alerta y rechaza `flota: 0` (422) |
| `test_evaluation_endpoint_compares_methods` | RF-16 | 202 mientras calcula y 200 al acabar; 6 métodos, Friedman, 5 comparaciones por pares, plan real, sensibilidad y estrés; Rutia no es peor que ninguno en el plan real |
| `test_spanish_is_the_default_and_identical` | RF-22 | Sin idioma, español; con `es`, idéntico |
| `test_modelo_is_translated` | RF-22 | Los textos del modelo salen en inglés y catalán |
| `test_statuses_and_keys_stay_spanish` | RF-22 | Las claves y estados no se traducen (el frontend depende de ellos) |
| `test_route_stops_are_translated` | RF-22 | Las paradas de una ruta se traducen |
| `test_quality_translated_keeping_province_in_parentheses` | RF-22 | La calidad se traduce sin romper los nombres propios |
| `test_evaluation_is_translated_and_cache_untouched` | RF-22 | Traducir la evaluación no altera su caché |
| `test_progress_and_errors` | RF-22 | El progreso y los errores también se traducen |
| `test_language_does_not_break_plan_cache` | RF-22 | Cambiar de idioma no recalcula ni rompe el plan |

## 4. Validación del modelo

La prueba más importante: ¿es bueno el modelo o solo lo parece? Se ejecuta en `app/evaluacion.py` y se ve en la pantalla **Evaluación**.

### Diseño del experimento

- **30 escenarios** de 40 pedidos cada uno, sacados de los pedidos reales con semillas distintas.
- **6 métodos** con las mismas reglas, el mismo simulador y la misma función de coste: un viaje por pedido, barrido (*sweep*), vecino más cercano, Clarke-Wright clásico, LNS (búsqueda de gran vecindario) y Rutia.
- **Métrica**: sobrecoste de cada método frente al mejor en cada escenario.
- **Estadística**: Friedman con diferencia crítica de Nemenyi; Wilcoxon por pares con corrección de Holm; tamaño del efecto (biserial de rangos); intervalos de confianza del 95 % por *bootstrap*.

### Resultados

| Método | Rango medio | Sobrecoste medio | Mejor en | Tiempo medio |
| --- | ---: | ---: | ---: | ---: |
| **Rutia** | **1,17** | **0,1 %** | **26 de 30** | 32 ms |
| Clarke-Wright | 2,10 | 2,0 % | 2 | 3,1 ms |
| LNS | 3,30 | 7,3 % | 2 | 1.220 ms |
| Vecino más cercano | 3,43 | 8,0 % | — | — |
| Barrido | 5,00 | 21,1 % | — | — |
| Un viaje por pedido | 6,00 | 130,3 % | — | — |

Friedman χ² = 136,7 (5 g. l.), p = 9·10⁻²⁸. Diferencia crítica de Nemenyi = 1,38: Rutia está separada de todos salvo de Clarke-Wright por rango, y la prueba por pares sí la separa de él.

| Rutia frente a | Ahorro medio | IC 95 % | Gana / pierde | p (Holm) |
| --- | ---: | --- | ---: | ---: |
| Un viaje por pedido | 56,5 % | 56,2 – 56,8 % | 30 / 0 | 4,7·10⁻⁹ |
| Barrido | 17,2 % | 16,0 – 18,4 % | 30 / 0 | 4,7·10⁻⁹ |
| Vecino más cercano | 7,2 % | 6,1 – 8,3 % | 30 / 0 | 4,7·10⁻⁹ |
| LNS | 6,5 % | 5,0 – 8,0 % | 28 / 2 | 9,3·10⁻⁹ |
| Clarke-Wright | 1,8 % | 1,3 – 2,4 % | 27 / 3 | 3,5·10⁻⁷ |

**Veredicto (RNF-03): cumple.** Rutia tiene el rango medio más bajo y la diferencia es significativa frente a cada alternativa.

### Robustez

| Prueba | Resultado |
| --- | --- |
| Plan real (133 pedidos) | 166.527 € (un viaje por pedido) → 68.623 € (Clarke-Wright) → **67.511 €** (búsqueda local): −59,5 % |
| Sensibilidad ±20 % | Gasóleo: 60.891–73.893 €. Coste del conductor: 62.419–71.804 €. Capacidad: 57 rutas con 30 palets, 44 con 36. Frescura mínima: sin cambio |
| Estrés (2.000 iteraciones desde soluciones peores) | Desde un viaje por pedido llega a 69.666 €; desde vecino más cercano, a 67.860 €; Rutia queda por debajo de los dos |
| Incertidumbre (300 simulaciones de Monte Carlo) | Coste esperado 69.468 € (+2,9 %), IC 90 % 68.707–70.233 €, 0 % de simulaciones con alguna entrega bajo 2/3 |
| Aprendizaje (λ, μ) | En entrenamiento −0,75 %; en 12 escenarios reservados −0,26 % (gana 6, empata 3, pierde 3; Wilcoxon p = 0,15, no significativo); en el plan real 67.623 → 67.511 € |

El aprendizaje se adopta porque mejora en entrenamiento sin empeorar en la prueba; la memoria y la web dicen que todavía no es significativo.

## 5. Pruebas de requisitos automáticas

`backend/tests/test_requisitos.py` tiene un test por cada requisito que el enunciado pide de forma explícita. Su nombre dice qué requisito cubre.

| Test | Requisito | Comprueba | Resultado medido |
| --- | --- | --- | --- |
| `test_rf01_la_formula_literal_de_caducidad_hace_inviables_todos_los_pedidos` | RF-01b | Con la fórmula literal todos los pedidos caducan antes de estar fabricados; la API lo devuelve por pedido | 133 de 133; margen de −7 a −3 días |
| `test_rf02_escenario_generado_cubre_capitales_portugal_y_andorra` | RF-04 | 40 pedidos a 40 capitales de España, Portugal y Andorra; todos servidos; todas las normas; tiempos por fase | 3 países, 40 capitales |
| `test_rf02_escala_del_enunciado_500_pedidos_de_100_lineas` | RF-04, RNF-02 | 500 pedidos de unas 100 líneas a las 66 capitales, todos servidos, en menos de un minuto y con flota mínima | 49.903 líneas, 172 rutas, 9,0 s |
| `test_rf03_importar_un_escenario_real_desde_csv` | RF-05 | La plantilla CSV se importa y planifica; reconoce las capitales | 5 pedidos, 3 países, 2 capitales |
| `test_rf03_la_importacion_rechaza_filas_invalidas_con_motivo` | RF-05, RNF-06 | Cada fila inválida se rechaza con su motivo | 422: no entero, producto desconocido, fuera de rango, fuera de la península |
| `test_rf04_flota_minima_e_inversion` | RF-12 | La flota es la mínima de verdad para 7 días, más camiones nunca alargan el plazo, inversión = camiones × 170.000 €; objetivo 0 → 422 | 16 camiones, 2,72 M€ |
| `test_rf04_conductores_por_camion` | RF-12 | 1,4 conductores por camión redondeando hacia arriba, nunca menos que camiones | 10 → 14; 1 → 2 |
| `test_rf05_modo_enunciado_coste_por_km_y_velocidad_constante` | RF-10 | Con 1,2 €/km cada ruta cuesta exactamente km × 1,2; velocidad 200 km/h → 422 | Exacto en todas las rutas |
| `test_rf06_ahorro_generalizado_reduce_al_clasico` | RF-14 | La fórmula da el ahorro de Clarke-Wright (1964) con λ = 1, μ = 0 y el de Paessens (1988) con otros pesos | Exacto |
| `test_rf06_informe_de_aprendizaje` | RF-14 | El informe trae la rejilla, la pareja elegida, la prueba en escenarios reservados, y el motor usa esa pareja | 32 parejas; λ = 0,6, μ = 0,4 |
| `test_rf07_riesgo_del_plan_con_monte_carlo` | RF-15 | P5 ≤ P50 ≤ P95, las 300 simulaciones en el histograma, los imprevistos encarecen de media | +2,9 % de coste esperado |
| `test_rf07_monte_carlo_es_reproducible` | RF-15, RNF-04 | Misma semilla, mismo resultado | Idéntico |
| `test_rnf_cabeceras_de_seguridad` | RNF-06 | Cabeceras `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Cache-Control: no-store` | Presentes |
| `test_rnf_limites_de_entrada` | RNF-06 | Un escenario de 5.000 pedidos o una importación vacía se rechazan | 422 |
| `test_rf_mapa_comparar_con_un_navegador_y_sin_planificar` | RF-23 | Las tres opciones visitan las mismas paradas; sin planificar usa un camión por parada; Rutia cuesta menos que sin planificar y no más que el navegador si este cumple las normas; totales del plan; ruta inexistente → 404 | Plan: 67.511 € · 67.865 € · 166.527 € |
| `test_orden_navegador_minimiza_solo_el_tiempo` | RF-23 | Con una matriz aleatoria, el orden del navegador es el de menor tiempo entre todas las permutaciones | Exacto |

### Resultado de la última ejecución

```
RUTIA_OSRM=0 uv run pytest -v
54 passed, 1 warning in 17.03s
```

| Fichero | Tests | Resultado |
| --- | ---: | --- |
| `test_backend.py` | 29 | 29 correctos |
| `test_i18n.py` | 9 | 9 correctos |
| `test_requisitos.py` | 16 | 16 correctos |
| **Total** | **54** | **54 correctos, 0 fallos** |

El aviso es de una librería (deprecación interna), no del código de Rutia. Los tests más lentos: 500 × 100 (8,4 s) y calidad + modelo (1,8 s). Salida completa en [pruebas-salida.txt](pruebas-salida.txt).

## 6. Pruebas de aceptación

Hechas a mano en la aplicación real (API + web con los datos de la BBDD), con un navegador automatizado a 1440 × 900 y a 390 × 844. Cada una sigue un caso de uso de [casos-de-uso.md](casos-de-uso.md). Las capturas del [manual](../Manual/2-manual-de-uso.md) son de estas pruebas.

| Id | Caso de uso | Pasos | Resultado esperado | Resultado | Estado |
| --- | --- | --- | --- | --- | --- |
| A1 | UC-01 Ver qué sale hoy | Abrir la web | Plan con 45 rutas, 133 pedidos, línea «ahora» en el 11/12 12:00, CAM-07 con R-07 a Sevilla | Como se esperaba; la ficha emergente se abre con el puntero y con Tab | ✅ |
| A2 | UC-02 Revisar una ruta | Rutas → R-07 | Mapa con paradas, pausas, noche y repostaje; ficha con gasóleo y vacío | Como se esperaba | ✅ |
| A3 | UC-03 Simular la navegación | R-07 → Navegar → P-0002 → 600× | El camión se para en cada pausa y el reloj «Al volante» llega con el tiempo del plan | Llega a Carmona el 12/12 a las 09:28, como el plan | ✅ |
| A4 | UC-05 Entender el modelo | Planificador IA | Coste por fase 166.527 → 68.623 → 67.511 €; 11 de 11 normas con su peor caso; supuestos visibles | Como se esperaba | ✅ |
| A5 | UC-06/07 *What-if* y modo literal | Gasóleo 1,74 €/L; luego modo literal 1,10 €/km y 70 km/h; luego frescura 95 % | 73.893 €; 74.564 € con 11/11 normas; aviso de rutas que no cumplen | 73.893 €; 74.564 €; 95 %: 111 rutas, 10 de 11 normas y aviso | ✅ |
| A6 | UC-08/09 Flota y riesgo | Flota → 3, 5, 7, 10 y 14 días; Riesgo | 7 días: 16 camiones, 23 conductores, 2,72 M€; riesgo +2,9 % | 3 d: 35 · 5 d: 25 · 7 d: 16 · 10 d: 12 · 14 d: 9 camiones; riesgo 69.468 € | ✅ |
| A7 | UC-10 Escenario del enunciado | Escenarios → Generar (500 · 100 · 500 · Portugal y Andorra) | Escenario planificado en menos de 30 s con las 66 capitales | 8,5 s; 49.903 líneas; 159 destinos (66 capitales); 172 rutas; −62,2 %; flota mínima 70 | ✅ |
| A8 | UC-11 Importar pedidos reales | CSV con 3 filas malas; luego la plantilla | Tabla de errores con fila, campo y motivo; después, plan del CSV | 3 errores (cantidad, coordenadas, producto); plantilla: 5 pedidos, 1 ruta, 2 capitales | ✅ |
| A10 | UC-16 Comparar con un navegador | Rutas → R-41 → Comparar → Navegador; luego Sin planificar; ES/EN/CA; 375 px; sin token de Mapbox | Trazado y orden del navegador sobre el mapa; tabla y frase; enlaces a Google Maps; plan completo | Navegador: orden inverso, 880 km, +53 €, frescura 86 % (Rutia 94 %); sin planificar: 3 camiones, 2.269 €; plan: 30 de 45 rutas distintas, +354 €; igual en Leaflet y en el móvil | ✅ |
| A9 | UC-13/15 Evaluación, idiomas y móvil | Evaluación; ES/EN/CA; ancho 390 px | Evaluación y rejilla de aprendizaje; textos traducidos; sin desplazamiento horizontal | Como se esperaba; la ficha del pedido sale en los 3 idiomas; 0 px de desbordamiento | ✅ |

En todas, la consola del navegador queda sin errores (solo el aviso informativo de React DevTools y el 422 esperado de la importación con errores).

## 7. Interfaz web

| Comprobación | Cómo | Resultado |
| --- | --- | --- |
| Tipos | `tsc --noEmit` (TypeScript estricto) | 0 errores |
| Compilación | `npm run build` | Correcta; 460 kB (140 kB gzip) el paquete principal, Mapbox (1,9 MB) solo se carga con token |
| Consola | Recorrido de todas las pantallas | Sin errores ni avisos propios |
| Móvil | 390 × 844 | Sin desplazamiento horizontal; pestañas desplazables; tablas como fichas |
| Teclado | Tab por toda la aplicación | Enlace «Saltar al contenido», foco visible, desplegables con flechas |
| Movimiento reducido | `prefers-reduced-motion` | Animaciones desactivadas |
| Gráficos | Texto alternativo y «Ver los datos en una tabla» | En todos los gráficos |

## 8. Defectos encontrados y corregidos

Durante las pruebas de esta entrega aparecieron estos defectos; todos están corregidos y cubiertos.

| Defecto | Cómo se vio | Corrección | Prueba |
| --- | --- | --- | --- |
| `/api/red` tardaba 1,8 s en cada llamada | Medición de latencias ([rendimiento.md](rendimiento.md)) | Se guarda por plan: 1.708 ms la primera vez, 0 ms después | Medición repetida |
| Euros sin separador de miles («7053 €» junto a «2.142 km») | Revisión visual del simulador | `useGrouping: true` en `format.ts` | A5 |
| Un CSV importado con Porto y Andorra la Vella decía «0 capitales» | Aceptación A8 | Las capitales se reconocen por su nombre, sin tildes ni mayúsculas | `test_rf03_importar_un_escenario_real_desde_csv` |
| La documentación daba −8 días de margen con la fórmula literal | Cálculo por línea en lugar de por extremos | Margen exacto por producto (−7 a −3 días), visible en la ficha del pedido | `test_rf01_…` |
| El panel Comparar tenía 20 px de hueco arriba | Prueba A10 en el móvil | La clase `.compare` ya existía en el Plan; se renombra a `.route-compare` | A10 |
| En el móvil, al cerrar Comparar desaparecía la alternativa (el panel tapaba el mapa) | Prueba A10 a 375 px | La alternativa elegida sigue dibujada al cerrar y el título la nombra | A10 |
| Capturas de secciones largas salían cortadas | Revisión de las capturas | No era un fallo de la web (sección más alta que la ventana); capturas rehechas | — |

## 9. Cómo repetir las pruebas

Backend (desde `backend/`):

```powershell
$env:RUTIA_OSRM = "0"; uv run pytest -v
```

Solo los requisitos:

```powershell
$env:RUTIA_OSRM = "0"; uv run pytest -v tests/test_requisitos.py
```

Frontend (desde la raíz):

```powershell
npm.cmd run build
```

Rendimiento ([rendimiento.md](rendimiento.md)):

```powershell
cd backend; uv run python scripts/rendimiento.py
```

La evaluación completa se calcula al abrir **Evaluación** en la web (alrededor de un minuto la primera vez) o con `GET /api/evaluacion`.
