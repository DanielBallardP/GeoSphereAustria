import sys
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.services.dem import is_real_dem_loaded, sample_austria_elevation_m

# Allow importing pure-Python Terrarium encode/decode helpers from pipelines/
REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from pipelines.build_bev_terrain import decode_terrarium_rgb, encode_terrarium_rgb  # noqa: E402

client = TestClient(create_app())


def test_bev_terrarium_rgb_roundtrip_accuracy() -> None:
    for elev in [115.0, 335.4, 1520.25, 2995.0, 3798.0]:
        r, g, b = encode_terrarium_rgb(elev)
        decoded = decode_terrarium_rgb(r, g, b)
        assert abs(decoded - elev) < 0.01


def test_bev_terrain_provider_activates_when_configured(monkeypatch) -> None:
    monkeypatch.setenv("BEV_TERRAIN_TILES_URL", "http://localhost:9000/terrain/{z}/{x}/{y}.png")
    get_settings.cache_clear()
    try:
        resp = client.get("/api/v1/map/config")
        assert resp.status_code == 200
        providers = resp.json()["terrain_providers"]
        assert providers[0]["id"] == "bev_als_dgm"
        assert providers[0]["is_default"] is True
        assert providers[1]["id"] == "aws_terrarium"
        assert providers[1]["is_default"] is False
    finally:
        get_settings.cache_clear()


def test_soil_retention_hora_flood_and_alpine_hazards_endpoints() -> None:
    # 1. eBOD soil water retention: Seewinkel (nFK 85mm) hits extreme drought in +4°C summer
    soil_resp = client.get(
        "/api/v1/layers/soil-retention",
        params={"year": 2085, "scenario": "gwl_4_0", "season": "summer"},
    )
    assert soil_resp.status_code == 200
    soil_by_id = {f["id"]: f["properties"] for f in soil_resp.json()["features"]}
    assert soil_by_id["ebod_seewinkel"]["nfk_mm"] < 100
    assert soil_by_id["ebod_seewinkel"]["drought_vulnerability"] == "extreme"
    assert soil_by_id["ebod_hausruck_innviertel"]["nfk_mm"] > 180

    # 2. HORA flood corridors: HQ100 return period compresses sharply under +4°C warming
    hora_past = client.get("/api/v1/layers/hora-flood-zones", params={"year": 1980}).json()
    hora_future = client.get(
        "/api/v1/layers/hora-flood-zones",
        params={"year": 2090, "scenario": "gwl_4_0"},
    ).json()
    assert hora_future["total"] >= 6
    rp_past = hora_past["features"][0]["properties"]["projected_return_period_yr"]
    rp_future = hora_future["features"][0]["properties"]["projected_return_period_yr"]
    assert rp_future < rp_past

    # 3. EAWS Alpine hazards: switches cleanly between winter avalanche & summer permafrost modes
    winter_haz = client.get(
        "/api/v1/layers/alpine-hazards",
        params={"year": 2075, "scenario": "gwl_3_0", "season": "winter"},
    ).json()
    summer_haz = client.get(
        "/api/v1/layers/alpine-hazards",
        params={"year": 2085, "scenario": "gwl_4_0", "season": "summer"},
    ).json()
    assert winter_haz["total"] >= 100
    assert winter_haz["features"][0]["properties"]["primary_mode"] == "avalanche_eaws"
    assert summer_haz["features"][0]["properties"]["primary_mode"] == "permafrost_rockfall"
    assert any(f["id"].startswith("AT-07") for f in summer_haz["features"])
    max_permafrost = max(
        f["properties"]["permafrost_thaw_index"] for f in summer_haz["features"]
    )
    assert max_permafrost >= 0.7


def test_real_austria_dem_elevation_accuracy() -> None:
    assert is_real_dem_loaded() is True
    # Vienna lowland vs Upper Austria vs Inn Valley vs Ötztal (Sölden) vs Großglockner massif
    wien = sample_austria_elevation_m(16.3738, 48.2082)
    grieskirchen = sample_austria_elevation_m(13.8231, 48.2356)
    innsbruck = sample_austria_elevation_m(11.4041, 47.2692)
    soelden = sample_austria_elevation_m(11.0076, 46.9655)
    glockner = sample_austria_elevation_m(12.6939, 47.0742)

    assert 130.0 <= wien <= 260.0
    assert 280.0 <= grieskirchen <= 420.0
    assert 500.0 <= innsbruck <= 720.0
    assert soelden >= 1200.0
    assert glockner >= 3000.0
    assert wien < grieskirchen < innsbruck < soelden < glockner
