# Casos de uso y escenarios de usuario

Los casos de uso cubren todas las necesidades de [requisitos.md](requisitos.md); la última columna de la tabla resumen enlaza cada uno con sus requisitos. Cómo se hace cada uno en la web, paso a paso y con capturas: [manual de uso](../Manual/2-manual-de-uso.md).

## 1. Actores

| Actor | Quién es | Qué necesita |
| --- | --- | --- |
| **Jefe de tráfico** | Planifica el reparto cada día (usuario principal) | Saber qué sale, cuándo, con quién y si llega fresco; reaccionar a cambios |
| **Dirección** | Decide si comprar flota propia | Cuántos camiones y conductores hacen falta y cuánto cuesta |
| **Analista de datos** | Prepara escenarios y mantiene el modelo | Importar pedidos, probar escenarios grandes, volver a entrenar |
| **Profesorado** | Evalúa el prototipo | Ver que el modelo es bueno, explicable y que cumple el enunciado |
| **API de carreteras (OSRM)** | Sistema externo | Da distancias y trazados (con caché local) |

## 2. Diagrama de casos de uso

```mermaid
flowchart LR
    JT([Jefe de tráfico])
    DIR([Dirección])
    AN([Analista de datos])
    PR([Profesorado])
    OSRM[(OSRM)]

    subgraph Rutia
        UC1(UC-01 Consultar el plan del día)
        UC2(UC-02 Revisar una ruta en el mapa)
        UC3(UC-03 Simular la navegación)
        UC4(UC-04 Consultar pedidos y productos)
        UC5(UC-05 Entender cómo decide el modelo)
        UC6(UC-06 Probar un escenario what-if)
        UC7(UC-07 Aplicar los supuestos literales)
        UC8(UC-08 Calcular flota mínima e inversión)
        UC9(UC-09 Evaluar el riesgo del plan)
        UC10(UC-10 Generar escenario de entrenamiento)
        UC11(UC-11 Importar escenario real CSV)
        UC12(UC-12 Volver a entrenar el modelo)
        UC13(UC-13 Comparar el modelo con otros métodos)
        UC14(UC-14 Revisar la calidad de los datos)
        UC15(UC-15 Cambiar de idioma)
        UC16(UC-16 Comparar una ruta con un navegador)
    end

    JT --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC9 & UC15 & UC16
    DIR --- UC8 & UC6 & UC9
    AN --- UC10 & UC11 & UC12 & UC14 & UC7
    PR --- UC13 & UC5 & UC10 & UC7 & UC16
    UC2 -.usa.-> OSRM
    UC6 -.include.-> UC5
    UC16 -.extend.-> UC2
    UC10 -.include.-> UC8
    UC11 -.include.-> UC8
```

## 3. Resumen

| ID | Caso de uso | Actor principal | Pantalla | Requisitos |
| --- | --- | --- | --- | --- |
| UC-01 | Consultar el plan del día | Jefe de tráfico | Plan | RF-06, RF-08, RF-17 |
| UC-02 | Revisar una ruta en el mapa | Jefe de tráfico | Rutas | RF-09, RF-17 |
| UC-03 | Simular la navegación de una ruta | Jefe de tráfico | Rutas → Navegación | RF-18 |
| UC-04 | Consultar pedidos y productos | Jefe de tráfico | Pedidos, Productos | RF-01, RF-01b, RF-02, RF-19 |
| UC-05 | Entender cómo decide el modelo | Jefe de tráfico, profesorado | Planificador IA | RF-09, RF-20 |
| UC-06 | Probar un escenario *what-if* | Jefe de tráfico, dirección | Planificador IA | RF-13 |
| UC-07 | Aplicar los supuestos literales del enunciado | Analista, profesorado | Planificador IA, Escenarios | RF-10 |
| UC-08 | Calcular la flota mínima y la inversión | Dirección | Planificador IA, Escenarios | RF-12 |
| UC-09 | Evaluar el riesgo del plan | Jefe de tráfico, dirección | Planificador IA | RF-15 |
| UC-10 | Generar un escenario de entrenamiento | Analista, profesorado | Escenarios | RF-04 |
| UC-11 | Importar un escenario real desde CSV | Analista | Escenarios | RF-05 |
| UC-12 | Volver a entrenar el modelo | Analista | Línea de comandos + Evaluación | RF-14 |
| UC-13 | Comparar el modelo con otros métodos | Profesorado | Evaluación | RF-16 |
| UC-14 | Revisar la calidad de los datos | Analista | Calidad de datos | RF-03, RF-21 |
| UC-15 | Cambiar de idioma | Cualquiera | Barra superior | RF-22 |
| UC-16 | Comparar una ruta con un navegador | Jefe de tráfico, profesorado | Rutas → Comparar | RF-23 |

## 4. Casos de uso detallados

### UC-01 · Consultar el plan del día

- **Actor**: jefe de tráfico. **Precondición**: la API está arrancada.
- **Flujo principal**:
  1. Abre Rutia; la pantalla **Plan** muestra la hora de referencia (11/12/2026 12:00).
  2. Lee el registro de salidas: un canal por camión, una barra por ruta, marcas en cada entrega y la línea roja de «ahora».
  3. Pasa el puntero (o el foco) por una ruta para ver su destino, salida, regreso y estado.
  4. Revisa las entregas de hoy, las próximas salidas y los pedidos más cerca del umbral de frescura.
- **Alternativo 1a**: la API no responde → la pantalla lo dice y ofrece **Reintentar**.
- **Postcondición**: sabe qué camión sale, cuándo y qué entrega.

### UC-02 · Revisar una ruta en el mapa

- **Actor**: jefe de tráfico.
- **Flujo principal**:
  1. En **Rutas** elige una ruta (o la abre desde el Plan o un pedido).
  2. El mapa muestra el trazado por carretera, las entregas, pausas, repostajes y noches.
  3. Lee los kilómetros, el gasóleo (tracción y frío), los kilómetros de vuelta en vacío y la frescura de cada entrega.
- **Alternativo 2a**: sin token de Mapbox → mapa Leaflet con OpenStreetMap. **2b**: sin conexión → base vectorial local.

### UC-16 · Comparar una ruta con un navegador

- **Actor**: jefe de tráfico o profesorado.
- **Precondición**: una ruta abierta en **Rutas** (UC-02).
- **Flujo principal**:
  1. Abre **Comparar** y elige **Navegador tipo Google Maps**.
  2. El mapa dibuja encima, en naranja discontinuo, las mismas paradas en el orden más rápido, con su número de orden.
  3. Lee la tabla (camiones, km, horas, gasóleo, coste, frescura mínima) y la frase que explica la diferencia.
  4. Baja hasta **En todo el plan** para ver la diferencia sumando las 45 rutas.
- **Alternativo 1a**: elige **Sin planificar** → un camión por pedido en azul discontinuo. **3a**: el navegador elige el mismo orden → la web lo dice y remite al plan completo, donde sí hay diferencia. **3b**: el orden del navegador no cumple las normas → la web lo avisa. **4a**: pulsa **Abrir en Google Maps** → la ruta se abre en Google en una pestaña nueva.
- **Postcondición**: sabe cuánto cuesta en esa ruta ordenar solo por tiempo y por qué Rutia elige otro orden.

### UC-03 · Simular la navegación de una ruta

- **Flujo principal**: desde una ruta pulsa **Navegación**; el camión avanza con indicaciones giro a giro, se detiene en cada pausa, repostaje y noche del plan y el reloj «Al volante» llega a cada parada con el tiempo exacto.
- **Postcondición**: comprueba que la ruta cumple las normas de conducción en la práctica.

### UC-04 · Consultar pedidos y productos

- **Flujo principal**: en **Pedidos** busca por cliente, destino o identificador; filtra y ordena; abre la ficha y ve sus líneas, los lotes de fabricación, en qué ruta va, cuándo llega y con cuánta vida útil.
- **Variante**: en **Productos**, la ficha muestra los lotes de fabricación y los pedidos que lo llevan.

### UC-05 · Entender cómo decide el modelo

- **Flujo principal**: en **Planificador IA** lee los pasos del modelo, el coste en cada fase (un viaje por pedido → Clarke-Wright → VND), el cumplimiento de las 11 normas con el peor caso medido, el cuadrante de conductores y los supuestos.
- **Postcondición**: puede justificar el plan ante dirección o un conductor.

### UC-06 · Probar un escenario *what-if*

- **Actor**: jefe de tráfico o dirección.
- **Flujo principal**:
  1. En **Probar un escenario** cambia camiones, conductores, palets por camión, frescura mínima, precio del gasóleo, consumos, equipo de frío o coste del conductor.
  2. Pulsa **Calcular escenario**.
  3. Compara el resultado con el plan actual: coste, CO₂, horas, noches, ocupación, frescura y normas.
- **Alternativo 6a**: con esos valores alguna ruta no cabe en las normas → la API responde 422 y la web explica qué falla.
- **Alternativo 6b**: **Restablecer** vuelve a los valores del plan.

### UC-07 · Aplicar los supuestos literales del enunciado

- **Flujo principal**: activa **Supuestos literales del enunciado**, fija el coste por km (1,10 €/km) y la velocidad media (70 km/h) y calcula. El coste pasa a ser km × €/km y cada tramo dura km / velocidad.
- **Resultado de ejemplo**: el plan real cuesta 74.564 € con estos supuestos (frente a 67.511 € con el modelo realista).

### UC-08 · Calcular la flota mínima y la inversión

- **Actor**: dirección.
- **Flujo principal**:
  1. En **Flota mínima e inversión** elige el plazo objetivo (3, 5, 7, 10 o 14 días desde que el pedido está fabricado).
  2. Lee la flota mínima, los conductores, la inversión y el plazo resultante, y la curva plazo-camiones.
  3. Compara con el plan actual y con la flota que elimina toda espera.
- **Resultado real**: para 7 días hacen falta **16 camiones y 23 conductores (2,72 M€)**; con los 10 actuales el peor pedido espera 11,6 días; con 45 camiones el plazo baja a 1,6 días (7,65 M€).
- **Variante**: lo mismo para un escenario generado o importado (UC-10, UC-11); para 500 pedidos × 100 líneas hacen falta 70 camiones.

### UC-09 · Evaluar el riesgo del plan

- **Flujo principal**: en **Riesgo del plan** lee el coste esperado con incertidumbre, el intervalo del 90 %, la probabilidad de que alguna entrega quede bajo 2/3, las noches extra y las rutas más expuestas; abre cualquiera de ellas en el mapa.
- **Resultado real**: coste esperado 69.468 € (+2,9 %), intervalo 68.707–70.233 €, **0 %** de simulaciones con alguna entrega bajo el umbral, 7,1 noches extra de media.

### UC-10 · Generar un escenario de entrenamiento

- **Actor**: analista o profesorado.
- **Flujo principal**:
  1. En **Escenarios → Generar** fija pedidos (500), líneas por pedido (100), unidades máximas (500), destinos extra, semilla y si se reparte en Portugal y Andorra.
  2. Fija la flota, los conductores, el plazo objetivo y, si quiere, los supuestos literales.
  3. Pulsa **Planificar escenario**.
  4. Lee los datos generados, el plan, el mapa por país, el coste por fase, el reparto por país, las normas, la flota mínima y el tiempo de cálculo.
- **Alternativo 10a**: un pedido no cabe en un camión → aviso «va en N cargas completas».
- **Alternativo 10b**: la plantilla no alcanza en un año → aviso de añadir camiones o conductores.

### UC-11 · Importar un escenario real desde CSV

- **Flujo principal**:
  1. En **Escenarios → Importar** descarga la plantilla CSV.
  2. Rellena una fila por línea de pedido (destino por `id_destino` o por `nombre_destino`, `pais`, `latitud` y `longitud`).
  3. Elige o arrastra el archivo; la web dice cuántas líneas ha leído.
  4. Pulsa **Planificar escenario** y lee el mismo informe que en UC-10.
- **Alternativo 11a**: filas inválidas → tabla con fila, campo y motivo (cantidad fuera de 1–500, producto desconocido, coordenadas fuera de la península, pedido con dos destinos…). No se planifica nada hasta corregirlas.
- **Alternativo 11b**: archivo vacío o de más de 15 MB → aviso sin enviar nada.

### UC-12 · Volver a entrenar el modelo

- **Flujo principal**: ejecuta `uv run python scripts/aprender.py`; el script resuelve 30 escenarios con 32 parejas (λ, μ), comprueba la mejor en 12 escenarios reservados y en el plan real, y escribe `data/aprendizaje.json`. Al reiniciar la API el plan usa lo aprendido, y **Evaluación → Aprendizaje** muestra el informe.
- **Regla de adopción**: solo se adopta si mejora en entrenamiento y no empeora en la prueba; si no, el modelo sigue con el clásico.

### UC-13 · Comparar el modelo con otros métodos

- **Flujo principal**: en **Evaluación** lee el veredicto, el diseño del experimento, el rango de cada método con la diferencia crítica de Nemenyi, los tests por parejas con intervalos, el plan real, la sensibilidad, el estrés, el aprendizaje y los límites honestos.
- **Alternativo**: la primera vez se calcula (unos segundos) y la pantalla enseña el progreso.

### UC-14 · Revisar la calidad de los datos

- **Flujo principal**: en **Calidad de datos** ve en el mapa los 16 destinos recolocados, el acceso por carretera y la limpieza aplicada (líneas duplicadas, CIF y códigos postales inválidos).

### UC-15 · Cambiar de idioma

- **Flujo principal**: en la barra superior elige ES, EN o CA; toda la interfaz y los textos de la API cambian y la elección se recuerda.

## 5. Escenarios de usuario (historias)

1. **Lunes, 06:00 · Marta, jefa de tráfico.** Abre Rutia en el proyector de la nave. En **Plan** ve que hoy salen 10 camiones y que R-07 lleva el pedido con menos margen de frescura. Abre R-07 en el mapa, mira dónde para a dormir y dónde reposta, y lanza la navegación para enseñársela al conductor.
2. **Comité de dirección.** El director financiero pregunta cuánto cuesta dejar de externalizar. Marta abre **Flota mínima e inversión**, elige 7 días y responde: 16 camiones, 23 conductores y 2,72 M€. Cambia a 5 días para ver cuánto más haría falta, y en **Riesgo del plan** muestra que el plan aguanta los retrasos sin perder frescura.
3. **Campaña de Navidad · Jordi, analista.** Espera el triple de pedidos con clientes nuevos en Portugal. Exporta los pedidos previstos al formato de la plantilla, los importa en **Escenarios**, corrige dos filas con coordenadas fuera de la península que la web le marca y presenta la flota necesaria.
4. **Defensa del proyecto · profesorado.** El tribunal pide «el escenario del enunciado». En **Escenarios** se generan 500 pedidos de 100 líneas con todas las capitales de España, Portugal y Andorra; en unos 10 s aparecen 172 rutas, ninguna entrega bajo 2/3 y 70 camiones de flota mínima. Después se activan los supuestos literales para ver el resultado con coste por km y velocidad constantes.
5. **Mantenimiento trimestral · Jordi.** Con más escenarios resueltos, vuelve a entrenar; el informe dice si la mejora ya es significativa y el plan la aplica al reiniciar.
