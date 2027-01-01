from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app


def test_compare_summary_endpoint_computes_physical_deltas() -> None:
    client = TestClient(create_app())

    res = client.get(
        "/api/v1/layers/compare-summary",
        params={
            "year_a": 1991,
            "scenario_a": "gwl_2_0",
            "season_a": "annual",
            "quantile_a": "p50",
            "year_b": 2085,
            "scenario_b": "gwl_4_0",
            "season_b": "summer",
            "quantile_b": "p50",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["left"]["year"] == 1991
    assert body["left"]["time_mode"] == "historical"
    assert body["right"]["year"] == 2085
    assert body["right"]["time_mode"] == "projection"

    # Strong warming in +4.0°C 2085 summer vs. 1991 annual baseline
    assert body["delta"]["temp_delta_c"] > 3.0
    assert body["delta"]["snowline_shift_m"] > 300
    assert body["delta"]["glacier_area_change_km2"] < 0
    assert body["delta"]["glacier_area_change_pct"] < -50.0
    assert body["delta"]["hora_return_period_shift_yr"] < 0
    assert body["delta"]["spei_delta"] < 0
