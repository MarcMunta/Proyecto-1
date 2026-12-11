"""Aprende de escenarios ya resueltos los pesos λ y μ de los ahorros de Clarke-Wright.

Entrena sobre escenarios generados (capitales de España, Portugal y Andorra) y subconjuntos de los
pedidos reales; valida sobre subconjuntos reservados y sobre el plan real, y escribe el resultado en
data/aprendizaje.json. El siguiente arranque del backend ya planifica con lo aprendido (si se adopta).

Uso: uv run python scripts/aprender.py [--rapido]
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import aprendizaje, config  # noqa: E402
from app.config import PlanParams  # noqa: E402
from app.service import Motor  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--rapido", action="store_true", help="menos escenarios (para probar el proceso)")
    args = parser.parse_args()
    diseno = (aprendizaje.DisenoAprendizaje(sinteticos=3, reales_entrenamiento=4, reales_prueba=4)
              if args.rapido else aprendizaje.DisenoAprendizaje())

    inicio = time.perf_counter()
    motor = Motor()
    entrenamiento, prueba, real = motor.casos_aprendizaje(diseno)
    print(f"· Experiencia: {len(entrenamiento)} escenarios de entrenamiento, {len(prueba)} de prueba "
          f"(matriz {motor.matriz.fuente})")
    informe = aprendizaje.entrenar(entrenamiento, prueba, real, PlanParams(), diseno,
                                   progreso=lambda texto: print(f"  {texto}", end="\r", flush=True))
    print()
    mejor, prueba_inf, real_inf = informe["mejorEntrenamiento"], informe["prueba"], informe["real"]
    print(f"· Mejor en entrenamiento: λ = {mejor['lambda']}, μ = {mejor['mu']} "
          f"({mejor['entrenamientoPct']:+.2f} % frente al clásico)")
    print(f"· Prueba: mejora {prueba_inf['mejoraPct']:+.2f} %, gana {prueba_inf['gana']}, "
          f"empata {prueba_inf['empata']}, pierde {prueba_inf['pierde']} (Wilcoxon p = {prueba_inf['pValor']})")
    print(f"· Plan real: {real_inf['costeClasico']:.2f} € → {real_inf['costeAprendido']:.2f} € "
          f"({real_inf['mejoraPct']:+.2f} %)")
    print(f"· {'Adoptado' if informe['adoptado'] else 'No adoptado: se mantiene el clásico'} "
          f"→ λ = {informe['elegido']['lambda']}, μ = {informe['elegido']['mu']}")
    if args.rapido:
        print("· Modo rápido: no se escribe data/aprendizaje.json")
        return
    config.APRENDIZAJE.write_text(json.dumps(informe, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"· Escrito {config.APRENDIZAJE.relative_to(config.ROOT)} en {time.perf_counter() - inicio:.0f} s")


if __name__ == "__main__":
    main()
