# Requisitos funcionales y no funcionales

Prototipo **Rutia** para IA Delivery SL (Proyecto 1 · Plataforma de distribución de mercancías perecederas).

Cada requisito tiene un identificador, una prioridad, un criterio de aceptación medible y la prueba automática o manual que lo verifica. Las pruebas `test_rfNN_*` están en [backend/tests/test_requisitos.py](../backend/tests/test_requisitos.py); el resto, en [test_backend.py](../backend/tests/test_backend.py) y [test_i18n.py](../backend/tests/test_i18n.py). Resultados en [pruebas.md](pruebas.md).

Prioridad: **M** = imprescindible (lo pide el enunciado), **S** = importante, **C** = deseable.

## 1. Contexto y alcance

IA Delivery SL fabrica productos alimenticios perecederos en Mataró y externaliza el reparto. Quiere una herramienta que calcule las rutas óptimas desde su sede a sus centros logísticos de España, Portugal y Andorra y que determine **la inversión mínima en una flota propia**.

| Dentro del alcance | Fuera del alcance |
| --- | --- |
| Planificar el reparto de un lote de pedidos (real o de entrenamiento) | Gestión de pedidos en tiempo real o ERP |
| Calcular la flota mínima y su inversión | Compra de vehículos, financiación |
| Normas de conducción, capacidad y frescura | Ventanas horarias de cliente (la BBDD no las trae) |
| Comparar el modelo con otros métodos | Tráfico en tiempo real (se trata como incertidumbre) |
| Web para el jefe de tráfico, en es/en/ca | Aplicación móvil para conductores |

**Actores**: jefe de tráfico (usuario principal), dirección (decide la inversión), analista de datos (prepara escenarios y vuelve a entrenar), profesorado (evalúa la demo).

## 2. Requisitos funcionales

### Datos de entrada

| ID | Prioridad | Requisito | Criterio de aceptación | Verificación |
| --- | --- | --- | --- | --- |
| RF-01 | M | Leer los pedidos con identificador, fecha, cliente, destino y líneas (producto y cantidad). | Los 133 pedidos, 16.515 líneas y 819.617 unidades de la BBDD se cargan sin pérdida. | `test_every_order_is_planned_once`, `test_resumen` |
| RF-01b | M | Calcular la caducidad del pedido como el mínimo de *fecha del pedido + tiempo de fabricación + días de caducidad* de sus productos, empezando a fabricar al día siguiente. | La fórmula literal se calcula y se explica: en los 133 pedidos algún producto caduca antes de que acabe de fabricarse el más lento (entre 3 y 7 días antes), así que el plan fabrica cada línea para que termine justo antes de la salida. La ficha de cada pedido enseña su caducidad literal y el margen. | `test_rf01_la_formula_literal_de_caducidad_hace_inviables_todos_los_pedidos` |
| RF-02 | M | Leer el catálogo de productos con nombre, precio, tiempo medio de fabricación y caducidad. | 10.000 productos; los que tardan en fabricarse tanto o más de lo que duran quedan marcados. | `test_products_paging_and_lots` |
| RF-03 | M | Leer los destinos con nombre y coordenadas GPS (o distancia desde Mataró), al menos uno por capital de provincia. | 1.500 destinos en 47 provincias; coordenadas validadas contra los municipios oficiales; 16 corregidas. | `test_gold_layer_has_every_destination_inside_its_province` y los tests de `locate` |
| RF-04 | M | Admitir escenarios **de entrenamiento** generados: unos 500 pedidos de unas 100 líneas, como mucho 500 unidades por línea, con todas las capitales de provincia de España, las de distrito de Portugal y Andorra. | 500 pedidos, 49.903 líneas, máximo 500 u./línea, 66 capitales en 3 países, ninguna entrega bajo el umbral. | `test_rf02_escenario_generado_cubre_capitales_portugal_y_andorra`, `test_rf02_escala_del_enunciado_500_pedidos_de_100_lineas` |
| RF-05 | M | Admitir escenarios **reales** importados de un CSV, con el destino por identificador de la BBDD o por nombre, país y coordenadas. | La plantilla descargable (con Porto y Andorra la Vella) se planifica; cada fila inválida se rechaza con fila, campo y motivo. | `test_rf03_importar_un_escenario_real_desde_csv`, `test_rf03_la_importacion_rechaza_filas_invalidas_con_motivo` |

### Planificación

| ID | Prioridad | Requisito | Criterio de aceptación | Verificación |
| --- | --- | --- | --- | --- |
| RF-06 | M | Calcular rutas desde Mataró que sirvan cada pedido **con un único vehículo** y lo antes posible. | Cada pedido aparece en exactamente una ruta; los que no caben en un camión van en cargas completas. | `test_every_order_is_planned_once`, `test_large_orders_are_split_into_full_loads` |
| RF-07 | M | Respetar la capacidad homogénea del camión (productos de igual peso y volumen). | Ninguna ruta supera los 33 palets de 600 unidades. | `test_optimizer_respects_capacity_and_merges_routes`, `test_capacity_counts_whole_pallets` |
| RF-08 | M | Entregar antes de que caduque el producto más perecedero del pedido. | Toda entrega conserva al menos 2/3 de vida útil (regla del tercio); 0 entregas bajo el umbral en el plan real. | `test_freshness_rule_rejects_slow_routes`, `test_resumen` |
| RF-09 | M | Un solo conductor por camión y viaje, de ida y vuelta, cumpliendo las normas de conducción (Reglamento CE 561/2006, Reglamento 2020/1054, Directiva 2002/15/CE). | 11 de 11 reglas cumplidas en cada ruta y en el cuadrante. | `test_simulation_applies_breaks_and_daily_rest`, `test_daily_driving_stretches_to_10h_only_to_sleep_at_home`, `test_roster_gives_weekly_rest_at_home_and_respects_weekly_limits`, `test_plan_complies_with_driver_rules` |
| RF-10 | M | Modo **literal del enunciado**: coste por km constante y velocidad media constante. | Con `coste_km` y `velocidad_kmh` el coste es exactamente km × €/km y cada tramo dura km / velocidad. | `test_rf05_modo_enunciado_coste_por_km_y_velocidad_constante` |
| RF-11 | S | Modo realista por defecto: gasóleo según la carga a bordo y el equipo de frío, horas de conductor, dietas y repostajes. | El consumo baja al descargar y el frío gasta mientras queda carga. | `test_fuel_depends_on_load_aboard_and_reefer_time`, `test_heavy_drop_first_burns_less_fuel_on_the_same_loop`, `test_breaks_cover_work_time_and_fuel_never_runs_below_reserve` |
| RF-12 | M | Calcular la **flota mínima** propia para un plazo objetivo y su **inversión**. | Para 7 días: 16 camiones, 23 conductores y 2,72 M€; curva completa de 1 a 45 camiones. | `test_rf04_flota_minima_e_inversion`, `test_rf04_conductores_por_camion` |
| RF-13 | S | Simular escenarios *what-if* (flota, conductores, capacidad, frescura, costes) y compararlos con el plan actual. | Responde con el plan nuevo y las diferencias; 422 con explicación si no cabe en las normas. | `test_what_if_simulation` |

### Inteligencia: aprendizaje, incertidumbre y evaluación

| ID | Prioridad | Requisito | Criterio de aceptación | Verificación |
| --- | --- | --- | --- | --- |
| RF-14 | S | **Aprender de la experiencia**: ajustar los pesos λ y μ de los ahorros con escenarios ya resueltos y validarlo en escenarios reservados. | Informe con rejilla, mejora en entrenamiento y en prueba, test de Wilcoxon y decisión de adoptar o no; con λ = 1 y μ = 0 se reproduce el Clarke-Wright clásico. | `test_rf06_ahorro_generalizado_reduce_al_clasico`, `test_rf06_informe_de_aprendizaje` |
| RF-15 | S | **Manejar la incertidumbre**: medir el riesgo del plan ante tráfico, incidencias y descargas variables. | 300 simulaciones de Monte Carlo reproducibles con coste P5/P50/P95, probabilidad de entregas bajo el umbral y rutas más expuestas. | `test_rf07_riesgo_del_plan_con_monte_carlo`, `test_rf07_monte_carlo_es_reproducible` |
| RF-16 | S | **Evaluar** el modelo frente a otros métodos con estadística adecuada. | 30 instancias × 6 métodos; Friedman, Nemenyi, Wilcoxon-Holm, bootstrap, sensibilidad y estrés. | `test_evaluation_endpoint_compares_methods`, `test_holm_correction_is_step_down_and_monotone`, `test_rank_biserial_effect_size`, `test_comparison_detects_a_consistent_winner`, `test_reference_methods_serve_every_order_once_within_capacity`, `test_lns_never_returns_a_worse_plan` |

### Interfaz

| ID | Prioridad | Requisito | Criterio de aceptación | Verificación |
| --- | --- | --- | --- | --- |
| RF-17 | M | Ver el plan: salidas por camión, rutas en el mapa con su trazado, paradas, pausas y noches. | Pantallas Plan y Rutas con el trazado por carretera de las 45 rutas. | `test_route_detail_has_geometry_and_navigation`; aceptación A1–A3 |
| RF-18 | S | Navegación simulada de una ruta, con pausas y repostajes en su sitio. | El reloj «Al volante» llega a cada parada con el tiempo del plan. | Aceptación A3 |
| RF-19 | M | Consultar pedidos y productos con búsqueda, filtros y ficha de detalle. | Búsqueda por texto, filtros, orden y paginación. | `test_orders_search_and_detail`, `test_products_paging_and_lots` |
| RF-20 | M | Explicar las decisiones del modelo (transparencia). | Pasos del modelo, coste en cada fase, normas con el peor caso medido y supuestos visibles. | `test_quality_and_model`; aceptación A4 |
| RF-21 | S | Mostrar la calidad de los datos y las correcciones aplicadas. | Pantalla Calidad de datos con las 16 coordenadas corregidas. | `test_quality_and_model` |
| RF-22 | S | Interfaz en español, inglés y catalán, también en los textos que genera la API. | Mismas claves en los tres idiomas (TypeScript lo exige); la API traduce sin recalcular. | `test_i18n.py` (9 tests) |
| RF-23 | S | Comparar cada ruta en el mapa con lo que haría un navegador tipo Google Maps (mismas paradas, orden más rápido) y con no planificar (un camión por pedido), y abrirla en Google Maps. | Las tres opciones simuladas con las mismas normas; Rutia nunca cuesta más que sin planificar ni que el navegador cuando este cumple las normas; totales del plan completo. | `test_rf_mapa_comparar_con_un_navegador_y_sin_planificar`, `test_orden_navegador_minimiza_solo_el_tiempo`; aceptación A10 |

## 3. Requisitos no funcionales

| ID | Categoría | Requisito | Criterio de aceptación | Verificación |
| --- | --- | --- | --- | --- |
| RNF-01 | Rendimiento | El plan real (133 pedidos) se calcula en menos de un segundo. | Optimización < 1 s (medido: 0,27 s). | [rendimiento.md](rendimiento.md) |
| RNF-02 | Escalabilidad | Un escenario de 500 pedidos × 100 líneas se planifica de forma interactiva. | < 30 s en un portátil (medido: mediana 8,9 s en 3 semillas); admite hasta 1.000 pedidos (42 s). | `test_rf02_escala_del_enunciado_500_pedidos_de_100_lineas`, [rendimiento.md](rendimiento.md) |
| RNF-03 | Calidad de la solución | El modelo es el mejor de los métodos evaluados. | Rango medio más bajo y diferencia significativa (Holm, α = 0,05) frente a cada alternativa. | [pruebas.md](pruebas.md) §4 |
| RNF-04 | Reproducibilidad | Mismos datos y semilla, mismo resultado. | Semillas fijas en el generador, la evaluación, el aprendizaje y el Monte Carlo. | `test_rf07_monte_carlo_es_reproducible` |
| RNF-05 | Disponibilidad sin red | La demo funciona sin internet. | Caché de carreteras (OSRM), base cartográfica local y matriz estimada de respaldo (`RUTIA_OSRM=0`). | Todas las pruebas corren sin red |
| RNF-06 | Seguridad | Cabeceras seguras y entradas validadas. | `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, `Referrer-Policy`; límites de tamaño y rango (422). | `test_rnf_cabeceras_de_seguridad`, `test_rnf_limites_de_entrada` |
| RNF-07 | Privacidad | Datos personales mínimos y ningún secreto en el repositorio. | Sin datos personales de conductores; tokens solo en `.env.local` (ignorado por git). | [seguridad-privacidad.md](seguridad-privacidad.md) |
| RNF-08 | Usabilidad | Pensada para el jefe de tráfico, sin formación previa. | Cada pantalla explica qué muestra; los errores dicen la causa y permiten reintentar. | Aceptación A1–A10 |
| RNF-09 | Accesibilidad | WCAG 2.1 AA. | Teclado completo, foco visible, gráficos con texto alternativo y tabla de datos, contraste AA, «reducir movimiento». | Revisión manual |
| RNF-10 | Responsive | Usable de 375 px a la pantalla de un proyector. | Sin desplazamiento horizontal en móvil; tablas que pasan a fichas. | Comprobado a 375 × 812 y 1280 × 800 |
| RNF-11 | Mantenibilidad | Código modular, comentado y con los supuestos en un solo sitio. | Supuestos en `config.py`; un módulo por responsabilidad; TypeScript estricto. | `npm run build` |
| RNF-12 | Portabilidad | Windows, macOS y Linux. | Python 3.12 + uv, Node 20.19+. | Arranque descrito en el [README](../README.md) |
| RNF-13 | Explicabilidad | Toda cifra se puede rastrear hasta su supuesto o fórmula. | Supuestos y fórmulas visibles en la web y en [especificacion-tecnica.md](especificacion-tecnica.md). | Aceptación A4 |

## 4. Supuestos (la BBDD no los trae)

Todos están en [backend/app/config.py](../backend/app/config.py) y se pueden cambiar desde la web:

| Supuesto | Valor | Por qué |
| --- | --- | --- |
| Base | Mataró | Enunciado |
| Flota actual | 10 camiones frigoríficos de 33 palets | Semirremolque frigorífico estándar (13,6 m) |
| Unidades por palet | 600 | Producto embalado homogéneo (enunciado) |
| Conductores | 14 (1,4 por camión) | Los camiones salen mientras otros conductores descansan |
| Inversión por camión | 170.000 € | Tractora y semirremolque frigorífico nuevos |
| Frescura mínima | 2/3 de vida útil | Regla del tercio de la distribución alimentaria |
| Gasóleo | 1,45 €/L; 24 L/100 km en vacío, 34 L/100 km lleno; frío 2,5 L/h | Valores típicos del sector |
| Conductor | 24 €/h; 55 € de dieta por noche; 140 € fijos por salida | Orden de magnitud del convenio del transporte |
| Modo literal | 1,10 €/km y 70 km/h (si se activa) | Lectura al pie de la letra del enunciado |

## 5. Trazabilidad con los pasos de un proyecto de IA

| Paso («Cómo abordar un proyecto en IA») | Dónde se cumple |
| --- | --- |
| 1. Definición del problema | §1 de este documento; [memoria.md](memoria.md) §1 |
| 2. Modelo de conocimiento | Grafo de destinos y matriz de carreteras; reglas de conducción y frescura como restricciones; supuestos en `config.py` (RF-06 a RF-11) |
| 3. Inferencia o razonamiento | Búsqueda heurística con restricciones: ahorros de Clarke-Wright + VND (RF-06) |
| 4. Aprendizaje | λ y μ aprendidos de escenarios resueltos (RF-14) |
| 5. Interfaz amigable | Web de 8 pantallas en 3 idiomas que justifica cada decisión (RF-17 a RF-23) |
| 6. Procesamiento y optimización | 500 × 100 en unos 10 s (RNF-01, RNF-02) |
| 7. Adaptación y flexibilidad | Escenarios generados e importados, modo literal y simulador (RF-04, RF-05, RF-10, RF-13) |
| 8. Evaluación y validación | 6 métodos, tests estadísticos, sensibilidad y estrés (RF-16); cada ruta frente a un navegador (RF-23) |
| 9. Incertidumbre | Monte Carlo (RF-15) |
| 10. Seguridad y privacidad | RNF-06, RNF-07 y [seguridad-privacidad.md](seguridad-privacidad.md) |
