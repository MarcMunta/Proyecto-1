# Manual de Rutia

Todo lo necesario para instalar, desplegar y usar Rutia.

```mermaid
flowchart LR
    Q{"¿Qué quieres<br/>hacer?"}
    Q -->|"Ponerla en marcha"| A["<b>1. Instalación<br/>y despliegue</b>"]
    Q -->|"Aprender a usarla"| B["<b>2. Manual de uso</b>"]
    Q -->|"Recordar algo rápido"| C["<b>3. Guía rápida</b>"]
    Q -->|"Solo verla"| D["<b>Demo en línea</b>"]
    classDef doc fill:#4a2a86,stroke:#4a2a86,color:#ffffff
    class A,B,C doc
```

| Documento | Para quién | Qué trae | PDF |
| --- | --- | --- | --- |
| [1. Instalación y despliegue](1-instalacion-y-despliegue.md) | Quien la instala | Requisitos, instalación paso a paso, servidor, plan de despliegue, actualización, vuelta atrás y mantenimiento | [PDF](pdf/1-instalacion-y-despliegue.pdf) |
| [2. Manual de uso](2-manual-de-uso.md) | Quien la usa | Las ocho pantallas con capturas, ejemplos con cifras reales y problemas frecuentes | [PDF](pdf/2-manual-de-uso.pdf) |
| [3. Guía rápida](3-guia-rapida.md) | Todos | Una hoja para imprimir | [PDF](pdf/3-guia-rapida.pdf) |

**Demo en línea, sin instalar nada:** <https://marcmunta.github.io/Proyecto-1/>

## En qué orden

```mermaid
flowchart LR
    A["Mira la demo<br/><i>5 min</i>"] --> B["Instala<br/><i>10 min</i>"] --> C["Pasa la lista de<br/>comprobación<br/><i>5 min</i>"] --> D["Lee la guía rápida<br/><i>5 min</i>"] --> E["Consulta el manual<br/>cuando haga falta"]
```

Los PDF son una copia para imprimir o entregar. Si hay alguna diferencia, vale el texto de esta carpeta.

La documentación técnica (arquitectura, modelo, pruebas, seguridad) está en [docs/](../docs/memoria.md).
