# Guion del vídeo de casos de uso

Vídeo de demostración de Rutia para la entrega: **8 minutos** como máximo, en español, grabando la pantalla con la voz encima. Cada escena enseña un caso de uso de [casos-de-uso.md](casos-de-uso.md) con las cifras reales del plan, así que lo que se dice se puede comprobar en la web.

## Preparación

| Qué | Cómo |
| --- | --- |
| Arranque | API y web arrancadas como en el [manual](../Manual/1-instalacion-y-despliegue.md#5-modo-desarrollo). Abrir antes **Evaluación** una vez para que ya esté calculada |
| Navegador | Ventana a 1920 × 1080, zoom 100 %, sin marcadores ni extensiones a la vista, modo invitado |
| Idioma | Español (se cambia en la escena 9) |
| Mapa | Con token de Mapbox si se quiere el 3D; **que el archivo `.env.local` no salga nunca en pantalla** |
| Archivos | La plantilla CSV descargada y un CSV con 3 filas mal (cantidad 900, un producto que no existe, coordenadas en el mar) en el escritorio |
| Sistema | Notificaciones desactivadas; cerrar correo y chats |
| Grabación | OBS o la grabadora del sistema a 30 fps; micrófono probado; cursor resaltado |

Consejo: grabar cada escena por separado y montarlas; si algo tarda (el escenario de 500 pedidos tarda unos 9 s), recortar la espera.

## Escaleta

| # | Escena | Caso de uso | Requisitos | Duración |
| ---: | --- | --- | --- | ---: |
| 1 | El problema | — | — | 0:30 |
| 2 | Qué sale hoy | UC-01 | RF-17 | 0:40 |
| 3 | Una ruta y su navegación | UC-02, UC-03 | RF-09, RF-17, RF-18 | 1:00 |
| 4 | Un pedido | UC-04 | RF-01b, RF-08, RF-19 | 0:30 |
| 5 | Cómo decide el modelo | UC-05 | RF-06, RF-09, RF-20 | 0:50 |
| 6 | ¿Y si…? | UC-06, UC-07 | RF-10, RF-13 | 0:50 |
| 7 | Flota mínima y riesgo | UC-08, UC-09 | RF-12, RF-15 | 0:50 |
| 8 | El escenario del enunciado | UC-10, UC-11 | RF-04, RF-05 | 1:10 |
| 9 | ¿Es bueno el modelo? | UC-16, UC-13, UC-12 | RF-23, RF-16, RF-14 | 1:00 |
| 10 | Calidad, idiomas y cierre | UC-14, UC-15 | RF-21, RF-22 | 0:40 |
| | **Total** | | | **≈ 8:00** |

---

## 1. El problema · 0:30

**Pantalla**: la pantalla Plan, quieta.

> IA Delivery reparte productos refrigerados desde Mataró a toda la península. Hoy tiene 133 pedidos, 10 camiones y 14 conductores. Si mandara un camión por pedido, le costaría 166.527 euros. Rutia es el planificador que hemos construido: decide qué camión lleva cada pedido, en qué orden y cuándo, cumpliendo las normas de conducción y sin que ningún producto llegue con menos de dos tercios de su vida útil.

## 2. Qué sale hoy · 0:40

**Acciones**: pasar el puntero por el trazo de la R-07 en el registro de salidas; bajar a «Entregas de hoy» y «Lo que ahorra el modelo».

> Esta es la vista del jefe de tráfico. Cada fila es un camión y cada trazo una ruta; la línea roja es ahora. CAM-07 sale hoy a las seis con la R-07 a Sevilla. En total: 45 rutas, 68.019 kilómetros y 67.511 euros, un 59,5 % menos que un viaje por pedido.

## 3. Una ruta y su navegación · 1:00

**Acciones**: clic en la R-07 → mapa. Elegir en la lista una pausa, el fin de jornada y un repostaje. Pulsar **Navegar** → P-0002 → **Iniciar simulación** a 600×.

> La ruta en el mapa, por carretera. A la derecha, cada parada: las pausas de 45 minutos tras cuatro horas y media, el fin de jornada y el repostaje, porque el depósito nunca baja del 15 %. Abajo, el gasóleo, cuánto es del equipo de frío y los kilómetros de vuelta en vacío.
>
> Con Navegar simulamos el viaje con indicaciones giro a giro. El camión se para donde dice el plan y el reloj «Al volante» llega a Carmona el sábado a las 9:28, la hora del plan.

## 4. Un pedido · 0:30

**Acciones**: Pedidos → buscar «P-0002» → abrir la ficha.

> La ficha del pedido: se fabrica del 26 de noviembre al 11 de diciembre, sale ese día y llega con el 84 % de vida útil. Y aquí está la caducidad tal como la define el enunciado: el 8 de diciembre, tres días antes de terminar de fabricarse. Pasa en los 133 pedidos; por eso Rutia sincroniza la fabricación con la salida.

## 5. Cómo decide el modelo · 0:50

**Acciones**: Planificador IA. Señalar los tres dibujos de «Cómo decide el modelo» y bajar a «Normas» → **Ver la ley y el límite de cada una**.

> El modelo es heurístico y se explica solo. Parte de un viaje por pedido, 166.527 euros. Clarke-Wright une los viajes que más ahorran: 68.623. Una búsqueda local reordena paradas y mueve pedidos entre rutas: 67.511. Cada ruta se simula con 11 normas: conducción, descansos, trabajo, gasóleo, vida útil y carga; aquí está el peor caso medido de cada una frente a su límite. Las 11 se cumplen.

## 6. ¿Y si…? · 0:50

**Acciones**: Probar un escenario → gasóleo 1,74 → Calcular. Restablecer → **Más opciones** → activar **Supuestos literales del enunciado** (1,10 €/km, 70 km/h) → Calcular.

> ¿Qué pasa si el gasóleo sube un 20 %? Mismas 45 rutas, 73.893 euros. Y si aplicamos el enunciado al pie de la letra, coste por kilómetro y velocidad constantes: 74.564 euros, todas las normas cumplidas y ninguna entrega bajo el umbral.

## 7. Flota mínima y riesgo · 0:50

**Acciones**: Flota mínima → 7 días; luego 5 días. Bajar a Riesgo del plan → **Ver cifras y rutas más expuestas**.

> Para entregar cualquier pedido en 7 días desde que está fabricado hacen falta 16 camiones y 23 conductores: 2,72 millones de inversión. Bajar a 5 días cuesta 1,5 millones más.
>
> El plan usa tiempos medios. Aquí lo repetimos 300 veces con atascos, incidencias y descargas lentas: el coste esperado sube un 2,9 % y en ninguna simulación llega algo por debajo de dos tercios de vida útil. Estas son las rutas más expuestas.

## 8. El escenario del enunciado · 1:10

**Acciones**: Escenarios → Generar con los valores por defecto → **Planificar escenario** (recortar la espera). Recorrer el informe y el mapa. Luego Importar → arrastrar el CSV con errores → Planificar → enseñar la tabla. Arrastrar la plantilla → Planificar.

> El enunciado pide entrenar con unos 500 pedidos de 100 líneas a las capitales de España, Portugal y Andorra. Rutia los genera: 49.903 líneas a 159 destinos, las 66 capitales incluidas. En nueve segundos: 172 rutas, un 62 % más barato que un viaje por pedido y ninguna entrega bajo el umbral. Para ese volumen harían falta 70 camiones.
>
> Y para pedidos reales, se importa un CSV. Si alguna fila está mal, Rutia no planifica nada y dice qué fila, qué campo y por qué. Con la plantilla correcta, planifica al momento, Portugal y Andorra incluidos.

## 9. ¿Es bueno el modelo? · 1:00

**Acciones**: Rutas → R-41 → **Comparar** → Navegador tipo Google Maps. Luego Evaluación → Veredicto. Bajar a «Machine learning: qué ha aprendido» y abrir **Pruebas estadísticas** → Ranking de Friedman, Cuánto ahorra Rutia.

> ¿Y si las ordenara Google Maps? Un navegador pone las mismas paradas en el orden más rápido: en la R-41, al revés. Mismos kilómetros, pero 53 euros más y la entrega menos fresca baja del 94 al 86 %, porque no ve la carga ni el frío. En todo el plan cambiaría 30 de las 45 rutas y costaría 354 euros más.
>
> ¿Es bueno o solo lo parece? Lo comparamos con cinco métodos en 30 escenarios con las mismas reglas. Rutia es el mejor en 26, con un rango medio de 1,17, y la diferencia es significativa frente a todos: un 1,8 % mejor que Clarke-Wright y un 6,5 % mejor que LNS.
>
> Además aprende: ajusta los pesos de su fórmula de ahorros con escenarios ya resueltos. Mejora un 0,75 % en entrenamiento; en escenarios reservados todavía no es significativo, y la web lo dice.

## 10. Calidad, idiomas y cierre · 0:40

**Acciones**: Calidad de datos (mapa de destinos recolocados). Cambiar a EN y a CA. Volver al Plan.

> La base de datos tenía 16 destinos fuera de su provincia; Rutia los recoloca y lo enseña. Todo funciona en español, inglés y catalán, también en el móvil y sin conexión.
>
> Rutia: 45 rutas en lugar de 133, un 59,5 % menos de coste, 82 toneladas menos de CO₂ y todas las normas cumplidas. Gracias.

---

## Comprobación antes de entregar

- [ ] Dura 8 minutos o menos.
- [ ] Se ven las 10 escenas y cada cifra dicha coincide con la pantalla.
- [ ] No aparece el token de Mapbox, ni `.env.local`, ni datos personales del equipo.
- [ ] Audio sin cortes ni ruido; volumen igualado entre escenas.
- [ ] Exportado en MP4 (H.264, 1080p) y con subtítulos si la plataforma los admite.
