"""Instantáneas de la API de Rutia para la demo estática (GitHub Pages).

Arranca la API local (o usa una ya en marcha con --api), descarga cada respuesta GET que usa la web
en español, inglés y catalán, y unos escenarios precalculados (del Planificador, de entrenamiento y
la plantilla CSV importada), y lo guarda todo en demo-api/. La web compilada con `npm run build:pages` lee esos ficheros en lugar de llamar a /api.

Uso, desde la raíz del proyecto (solo usa la biblioteca estándar de Python 3.10+):

    python scripts/snapshot_api.py                 # arranca la API con uv en un puerto libre
    python scripts/snapshot_api.py --api http://127.0.0.1:8000   # usa una API ya arrancada
    python scripts/snapshot_api.py --sin-osrm      # sin la caché de carreteras (RUTIA_OSRM=0)

Formato, sin pérdida (lo deshace src/demo/consultas.ts):
- una lista de objetos con las mismas claves → {"$cols": [claves], "$rows": [[valores], …]};
- un trazado (geometria, geometriaVuelta, path y cada línea de lineas) → {"$p6": polilínea con 6 decimales};
- el detalle de una ruta se guarda una vez (rutas/R-01.json) y, por idioma, solo las claves que
  cambian al traducir (en/rutas/R-01.json: paradas, alerta); los escenarios (escenarios/), igual;
- la comparación de cada ruta con un navegador (comparar/), la flota mínima, el riesgo y el
  aprendizaje no dependen del idioma;
- pedidos y productos no dependen del idioma: un listado completo (la web filtra, ordena y pagina)
  y un fichero por ficha (los productos sin pedidos se montan con su fila del listado).
Al terminar, scripts/verify_demo_api.mjs compara lo guardado con la API real.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
SALIDA = ROOT / "demo-api"
VERSION = 2
IDIOMAS = ("es", "en", "ca")
POR_IDIOMA = ("resumen", "rutas", "calidad", "conductores", "modelo", "evaluacion")
TRAZADOS = {"geometria", "geometriaVuelta", "path"}
LISTAS_DE_TRAZADOS = {"lineas"}

# Campos del formulario del Planificador (src/Planner.tsx) y la escala con la que se muestran.
CAMPOS = {"flota": 1, "conductores": 1, "palets_por_camion": 1, "unidades_por_palet": 1, "frescura_minima": 100,
          "precio_gasoleo": 1, "consumo_vacio_l_100km": 1, "consumo_lleno_l_100km": 1, "frio_l_h": 1,
          "coste_conductor_h": 1}

# Escenarios precalculados: cambios sobre el formulario por defecto, en las unidades que ve el usuario.
# Sus nombres están en src/Planner.tsx (T.presets). «actual» es el formulario sin tocar.
# coste_km y velocidad_kmh son los supuestos literales del enunciado (sin ellos se envían como null).
LITERAL = {"coste_km": 1.1, "velocidad_kmh": 70}
ESCENARIOS = [
    ("actual", {}),
    ("flota-7", {"flota": 7}),
    ("flota-12", {"flota": 12}),
    ("conductores-8", {"conductores": 8}),
    ("palets-24", {"palets_por_camion": 24}),
    ("frescura-90", {"frescura_minima": 90}),
    ("gasoleo-180", {"precio_gasoleo": 1.8}),
    ("conductor-32", {"coste_conductor_h": 32}),
    ("enunciado", LITERAL),
]

# Escenarios de entrenamiento: el formulario por defecto de src/Scenarios.tsx y los cambios de cada uno
# (sus nombres, en T.presets). El plazo objetivo no cambia el plan: la web lo aplica a la curva de flota.
PLAN_ESCENARIO = {"flota": 10, "conductores": 14, "objetivo_dias": 7, "coste_km": None, "velocidad_kmh": None}
GENERAR = {**PLAN_ESCENARIO, "pedidos": 500, "lineas_media": 100, "max_unidades": 500, "destinos_extra": 100,
           "semilla": 2026, "extranjeros": True}
ENTRENAMIENTO = [
    ("enunciado", {}),
    ("pedidos-1000", {"pedidos": 1000}),
    ("pedidos-100", {"pedidos": 100}),
    ("flota-40", {"flota": 40, "conductores": 56}),
    ("espana", {"extranjeros": False}),
    ("literal", LITERAL),
]


# ------------------------------------------------------------------------ API
class Api:
    def __init__(self, base: str):
        self.base = base.rstrip("/")

    def pedir(self, path: str, idioma: str = "es", cuerpo: dict | None = None) -> tuple[int, object]:
        data = None if cuerpo is None else json.dumps(cuerpo).encode()
        req = Request(f"{self.base}/api{path}", data=data, method="GET" if data is None else "POST",
                      headers={"Accept": "application/json", "Content-Type": "application/json",
                               "Accept-Language": idioma})
        try:
            with urlopen(req, timeout=900) as res:
                return res.status, json.loads(res.read().decode("utf-8"))
        except HTTPError as error:
            texto = error.read().decode("utf-8")
            return error.code, json.loads(texto) if texto else None

    def texto(self, path: str) -> str:
        with urlopen(f"{self.base}/api{path}", timeout=60) as res:
            return res.read().decode("utf-8")

    def get(self, path: str, idioma: str = "es"):
        status, body = self.pedir(path, idioma)
        if status != 200:
            raise RuntimeError(f"GET {path} [{idioma}] respondió {status}: {body}")
        return body


def puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def arrancar_api(sin_osrm: bool) -> tuple[subprocess.Popen, str]:
    uv = shutil.which("uv")
    if not uv:
        sys.exit("Hace falta uv (https://docs.astral.sh/uv/) para arrancar la API, o pasa --api con una ya en marcha.")
    port = puerto_libre()
    env = {**os.environ, **({"RUTIA_OSRM": "0"} if sin_osrm else {})}
    extra = ({"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if os.name == "nt" else {"start_new_session": True})
    proc = subprocess.Popen([uv, "run", "uvicorn", "app.api:app", "--host", "127.0.0.1", "--port", str(port)],
                            cwd=BACKEND, env=env, **extra)
    base = f"http://127.0.0.1:{port}"
    limite = time.monotonic() + 600
    while time.monotonic() < limite:
        if proc.poll() is not None:
            sys.exit(f"La API se ha parado al arrancar (código {proc.returncode}).")
        try:
            with urlopen(f"{base}/api/salud", timeout=5) as res:
                if res.status == 200:
                    return proc, base
        except (URLError, OSError):
            time.sleep(1)
    parar_api(proc)
    sys.exit("La API no ha arrancado en 10 minutos.")


def parar_api(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":  # uv lanza uvicorn en otro proceso: se cierra el árbol entero
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True, check=False)
    else:
        os.killpg(proc.pid, signal.SIGTERM)
    try:
        proc.wait(timeout=30)
    except subprocess.TimeoutExpired:
        proc.kill()


# ------------------------------------------------------------------- formato
def polilinea(puntos: list) -> str | None:
    """[[lon, lat], …] como polilínea de 6 decimales; None si algún valor no cabe sin pérdida."""
    if not puntos or not all(isinstance(p, list) and len(p) == 2
                             and all(type(v) in (int, float) for v in p) for p in puntos):
        return None
    enteros = []
    for punto in puntos:
        par = [round(v * 1e6) for v in punto]
        if any(n / 1e6 != v or abs(n) > 2**31 for n, v in zip(par, punto)):
            return None
        enteros.append(par)
    salida, previo = [], [0, 0]
    for par in enteros:
        for eje in (0, 1):
            delta, previo[eje] = par[eje] - previo[eje], par[eje]
            valor = ~(delta << 1) if delta < 0 else delta << 1
            while valor >= 0x20:
                salida.append(chr((0x20 | (valor & 0x1F)) + 63))
                valor >>= 5
            salida.append(chr(valor + 63))
    return "".join(salida)


def empaquetar(valor, clave: str | None = None):
    if isinstance(valor, dict):
        return {k: empaquetar(v, k) for k, v in valor.items()}
    if isinstance(valor, list):
        if clave in TRAZADOS and (linea := polilinea(valor)) is not None:
            return {"$p6": linea}
        if clave in LISTAS_DE_TRAZADOS and all(isinstance(x, list) for x in valor):
            return [empaquetar(x, "path") for x in valor]
        if len(valor) >= 2 and all(isinstance(x, dict) for x in valor):
            claves = list(valor[0])
            if all(list(x) == claves for x in valor):
                return {"$cols": claves, "$rows": [[empaquetar(x[k], k) for k in claves] for x in valor]}
        return [empaquetar(x) for x in valor]
    return valor


def decodificar(texto: str) -> list[list[float]]:
    puntos, previo, i = [], [0, 0], 0
    while i < len(texto):
        punto = []
        for eje in (0, 1):
            valor, desplazamiento = 0, 0
            while True:
                byte = ord(texto[i]) - 63
                i += 1
                valor |= (byte & 0x1F) << desplazamiento
                desplazamiento += 5
                if byte < 0x20:
                    break
            previo[eje] += ~(valor >> 1) if valor & 1 else valor >> 1
            punto.append(previo[eje] / 1e6)
        puntos.append(punto)
    return puntos


def desempaquetar(valor):
    if isinstance(valor, list):
        return [desempaquetar(x) for x in valor]
    if isinstance(valor, dict):
        if isinstance(valor.get("$p6"), str):
            return decodificar(valor["$p6"])
        if "$cols" in valor and "$rows" in valor:
            return [{c: desempaquetar(v) for c, v in zip(valor["$cols"], fila)} for fila in valor["$rows"]]
        return {k: desempaquetar(v) for k, v in valor.items()}
    return valor


def iguales(a, b) -> bool:
    """Igualdad estricta de JSON: además de valores, el orden de las claves (como lo vería la web)."""
    if isinstance(a, dict) and isinstance(b, dict):
        return list(a) == list(b) and all(iguales(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(iguales(x, y) for x, y in zip(a, b))
    return type(a) is type(b) and a == b or (isinstance(a, (int, float)) and isinstance(b, (int, float))
                                             and not isinstance(a, bool) and not isinstance(b, bool) and a == b)


escritos = {"ficheros": 0, "bytes": 0}


def guardar_texto(relativa: str, texto: str) -> None:
    destino = SALIDA / relativa
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(texto, encoding="utf-8", newline="\n")
    escritos["ficheros"] += 1
    escritos["bytes"] += len(texto.encode("utf-8"))


def guardar(relativa: str, datos) -> None:
    empaquetado = empaquetar(datos)
    if not iguales(desempaquetar(empaquetado), datos):
        raise AssertionError(f"El formato compacto pierde datos en {relativa}")
    guardar_texto(relativa, json.dumps(empaquetado, ensure_ascii=False, separators=(",", ":"), allow_nan=False))


# ---------------------------------------------------------------- instantánea
def valor_formulario(parametro: float, escala: int) -> float | int:
    """Lo que muestra el formulario: String(Math.round(valor * escala * 100) / 100)."""
    valor = math.floor(parametro * escala * 100 + 0.5) / 100
    return int(valor) if valor.is_integer() else valor


def cuerpo_formulario(formulario: dict) -> dict:
    """Lo que envía el formulario: Number(valor) / escala."""
    cuerpo = {}
    for clave, escala in CAMPOS.items():
        valor = formulario[clave] / escala
        cuerpo[clave] = int(valor) if float(valor).is_integer() else valor
    return {**cuerpo, **{clave: formulario.get(clave) for clave in LITERAL}}


def filas_csv(texto: str) -> list[dict]:
    """Las filas que envía la web al leer la plantilla (leerCsv de src/Scenarios.tsx)."""
    cabecera, *lineas = [linea.split(";") for linea in texto.strip().split("\n")]
    claves = [c.strip().lower() for c in cabecera]
    return [{c: v.strip() for c, v in zip(claves, linea, strict=True)} for linea in lineas]


def guardar_escenario(api: Api, eid: str, ruta: str, cuerpo: dict) -> None:
    """Escenario resuelto: los datos una vez y, por idioma, solo lo traducido (los tiempos, los primeros)."""
    respuestas = {}
    for idioma in IDIOMAS:
        status, respuestas[idioma] = api.pedir(ruta, idioma, cuerpo)
        if status != 200:
            raise RuntimeError(f"POST {ruta} ({eid}) [{idioma}] respondió {status}: {respuestas[idioma]}")
    base = respuestas["es"]
    guardar(f"escenarios/{eid}.json", base)
    for idioma in IDIOMAS[1:]:
        guardar(f"{idioma}/escenarios/{eid}.json",
                {k: v for k, v in respuestas[idioma].items() if k != "tiempos" and not iguales(v, base[k])})


def esperar_evaluacion(api: Api) -> None:
    limite = time.monotonic() + 1800
    while time.monotonic() < limite:
        status, body = api.pedir("/evaluacion")
        if status == 200:
            return
        if status != 202:
            raise RuntimeError(f"/evaluacion respondió {status}: {body}")
        print(f"  evaluación en curso: {body.get('progreso') if isinstance(body, dict) else body}", flush=True)
        time.sleep(5)
    raise RuntimeError("La evaluación no ha terminado en 30 minutos.")


def listado_completo(api: Api, recurso: str, orden: str) -> dict:
    """Todas las filas en el orden original del DataFrame (pedidos por id_pedido, productos por id_producto)."""
    primera = api.get(f"/{recurso}?{urlencode({'orden': orden, 'tamano': 200, 'pagina': 1})}")
    items = list(primera["items"])
    paginas = math.ceil(primera["total"] / 200)
    for pagina in range(2, paginas + 1):
        items += api.get(f"/{recurso}?{urlencode({'orden': orden, 'tamano': 200, 'pagina': pagina})}")["items"]
    if len(items) != primera["total"]:
        raise RuntimeError(f"/{recurso}: {len(items)} filas de {primera['total']}")
    return {**{k: v for k, v in primera.items() if k not in ("total", "pagina", "tamano", "items")}, "items": items}


def instantanea(api: Api) -> None:
    salud = api.get("/salud")
    print(f"API en {api.base}: matriz {salud['matriz']}, {salud['pedidos']} pedidos", flush=True)
    if salud["matriz"] != "osrm":
        print("  Aviso: la matriz no es la de OSRM (¿falta backend/data/cache/osrm?)", flush=True)
    esperar_evaluacion(api)

    if SALIDA.exists():
        shutil.rmtree(SALIDA)
    SALIDA.mkdir()

    # Respuestas que dependen del idioma.
    for idioma in IDIOMAS:
        for nombre in POR_IDIOMA:
            guardar(f"{idioma}/{nombre}.json", api.get(f"/{nombre}", idioma))
    resumen = api.get("/resumen")
    ids_rutas = [ruta["id"] for ruta in api.get("/rutas")]
    print(f"  {len(POR_IDIOMA)} pantallas × {len(IDIOMAS)} idiomas", flush=True)

    # Detalle de cada ruta: los datos una vez y, por idioma, solo lo traducido.
    for rid in ids_rutas:
        base = api.get(f"/rutas/{quote(rid)}")
        guardar(f"rutas/{rid}.json", base)
        for idioma in IDIOMAS[1:]:
            traducida = api.get(f"/rutas/{quote(rid)}", idioma)
            if list(traducida) != list(base):
                raise RuntimeError(f"/rutas/{rid} [{idioma}] no tiene las mismas claves que en español")
            guardar(f"{idioma}/rutas/{rid}.json", {k: v for k, v in traducida.items() if not iguales(v, base[k])})
        guardar(f"comparar/{rid}.json", api.get(f"/rutas/{quote(rid)}/comparar"))
    print(f"  {len(ids_rutas)} rutas, con su comparación", flush=True)

    # Flota mínima (la web aplica el plazo objetivo), riesgo y aprendizaje.
    guardar("flota.json", api.get("/flota?objetivo=7"))
    for nombre in ("incertidumbre", "aprendizaje"):
        guardar(f"{nombre}.json", api.get(f"/{nombre}"))

    # Pedidos y productos (no dependen del idioma).
    pedidos = listado_completo(api, "pedidos", "codigo")
    guardar("pedidos.json", pedidos)
    for fila in pedidos["items"]:
        guardar(f"pedidos/{fila['id_pedido']}.json", api.get(f"/pedidos/{quote(fila['codigo'])}"))
    print(f"  {len(pedidos['items'])} pedidos", flush=True)

    productos = listado_completo(api, "productos", "id_producto")
    guardar("productos.json", {**productos, "referencia": resumen["referencia"]})
    con_pedidos = [fila for fila in productos["items"] if fila["pedidos"] > 0]
    for fila in con_pedidos:
        guardar(f"productos/{fila['id_producto']}.json", api.get(f"/productos/{fila['id_producto']}"))
    print(f"  {len(productos['items'])} productos ({len(con_pedidos)} con pedidos y lotes)", flush=True)

    # Escenarios del Planificador, con el cuerpo exacto que enviaría el formulario.
    parametros = api.get("/modelo")["parametros"]
    por_defecto = {clave: valor_formulario(parametros[clave], escala) for clave, escala in CAMPOS.items()}
    escenarios = []
    for eid, cambios in ESCENARIOS:
        cuerpo = cuerpo_formulario({**por_defecto, **cambios})
        for idioma in IDIOMAS:
            status, body = api.pedir("/plan/simular", idioma, cuerpo)
            guardar(f"{idioma}/simulaciones/{eid}.json",
                    body if status == 200 else {"$estado": status, "detail": (body or {}).get("detail")})
        escenarios.append({"id": eid, "cambios": cambios, "cuerpo": cuerpo})
    print(f"  {len(escenarios)} escenarios del Planificador", flush=True)

    # Escenarios de entrenamiento y la plantilla CSV importada tal cual.
    entrenamiento = []
    for eid, cambios in ENTRENAMIENTO:
        cuerpo = {**GENERAR, **cambios}
        guardar_escenario(api, eid, "/escenarios/generar", cuerpo)
        entrenamiento.append({"id": eid, "cuerpo": cuerpo})
    plantilla = api.texto("/escenarios/plantilla")
    filas = filas_csv(plantilla)
    guardar_texto("escenarios/plantilla.csv", plantilla)
    guardar_escenario(api, "plantilla", "/escenarios/importar", {**PLAN_ESCENARIO, "filas": filas})
    print(f"  {len(entrenamiento)} escenarios de entrenamiento y la plantilla CSV", flush=True)

    guardar("indice.json", {
        "version": VERSION,
        "generado": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "referencia": resumen["referencia"],
        "matriz": salud["matriz"],
        "rutas": ids_rutas,
        "escenarios": escenarios,
        "entrenamiento": entrenamiento,
        "importacion": {"cuerpo": PLAN_ESCENARIO, "filas": filas},
    })
    print(f"Guardado en {SALIDA.relative_to(ROOT)}: {escritos['ficheros']} ficheros, "
          f"{escritos['bytes'] / 1e6:.1f} MB", flush=True)


def comprobar(api: Api) -> None:
    node = shutil.which("node")
    if not node:
        print("Sin Node.js: no se ha comprobado demo-api/ contra la API.", flush=True)
        return
    resultado = subprocess.run([node, str(ROOT / "scripts" / "verify_demo_api.mjs"), "--api", api.base], cwd=ROOT,
                               check=False)
    if resultado.returncode:
        sys.exit("demo-api/ no coincide con la API: revisa la salida de verify_demo_api.mjs.")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--api", help="URL de una API ya arrancada (p. ej. http://127.0.0.1:8000)")
    parser.add_argument("--sin-osrm", action="store_true", help="arrancar la API con RUTIA_OSRM=0")
    parser.add_argument("--sin-comprobar", action="store_true", help="no comparar demo-api/ con la API al terminar")
    args = parser.parse_args()
    proc = None
    if args.api:
        api = Api(args.api)
    else:
        print("Arrancando la API…", flush=True)
        proc, base = arrancar_api(args.sin_osrm)
        api = Api(base)
    try:
        instantanea(api)
        if not args.sin_comprobar:
            comprobar(api)
    finally:
        if proc is not None:
            parar_api(proc)
            print("API parada.", flush=True)


if __name__ == "__main__":
    main()
