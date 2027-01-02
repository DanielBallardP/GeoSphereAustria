from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app


def test_forest_vitality_bark_beetle_escalation_with_warming() -> None:
    client = TestClient(create_app())

    res_1991 = client.get(
        "/api/v1/layers/forest-vitality",
        params={"year": 1991, "scenario": "gwl_2_0"},
    )
    res_2085 = client.get(
        "/api/v1/layers/forest-vitality",
        params={"year": 2085, "scenario": "gwl_4_0"},
    )
    assert res_1991.status_code == 200
    assert res_2085.status_code == 200

    b91 = res_1991.json()
    b85 = res_2085.json()
    assert b85["total"] == 12
    assert b85["two_gen_ceiling_m"] > b91["two_gen_ceiling_m"] + 400
    assert b85["critical_zones_count"] > b91["critical_zones_count"]

    wv_91 = next(f for f in b91["features"] if f["id"] == "waldviertel_spruce")["properties"]
    wv_85 = next(f for f in b85["features"] if f["id"] == "waldviertel_spruce")["properties"]
    assert wv_85["bark_beetle_generations"] > wv_91["bark_beetle_generations"] + 0.8
    assert wv_85["drought_vitality_index"] < wv_91["drought_vitality_index"]
    assert wv_85["risk_tier"] == "critical"


def test_urban_heat_island_tropical_nights_across_austrian_cities() -> None:
    client = TestClient(create_app())

    res_1991 = client.get(
        "/api/v1/layers/urban-heat",
        params={"year": 1991, "scenario": "gwl_2_0"},
    )
    res_2085 = client.get(
        "/api/v1/layers/urban-heat",
        params={"year": 2085, "scenario": "gwl_4_0"},
    )
    assert res_1991.status_code == 200
    assert res_2085.status_code == 200

    u91 = res_1991.json()
    u85 = res_2085.json()
    assert u85["total"] == 14
    assert u85["max_tropical_nights_yr"] > u91["max_tropical_nights_yr"] + 30
    assert u85["extreme_cities_count"] >= 4

    wien_85 = next(f for f in u85["features"] if f["id"] == "wien")["properties"]
    innsbruck_85 = next(f for f in u85["features"] if f["id"] == "innsbruck")["properties"]
    assert wien_85["tropical_nights_yr"] > innsbruck_85["tropical_nights_yr"]
    assert wien_85["stress_tier"] == "extreme"
