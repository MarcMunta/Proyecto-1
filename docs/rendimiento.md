# Análisis de rendimiento

Cuánto tarda Rutia, cómo crece el tiempo con el tamaño del problema, dónde se va y qué se puede mejorar. Las medidas se reproducen con:

```powershell
cd backend; $env:RUTIA_OSRM="0"; uv run python scripts/rendimiento.py --repeticiones 3
```

El script guarda los datos en [rendimiento.json](rendimiento.json).

## 1. Entorno y método

| Qué | Valor |
| --- | --- |
| Equipo | Portátil, Windows 11, AMD64 (familia 25, modelo 97), un solo proceso |
| Software | Python 3.14.7, NumPy, pandas; API FastAPI + Uvicorn |
| Red | Sin red (`RUTIA_OSRM=0`): caché de carreteras para el plan real, matriz estimada para los escenarios |
| Escenarios | Generados con el mismo generador de la web: ~100 líneas por pedido, ≤ 500 unidades por línea, las 66 capitales de España, Portugal y Andorra y 100 destinos extra |
| Repeticiones | 3 semillas (2026, 2027, 2028) por tamaño, 1 para 1.000 pedidos; se da la **mediana** |
| Métricas | Tiempo por fase (preparación, ahorros de Clarke-Wright, VND, cuadrante, flota), rutas, ahorro frente a no planificar, frescura mínima, entregas inviables, flota mínima para 7 días |

## 2. Plan real (133 pedidos de la BBDD)

| Fase | Tiempo |
| --- | --- |
| Preparar envíos | 3,5 ms |
| Optimizar (Clarke-Wright + VND, 45 rutas) | **268 ms** |
| Cuadrante de 14 conductores | 3,4 ms |
| Curva de flota (25 tamaños) | 137 ms |
| Riesgo (300 simulaciones × 45 rutas) | 490 ms |
| Evaluación completa (30 instancias × 6 métodos) | ~1 min la primera vez; después se lee de caché |

Todos los resultados se guardan en memoria por parámetros: la segunda petición de cualquier pantalla no recalcula nada.

### Latencia de la API (servidor local, caché caliente, mediana de 5)

| Endpoint | Tiempo | Tamaño |
| --- | --- | --- |
| `/salud` | 2 ms | 45 B |
| `/resumen` | 4 ms | 30 kB |
| `/rutas` | 3 ms | 81 kB |
| `/rutas/{id}` (trazado e indicaciones) | 175 ms | 475 kB |
| `/rutas/{id}/comparar` | 0,3–2 s la primera vez (trazados del navegador y del plan completo), 0,1 s después | 60 kB |
| `/pedidos`, `/productos` (página de 25) | 10 ms | 6–15 kB |
| `/calidad` | 11 ms | 8 kB |
| `/modelo`, `/conductores` | 3 ms | 5–13 kB |
| `/evaluacion`, `/flota`, `/incertidumbre`, `/aprendizaje` | 2–3 ms | 2–45 kB |
| `POST /plan/simular` (flota 12) | 275 ms | — |
| `/red` antes de la mejora | **1.827 ms** | 659 kB |
| `/red` después (ver §5) | 1,7 s la primera vez, < 1 ms después | 659 kB |

## 3. Escalabilidad

Mediana de 3 semillas (1 para 1.000 pedidos). Tiempos en segundos.

| Pedidos | Líneas | Destinos | Rutas | Ahorros | VND | Cuadrante | Flota | **Total** | Ahorro vs. sin planificar | Frescura mín. | Flota 7 días |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 50 | 5.047 | 50 | 18 | 0,01 | 0,03 | 0,00 | 0,03 | **0,09** | 56,5 % | 67,4 % | 9 |
| 100 | 9.986 | 87 | 36 | 0,02 | 0,22 | 0,00 | 0,10 | **0,35** | 59,6 % | 68,7 % | 15 |
| 250 | 25.068 | 131 | 88 | 0,09 | 1,13 | 0,01 | 0,68 | **1,92** | 61,2 % | 69,3 % | 40 |
| **500** | **49.968** | 157 | **172** | 0,44 | 4,55 | 0,02 | 3,91 | **8,95** | 62,2 % | 70,2 % | 70 |
| 1.000 | 100.422 | 166 | 346 | 1,91 | 11,91 | 0,09 | 27,78 | **41,72** | 62,5 % | 69,9 % | 135 |

En todos los tamaños: **0 entregas inviables** y ninguna por debajo de 2/3 de vida útil. Generar el escenario tarda de 60 a 220 ms y no se incluye en el total.

```mermaid
xychart-beta
    title "Tiempo total según el número de pedidos (s)"
    x-axis [50, 100, 250, 500, 1000]
    y-axis "segundos" 0 --> 45
    bar [0.09, 0.35, 1.92, 8.95, 41.72]
    line [0.09, 0.35, 1.92, 8.95, 41.72]
```

### Lectura

- **El escenario del enunciado (500 pedidos × 100 líneas) se resuelve en unos 9 s**, dentro del objetivo de 30 s (RNF-02). El de 1.000 pedidos, en 42 s.
- **La calidad no se degrada con el tamaño**: el ahorro sube (más pedidos, más rutas que combinar) y la frescura mínima se mantiene alrededor del 70 %.
- **Crecimiento empírico**: al doblar los pedidos el tiempo total se multiplica por ~4,7 (de 250 a 500 y de 500 a 1.000), es decir, **O(n^2,2)**. Por fases:

| Fase | ×(500 → 1.000) | Orden empírico | Por qué |
| --- | --- | --- | --- |
| Ahorros | 4,4 | ≈ n² log n | Se ordenan todas las parejas de envíos (n² ahorros) |
| VND | 2,6 | ≈ n^1,4 | Los movimientos entre rutas solo se prueban con rutas a menos de 3 h: el vecindario no crece con n |
| Cuadrante | 3,8 | ≈ n² | Rutas × conductores |
| Flota | 7,1 | ≈ n³ | Un cuadrante (≈ n²) por punto de la curva, y los puntos crecen con las rutas (51 → 86) |

- **Cuello de botella**: hasta 500 pedidos es el **VND** (51 % del tiempo); a partir de ahí, la **curva de flota** (67 % con 1.000 pedidos).

## 4. Interfaz web

| Paquete | Tamaño | Gzip | Cuándo se carga |
| --- | --- | --- | --- |
| `index` (aplicación) | 460 kB | 140 kB | Siempre |
| `index.css` | 74 kB | 15 kB | Siempre |
| `i18n` | 11 kB | 5 kB | Siempre |
| `Scenarios` | 28 kB | 9 kB | Al abrir Escenarios |
| `land` (silueta de la península) | 117 kB | 42 kB | Al abrir Escenarios o el mapa local |
| `local-map` | 153 kB | 45 kB | Mapa sin token ni conexión |
| `DrivingView` + modelo 3D del camión | 24 kB + 61 kB | 9 kB | Al abrir la navegación |
| `mapbox-map` | 1.903 kB | 533 kB | Solo si hay token de Mapbox |

La carga diferida de Escenarios bajó el paquete principal de 616 kB a 460 kB. `tsc --noEmit && vite build` tarda menos de 1 s en compilar.

## 5. Mejora aplicada durante el análisis

`/api/red` (trazado simplificado de las 45 rutas) leía y simplificaba los trazados de la caché de OSRM en **cada** petición: 1,8 s. Ahora se guarda por plan en el motor (`Motor.red`): la primera llamada tarda lo mismo y las siguientes, menos de 1 ms.

## 6. Mejoras propuestas

Ordenadas por impacto esperado en el caso de 1.000 pedidos.

| # | Mejora | Dónde | Impacto esperado |
| --- | --- | --- | --- |
| 1 | **Búsqueda binaria de la flota mínima** en lugar de la curva completa: el plazo máximo baja casi siempre al añadir camiones, así que basta con O(log n) cuadrantes (con comprobación de los vecinos) y la curva se dibuja con ~20 puntos espaciados | `flota.py` | Flota 27,8 s → ~3 s; total 42 s → ~17 s |
| 2 | **Paralelizar** los puntos de la curva y las 300 simulaciones de Monte Carlo (son independientes) con `ProcessPoolExecutor` | `flota.py`, `incertidumbre.py` | ×4–6 en un portátil de 8 núcleos |
| 3 | **Ahorros granulares**: solo las k = 30 parejas más cercanas de cada envío en lugar de las n² (Toth y Vigo, 2003) | `planner.ahorros` | Ahorros 1,9 s → ~0,2 s, sin pérdida apreciable de calidad |
| 4 | **Memorizar `simular`** por la secuencia de envíos: el VND vuelve a simular muchas veces las mismas rutas | `planner.py` | VND −30 a −50 % |
| 5 | **Evaluación incremental** de movimientos (recalcular solo desde la parada cambiada) | `planner.simular` | VND ×2–3, más complejo de mantener |
| 6 | Guardar también `/rutas/{id}` por ruta, como `/red` | `service.ruta` | 175 ms → < 1 ms al reabrir una ruta |
| 7 | Para varios usuarios: cola de trabajos y procesos de cálculo separados (hoy los escenarios se calculan uno a uno con un cerrojo) | `api.py`, `service.py` | Escenarios simultáneos sin bloquearse |
| 8 | Partir el paquete principal (gráficos de Evaluación en su propio trozo) | `App.tsx` | 460 kB → ~380 kB al entrar |

Ninguna cambia el resultado del modelo salvo la 3, que habría que validar con el mismo experimento de [pruebas.md](pruebas.md) §4 antes de adoptarla.

## 7. Límites de las medidas

- Un solo equipo; los tiempos absolutos cambian con el procesador, las proporciones no.
- Los escenarios usan la matriz estimada (línea recta × 1,3); con una matriz real de OSRM el modelo hace el mismo trabajo, más el tiempo de pedirla al servidor de rutas.
- No se ha medido el consumo de memoria.
