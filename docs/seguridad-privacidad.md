# Seguridad y privacidad

Paso 10 de la guía de proyectos de IA: proteger los datos que usa el sistema y cumplir la normativa. Este documento describe el modelo de amenazas, los controles que tiene Rutia, el análisis de privacidad y lo que habría que añadir para llevarlo a producción.

## Índice

1. [Alcance y modelo de amenazas](#1-alcance-y-modelo-de-amenazas)
2. [Controles implementados](#2-controles-implementados)
3. [Secretos](#3-secretos)
4. [Privacidad y protección de datos](#4-privacidad-y-protección-de-datos)
5. [Servicios externos](#5-servicios-externos)
6. [Uso responsable del modelo](#6-uso-responsable-del-modelo)
7. [Para llevarlo a producción](#7-para-llevarlo-a-producción)
8. [Cómo se verifica](#8-cómo-se-verifica)

---

## 1. Alcance y modelo de amenazas

Rutia es una herramienta interna de planificación: una API FastAPI y una web React que corren en el ordenador del jefe de tráfico y escuchan solo en `127.0.0.1`. No hay usuarios externos ni datos en la nube.

| Activo | Qué es | Por qué importa |
| --- | --- | --- |
| Base de datos de BDIADelivery | Clientes, destinos, pedidos, productos | Datos de negocio y de contacto de clientes |
| Plan de reparto | Rutas, horarios, cuadrante de conductores | Si se altera, un camión podría incumplir normas o entregar fuera de plazo |
| Token de Mapbox | Clave pública para el mapa 3D | Si se publica, otros pueden gastar la cuota de la cuenta |

| Amenaza | Vía | Control |
| --- | --- | --- |
| Entradas malformadas o enormes | CSV importado, parámetros del simulador | Validación con Pydantic, límites de tamaño y rechazo fila a fila (§2) |
| Inyección SQL | Búsquedas de pedidos y productos | No se construye SQL con datos del usuario; los filtros son de pandas con `regex=False` |
| XSS | Nombres de clientes, destinos, CSV importado | React escapa todo el texto; no se usa `dangerouslySetInnerHTML` ni `eval` |
| *Clickjacking* | Incrustar la web en otra página | `X-Frame-Options: DENY` |
| Fuga de secretos | Repositorio, registros | `.env*` ignorados; nada de claves en el código (§3) |
| Denegación de servicio por cálculo | Escenarios gigantes | Topes de 1.000 pedidos, 300 líneas de media y 150.000 filas importadas |
| Exposición de datos personales | Respuestas de la API | La API no devuelve CIF, teléfonos ni correos (§4) |

## 2. Controles implementados

### Validación de entradas

| Entrada | Límite | Respuesta si se incumple |
| --- | --- | --- |
| Simulador (`POST /api/plan/simular`) | Cada parámetro con su rango: flota 1–40, conductores 1–60, palets 10–40, frescura 0–95 %, gasóleo 0,5–4 €/L, coste por km 0,2–5 €, velocidad 40–90 km/h… | 422 con el campo y el rango |
| Generar escenario | 10–1.000 pedidos, 1–300 líneas de media, 1–500 unidades por línea, 0–1.500 destinos extra, semilla 0–1.000.000 | 422 |
| Importar escenario | 1–150.000 filas; archivo de 15 MB como máximo (lo comprueba la web antes de leerlo); como mucho 1.000 pedidos | 422 / aviso en la web |
| Cada fila importada | Entero válido, producto del catálogo, cantidad 1–500, destino existente o coordenadas en España, Portugal o Andorra, un destino por pedido, fecha válida | 422 con la lista de filas, campo y motivo; no se planifica nada |
| Flota mínima | Plazo objetivo 1–120 días | 422 |
| Listados | Página ≥ 1, tamaño 1–200 | 422 |
| Identificadores (`/pedidos/{id}`, `/rutas/{id}`, `/rutas/{id}/comparar`) | Formato `P-0001` / `R-01` | 404 |

### Cabeceras HTTP

Un *middleware* de FastAPI las añade a todas las respuestas:

| Cabecera | Valor | Para qué |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | El navegador no adivina el tipo de contenido |
| `X-Frame-Options` | `DENY` | La web no se puede incrustar en otra página |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | No se filtra la dirección completa al ir a otro sitio |
| `Cache-Control` (solo `/api`) | `no-store` | Ningún intermediario guarda datos del plan |
| `Vary` (solo `/api`) | `Accept-Language` | Ninguna caché mezcla respuestas en distintos idiomas |

### Otros

- **Sin CORS.** La API no habilita orígenes cruzados: la web la llama a través del *proxy* de Vite en el mismo origen.
- **Errores sin detalles internos.** Los errores devuelven un mensaje para el usuario, traducido a su idioma, nunca la traza de Python.
- **Sin estado del usuario en el servidor.** No hay sesiones ni cookies; la web solo guarda el idioma elegido en `localStorage`.
- **Dependencias fijadas.** `uv.lock` y `package-lock.json` fijan versiones exactas; se instalan con `uv sync` y `npm ci`.

## 3. Secretos

- El único secreto es el **token público de Mapbox** (`pk.…`), y es opcional. Va en `.env.local`, que está en `.gitignore` junto con `.env`, `.env.*`, `*.local` y `.claude/settings.local.json`.
- El código comprueba que el token empiece por `pk.` (token público, pensado para el navegador) antes de usarlo; sin él la web usa OpenStreetMap o la base local.
- El repositorio no contiene contraseñas, claves de API ni tokens. Se ha comprobado buscando patrones de claves en el código fuente y revisando los archivos versionados.
- Las rutas locales del equipo de desarrollo no aparecen en la documentación ni en la salida de pruebas versionada (se sustituyen por `<repo>`).

## 4. Privacidad y protección de datos

### Inventario de datos

| Dato | Origen | ¿Personal? | ¿Lo usa el modelo? | ¿Sale por la API? |
| --- | --- | --- | --- | --- |
| Nombre del cliente | `clientes.nombre` | No: son empresas («Distribuciones Alimentarias 1») | No | Sí, para identificar el pedido |
| CIF | `clientes.cif` | No (persona jurídica) | No | **No**; solo cuántos son inválidos |
| Teléfono y correo | `clientes.telefono`, `clientes.email` | Podrían serlo si fueran de una persona de contacto | No | **No**; solo cuántos son inválidos |
| Dirección y coordenadas | `destinos` | No (punto de entrega de una empresa) | Sí | Sí |
| Pedidos y líneas | `pedidos`, `lineas_pedido` | No | Sí | Sí |
| Nombres de conductores | Lista fija en el código | Ficticios | Sí (cuadrante) | Sí |
| Horas de conducción y descanso | Calculadas por el modelo | Serían datos de trabajadores en un despliegue real | Sí | Sí |

Los datos de la BBDD de clase son **sintéticos**: nombres de empresa numerados, CIF `B00000001`, correos `clienteN@empresa.com` y direcciones «Calle 696, Ciudad 696».

### Principios del RGPD aplicados

| Principio (art. 5 RGPD) | Cómo lo aplica Rutia |
| --- | --- |
| Minimización | El modelo solo usa lo que necesita para planificar: destino, fechas, productos y cantidades. CIF, teléfono y correo se leen solo para medir su calidad y no salen nunca por la API |
| Limitación de la finalidad | Los datos se usan solo para planificar el reparto y evaluar el modelo |
| Exactitud | La pantalla Calidad de datos marca CIF, códigos postales, teléfonos y correos inválidos y corrige las coordenadas mal puestas, sin borrar el dato original (queda en `lat_original`, `lon_original`) |
| Integridad y confidencialidad | Todo se procesa en local, sin base de datos expuesta ni envío de datos de negocio a terceros (§5) |
| Limitación del plazo de conservación | Rutia no guarda registros con datos personales; las cachés solo contienen trazados de carretera y resultados agregados de la evaluación |

### Si se usara con datos reales

- **Base jurídica**: los datos de clientes, ejecución del contrato de suministro (art. 6.1.b RGPD); los de conductores, la relación laboral y las obligaciones legales de tiempos de conducción y descanso (art. 6.1.b y 6.1.c, Reglamento CE 561/2006).
- **Información a los conductores**: el cuadrante asigna rutas según las normas de conducción, no según su comportamiento ni su rendimiento; deben saberlo, y un responsable humano aprueba el plan.
- **Registro de actividades** (art. 30) y **encargados del tratamiento** (art. 28) si se usan servicios externos de mapas o rutas con datos reales.
- La valoración final corresponde al delegado de protección de datos de la empresa; este análisis no es asesoramiento jurídico.

## 5. Servicios externos

| Servicio | Cuándo se usa | Qué recibe | Cómo evitarlo |
| --- | --- | --- | --- |
| OSRM público (`routing.openstreetmap.de`) | Al abrir un camino que no está guardado (por ejemplo, la alternativa de **Comparar**), si `RUTIA_OSRM` no es `0` | Coordenadas de los destinos | La caché está versionada: con `RUTIA_OSRM=0` no se llama nunca. En producción, OSRM propio (`RUTIA_OSRM_URL`) |
| Teselas de OpenStreetMap | Al ver el mapa sin token de Mapbox | La zona del mapa que se mira y la IP | Base cartográfica local sin conexión |
| Mapbox | Solo con token | La zona del mapa y la IP | Es opcional |
| Google Maps (enlace) | Solo si el usuario pulsa «Abrir en Google Maps» en Rutas → Comparar | Las coordenadas de la base y de las paradas de esa ruta, en la URL, y la IP | No pulsarlo. Se abre en una pestaña nueva con `rel="noopener noreferrer"`: Google no recibe la dirección de Rutia |

Ningún servicio externo recibe clientes, pedidos, importes ni conductores.

## 6. Uso responsable del modelo

- **Una persona decide.** Rutia propone el plan; el jefe de tráfico lo revisa y lo aprueba.
- **Explicable.** Cada decisión se puede seguir: pasos del modelo, coste en cada fase, normas con su peor caso medido y supuestos visibles (RNF-13).
- **Honesto con sus límites.** La evaluación dice lo que no demuestra, y el aprendizaje avisa de que su mejora aún no es significativa.
- **Seguridad vial por diseño.** Las normas de conducción, descanso y trabajo son restricciones, no preferencias: el modelo no propone una ruta que las incumpla, y si un escenario lo hace inevitable lo marca.
- **No es un sistema de alto riesgo** del Reglamento de IA (UE 2024/1689) en su uso previsto: optimiza rutas y no evalúa ni clasifica personas. Si se usara para valorar el rendimiento de los conductores, habría que revisarlo (anexo III, punto 4).

## 7. Para llevarlo a producción

Rutia está pensada para un solo usuario en su ordenador. Para servirla a varios usuarios por red harían falta:

| Prioridad | Medida |
| --- | --- |
| Alta | **Autenticación** con el directorio de la empresa (OIDC / SSO) y roles: consultar, planificar, administrar |
| Alta | **HTTPS** en un *proxy* inverso (Caddy, Nginx) y HSTS |
| Alta | **CORS** limitado al dominio de la web si se separan origen de API y web |
| Media | **Content-Security-Policy** con los orígenes de teselas y de Mapbox |
| Media | **Límite de peticiones** en `/escenarios/*`, `/flota` e `/incertidumbre`, que son las que más calculan |
| Media | **Registro de auditoría** de quién genera, importa o aprueba cada plan, sin datos personales |
| Media | **Análisis de dependencias** en CI (`npm audit`, `pip-audit`) y actualizaciones periódicas |
| Baja | OSRM y teselas propios para no enviar coordenadas fuera |
| Baja | Copias de seguridad de los datos y de las cachés |

## 8. Cómo se verifica

| Control | Prueba |
| --- | --- |
| Cabeceras de seguridad | `test_rnf_cabeceras_de_seguridad` y comprobación manual de las cuatro cabeceras |
| Límites de entrada | `test_rnf_limites_de_entrada`, `test_what_if_simulation` (422), `test_rf05_…` (velocidad fuera de rango), `test_rf04_flota_minima_e_inversion` (objetivo 0) |
| Rechazo de filas inválidas | `test_rf03_la_importacion_rechaza_filas_invalidas_con_motivo` y aceptación A8 |
| Errores traducidos sin trazas | `test_progress_and_errors` |
| Sin datos de contacto en la API | Búsqueda de CIF, teléfonos y correos en las respuestas de `/api/calidad` y `/api/pedidos/{id}`: ninguno |
| Sin red | Todas las pruebas corren con `RUTIA_OSRM=0` |

Comprobación manual de las cabeceras:

```powershell
curl.exe -s -D - -o NUL http://127.0.0.1:8000/api/resumen
```

```
cache-control: no-store
x-content-type-options: nosniff
x-frame-options: DENY
referrer-policy: strict-origin-when-cross-origin
```
