# Arquitectura del sistema

Los diagramas siguen el modelo C4 (contexto → contenedores → componentes) y se completan con el flujo de datos, las secuencias de los casos de uso principales y el despliegue. Están en Mermaid: GitHub y la mayoría de editores los dibujan directamente.

## 1. Contexto (C4 nivel 1)

```mermaid
flowchart TB
    JT["Jefe de tráfico / Dirección<br/><i>usa la web en el navegador</i>"]
    AN["Analista de datos<br/><i>importa escenarios y vuelve a entrenar</i>"]
    R["<b>Rutia</b><br/>planifica el reparto en frío,<br/>calcula la flota mínima y la explica"]
    BD[("BDIADelivery<br/>volcado MySQL original")]
    OSRM["OSRM · OpenStreetMap<br/>distancias y trazados por carretera"]
    GEO["GISCO LAU 2024 + padrón INE<br/>municipios oficiales"]
    MAP["Mapbox / OSM tiles<br/>cartografía (opcional)"]

    JT -->|HTTPS| R
    AN -->|CSV, línea de comandos| R
    BD -->|ETL bronze→silver→gold| R
    R -->|matriz y geometrías, con caché| OSRM
    GEO -->|validar coordenadas| R
    R -->|teselas en el navegador| MAP
```

Rutia funciona **sin conexión**: la matriz de carreteras y los 45 trazados del plan están en caché, la web tiene una base cartográfica local y, para destinos nuevos, el modelo estima la distancia (línea recta × 1,3).

## 2. Contenedores (C4 nivel 2)

```mermaid
flowchart LR
    subgraph Navegador
        WEB["<b>Web</b><br/>React 19 + TypeScript + Vite<br/>8 pantallas · es/en/ca<br/>Mapbox GL / Leaflet / SVG"]
    end
    subgraph Servidor
        API["<b>API</b><br/>FastAPI (Python 3.12+)<br/>validación Pydantic · cabeceras seguras<br/>traducción en el borde"]
        MOTOR["<b>Motor de planificación</b><br/>Clarke-Wright generalizado + VND<br/>simulación de normas · cuadrante<br/>flota · Monte Carlo · aprendizaje"]
        DUCK["<b>DuckDB</b><br/>consultas sobre Parquet"]
    end
    subgraph Datos["Ficheros del repositorio"]
        PQ[("bbdd/silver, bbdd/gold<br/>Parquet")]
        GEOP[("backend/data/geo<br/>municipios")]
        CACHE[("backend/data/cache<br/>OSRM · evaluación")]
        APR[("backend/data/aprendizaje.json<br/>λ, μ aprendidos")]
    end
    WEB -- "/api/* JSON (Accept-Language)" --> API
    API --> MOTOR
    MOTOR --> DUCK --> PQ
    MOTOR --> GEOP
    MOTOR <--> CACHE
    MOTOR --> APR
```

| Contenedor | Tecnología | Responsabilidad |
| --- | --- | --- |
| Web | React 19, TypeScript 6 estricto, Vite 8 | Interfaz del jefe de tráfico; gráficos SVG propios; mapas; formularios; idiomas |
| API | FastAPI + Pydantic | Contrato HTTP, validación de entradas, límites, cabeceras, errores 4xx con causa, traducción |
| Motor | Python, NumPy, pandas, SciPy | Modelo de rutas, normas, cuadrante, flota, riesgo, aprendizaje, evaluación |
| DuckDB | DuckDB embebido | Lee las capas Parquet sin servidor de base de datos |
| Ficheros | Parquet, JSON | Datos limpios, cachés y lo aprendido; reproducibles con los scripts |

## 3. Componentes del backend (C4 nivel 3)

```mermaid
flowchart TB
    api["api.py<br/>endpoints, Pydantic, middleware"]
    i18n["i18n.py<br/>traduce la prosa al responder"]
    service["service.py · Motor<br/>orquesta, cachea por parámetros"]
    config["config.py · PlanParams<br/>todos los supuestos"]
    data["data.py<br/>carga BBDD con DuckDB"]
    geo["geo.py<br/>municipios, punto en polígono"]
    osrm["osrm.py<br/>matriz y trazados (caché)"]
    planner["planner.py<br/>envíos, ahorros, VND, simulación"]
    cuadrante["cuadrante.py<br/>camiones, conductores, descansos"]
    flota["flota.py<br/>curva plazo-camiones, mínima"]
    incert["incertidumbre.py<br/>Monte Carlo"]
    esc["escenarios.py<br/>generar, importar, planificar"]
    apr["aprendizaje.py<br/>λ, μ por rejilla + Wilcoxon"]
    evalm["evaluacion.py<br/>6 métodos, Friedman, Holm, bootstrap"]
    comp["comparar.py<br/>navegador y sin planificar"]

    api --> service
    api --> i18n
    service --> data & geo & osrm & planner & cuadrante & flota & incert & esc & apr & evalm & comp
    planner --> config
    cuadrante --> planner
    flota --> cuadrante
    incert --> planner
    esc --> planner & cuadrante & flota
    apr --> planner
    evalm --> planner
    comp --> planner
```

| Módulo | Funciones clave |
| --- | --- |
| `planner.py` | `preparar_envios` (fabricación sincronizada, cargas completas), `ahorros` y `ahorro` (Clarke-Wright generalizado), `optimizar` y `busqueda_local` (VND: orden de paradas por 2-opt, recolocación e intercambio entre rutas a menos de 3 h), `simular` (reloj de conducción, pausas, noches, repostajes, gasóleo según la carga, frescura) |
| `cuadrante.py` | `asignar` y `verificar`: cada ruta al camión que antes queda libre y al conductor descansado con menos horas; comprueba 56 h/90 h, 60 h y el descanso semanal en casa |
| `flota.py` | `medir`, `curva`, `recomendar`, `analizar`: el mismo conjunto de rutas repartido con 1…N camiones |
| `incertidumbre.py` | `muestrear`, `analizar`: 300 simulaciones con tramos, incidencias y descargas aleatorias |
| `escenarios.py` | `capitales`, `generar`, `importar` (errores por fila), `matriz` estimada, `planificar` |
| `aprendizaje.py` | `subconjuntos`, `entrenar`: rejilla λ × μ, prueba reservada, decisión de adopción |
| `evaluacion.py` | métodos de referencia (directo, vecino, barrido, LNS, Clarke-Wright), Friedman, Nemenyi, Wilcoxon-Holm, bootstrap, sensibilidad, estrés |
| `comparar.py` | `orden_navegador` (orden más rápido, como un navegador), `alternativas` (Rutia, navegador y un viaje por pedido con el mismo simulador), `totales` |

## 4. Componentes de la web

```mermaid
flowchart LR
    App["App.tsx<br/>pestañas, idioma, transiciones"]
    api["api.ts<br/>tipos + useApi + POST"]
    ui["ui.tsx<br/>Cargado, DataTable, Fact…"]
    i18n["i18n.tsx<br/>textos({es,en,ca})"]
    fmt["format.ts<br/>números, fechas, moneda"]
    Panel["Panel.tsx · Plan"]
    Planner["Planner.tsx · Planificador IA"]
    Insights["Insights.tsx<br/>Flota · Riesgo · Aprendizaje"]
    Scen["Scenarios.tsx · Escenarios<br/>(carga diferida)"]
    Eval["Evaluation.tsx · Evaluación"]
    Routes["Routes.tsx, RouteCompare.tsx + map/ · Rutas"]
    Drive["DrivingView.tsx · Navegación<br/>(carga diferida)"]
    Lists["Orders / Products / Quality"]

    App --> Panel & Planner & Scen & Eval & Routes & Lists
    Routes --> Drive
    Planner --> Insights
    Eval --> Insights
    Scen --> Insights
    Panel & Planner & Scen & Eval & Routes & Lists --> api & ui & i18n & fmt
```

Las pantallas pesadas (navegación 3D, escenarios con la silueta de la península) se cargan solo al abrirlas.

## 5. Flujo de datos

```mermaid
flowchart LR
    A[("Volcado MySQL<br/>6 tablas")] -->|texto + trazabilidad| B[("bronze")]
    B -->|tipos, limpieza,<br/>duplicados sumados| C[("silver")]
    C -->|coordenadas validadas<br/>GISCO + INE| D[("gold · destinos")]
    C & D --> E["Envíos<br/>palets, frescura,<br/>fabricación"]
    F["Matriz OSRM<br/>(o estimada)"] --> G
    E --> G["Clarke-Wright<br/>generalizado (λ, μ)"]
    H[("aprendizaje.json")] --> G
    G --> I["VND"]
    I --> J["Simulación<br/>normas, gasóleo, frescura"]
    J --> K["Cuadrante"]
    K --> L["Plan"]
    L --> M["Flota mínima"]
    L --> N["Monte Carlo"]
    L --> O["Evaluación"]
    L & M & N & O --> P["API JSON → web"]
```

## 6. Secuencias

### Planificar un escenario generado (UC-10)

```mermaid
sequenceDiagram
    actor U as Analista
    participant W as Web (Scenarios.tsx)
    participant A as API (api.py)
    participant S as Motor (service.py)
    participant E as escenarios.py
    participant P as planner.py
    participant C as cuadrante.py
    participant F as flota.py

    U->>W: rellena 500 pedidos × 100 líneas, 7 días
    W->>A: POST /api/escenarios/generar
    A->>A: valida rangos (Pydantic) → 422 si no
    A->>S: escenario_generado(peticion, params, objetivo)
    S->>S: ¿ya calculado? (caché de 16 escenarios)
    S->>E: generar(capitales ES+PT+AD, destinos BBDD, productos)
    S->>E: planificar(...)
    E->>E: matriz estimada (línea recta × 1,3)
    E->>P: preparar_envios → ahorros(λ, μ) → optimizar (VND)
    E->>C: asignar(recorridos, flota, conductores)
    E->>F: analizar(objetivo)
    E-->>S: plan, por país, flota, tiempos, mapa, avisos
    S-->>A: dict
    A->>A: traduce la prosa (Accept-Language)
    A-->>W: 200 JSON
    W-->>U: informe, mapa, curva de flota
```

### Simular un *what-if* (UC-06 / UC-07)

```mermaid
sequenceDiagram
    actor J as Jefe de tráfico
    participant W as Web (Planner.tsx)
    participant A as API
    participant S as Motor
    J->>W: cambia parámetros (o activa supuestos literales)
    W->>A: POST /api/plan/simular {flota, ..., coste_km, velocidad_kmh}
    A->>S: simular(PlanParams.with_updates(...))
    alt alguna ruta no cabe en las normas
        S-->>A: RuntimeError
        A-->>W: 422 {detail: causa}
        W-->>J: explica qué falla
    else factible
        S-->>A: plan nuevo + plan actual
        A-->>W: 200
        W-->>J: tabla comparativa con diferencias
    end
```

### Primera carga de la evaluación

```mermaid
sequenceDiagram
    participant W as Web
    participant A as API
    participant S as Motor (hilo)
    W->>A: GET /api/evaluacion
    alt no está en caché
        A->>S: lanza el experimento en segundo plano
        A-->>W: 202 {progreso}
        loop cada 2 s
            W->>A: GET /api/evaluacion
            A-->>W: 202 {progreso}
        end
        S->>S: guarda data/cache/evaluacion.json
    end
    A-->>W: 200 evaluación completa
```

## 7. Despliegue

```mermaid
flowchart LR
    subgraph PC["Portátil de la demo (Windows / macOS / Linux)"]
        V["Vite dev server :5173<br/>(o dist/ estático)"]
        U["Uvicorn :8000<br/>FastAPI"]
        V -- "proxy /api" --> U
        U --- FS[("repositorio:<br/>Parquet, cachés, aprendizaje")]
    end
    B["Navegador"] --> V
    U -. "opcional: OSRM público<br/>(RUTIA_OSRM=0 lo desactiva)" .-> N((Internet))
    B -. "opcional: teselas Mapbox / OSM" .-> N
```

En producción, `npm run build` genera `dist/` (estático, servible desde cualquier CDN o desde el propio Uvicorn detrás de un proxy inverso con HTTPS), y la API corre con un solo proceso de `uvicorn app.api:app` (cada proceso extra repetiría los cálculos y la memoria del motor). Paso a paso: [manual de instalación y despliegue](../Manual/1-instalacion-y-despliegue.md#6-desplegar-en-un-servidor). El estado del motor está en memoria y en ficheros: no hay base de datos que administrar.

## 8. Decisiones de arquitectura

| Decisión | Alternativas | Por qué |
| --- | --- | --- |
| Monolito modular (una API + un motor en proceso) | Microservicios, cola de trabajos | Un usuario y cálculos de segundos: más simple de desplegar y probar |
| DuckDB sobre Parquet | MySQL, PostgreSQL | Sin servidor; lectura columnar rápida; las capas bronze/silver/gold son ficheros versionables |
| Heurística propia (Clarke-Wright + VND) | OR-Tools, solver exacto, red neuronal | Normas de conducción por tramos y frescura por producto encajan mal en un solver genérico; explicable; rápida |
| Cachés por parámetros (plan, flota, riesgo y los 16 últimos escenarios) | Recalcular siempre | El jefe de tráfico cambia de pantalla constantemente; recalcular solo cuando cambian los supuestos |
| Traducción en el borde (al responder) | Calcular por idioma | Las cachés no dependen del idioma; cambiar de idioma es instantáneo |
| Gráficos SVG propios | Librería de gráficos | Control total de accesibilidad (texto alternativo + tabla), tamaño y estilo |
| Carga diferida de pantallas pesadas | Todo en un paquete | Paquete principal de 460 kB en lugar de 616 kB |
