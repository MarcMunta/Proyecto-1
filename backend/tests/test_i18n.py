"""Idioma de las respuestas: español por defecto, inglés y catalán con Accept-Language."""

from __future__ import annotations

import copy
import os

os.environ["RUTIA_OSRM"] = "0"
os.environ["RUTIA_EVAL"] = "rapida"

import pytest
from fastapi.testclient import TestClient

from app import api, i18n
from app.api import app

ESTADOS = {"Programada", "En ruta", "Completada"}
ESTADOS_ENTREGA = {"Entregado", "En reparto", "En fabricación"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def get(client, url, lang=None):
    return client.get(url, headers={"Accept-Language": lang} if lang else {})


def test_header_parsing():
    assert i18n.parse_idioma(None) == "es"
    assert i18n.parse_idioma("") == "es"
    assert [i18n.parse_idioma(x) for x in ("es", "en", "ca")] == ["es", "en", "ca"]
    assert i18n.parse_idioma("en-GB,en;q=0.9") == "en"
    assert i18n.parse_idioma("fr-FR,fr;q=0.9,ca;q=0.8") == "ca"
    assert i18n.parse_idioma("de,fr;q=0.5") == "es"
    assert i18n.parse_idioma("en;q=0.2,ca;q=0.9") == "ca"
    assert i18n.parse_idioma("ca-ES@valencia") == "ca"


def test_spanish_is_the_default_and_identical(client):
    for url in ("/api/modelo", "/api/calidad", "/api/conductores", "/api/rutas", "/api/evaluacion"):
        base = get(client, url)
        assert get(client, url, "es").content == base.content
        assert get(client, url, "fr-FR,fr;q=0.9").content == base.content
    modelo = get(client, "/api/modelo").json()
    assert modelo["pasos"][0]["titulo"] == "Fabricación sincronizada"
    assert modelo["convergencia"][0]["fase"] == "Un viaje por pedido"
    assert get(client, "/api/rutas/R-999").json() == {"detail": "No existe la ruta R-999"}


def test_modelo_is_translated(client):
    es = get(client, "/api/modelo").json()
    en = get(client, "/api/modelo", "en").json()
    ca = get(client, "/api/modelo", "ca-ES,ca;q=0.9").json()
    assert en["pasos"][0]["titulo"] == "Synchronised production"
    assert ca["pasos"][0]["titulo"] == "Fabricació sincronitzada"
    assert "2.5 L/h" in en["pasos"][5]["texto"] and "2,5 L/h" in ca["pasos"][5]["texto"]
    assert [f["fase"] for f in en["convergencia"]] == ["One trip per order", "Clarke-Wright savings",
                                                       "Local search (VND)"]
    assert "Two-thirds rule" in [r["norma"] for r in en["cumplimiento"]]
    assert "Regla dels dos terços" in [r["norma"] for r in ca["cumplimiento"]]
    for lang in (en, ca):
        assert len(lang["pasos"]) == len(es["pasos"]) and len(lang["restricciones"]) == len(es["restricciones"])
        for a, b in zip(es["pasos"], lang["pasos"]):
            assert a["titulo"] != b["titulo"] or "Clarke" in a["titulo"] or "VND" in a["titulo"]
            assert a["texto"] != b["texto"]
        assert all(a != b for a, b in zip(es["restricciones"], lang["restricciones"]))
        assert all(a["regla"] != b["regla"] for a, b in zip(es["cumplimiento"], lang["cumplimiento"]))
        assert [r["id"] for r in lang["cumplimiento"]] == [r["id"] for r in es["cumplimiento"]]
        assert lang["matriz"] == es["matriz"] and lang["parametros"] == es["parametros"]
    assert any("limite" in r and r["limite"] == "9 h · 10 h twice a week" for r in en["cumplimiento"])


def test_statuses_and_keys_stay_spanish(client):
    for lang in ("en", "ca"):
        rutas = get(client, "/api/rutas", lang).json()
        assert {r["estado"] for r in rutas} <= ESTADOS
        assert {e["estado"] for r in rutas for e in r["entregas"]} <= ESTADOS_ENTREGA
        assert get(client, "/api/rutas", "es").json() == get(client, "/api/rutas").json()
        resumen = get(client, "/api/resumen", lang).json()
        assert set(resumen["plan"]["rutasPorEstado"]) == ESTADOS
        assert resumen["rutasEnCurso"] == get(client, "/api/resumen").json()["rutasEnCurso"]
        pedidos = get(client, "/api/pedidos", lang).json()
        assert {p["estado"] for p in pedidos["items"]} <= ESTADOS_ENTREGA


def test_route_stops_are_translated(client):
    es = get(client, "/api/rutas/R-01").json()
    en = get(client, "/api/rutas/R-01", "en").json()
    assert en["paradas"][0]["titulo"] == "Mataró base" and es["paradas"][0]["titulo"] == "Base de Mataró"
    assert en["paradas"][-1]["titulo"] == "Return to the base"
    assert en["estado"] == es["estado"] and en["geometria"] == es["geometria"]
    ca = get(client, "/api/rutas/R-01", "ca").json()
    assert any(" · a prop " in p["detalle"] for p in ca["paradas"])


def test_quality_translated_keeping_province_in_parentheses(client):
    es = get(client, "/api/calidad").json()
    en = get(client, "/api/calidad", "en").json()
    ca = get(client, "/api/calidad", "ca").json()
    assert en["datos"][0]["indicador"] == "CIF with an incorrect check digit"
    assert [d["clave"] for d in en["datos"]] == [d["clave"] for d in es["datos"]]
    assert en["coordenadas"]["metodo"] != es["coordenadas"]["metodo"] and "1,000 inhabitants" in en["coordenadas"]["metodo"]
    assert en["coordenadas"]["porEstado"] == es["coordenadas"]["porEstado"]
    for lang in (en, ca):
        for a, b in zip(es["coordenadas"]["corregidas"], lang["coordenadas"]["corregidas"]):
            assert b["municipio_detectado"] == a["municipio_detectado"] and b["municipio"] == a["municipio"]
            if a["motivo"].startswith("Cae en"):
                assert b["motivo"] != a["motivo"]
                assert a["motivo"].split("(")[1].split(")")[0] == b["motivo"].split("(")[1].split(")")[0]


def test_evaluation_is_translated_and_cache_untouched(client):
    motor = api.motor
    antes = copy.deepcopy(motor.evaluacion())
    es = get(client, "/api/evaluacion").json()
    en = get(client, "/api/evaluacion", "en").json()
    ca = get(client, "/api/evaluacion", "ca").json()
    assert motor.evaluacion() == antes  # la caché en memoria sigue en español
    assert [m["clave"] for m in en["metodos"]] == [m["clave"] for m in es["metodos"]]
    assert next(m for m in en["metodos"] if m["clave"] == "vecino")["nombre"] == "Nearest neighbour"
    assert next(m for m in ca["metodos"] if m["clave"] == "vecino")["nombre"] == "Veí més proper"
    assert next(p for p in en["sensibilidad"]["parametros"] if p["clave"] == "palets_por_camion")["unidad"] == "pallets"
    assert en["friedman"] == es["friedman"] and en["pareadas"] == es["pareadas"]
    assert get(client, "/api/evaluacion").content == get(client, "/api/evaluacion", "es").content


def test_progress_and_errors(client):
    assert i18n.frase("escenario 3 de 30", "en") == "scenario 3 of 30"
    assert i18n.frase("escenario 3 de 30", "ca") == "escenari 3 de 30"
    assert i18n.frase("prueba de estrés", "ca") == "prova d’estrès"
    assert i18n.frase("La evaluación ha fallado: boom", "en") == "The evaluation failed: boom"
    assert i18n.frase("La ruta de P-1 no cabe en 60 días con esta plantilla", "en").startswith("The route for P-1")
    assert i18n.frase("Llega con un 50 % de vida útil, por debajo del 67 % exigido, incluso en viaje directo.",
                      "en") == "Arrives with 50% of its shelf life, below the required 67%, even on a direct trip."
    assert i18n.frase("1148 km de vuelta en vacío", "en") == "1,148 km return leg empty"
    assert i18n.frase("1148 km de vuelta en vacío", "ca") == "1.148 km de tornada en buit"
    assert get(client, "/api/rutas/R-999", "en").json() == {"detail": "Route R-999 does not exist"}
    assert get(client, "/api/pedidos/P-9999", "ca").json() == {"detail": "No existeix la comanda P-9999"}
    body = {"consumo_vacio_l_100km": 50, "consumo_lleno_l_100km": 20}
    r = client.post("/api/plan/simular", json=body, headers={"Accept-Language": "en"})
    assert r.status_code == 422 and "cannot be higher" in r.json()["detail"]
    assert client.post("/api/plan/simular", json=body).json()["detail"].startswith("El consumo en vacío")


def test_language_does_not_break_plan_cache(client):
    motor = api.motor
    body = {"flota": 15, "frescura_minima": 0.85}
    es = client.post("/api/plan/simular", json=body).json()
    n = len(motor._planes)
    en = client.post("/api/plan/simular", json=body, headers={"Accept-Language": "en"}).json()
    ca = client.post("/api/plan/simular", json=body, headers={"Accept-Language": "ca"}).json()
    assert len(motor._planes) == n  # mismos PlanParams: ninguna recomputación por idioma
    assert client.post("/api/plan/simular", json=body).json() == es
    assert en["resumen"] == es["resumen"] == ca["resumen"]
    assert en["cumplimiento"][0]["regla"] == "Continuous driving"
    assert es["cumplimiento"][0]["regla"] == "Conducción seguida"
    assert {r["estado"] for r in en["rutas"]} <= ESTADOS
    r = get(client, "/api/modelo", "en")
    assert "Accept-Language" in r.headers["vary"]
