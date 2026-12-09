# Capa gold: destinos con coordenadas validadas

Generada con `backend/scripts/build_data.py` a partir de `silver/destinos.parquet`.

## Qué se comprueba

Cada destino se cruza con los límites municipales oficiales de Eurostat GISCO (LAU 2024, escala 1:1M,
© EuroGeographics). Un punto es válido si cae en un municipio de su provincia. Se admite un margen de
0.5 km junto a la costa, porque la línea de costa está generalizada.

## Qué se corrige

Los puntos en el mar, fuera de España o en otra provincia se recolocan en el municipio de su provincia
con al menos 1000 habitantes (padrón INE) más cercano al punto original. Se usa el
centroide del término municipal. Las coordenadas originales se conservan en `lat_original` y `lon_original`.

## Resultado

- Destinos revisados: 1500
- Válidos: 1484
- Corregidos: 16 (4 con pedidos)

| Destino | Provincia | Problema | Nueva ubicación | Desplazamiento (km) | Con pedido |
|---|---|---|---|---|---|
| 107 | Castellón | Cae en Puertomingalvo (Teruel), no en Castellón | Atzeneta del Maestrat | 18.5 | no |
| 220 | Ourense | Cae en Pantón (Lugo), no en Ourense | Nogueira de Ramuín | 6.1 | no |
| 248 | Castellón | Cae en Mosqueruela (Teruel), no en Castellón | Vilafranca / Villafranca del Cid | 11.3 | sí |
| 389 | Castellón | Cae en Mosqueruela (Teruel), no en Castellón | Vilafranca / Villafranca del Cid | 6.1 | no |
| 424 | Álava | Cae en Condado de Treviño (Burgos), no en Álava | Vitoria-Gasteiz | 8.5 | sí |
| 483 | Castellón | Cae en Mosqueruela (Teruel), no en Castellón | Vilafranca / Villafranca del Cid | 7.2 | no |
| 698 | Tarragona | Cae en Pobla de Cérvoles, La (Lleida), no en Tarragona | Flix | 27.9 | no |
| 745 | Tarragona | Cae en Juncosa (Lleida), no en Tarragona | Flix | 22.6 | no |
| 786 | Pontevedra | Cae en Irixo, O (Ourense), no en Pontevedra | Lalín | 17.0 | no |
| 800 | Álava | Cae en Condado de Treviño (Burgos), no en Álava | Vitoria-Gasteiz | 11.6 | sí |
| 847 | Álava | Cae en Condado de Treviño (Burgos), no en Álava | Vitoria-Gasteiz | 11.5 | no |
| 925 | Ourense | Cae en Pantón (Lugo), no en Ourense | Nogueira de Ramuín | 6.4 | no |
| 1019 | Ourense | Cae en Sober (Lugo), no en Ourense | Nogueira de Ramuín | 12.3 | sí |
| 1348 | Ourense | Cae en Sober (Lugo), no en Ourense | Nogueira de Ramuín | 8.4 | no |
| 1376 | Castellón | Cae en Mosqueruela (Teruel), no en Castellón | Vilafranca / Villafranca del Cid | 14.0 | no |
| 1442 | Ourense | Cae en Sober (Lugo), no en Ourense | Castro Caldelas | 10.5 | no |

Todos los destinos llevan además `municipio` y `cod_ine_municipio`: el municipio real donde cae el punto.
Las direcciones y ciudades de la BBDD ("Calle 1", "Ciudad 1") son inventadas y no se tocan.
