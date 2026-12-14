# Manual de instalación y despliegue

Cómo poner Rutia en marcha: en tu ordenador (unos 10 minutos) o en un servidor para toda la oficina.

> **Solo quieres verla.** Abre la [demo en línea](https://marcmunta.github.io/Proyecto-1/). No hay que instalar nada.

## Índice

1. [¿Qué opción necesito?](#1-qué-opción-necesito)
2. [Qué hace falta](#2-qué-hace-falta)
3. [Instalar](#3-instalar)
4. [Arrancar y comprobar](#4-arrancar-y-comprobar)
5. [Modo desarrollo](#5-modo-desarrollo)
6. [Desplegar en un servidor](#6-desplegar-en-un-servidor)
7. [Configuración](#7-configuración)
8. [Actualizar y volver atrás](#8-actualizar-y-volver-atrás)
9. [Plan de mantenimiento](#9-plan-de-mantenimiento)
10. [Publicar la demo en línea](#10-publicar-la-demo-en-línea)
11. [Si algo falla](#11-si-algo-falla)
12. [Desinstalar](#12-desinstalar)
13. [Palabras que salen aquí](#13-palabras-que-salen-aquí)

---

## 1. ¿Qué opción necesito?

```mermaid
flowchart TD
    Q{"¿Para qué<br/>la quieres?"}
    Q -->|"Echar un vistazo"| A["<b>Demo en línea</b><br/>nada que instalar"]
    Q -->|"Usarla en mi ordenador"| B["<b>Instalación local</b><br/>apartados 2, 3 y 4"]
    Q -->|"Cambiar el código"| C["<b>Modo desarrollo</b><br/>apartado 5"]
    Q -->|"Que la use toda la oficina"| D["<b>Servidor</b><br/>apartado 6"]
    classDef clave fill:#4a2a86,stroke:#4a2a86,color:#ffffff
    class B clave
```

| Opción | ¿Calcula planes nuevos? | ¿Quién la ve? | Tiempo |
| --- | --- | --- | --- |
| Demo en línea | No, enseña resultados ya calculados | Cualquiera | 0 min |
| **Instalación local** | Sí | Solo tú | 10 min |
| Modo desarrollo | Sí | Solo tú | 10 min |
| Servidor | Sí | Tu equipo, con contraseña | Medio día |

## 2. Qué hace falta

| Programa | Versión | Para qué |
| --- | --- | --- |
| [Git](https://git-scm.com/) | Cualquiera reciente | Descargar el proyecto |
| [Node.js](https://nodejs.org/) | La LTS actual (mínimo 20.19 o 22.12) | Construir la web |
| [uv](https://docs.astral.sh/uv/) | Cualquiera reciente | Instalar Python y las piezas del modelo |

No instales Python aparte: si falta, **uv** lo descarga solo.

| Equipo | Mínimo |
| --- | --- |
| Disco | 1,2 GB libres |
| Memoria | 1 GB libre (Rutia usa entre 250 y 500 MB) |
| Internet | Solo para instalar. Después funciona sin conexión |
| Navegador | Chrome, Edge, Firefox o Safari actual |

**Windows.** Abre PowerShell y pega estas líneas, una a una:

```powershell
winget install --id Git.Git -e
```

```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

```powershell
winget install --id astral-sh.uv -e
```

Al terminar, **cierra PowerShell y ábrelo otra vez**. Si no, no encontrará los programas nuevos.

**macOS** (con [Homebrew](https://brew.sh/)): `brew install git node uv`

**Linux**: Git desde tu distribución, Node.js LTS desde [nodejs.org](https://nodejs.org/) y uv con `curl -LsSf https://astral.sh/uv/install.sh | sh`.

> Los pasos de este manual están probados desde cero en Windows 11 y en Ubuntu 24.04. En macOS deberían ser los mismos que en Linux, pero no se han probado.

## 3. Instalar

```mermaid
flowchart LR
    A["<b>1</b><br/>Descargar"] --> B["<b>2</b><br/>Modelo<br/><i>uv sync</i>"] --> C["<b>3</b><br/>Piezas de la web<br/><i>npm ci</i>"] --> D["<b>4</b><br/>Construir la web<br/><i>npm run build</i>"] --> E(["Lista"])
    classDef fin fill:#2a673b,stroke:#2a673b,color:#ffffff
    class E fin
```

Solo se hace una vez. En macOS y Linux escribe `npm` donde pone `npm.cmd`.

**Paso 1. Descargar el proyecto** y entrar en su carpeta:

```powershell
git clone https://github.com/MarcMunta/Proyecto-1.git
```

```powershell
cd Proyecto-1
```

**Paso 2. Preparar el modelo** (ocupa unos 350 MB):

```powershell
uv sync --directory backend
```

✔ Bien si termina con una lista de líneas que empiezan por `+`.

**Paso 3. Descargar las piezas de la web**:

```powershell
npm.cmd ci
```

✔ Bien si dice `added … packages`.

**Paso 4. Construir la web**:

```powershell
npm.cmd run build
```

✔ Bien si acaba en `✓ built in …` y aparece una carpeta `dist`. Los avisos amarillos de `"use client"` son normales.

Con una buena conexión, los cuatro pasos tardan menos de 5 minutos.

## 4. Arrancar y comprobar

**Arrancar** (esto es lo único que harás cada día, desde la carpeta `Proyecto-1`):

```powershell
uv run --directory backend uvicorn app.api:app --host 127.0.0.1 --port 8000
```

Espera a leer `Uvicorn running on http://127.0.0.1:8000`. Tarda unos 10 segundos.

**Usar**: abre <http://127.0.0.1:8000/>. Deja la terminal abierta mientras la uses.

**Parar**: pulsa `Ctrl` + `C` en la terminal.

### Qué pasa al arrancar

```mermaid
sequenceDiagram
    actor T as Tú
    participant S as Rutia
    participant D as Archivos del proyecto
    T->>S: Arrancar
    S->>D: Lee pedidos, productos y destinos
    S->>D: Lee las distancias por carretera
    S-->>T: «Uvicorn running…»
    T->>S: Abres la web
    S->>S: Calcula el plan (menos de 1 s)
    S-->>T: 45 rutas para 133 pedidos
```

### Lista de comprobación

| Mira | Debe salir |
| --- | --- |
| <http://127.0.0.1:8000/api/salud> | `{"estado":"ok","matriz":"osrm","pedidos":133}` |
| Pantalla **Plan** | 45 rutas para 133 pedidos |
| **Planificador IA** | «Mejorar las paradas»: 67.511 € |
| **Rutas** → R-42 | El camino sigue la carretera, no es una línea recta |
| **Evaluación** | «Da el plan más barato en 26 de 30 escenarios» |

Para una comprobación completa, pasa las pruebas automáticas (medio minuto):

```powershell
$env:RUTIA_OSRM="0"; uv run --directory backend pytest
```

✔ Bien si acaba en `54 passed`. Cierra después esa terminal para que la variable no se quede puesta.

Ya está. Sigue con el [manual de uso](2-manual-de-uso.md).

## 5. Modo desarrollo

Solo si vas a **cambiar el código de la web**: cada cambio se ve al momento, sin volver a construir.

```mermaid
flowchart LR
    B["Navegador"] --> V["<b>Terminal 2</b><br/>Web · puerto 5173"]
    V -->|"/api"| U["<b>Terminal 1</b><br/>Modelo · puerto 8000"]
```

Terminal 1:

```powershell
uv run --directory backend uvicorn app.api:app --host 127.0.0.1 --port 8000
```

Terminal 2:

```powershell
npm.cmd run dev
```

Abre <http://127.0.0.1:5173/>. La lista de llamadas a la API está en <http://127.0.0.1:8000/docs>.

## 6. Desplegar en un servidor

Para que varias personas la usen desde su navegador.

```mermaid
flowchart LR
    P["<b>Navegador</b><br/>del equipo"] -->|"HTTPS"| C
    subgraph S["Servidor Linux"]
        C["<b>Caddy</b><br/>contraseña"] -->|"puerto 8000"| R["<b>Rutia</b><br/>web + modelo"]
    end
    R -.->|"opcional"| O["<b>OSRM</b><br/>carreteras"]
    classDef clave fill:#4a2a86,stroke:#4a2a86,color:#ffffff
    class R clave
```

> ⚠️ **Rutia no tiene usuarios ni contraseña propios.** Quien llegue al puerto 8000 lo ve todo. Por eso Rutia escucha solo dentro del servidor y delante va un programa (aquí, Caddy) que pide contraseña. No abras nunca el puerto 8000 a internet.

### Plan de despliegue

| Fase | Qué se hace | Quién | Tiempo orientativo | Listo cuando… |
| --- | --- | --- | --- | --- |
| 1. Preparar | Servidor Ubuntu con 2 GB de memoria y 5 GB de disco; nombre de dominio | Informática | 1 h | Entras al servidor por SSH |
| 2. Instalar | Pasos 1 a 3 | Informática | 30 min | Existe `/opt/rutia/app/dist` |
| 3. Servicio | Paso 4 | Informática | 15 min | `/api/salud` responde `ok` |
| 4. Acceso | Paso 5: HTTPS y contraseña | Informática | 30 min | La web pide contraseña y sale el candado |
| 5. Probar | Lista del apartado 4 desde otro ordenador | Jefe de tráfico | 30 min | Todo sale como en la tabla |
| 6. Formar | Hacer con el equipo el [plan de 30 minutos](2-manual-de-uso.md#plan-para-aprender-rutia-en-30-minutos) | Jefe de tráfico | 1 h | Cada persona acierta los cinco ejercicios |

**Si algo sale mal**, se vuelve a la versión anterior: apartado [8](#8-actualizar-y-volver-atrás).

### Paso 1. Usuario y herramientas

```bash
sudo adduser --system --group --home /opt/rutia rutia
```

```bash
curl -LsSf https://astral.sh/uv/install.sh | sudo env UV_INSTALL_DIR=/usr/local/bin sh
```

### Paso 2. Proyecto y modelo

```bash
sudo -H -u rutia git clone https://github.com/MarcMunta/Proyecto-1.git /opt/rutia/app
```

```bash
cd /opt/rutia/app/backend && sudo -H -u rutia uv sync --no-dev
```

### Paso 3. La web

Ubuntu 24.04 trae un Node.js demasiado antiguo. Lo más fácil es construir la web en tu ordenador (apartado 3) y copiar la carpeta `dist`:

```bash
scp -r dist tu-usuario@tu-servidor:/tmp/rutia-dist
```

Y en el servidor:

```bash
sudo cp -r /tmp/rutia-dist /opt/rutia/app/dist
```

### Paso 4. Que arranque sola

Crea el archivo `/etc/systemd/system/rutia.service`:

```ini
[Unit]
Description=Rutia
After=network-online.target
Wants=network-online.target

[Service]
User=rutia
WorkingDirectory=/opt/rutia/app/backend
Environment=RUTIA_OSRM=1
ExecStart=/opt/rutia/app/backend/.venv/bin/uvicorn app.api:app --host 127.0.0.1 --port 8000
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/rutia/app/backend/data

[Install]
WantedBy=multi-user.target
```

Actívalo y compruébalo:

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now rutia
```

```bash
curl http://127.0.0.1:8000/api/salud
```

Si Rutia se cierra por un error, vuelve a arrancar sola a los 5 segundos. Usa **un solo proceso** (sin `--workers`): cada proceso extra repite los cálculos y ocupa otros 250 a 500 MB.

### Paso 5. HTTPS y contraseña

Instala [Caddy](https://caddyserver.com/docs/install) 2.8 o posterior, que consigue el certificado solo. Antes, apunta tu dominio al servidor y abre los puertos 80 y 443.

Crea la contraseña cifrada:

```bash
caddy hash-password
```

Pon esto en `/etc/caddy/Caddyfile`, con tu dominio y el resultado anterior:

```text
rutia.tu-empresa.es {
    basic_auth {
        trafico PEGA_AQUI_LA_CONTRASEÑA_CIFRADA
    }
    reverse_proxy 127.0.0.1:8000
}
```

```bash
sudo systemctl reload caddy
```

> Los pasos 1 a 4 están probados en Ubuntu 24.04. El paso 5 es un ejemplo: no se ha probado con un dominio real.

### Solo para una prueba en la oficina

Sin servidor, desde un ordenador de la red:

```powershell
uv run --directory backend uvicorn app.api:app --host 0.0.0.0 --port 8000
```

Windows preguntará si permites el acceso: acepta **solo redes privadas**. Los demás abren `http://IP-de-tu-ordenador:8000` (tu IP sale con `ipconfig`). No hay contraseña ni cifrado: apágala al acabar.

### Antes de usarla con datos reales

La lista completa está en [Seguridad y privacidad](../docs/seguridad-privacidad.md#7-para-llevarlo-a-producción). Lo imprescindible:

- [ ] HTTPS y contraseña funcionando.
- [ ] Puerto 8000 cerrado desde fuera.
- [ ] Actualizaciones de seguridad del servidor activadas.
- [ ] Visto bueno de quien lleve la protección de datos.

## 7. Configuración

Rutia funciona sin tocar nada. Esto es opcional:

| Ajuste | Dónde | Para qué |
| --- | --- | --- |
| `RUTIA_OSRM=0` | Variable de entorno | No usar internet nunca. Los caminos que no estén guardados salen en línea recta |
| `RUTIA_OSRM_URL` | Variable de entorno | Usar tu propio servidor de carreteras OSRM |
| `VITE_MAPBOX_ACCESS_TOKEN` | Archivo `.env.local` | Mapa en 3D con Mapbox |
| `--port 8080` | Orden de arranque | Cambiar el puerto si el 8000 está ocupado |

**Poner una variable** en PowerShell, antes de arrancar:

```powershell
$env:RUTIA_OSRM="0"
```

En el servidor se cambia la línea `Environment=` del servicio y se reinicia.

**Mapa 3D.** Crea `.env.local` en la carpeta del proyecto con una línea, `VITE_MAPBOX_ACCESS_TOKEN=pk.…`, y vuelve a hacer el paso 4 de la instalación. Usa solo un token **público** (empieza por `pk.`), limítalo a tu dominio en la web de Mapbox y no lo subas a GitHub. Sin token se usa OpenStreetMap.

**Costes, camiones y conductores** no se configuran aquí: se cambian en la web, en **Planificador IA → Probar un escenario**.

### Qué funciona sin internet

| Pieza | Sin conexión |
| --- | --- |
| Plan, rutas por carretera, navegación, pedidos, escenarios y evaluación | ✔ Igual |
| Fondo del mapa | Base sencilla, sin calles |
| **Comparar** con un navegador | Las mismas cifras; el otro camino se dibuja recto si nunca se ha abierto con internet |
| Abrir en Google Maps | ✘ Necesita internet |

## 8. Actualizar y volver atrás

```mermaid
flowchart LR
    A["Apunta la versión<br/>que tienes"] --> B["Actualiza"] --> C{"¿Pasa la lista de<br/>comprobación?"}
    C -->|Sí| D(["Listo"])
    C -->|No| E["Vuelve a la<br/>versión apuntada"] --> F["Avisa del fallo"]
    classDef fin fill:#2a673b,stroke:#2a673b,color:#ffffff
    class D fin
```

**1. Apunta la versión actual** (las siete letras y números del principio):

```powershell
git log --oneline -1
```

**2. Para Rutia y actualiza**:

```powershell
git pull
```

```powershell
uv sync --directory backend
```

```powershell
npm.cmd ci
```

```powershell
npm.cmd run build
```

**3. Arranca** y pasa la [lista de comprobación](#lista-de-comprobación).

**Volver atrás.** Cambia `c2dc79f` por la versión que apuntaste y repite `uv sync`, `npm ci` y `npm run build`:

```powershell
git switch --detach c2dc79f
```

Para volver a la última versión: `git switch main` y otra vez los mismos tres pasos.

**En el servidor** es lo mismo, con su usuario. Copia antes la `dist` nueva a `/tmp/rutia-dist` (paso 3 del apartado 6):

```bash
cd /opt/rutia/app && sudo -H -u rutia git pull && cd backend && sudo -H -u rutia uv sync --no-dev
```

```bash
sudo rm -r /opt/rutia/app/dist && sudo cp -r /tmp/rutia-dist /opt/rutia/app/dist && sudo systemctl restart rutia
```

## 9. Plan de mantenimiento

| Cada cuánto | Qué | Cómo |
| --- | --- | --- |
| Cada día | Ver que responde | Abre la web o `/api/salud` |
| Cada semana | Mirar errores (servidor) | `journalctl -u rutia --since "7 days ago"` |
| Cada mes | Actualizar | Apartado 8 |
| Cada mes | Buscar piezas con fallos conocidos | `npm.cmd audit` |
| Si cambian los pedidos | Que el modelo aprenda de nuevo | `uv run --directory backend python scripts/aprender.py` y reiniciar |

Después de volver a aprender, algunas rutas pueden cambiar. La primera vez que se abran hará falta internet para descargar su camino.

### Copias de seguridad

Casi todo está en GitHub. Guarda aparte solo lo que cambies tú:

| Guarda | Si… |
| --- | --- |
| `.env.local` | Usas Mapbox (en un sitio privado) |
| `bbdd/` | Has cambiado los datos |
| `backend/data/aprendizaje.json` | Has vuelto a entrenar el modelo |

Los escenarios y los CSV importados **no se guardan**: viven en memoria y se pierden al parar Rutia. Conserva tus CSV.

## 10. Publicar la demo en línea

Solo para quien mantiene el proyecto. La demo es una copia fija: **no se actualiza sola** al subir cambios a `main`.

```mermaid
flowchart LR
    M["<b>main</b><br/>el proyecto"] -->|"git merge"| D["<b>demo/github-pages</b><br/>+ resultados guardados"] -->|"build:pages"| G["<b>gh-pages</b><br/>web ya construida"] -->|"GitHub"| W(["Demo en línea"])
```

1. Con Rutia arrancada, pasa los cambios y comprueba que los resultados guardados coinciden con el modelo:

   ```powershell
   git switch demo/github-pages
   git merge main
   npm.cmd ci
   node scripts/verify_demo_api.mjs --api http://127.0.0.1:8000
   ```

   Debe decir que las respuestas son iguales que las de la API. Si no, regenéralas con `uv run --no-project python scripts/snapshot_api.py`, revisa y haz un commit.

2. Construye la demo y súbela:

   ```powershell
   npm.cmd run build:pages
   git push origin demo/github-pages
   git worktree add --no-checkout --detach ../rutia-pages origin/gh-pages
   git -C ../rutia-pages --work-tree="$PWD/dist" add -A .
   git -C ../rutia-pages commit -m "Deploy Rutia static demo"
   git -C ../rutia-pages push origin HEAD:gh-pages
   git worktree remove --force ../rutia-pages
   git switch main
   ```

3. Espera un par de minutos y abre la demo con `Ctrl` + `F5`. Si GitHub marca la publicación en rojo («try again later»), entra en la pestaña **Actions** y pulsa **Re-run jobs**.

Al volver a `main`, repite `npm.cmd run build`: la carpeta `dist` se ha quedado con la demo.

## 11. Si algo falla

```mermaid
flowchart LR
    A{"¿Dice «Uvicorn<br/>running»?"}
    A -->|No| A1["¿Puerto en uso?<br/>usa --port 8080.<br/>Si no, repite uv sync"]
    A -->|Sí| C{"¿Se abre<br/>la web?"}
    C -->|No| C1["«Not Found»: haz<br/>npm run build y reinicia.<br/>No conecta: usa http"]
    C -->|Sí| D{"¿Salen<br/>los datos?"}
    D -->|No| D1["Abre /api/salud y<br/>pulsa Reintentar"]
    D -->|Sí| E(["Todo bien"])
    classDef fin fill:#2a673b,stroke:#2a673b,color:#ffffff
    class E fin
```

| Mensaje o síntoma | Causa | Solución |
| --- | --- | --- |
| `uv`, `git` o `node` «no se reconoce» | La terminal es anterior a la instalación | Cierra y abre PowerShell |
| «la ejecución de scripts está deshabilitada» con `npm` | PowerShell bloquea `npm.ps1` | Escribe `npm.cmd` |
| `[Errno 10048]` o `address already in use` | Otro programa usa el puerto 8000 | Cierra la otra Rutia o usa `--port 8080` |
| `{"detail":"Not Found"}` al abrir la web | No existe `dist`, o se creó con Rutia ya arrancada | `npm.cmd run build` y reinicia |
| La web sale con la versión anterior | No se ha vuelto a construir | `npm.cmd run build`, reinicia y `Ctrl` + `F5` |
| Vite pide una versión más nueva de Node.js | Node.js antiguo | Instala la versión LTS |
| El mapa sale sin calles | No hay internet | Es normal; el plan funciona igual |
| Las rutas salen en línea recta | Camino sin guardar y sin internet | Conéctate y vuelve a abrir la ruta |
| Evaluación tarda alrededor de un minuto | Se calcula la primera vez | Espera; después se abre al instante |
| En el servidor no arranca | Varias | `journalctl -u rutia -n 50` |

Los problemas **usando** la web están en el [manual de uso](2-manual-de-uso.md#12-problemas-frecuentes).

## 12. Desinstalar

Para Rutia y borra la carpeta `Proyecto-1`. Si no usas uv o Node.js para otra cosa, quítalos desde **Configuración → Aplicaciones**.

En el servidor, además:

```bash
sudo systemctl disable --now rutia && sudo rm /etc/systemd/system/rutia.service
```

## 13. Palabras que salen aquí

| Palabra | Qué es |
| --- | --- |
| **Terminal** | Ventana donde se escriben órdenes (PowerShell en Windows) |
| **Servidor** | Ordenador siempre encendido al que se conectan los demás |
| **API** | La parte de Rutia que calcula y responde a la web |
| **Puerto** | Número de «puerta» de un programa en el ordenador; Rutia usa la 8000 |
| **`dist`** | Carpeta con la web ya construida |
| **HTTPS** | Conexión cifrada, la del candado del navegador |
| **OSRM** | Servicio gratuito que calcula caminos por carretera con OpenStreetMap |
