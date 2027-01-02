from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app


def test_sector_adaptation_lab_warming_and_policy_levers() -> None:
    client = TestClient(create_app())

    res_1991 = client.get(
        "/api/v1/adaptation/sectors",
        params={"year": 1991, "scenario": "gwl_2_0", "adaptation_level_pct": 0},
    )
    res_2085_base = client.get(
        "/api/v1/adaptation/sectors",
        params={"year": 2085, "scenario": "gwl_4_0", "adaptation_level_pct": 0},
    )
    res_2085_adapt = client.get(
        "/api/v1/adaptation/sectors",
        params={"year": 2085, "scenario": "gwl_4_0", "adaptation_level_pct": 100},
    )
    assert res_1991.status_code == 200
    assert res_2085_base.status_code == 200
    assert res_2085_adapt.status_code == 200
    assert "max-age=900" in res_2085_base.headers.get("cache-control", "")

    b91 = res_1991.json()
    b85 = res_2085_base.json()
    b85_a = res_2085_adapt.json()

    assert len(b85["hydropower"]) == 8
    assert len(b85["snowmaking"]) == 8
    assert len(b85["agriculture"]) == 7

    # Under +4.0°C 2085, snowmaking reliability drops sharply and irrigation deficit climbs
    assert (
        b85["summary"]["mean_snowmaking_reliability_pct"]
        < b91["summary"]["mean_snowmaking_reliability_pct"] - 25
    )
    assert (
        b85["summary"]["mean_irrigation_deficit_mm"]
        > b91["summary"]["mean_irrigation_deficit_mm"] + 80
    )

    # Active adaptation policy (100%) measurably improves all 3 sectors
    assert (
        b85_a["summary"]["total_hydro_projected_gwh"]
        > b85["summary"]["total_hydro_projected_gwh"]
    )
    assert (
        b85_a["summary"]["mean_snowmaking_reliability_pct"]
        > b85["summary"]["mean_snowmaking_reliability_pct"]
    )
    assert (
        b85_a["summary"]["mean_irrigation_deficit_mm"]
        < b85["summary"]["mean_irrigation_deficit_mm"]
    )
