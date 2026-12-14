# Guía rápida de Rutia

Una página para tener a mano. El detalle está en el [manual de uso](2-manual-de-uso.md).

## Abrir y cerrar

| | |
| --- | --- |
| **Abrir** | En la carpeta `Proyecto-1`, escribe la orden de abajo y abre <http://127.0.0.1:8000/> |
| **Cerrar** | `Ctrl` + `C` en la terminal |
| **Sin instalar** | <https://marcmunta.github.io/Proyecto-1/> |

```powershell
uv run --directory backend uvicorn app.api:app --host 127.0.0.1 --port 8000
```

## Qué hay en cada pantalla

| Pantalla | Responde a |
| --- | --- |
| **Plan** | ¿Qué camión sale hoy y con qué? |
| **Planificador IA** | ¿Cómo lo ha decidido? ¿Y si cambia un precio? |
| **Escenarios** | ¿Y con otros pedidos? |
| **Evaluación** | ¿Me puedo fiar del modelo? |
| **Rutas** | ¿Por dónde va y dónde para? |
| **Pedidos** | ¿Cuándo llega y con cuánta vida útil? |
| **Productos** | ¿Cuánto tarda en fabricarse y cuánto dura? |
| **Calidad de datos** | ¿Qué estaba mal en los datos? |

## Cinco tareas de cada día

| Quiero… | Haz esto |
| --- | --- |
| Ver las salidas de hoy | **Plan** → registro de salidas; debajo, el bloque **Hoy** con las entregas |
| Ver una ruta en el mapa | **Rutas** → elige la ruta → pulsa una parada |
| Saber cuándo llega un pedido | **Pedidos** → busca el cliente o el código → ábrelo |
| Probar otro precio del gasóleo | **Planificador IA** → **Probar un escenario** → cambia el precio → **Calcular escenario** |
| Planificar mis pedidos | **Escenarios** → **Importar escenario real** → **Descargar plantilla CSV**, rellénala y súbela |

## Colores del Plan

| Color | Significa |
| --- | --- |
| Violeta lleno | En ruta |
| Solo contorno | Programada |
| Verde | Completada |
| Línea roja | Ahora |

## Cuatro números para entender el plan

| Número | Qué quiere decir |
| --- | --- |
| **33 palets** | Lo que cabe en un camión |
| **66,7 %** | Vida útil mínima que debe quedar al entregar |
| **4 h 30** | Lo máximo al volante sin pausa |
| **11 de 11** | Normas que cumple el plan |

## Si algo va mal

| Pasa esto | Haz esto |
| --- | --- |
| «No se han podido cargar los datos» | Comprueba que la terminal sigue abierta y pulsa **Reintentar** |
| Ves la versión antigua | `Ctrl` + `F5` |
| El CSV da errores | Corrige las filas de la tabla y súbelo otra vez |
| Otra cosa | [Problemas al instalar](1-instalacion-y-despliegue.md#11-si-algo-falla) · [Problemas al usar](2-manual-de-uso.md#12-problemas-frecuentes) |
