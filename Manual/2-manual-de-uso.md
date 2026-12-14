# Manual de uso de Rutia

Para el **jefe de tráfico** y para quien prepare escenarios. Cada apartado dice para qué sirve la pantalla, cómo se usa y un ejemplo con cifras reales.

> ¿Primera vez o con prisa? Empieza por la [guía rápida](3-guia-rapida.md), de una página.

## Índice

1. [Rutia en un minuto](#1-rutia-en-un-minuto)
2. [La barra superior](#2-la-barra-superior)
3. [Plan: qué sale hoy](#3-plan-qué-sale-hoy)
4. [Rutas y navegación](#4-rutas-y-navegación)
5. [Pedidos y productos](#5-pedidos-y-productos)
6. [Planificador IA](#6-planificador-ia)
7. [Escenarios: generar e importar](#7-escenarios-generar-e-importar)
8. [Evaluación del modelo](#8-evaluación-del-modelo)
9. [Calidad de datos](#9-calidad-de-datos)
10. [En el móvil y con teclado](#10-en-el-móvil-y-con-teclado)
11. [Ejemplos prácticos](#11-ejemplos-prácticos)
12. [Problemas frecuentes](#12-problemas-frecuentes)

---

## 1. Rutia en un minuto

Rutia decide **qué pedidos viajan juntos, en qué camión y en qué orden**, para gastar menos y que la comida llegue fresca.

```mermaid
flowchart LR
    A["<b>133 pedidos</b><br/>de la base de datos"] --> B["<b>Rutia</b><br/>junta, ordena y<br/>cumple las normas"] --> C["<b>45 rutas</b><br/>en 10 camiones"] --> D["<b>−59,5 % de coste</b><br/>166.527 € → 67.511 €"]
    classDef clave fill:#4a2a86,stroke:#4a2a86,color:#ffffff
    class B clave
```

### Abrir Rutia

| Dónde | Cómo | Qué puedes hacer |
| --- | --- | --- |
| **En tu ordenador** | Arráncala ([instrucciones](1-instalacion-y-despliegue.md#4-arrancar-y-comprobar)) y abre <http://127.0.0.1:8000/> | Todo |
| **Demo en línea** | <https://marcmunta.github.io/Proyecto-1/> | Todo, menos calcular con valores nuevos: trae escenarios ya calculados |

### ¿Qué pantalla abro?

| Para… | Quiero saber… | Pantalla |
| --- | --- | --- |
| **Trabajar hoy** | ¿Qué camión sale y con qué? | **Plan** |
| | ¿Por dónde va y dónde para? | **Rutas** |
| | ¿Cuándo llega un pedido? | **Pedidos** |
| | ¿Cuánto dura un producto? | **Productos** |
| **Decidir** | ¿Cómo lo ha decidido? ¿Y si sube el gasóleo? | **Planificador IA** |
| | ¿Y con otros pedidos? | **Escenarios** |
| **Comprobar** | ¿Me puedo fiar del modelo? | **Evaluación** |
| | ¿Estaban bien los datos? | **Calidad de datos** |

### Un día con Rutia

```mermaid
flowchart LR
    A["<b>1. Plan</b><br/>mira qué sale hoy<br/>y qué llega más justo"] --> B["<b>2. Rutas</b><br/>abre cada salida<br/>y sus paradas"]
    B --> D{"¿Ha cambiado<br/>algo?"}
    D -->|No| E(["Da la salida"])
    D -->|Sí| F["<b>3. Planificador IA</b><br/>prueba el cambio<br/>y compara"] --> E
    classDef fin fill:#2a673b,stroke:#2a673b,color:#ffffff
    class E fin
```

Rutia **propone**; la decisión es tuya. Probar un escenario no cambia el plan.

### Plan para aprender Rutia en 30 minutos

Haz estos cinco ejercicios en orden. Si tu respuesta coincide, ya sabes usarla.

| Min | Ejercicio | Respuesta |
| --- | --- | --- |
| 5 | **Plan**: ¿qué camión va hoy a Sevilla? | CAM-07, con la ruta R-07 |
| 5 | **Rutas** → R-07: ¿a qué hora llega a Carmona? | Sábado 12 a las 09:28 |
| 5 | **Pedidos** → P-0002: ¿con cuánta vida útil llega? | 84 % |
| 10 | **Planificador IA** → **Flota mínima**: ¿cuántos camiones hacen falta para entregar en 5 días? | 25 |
| 5 | **Evaluación**: ¿en cuántos escenarios gana Rutia? | 26 de 30 |

## 2. La barra superior

![Barra superior y pantalla Plan](img/01-plan.png)

| Elemento | Para qué |
| --- | --- |
| **Rutia · IA Delivery SL · Mataró** | Marca y base de salida |
| **Pestañas** | Plan, Planificador IA, Escenarios, Evaluación, Rutas, Pedidos, Productos, Calidad de datos |
| **ES / EN / CA** | Idioma de toda la aplicación, también de los textos que calcula el modelo. Se recuerda para la próxima vez |
| **Hora del plan** | Momento de referencia del plan (11/12/2026 12:00). Todo lo «en ruta», «programado» o «completado» se mide respecto a esta hora |

## 3. Plan: qué sale hoy

La pantalla de inicio. Responde a *qué camión sale, cuándo y con qué*.

1. **Cabecera**: fechas del plan, número de rutas, pedidos, provincias, kilómetros y frescura mínima.
2. **Registro de salidas**: una fila por camión (con cuántas rutas y conductores lleva), un trazo por ruta. El color dice el estado (violeta lleno: en ruta; contorno: programada; verde: completada), los puntos son las entregas y la línea roja es **ahora**.
3. **Pasa el puntero o el foco** (tecla Tab) por un trazo para leer destino, salida, regreso y estado; haz clic para abrir la ruta en el mapa.
4. Más abajo: **entregas de hoy**, **próximas salidas**, **pedidos más cerca del umbral de frescura** y **lo que ahorra el modelo** frente a mandar un camión por pedido.

### Estados de una ruta

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Programada
    Programada --> EnRuta: llega la hora de salida
    EnRuta --> Completada: vuelve a Mataró
    Completada --> [*]
    EnRuta: En ruta
```

El estado se mira respecto a la **hora del plan** (11/12/2026 12:00), no respecto a la hora de tu reloj.

**Ejemplo.** CAM-07 sale hoy a las 06:00 con la R-07 a Sevilla; vuelve el sábado y el miércoles 16 sale con la R-13 a Madrid y Granada.

## 4. Rutas y navegación

### Ver una ruta

![Ruta R-07 en el mapa con sus paradas](img/02-ruta.jpg)

1. Abre **Rutas** (o haz clic en una ruta del Plan, de un pedido o de la tabla de riesgo).
2. Elige la ruta en el desplegable de arriba a la izquierda. Puedes escribir para buscar.
3. La ficha resume camión, conductor, salida, entregas, palets y ocupación; pausas, noches, repostajes, gasóleo (y cuánto es del equipo de frío) y los **kilómetros de vuelta en vacío**.
4. A la derecha, la lista de **paradas** en orden: base, pausas de 45 min, fin de jornada, repostajes, entregas y regreso. Al elegir una, el mapa vuela hasta ella y la ficha de abajo muestra el gasóleo en el depósito y la conducción que le queda ese día.
5. Abajo: distancia, duración, horas al volante, coste y frescura mínima de la ruta.
6. Controles del mapa: acercar, alejar, pantalla completa y vista 3D.

### Cómo es un viaje

```mermaid
flowchart LR
    A["<b>Base</b><br/>Mataró · 06:00"] --> B["Conduce<br/>hasta 4 h 30"] --> C["<b>Pausa</b><br/>45 min"] --> D["<b>Entrega</b><br/>descarga"] --> E["<b>Noche</b><br/>11 h de descanso"] --> F["<b>Entrega</b>"] --> G["<b>Vuelta</b><br/>a Mataró"]
    classDef base fill:#4a2a86,stroke:#4a2a86,color:#ffffff
    class A,G base
```

Es un ejemplo: Rutia pone las pausas, noches y repostajes que pide la ley según los kilómetros de cada ruta.

### Simular la navegación

![Navegación giro a giro hacia Carmona](img/03-navegacion.jpg)

1. En la ruta, pulsa **Navegar**. Se abre la navegación hacia la primera entrega (cámbiala en el desplegable).
2. Pulsa **Iniciar simulación** y elige la velocidad (1×, 60× o 600×).
3. El camión avanza con **indicaciones giro a giro**, se detiene en cada pausa, noche y repostaje del plan y el reloj **Al volante** llega a la entrega con el tiempo exacto del plan.
4. La flecha ← vuelve a la ruta.

### Comparar con un navegador o sin planificar

![La R-41 frente a un navegador tipo Google Maps: el navegador invierte el orden de las paradas](img/20-comparar.jpg)

1. En la ruta, abre **Comparar** (debajo de las paradas). Solo queda abierto uno de los dos paneles.
2. Elige con qué comparar:
   - **Rutia**: el orden del plan.
   - **Navegador tipo Google Maps**: las mismas paradas en el orden más rápido, como hace un navegador al «optimizar paradas». Se dibuja en naranja discontinuo y su orden aparece en círculos naranjas junto a los números morados de Rutia.
   - **Sin planificar**: un camión por pedido, en azul discontinuo desde la base.
3. La tabla compara camiones, distancia, horas, gasóleo, coste y frescura mínima, y debajo se explica la diferencia con una frase. Las tres opciones salen del mismo simulador, con las mismas normas de conducción, la misma carga y el mismo equipo de frío; solo cambia el orden o el número de camiones.
4. **Abrir en Google Maps** abre la ruta (orden de Rutia o del navegador) en una pestaña nueva. Google calcula para un coche y sin normas: sus tiempos no son los del camión.
5. Al cerrar el panel, la alternativa elegida sigue dibujada y el título lo indica («Comparar · Navegador»). En el móvil sirve para ver el mapa entero.

![Final del panel: orden de cada opción, enlaces a Google Maps y el plan completo](img/21-comparar-plan.png)

**Por qué gana Rutia**: el navegador solo minimiza el tiempo al volante. Rutia ordena con el simulador, que cuenta el gasóleo según los palets que quedan a bordo, las horas del equipo de frío y la frescura de cada entrega. En la R-41 el navegador invierte el orden: hace los mismos 880 km, pero cuesta 53 € más y la entrega menos fresca llega al 86 % en lugar del 94 %. En todo el plan, el navegador cambia el orden en 30 de las 45 rutas: hace 96 km menos, pero gasta 233 L más de gasóleo y cuesta 354 € más (67.865 € frente a 67.511 €). Sin planificar costaría 166.527 €.

## 5. Pedidos y productos

![Lista de pedidos](img/04-pedidos.png)

1. **Pedidos**: busca por cliente, destino o código (P-0002), filtra por estado, provincia o ruta, y ordena por cualquier columna.
2. Abre un pedido para ver sus líneas, **cuándo empieza y acaba de fabricarse**, en qué ruta va, cuándo llega, con cuánta vida útil y si se entrega a la ida o a la vuelta.
3. **Caducidad según el enunciado**: la fecha en que caducaría con la fórmula literal (pedido + fabricación + caducidad) y cuántos días antes de estar fabricado. La nota de debajo explica por qué Rutia fabrica cada producto justo antes de salir.

![Ficha del pedido P-0002](img/19-pedido.png)

**Ejemplo.** P-0002 (Carmona) se pidió el 25/11: con la fórmula literal caducaría el 8/12, 3 días antes de estar fabricado. Rutia lo fabrica del 26/11 al 11/12, sale ese día a las 06:00 y llega el 12/12 a las 09:28 con el 84 % de vida útil.

![Catálogo de productos](img/05-productos.png)

4. **Productos**: los 10.000 productos con su precio, tiempo de fabricación y vida útil. Los que tardan en fabricarse tanto o más de lo que duran están marcados. La ficha muestra los lotes de fabricación y los pedidos que lo llevan.

## 6. Planificador IA

![Planificador IA: cómo decide el modelo](img/06-planificador.png)

Explica **cómo decide el modelo** y deja probar alternativas. De arriba abajo:

| Sección | Qué cuenta |
| --- | --- |
| Cómo decide el modelo | Tres dibujos con lo que cuesta cada fase: un camión por pedido (166.527 €) → juntar pedidos (68.623 €) → mejorar las paradas (67.511 €). **Ver los 7 pasos técnicos** abre el detalle del algoritmo |
| Carga y vueltas | Cuánto se llenan los camiones y cuántos kilómetros van con carga |
| Normas | Las 11 normas que cumple el plan. **Ver la ley y el límite de cada una** abre el **peor caso medido** frente a su límite |
| Cuadrante de conductores | Quién conduce cada ruta, descansos diarios y semanales |
| Flota mínima e inversión | Cuántos camiones propios hacen falta |
| Riesgo del plan | Qué pasa con retrasos |
| Probar un escenario | Simulador *what-if* |
| Supuestos del plan | Todos los valores que la BBDD no trae |

Cada sección empieza con la respuesta en una frase y un dibujo. Lo técnico está plegado: se abre con los enlaces que empiezan por **Ver**.

### Flota mínima e inversión

![Flota mínima para entregar en 7 días](img/08-flota.png)

1. Elige el **plazo objetivo**: días como máximo desde que un pedido está fabricado hasta que llega (3, 5, 7, 10 o 14).
2. La frase dice cuántos camiones hacen falta para ese plazo, cuánto cuestan (170.000 € por camión) y cómo queda el plan actual.
3. La curva enseña el plazo del peor pedido con cada número de camiones; el círculo es la flota actual y el punto grande, la mínima.
4. **Ver cifras y supuestos** abre los conductores, el plazo con esa flota, la flota con la que ninguna ruta espera y la tabla con todos los valores.

### Riesgo del plan

![Riesgo del plan con 300 simulaciones](img/09-riesgo.png)

El plan se calcula con tiempos medios. Aquí se repite **300 veces** con atascos, incidencias y descargas lentas al azar:

- La frase dice en cuántas simulaciones algo llegaría poco fresco (hoy, en ninguna) y cuánto sube el coste de media.
- En el histograma, la línea es el coste del plan y la franja clara, el **intervalo del 90 %**.
- **Ver cifras y rutas más expuestas** abre el coste esperado y, por ruta, la probabilidad de una noche extra y el retraso medio y en el peor 5 %. Haz clic en una ruta para verla en el mapa.

### Probar un escenario

![Escenario con los supuestos literales del enunciado](img/07-escenario-literal.png)

1. Cambia camiones, conductores, frescura mínima o precio del gasóleo. En **Más opciones** están palets por camión, unidades por palet, consumos, equipo de frío y coste del conductor. Usa los botones − / + o escribe; cada campo enseña su rango.
2. Para usar **los supuestos literales del enunciado**, abre **Más opciones**, activa el interruptor y fija el **coste por km** y la **velocidad media**: el coste pasa a ser kilómetros × €/km y cada tramo dura distancia / velocidad.
3. Pulsa **Calcular escenario**. Una frase dice cuánto más o menos costaría, y la tabla compara coste, rutas, distancia, entregas bajo el umbral y normas. **Ver el resto de indicadores** añade CO₂, horas, noches, vacío, repostajes, ocupación y frescura.
4. **Restablecer** vuelve a los valores del plan.

Si con esos valores algún pedido no puede cumplir una norma ni yendo solo (por ejemplo, con frescura mínima del 95 % un gazpacho de 10 días de vida no llega a Andalucía), Rutia calcula el mejor plan posible, avisa de cuántas rutas no cumplen y la fila **Normas** baja (10 de 11). Con 95 %: 111 rutas, 153.044 € y frescura mínima del 82 %.

## 7. Escenarios: generar e importar

Sirve para planificar **otros lotes de pedidos**: los de entrenamiento que describe el enunciado o pedidos reales en un CSV. El informe es el mismo en los dos casos.

### Generar un escenario de entrenamiento

![Formulario para generar un escenario](img/10-escenarios-generar.png)

1. Pestaña **Generar escenario de entrenamiento**.
2. **Pedidos del escenario**: número de pedidos (500), líneas por pedido (100), unidades máximas por línea (500), destinos de la BBDD además de las capitales (100), semilla (la misma semilla da siempre el mismo escenario) y si se reparte también en **Portugal y Andorra** (18 capitales de distrito y Andorra la Vella).
3. **Flota y supuestos**: plazo objetivo, camiones, conductores y, si quieres, los supuestos literales.
4. Pulsa **Planificar escenario**. Con 500 pedidos tarda unos 9 s.

![Informe del escenario de 500 pedidos](img/11-escenario-informe.png)

5. Lee el informe:
   - **Datos**: pedidos, líneas, unidades, palets, destinos (y cuántas capitales), importe de venta.
   - **Plan**: rutas, ocupación, distancia, coste y ahorro frente a un viaje por pedido, CO₂, frescura, entregas bajo el umbral y calendario.
   - **Mapa** con los destinos por país y las rutas. En los escenarios las distancias son estimadas (línea recta × 1,3) y lo dice debajo.
   - **Coste en cada fase**, **reparto por país**, **normas**, **flota mínima** y **tiempo de cálculo** de cada fase.

![Normas y flota mínima del escenario](img/12-escenario-flota.png)

### Importar un escenario real

```mermaid
flowchart LR
    A["Descarga la<br/>plantilla CSV"] --> B["Rellena una fila<br/>por línea de pedido"] --> C["Súbela y pulsa<br/><b>Planificar escenario</b>"] --> D{"¿Hay filas mal?"}
    D -->|No| E(["Informe con el plan"])
    D -->|Sí| F["Tabla con la fila,<br/>el campo y el motivo"] --> B
    classDef fin fill:#2a673b,stroke:#2a673b,color:#ffffff
    class E fin
```

1. Pestaña **Importar escenario real**.
2. Pulsa **Descargar plantilla CSV**: un CSV con pedidos de ejemplo, incluidos destinos en Porto y Andorra la Vella.
3. Rellena una fila por línea de pedido. Columnas: `id_pedido`, `fecha_pedido`, `id_cliente`, `id_producto`, `cantidad` (1 a 500) y el destino, de una de estas dos formas:
   - `id_destino`: un destino de la BBDD, o
   - `nombre_destino`, `pais`, `latitud` y `longitud`: un destino nuevo en España, Portugal o Andorra.
   Separador `;` o `,`. Todas las líneas de un pedido deben ir al mismo destino.
4. Arrastra el archivo a la zona punteada o pulsa para elegirlo; Rutia dice cuántas líneas ha leído.
5. Pulsa **Planificar escenario**.

Si alguna fila está mal, **no se planifica nada** y aparece una tabla con la fila, el campo y el motivo:

![Errores al importar un CSV](img/13-importar-errores.png)

Corrige esas filas en el CSV y vuelve a importarlo. Motivos posibles: cantidad fuera de 1–500, producto que no está en el catálogo, destino desconocido, coordenadas fuera de España, Portugal y Andorra, pedido con dos destinos, fecha no válida, archivo vacío o con más de 1.000 pedidos.

## 8. Evaluación del modelo

![Evaluación: veredicto y plan real con cada método](img/14-evaluacion.png)

Responde a *¿el modelo es bueno o solo lo parece?* La primera vez se calcula (alrededor de un minuto, con barra de progreso); después se abre al instante.

| Sección | Qué enseña |
| --- | --- |
| Veredicto | En cuántos de los 30 escenarios Rutia da el plan más barato, y las conclusiones en cuatro líneas |
| El plan real con cada método | Los 133 pedidos resueltos por los 6 métodos. **Ver qué hace cada método** los explica |
| ¿Se puede mejorar el plan? | Prueba de estrés: otro método (LNS) lo intenta 2.000 veces |
| Frescura en destino | Vida útil que le queda a cada entrega |
| ¿Y si cambian los supuestos? | Cuánto cambia el coste si cada supuesto baja o sube |
| Machine learning: qué ha aprendido | Los dos números que el modelo ha aprendido y cuánto ahorran |
| Lo que esta evaluación no demuestra | Límites honestos |

Al final, **Pruebas estadísticas** abre la parte técnica:

| Sección | Qué enseña |
| --- | --- |
| Cómo se ha medido | 30 escenarios de 40 pedidos, 6 métodos, mismas reglas |
| Sobrecoste en cada escenario | Distribución del coste de cada método frente al mejor |
| Ranking de Friedman | Rango medio y diferencia crítica de Nemenyi |
| Cuánto ahorra Rutia | Ahorro frente a cada método con su intervalo de confianza |
| Pruebas de significación | Wilcoxon con corrección de Holm, tamaño del efecto |

Cada gráfico tiene **Ver los datos en una tabla** para leer los números exactos.

### Machine learning: qué ha aprendido

![Aprendizaje: prueba, elige y comprueba, con la rejilla de λ y μ](img/16-aprendizaje.png)

Al juntar viajes, dos números (λ y μ) deciden cuáles van primero. El modelo prueba 32 parejas en 30 escenarios, elige la más barata (0,6 y 0,4) y la comprueba en 12 escenarios que no había visto. En el plan real ahorra 112 € (0,2 %); es poco y puede ser casualidad, y la web lo dice. Casi todo el ahorro viene de la optimización.

**Ver la fórmula y los resultados** abre la rejilla. Enseña el coste medio con cada pareja de pesos (λ, μ) frente al algoritmo clásico (0,00 %): violeta, más barato; ocre, más caro. La celda marcada es la que usa el plan. Encima: mejora en entrenamiento, en escenarios reservados, su significación y el efecto en el plan real.

Para que el modelo vuelva a aprender con más escenarios (quien administra Rutia):

```powershell
uv run --directory backend python scripts/aprender.py
```

Tarda alrededor de un minuto; al reiniciar Rutia, el plan usa lo aprendido.

## 9. Calidad de datos

![Calidad de datos](img/15-calidad.png)

Qué estaba mal en la base de datos y qué ha hecho Rutia: los 16 destinos que caían fuera de su provincia y dónde se han recolocado (en el mapa, con la posición original y la nueva), los CIF y códigos postales inválidos (marcados, no borrados), las líneas duplicadas (sumadas sin perder unidades) y cómo se ha comprobado.

## 10. En el móvil y con teclado

<p>
  <img src="img/17-movil-plan.png" alt="Plan en un móvil" width="260">
  <img src="img/18-movil-escenarios.png" alt="Escenarios en un móvil" width="260">
</p>

- En pantallas estrechas las pestañas pasan a una fila desplazable y las tablas se convierten en fichas.
- **Teclado**: Tab y Mayús+Tab recorren todo; Intro o Espacio activan; en los desplegables, las flechas eligen y escribir una letra salta a la opción. El primer Tab ofrece **Saltar al contenido**.
- Con **reducir movimiento** activado en el sistema operativo, las animaciones se desactivan.
- Todos los gráficos tienen texto alternativo y su tabla de datos.

## 11. Ejemplos prácticos

### ¿Cuánto hay que invertir para entregar en 5 días en lugar de 7?

1. **Planificador IA → Flota mínima e inversión**.
2. Elige **5 días**: 25 camiones, 35 conductores, **4,25 M€**.
3. Elige **7 días**: 16 camiones, 23 conductores, **2,72 M€**.

| Plazo objetivo | Camiones | Conductores | Inversión | Plazo real del peor pedido |
| --- | --- | --- | --- | --- |
| 3 días | 35 | 49 | 5,95 M€ | 2,7 días |
| 5 días | 25 | 35 | 4,25 M€ | 4,3 días |
| **7 días** | **16** | **23** | **2,72 M€** | **6,7 días** |
| 10 días | 12 | 17 | 2,04 M€ | 9,5 días |
| 14 días | 9 | 13 | 1,53 M€ | 13,5 días |

Bajar de 7 a 5 días cuesta 1,53 M€ más.

### ¿Qué pasa si el gasóleo sube un 20 %?

1. **Planificador IA → Probar un escenario**.
2. Precio del gasóleo: **1,74** €/L. **Calcular escenario**.
3. El coste pasa de 67.511 € a **73.893 €** (+9,5 %) con las mismas 45 rutas. Lo mismo aparece en **Evaluación → ¿Y si cambian los supuestos?**

### ¿Cómo queda el plan con los supuestos literales del enunciado?

1. **Probar un escenario** → activa **Supuestos literales del enunciado**.
2. Coste por km **1,10 €**, velocidad media **70 km/h**. **Calcular escenario**.
3. Resultado: 45 rutas, **74.564 €**, frescura mínima 70 %, ninguna entrega bajo el umbral y 11 de 11 normas.

### El escenario del enunciado: 500 pedidos de 100 líneas en España, Portugal y Andorra

1. **Escenarios → Generar** con los valores por defecto (500 · 100 · 500 · semilla 2026 · Portugal y Andorra).
2. **Planificar escenario**.
3. Resultado: 49.903 líneas, 159 destinos (66 capitales), **172 rutas**, 271.281 € (−62,2 %), frescura mínima 70,4 %, 0 entregas bajo el umbral; para entregar en 7 días harían falta **70 camiones (11,9 M€)**.

### Preparar la campaña de Navidad con pedidos previstos

1. Exporta los pedidos previstos al formato de la plantilla (por ejemplo, desde una hoja de cálculo guardada como CSV).
2. **Escenarios → Importar** y sube el archivo.
3. Si salen errores, corrige las filas indicadas y vuelve a subirlo.
4. Lee la flota mínima del escenario y compárala con la actual.

## 12. Problemas frecuentes

| Síntoma | Causa | Qué hacer |
| --- | --- | --- |
| «No se han podido cargar los datos» con botón **Reintentar** | Rutia no está arrancada o se ha cerrado la terminal | [Arráncala](1-instalacion-y-despliegue.md#4-arrancar-y-comprobar) y pulsa Reintentar |
| El mapa sale sin relieve 3D | No hay token de Mapbox | Es normal; añade el [token](1-instalacion-y-despliegue.md#7-configuración) si quieres el 3D |
| «Esta demo estática solo trae los escenarios precalculados» | Estás en la demo en línea y has cambiado un valor | Elige un botón de **Escenarios precalculados** o usa Rutia en tu ordenador |
| El mapa sale sin calles | No hay conexión | Es la base local; el plan funciona igual |
| Evaluación muestra una barra de progreso | Se está calculando la primera vez | Espera alrededor de un minuto |
| «N rutas no cumplen la frescura mínima ni yendo directas» | La frescura pedida es más alta de lo que permite la vida útil de algún producto | Baja la frescura mínima |
| «Con esta plantilla el cuadrante no cabe en un año» | Muy pocos camiones o conductores para tantas rutas | Añade camiones o conductores |
| Al importar: «Elige un archivo CSV» | El archivo no es CSV o está vacío | Guárdalo como CSV (separado por `;` o `,`) |
| Al importar: tabla de errores | Filas inválidas | Corrige las filas indicadas (la fila 1 es la cabecera) |
| El escenario tarda | 1.000 pedidos tardan ~40 s | Espera; con 500, ~9 s |

Los problemas al **instalar o arrancar** están en el [manual de instalación](1-instalacion-y-despliegue.md#11-si-algo-falla).

¿Dudas sobre un término? Consulta el glosario en [CONTEXTO.md](../CONTEXTO.md#15-glosario).
