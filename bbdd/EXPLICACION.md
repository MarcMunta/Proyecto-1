# Limpieza de la base de datos BDIADelivery

## Qué hay en esta carpeta

```
BBDD/
├── BDIADelivery_MySQL/   datos originales (sin tocar)
├── Scripts/              scripts originales (sin tocar)
├── bronze/               datos en bruto, pasados a Parquet
├── silver/               datos limpios, en Parquet
└── EXPLICACION.md        este archivo
```

- **bronze**: las 6 tablas del archivo `.sql` tal como venían, sin cambiar nada. Todos los valores se guardan como texto. Cada fila lleva tres columnas extra para saber de dónde salió: `_source_file` (archivo), `_source_line` (línea del `.sql`) e `_ingested_at` (hora de carga).
- **silver**: las mismas tablas, limpias, con cada columna en su tipo (números, fechas, verdadero/falso). Son las que hay que usar para trabajar.

Los archivos Parquet se abren con pandas (`pd.read_parquet("silver/pedidos.parquet")`) o con DuckDB.

## Qué se ha hecho en la limpieza (bronze → silver)

### En todas las tablas
- Columnas renombradas a minúsculas con guiones bajos (`IdCliente` → `id_cliente`).
- Cada columna convertida a su tipo correcto.
- Textos sin espacios sobrantes.
- Búsqueda de nulos y de filas duplicadas: **no había ninguno**.
- Comprobación de que todas las relaciones entre tablas cuadran (todos los pedidos tienen un cliente y un destino que existen, etc.): **todas correctas**.

### Por tabla

| Tabla | Filas bronze → silver | Qué se ha hecho |
|---|---|---|
| provincias | 47 → 47 | Se añade `cod_ine_provincia` (código oficial de la provincia). |
| clientes | 500 → 500 | CIF, teléfono y email normalizados. Se añaden `cif_valido`, `telefono_valido` y `email_valido`. **El 90 % de los CIF no son válidos** (el dígito de control no cuadra): se conservan, pero quedan marcados. |
| destinos | 1.500 → 1.500 | **El 98,8 % de los códigos postales no corresponden a su provincia**, así que se han vaciado y marcado con `cp_valido = False` (el original sigue en bronze). Se quita la columna `Coordenadas` porque repetía la latitud y la longitud. Se añaden `pais_iso` (ES) y `coords_en_peninsula`. |
| productos | 10.000 → 10.000 | Se añade `categoria` (por ejemplo, "Yogur Natural 25" → "Yogur Natural"). Se añade `fabricacion_ge_caducidad`, que marca los productos que tardan en fabricarse lo mismo o más de lo que duran (10,7 %: ensaladas, gazpacho y leche). |
| pedidos | 133 → 133 | La fecha pasa a formato fecha. |
| lineas_pedido | 17.689 → **16.515** | El mismo producto aparecía varias veces dentro de un mismo pedido (1.174 líneas sobrantes, 6,6 %). **Se han juntado en una sola línea sumando las cantidades**, así que no se pierde ninguna unidad (819.617 en total antes y después). Se añaden `n_lineas_origen` (cuántas líneas se juntaron) y `supera_max_linea` (9 líneas pasan de 500 unidades al sumarse). |

### Lo que no se ha tocado y por qué
- **Clientes, destinos y productos sin pedidos** (77 %, 91 % y 90 %): se conservan porque son el catálogo y la cartera de clientes.
- **Cantidades muy altas** (4 % de las líneas): son válidas, están dentro del límite de 500.

### Problemas de los datos que no se pueden arreglar
- Todos los pedidos tienen **la misma fecha y hora** (25/11/2026 17:26:37).
- Solo hay destinos en **España**, aunque el enunciado pide también Portugal y Andorra.
- Las direcciones y ciudades son inventadas ("Calle 1", "Ciudad 1").
- No hay datos de vehículos ni de la ubicación del almacén de Mataró.

## Historial

Todo se hizo el 1 de diciembre de 2026 (horas de España).

| Hora | Qué se hizo |
|---|---|
| 17:34 | Revisión de la carpeta: qué contiene la base de datos y para qué sirve (práctica P1, rutas de reparto de IA DELIVERY SL). |
| 17:40 | Análisis de calidad de las 6 tablas, sin modificar nada: nulos, duplicados, formatos, relaciones entre tablas y coordenadas. |
| 17:50 | Plan de limpieza explicado y aprobado. |
| 17:57 | **Bronze**: el `.sql` se pasa a 6 archivos Parquet, sin cambiar ningún valor. |
| 18:00 | **Silver**: primera limpieza. Se comprueba con DuckDB que todo cuadra (33 comprobaciones, todas correctas). |
| 18:01 | Silver regenerado tras un ajuste en el formato de la fecha. |
| 18:01 | Prueba de seguridad: si una comprobación falla, el silver anterior no se sobrescribe. Funcionó. |
| 18:10 | Primera versión de la documentación. |
| Después | Todo se mueve a esta carpeta. Se dejan solo los datos (bronze y silver) y este archivo. Se quitan el código, los tests y los informes auxiliares. |
