from fastapi.testclient import TestClient

from app.main import create_app
from app.services.registry import load_data_sources

client = TestClient(create_app())


def test_health_endpoint_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["version"] == "0.1.0"
    assert len(body["components"]) == 3
    assert body["components"][0]["name"] == "source_registry"


def test_sources_registry_contains_core_austrian_providers() -> None:
    sources = load_data_sources()
    ids = {s.id for s in sources}
    required = {
        "geosphere_tawes",
        "geosphere_spartacus",
        "geosphere_winfore",
        "geosphere_snowgrid",
        "ehyd_national",
        "hydro_ooe",
        "basemap_at",
        "bev_als_dgm",
        "austrian_glacier_inventory_gi5",
        "ccca_oeks15_aar2",
    }
    assert required.issubset(ids)
    for src in sources:
        assert "CC BY" in src.license
        assert src.attribution.strip() != ""


def test_list_sources_endpoint_and_filters() -> None:
    all_resp = client.get("/api/v1/sources")
    assert all_resp.status_code == 200
    all_data = all_resp.json()
    assert all_data["total"] == len(all_data["sources"])
    assert all_data["total"] >= 15

    hydro_resp = client.get("/api/v1/sources", params={"category": "hydrography"})
    assert hydro_resp.status_code == 200
    hydro_data = hydro_resp.json()
    assert hydro_data["total"] >= 4
    assert all(item["category"] == "hydrography" for item in hydro_data["sources"])

    observed_resp = client.get("/api/v1/sources", params={"tier": "observed"})
    assert observed_resp.status_code == 200
    assert all(item["provenance_tier"] == "observed" for item in observed_resp.json()["sources"])


def test_get_single_source_and_not_found() -> None:
    ok_resp = client.get("/api/v1/sources/hydro_ooe")
    assert ok_resp.status_code == 200
    assert ok_resp.json()["provider"] == "Land Oberösterreich"

    missing_resp = client.get("/api/v1/sources/does_not_exist")
    assert missing_resp.status_code == 404


def test_map_config_endpoint() -> None:
    resp = client.get("/api/v1/map/config")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["country_bbox"]) == 4
    assert body["default_camera"]["exaggeration"] >= 1.0
    assert any(t["is_default"] for t in body["terrain_providers"])
    basemap_ids = {b["id"] for b in body["basemaps"]}
    assert {"bmapgelaende", "bmaporthofoto30cm", "bmapgrau_dark", "geolandbasemap"}.issubset(
        basemap_ids
    )
    for bm in body["basemaps"]:
        assert "{z}/{y}/{x}" in bm["tiles"][0]

