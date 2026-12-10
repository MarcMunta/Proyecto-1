"""Mide cuánto tarda Rutia según el tamaño del problema (análisis de rendimiento de la memoria).

Genera escenarios de entrenamiento de 50, 100, 250, 500 y 1000 pedidos (unas 100 líneas por pedido,
todas las capitales de España, Portugal y Andorra), los planifica con el mismo modelo que el plan real
y guarda tiempos por fase y calidad del resultado en ../docs/rendimiento.json.

Uso: uv run python scripts/rendimiento.py [--repeticiones 3]
"""

from __future__ import annotations

import argparse
import json
import platform
import statistics
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import cuadrante, escenarios, planner  # noqa: E402
from app.config import ROOT, PlanParams  # noqa: E402
from app.service import Motor  # noqa: E402

TAMANOS = (50, 100, 250, 500, 1000)
FASES = ("preparacion", "clarkeWright", "vnd", "cuadrante", "flota", "total")


def _ms(t0: float) -> float:
    return round((time.perf_counter() - t0) * 1000, 1)


def plan_real(motor: Motor, p: PlanParams, repeticiones: int) -> dict:
    """Los 133 pedidos de la BBDD con la matriz de carreteras real: cada fase y cada pantalla pesada."""
    t0 = time.perf_counter()
    m = motor.matriz_para(p)
    matriz_ms = _ms(t0)
    fases = []
    for _ in range(repeticiones):
        t0 = time.perf_counter()
        envios = planner.preparar_envios(motor.ds.pedidos, motor.nodo, p)
        preparar = _ms(t0)
        t0 = time.perf_counter()
        resultado = planner.optimizar(envios, m, p)
        optimizar = _ms(t0)
        t0 = time.perf_counter()
        cuadrante.asignar(resultado.recorridos, p)
        fases.append({"preparar": preparar, "optimizar": optimizar, "cuadrante": _ms(t0)})
    t0 = time.perf_counter()
    motor.plan(p)
    plan_ms = _ms(t0)
    t0 = time.perf_counter()
    motor.analisis_flota(7.0, p)
    flota_ms = _ms(t0)
    t0 = time.perf_counter()
    motor.riesgo(p)
    riesgo_ms = _ms(t0)
    return {"pedidos": len(motor.ds.pedidos), "matrizMs": matriz_ms,
            **{f"{k}Ms": statistics.median(f[k] for f in fases) for k in ("preparar", "optimizar", "cuadrante")},
            "planCompletoMs": plan_ms, "flotaMs": flota_ms, "riesgoMs": riesgo_ms}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repeticiones", type=int, default=3, help="semillas por tamaño")
    args = parser.parse_args()

    inicio = time.perf_counter()
    motor = Motor()
    arranque_s = time.perf_counter() - inicio
    p = PlanParams()
    fecha = motor.ds.pedidos["fecha_pedido"].min().to_pydatetime()
    real = plan_real(motor, p, args.repeticiones)
    print(f"· plan real (133 pedidos): {real['optimizarMs']:.0f} ms de optimización, "
          f"{real['planCompletoMs']:.0f} ms el plan completo")
    filas = []
    for n in TAMANOS:
        repeticiones = 1 if n >= 1000 else args.repeticiones
        medidas = []
        for semilla in range(2026, 2026 + repeticiones):
            pet = escenarios.Peticion(pedidos=n, lineas_media=100, semilla=semilla)
            t0 = time.perf_counter()
            esc = escenarios.generar(pet, motor.ds.provincias, motor.municipios.frame, motor.ds.destinos,
                                     motor.ds.productos, fecha)
            generar_ms = (time.perf_counter() - t0) * 1000
            r = escenarios.planificar(esc, motor.ds.productos, p, 7.0)
            medidas.append({"semilla": semilla, "generarMs": generar_ms, **{f: r["tiempos"][f] for f in FASES},
                            "lineas": r["datos"]["lineas"], "destinos": r["datos"]["destinos"],
                            "rutas": r["plan"]["rutas"], "coste": r["plan"]["coste"], "ahorroPct": r["ahorroPct"],
                            "infactibles": r["plan"]["infactibles"], "frescuraMin": r["plan"]["frescuraMin"],
                            "flotaMinima": (r["flota"]["minima"] or {}).get("camiones")})
            print(f"· {n:>5} pedidos · semilla {semilla}: {r['tiempos']['total'] / 1000:6.1f} s · "
                  f"{r['plan']['rutas']} rutas · frescura mín. {r['plan']['frescuraMin']:.3f}")
        fila = {"pedidos": n, "repeticiones": repeticiones,
                **{f"{f}Ms": statistics.median(m[f] for m in medidas) for f in FASES},
                "generarMs": statistics.median(m["generarMs"] for m in medidas),
                "lineas": round(statistics.mean(m["lineas"] for m in medidas)),
                "destinos": round(statistics.mean(m["destinos"] for m in medidas)),
                "rutas": statistics.median(m["rutas"] for m in medidas),
                "ahorroPct": statistics.median(m["ahorroPct"] for m in medidas),
                "infactibles": max(m["infactibles"] for m in medidas),
                "frescuraMin": min(m["frescuraMin"] for m in medidas),
                "flotaMinima": statistics.median(m["flotaMinima"] for m in medidas if m["flotaMinima"] is not None),
                "medidas": medidas}
        filas.append(fila)

    salida = ROOT / "docs" / "rendimiento.json"
    salida.parent.mkdir(exist_ok=True)
    salida.write_text(json.dumps({
        "generado": datetime.now().isoformat(timespec="seconds"),
        "equipo": {"python": platform.python_version(), "sistema": platform.platform(), "procesador": platform.processor()},
        "arranqueMotorS": arranque_s,
        "matrizReal": motor.matriz.fuente,
        "planReal": real,
        "tamanos": filas,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n| Pedidos | Líneas | Destinos | Rutas | Total (s) | VND (s) | Flota (s) | Frescura mín. | Flota 7 días |")
    print("|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
    for f in filas:
        print(f"| {f['pedidos']} | {f['lineas']} | {f['destinos']} | {f['rutas']} | {f['totalMs'] / 1000:.1f} | "
              f"{f['vndMs'] / 1000:.1f} | {f['flotaMs'] / 1000:.1f} | {f['frescuraMin']:.3f} | {f['flotaMinima']} |")
    print(f"\nGuardado en {salida.relative_to(ROOT)} (arranque del motor: {arranque_s:.1f} s)")


if __name__ == "__main__":
    main()
