from datetime import UTC, datetime

from fastapi.testclient import TestClient

from app.db.repository import InMemoryTelemetryRepository
from app.main import create_app
from app.models.telemetry import ObservationRecord, StationRecord
from app.services.runtime import get_telemetry_repository


def test_inspect_location_across_lowland_aquifer_and_alpine_peak() -> None:
    repo = InMemoryTelemetryRepository()
    ts = datetime(2027, 1, 1, 21, 0, tzinfo=UTC)
    repo.upsert_stations(
        [
            StationRecord(
                station_id="geosphere_tawes:11010",
                provider="geosphere_tawes",
                external_id="11010",
                name="WELS-SCHLEISSHEIM",
                bundesland="Oberösterreich",
                latitude=48.165,
                longitude=14.03,
                elevation_m=317.0,
                parameters=["temp_air_c"],
            ),
            StationRecord(
                station_id="hydro_ooe:307777",
                provider="hydro_ooe",
                external_id="307777",
                name="Marchtrenk Br. 21.9",
                bundesland="Oberösterreich",
                latitude=48.1912,
                longitude=14.1112,
                elevation_m=304.0,
                parameters=["gw_level_m_asl"],
            ),
        ]
    )
    repo.upsert_observations(
        [
            ObservationRecord(
                station_id="geosphere_tawes:11010",
                observed_at=ts,
                parameter_code="temp_air_c",
                value=7.4,
                unit="°C",
            ),
            ObservationRecord(
                station_id="hydro_ooe:307777",
                observed_at=ts,
                parameter_code="gw_level_m_asl",
                value=301.45,
                unit="m ü. A.",
            ),
        ]
    )

    app = create_app()
    app.dependency_overrides[get_telemetry_repository] = lambda: repo
    client = TestClient(app)

    # 1. Inspect Welser Heide / Marchtrenk in 2085 under +4.0°C Summer
    welser_resp = client.post(
        "/api/v1/inspect",
        json={
            "latitude": 48.19,
            "longitude": 14.11,
            "elevation_m": 305.0,
            "year": 2085,
            "scenario": "gwl_4_0",
            "season": "summer",
            "quantile": "p50",
        },
    )
    assert welser_resp.status_code == 200
    welser = welser_resp.json()
    assert welser["bundesland"] == "Oberösterreich"
    assert welser["enclosing_aquifer"]["body_id"] == "welser_heide"
    assert welser["enclosing_aquifer"]["aquifer_type"] == "porous"
    assert welser["nearest_weather_station"]["name"] == "WELS-SCHLEISSHEIM"
    assert welser["nearest_hydro_station"]["name"] == "Marchtrenk Br. 21.9"

    kpis = {k["id"]: k for k in welser["kpis"]}
    assert kpis["hot_days"]["selected_value"] > kpis["hot_days"]["baseline_1991_2020"] + 15
    assert kpis["frost_days"]["selected_value"] < kpis["frost_days"]["baseline_1991_2020"]

    # Multi-scenario trajectory covers 1961..2100 with P10 <= P90 and GWL ordering
    temp_pts = welser["trajectories"]["temperature_c"]
    assert temp_pts[0]["year"] == 1961
    assert temp_pts[-1]["year"] == 2100
    pt_2100 = temp_pts[-1]
    assert pt_2100["gwl_1_5"] < pt_2100["gwl_2_0"] < pt_2100["gwl_3_0"] < pt_2100["gwl_4_0"]
    assert pt_2100["selected_p10"] < pt_2100["selected_p90"]

    # 2. Inspect Großglockner (3,798 m) -> near-zero hot days, much colder than Welser Heide
    peak_resp = client.post(
        "/api/v1/inspect",
        json={
            "latitude": 47.0742,
            "longitude": 12.6939,
            "elevation_m": 3798.0,
            "year": 2085,
            "scenario": "gwl_4_0",
            "season": "summer",
        },
    )
    assert peak_resp.status_code == 200
    peak = peak_resp.json()
    peak_kpis = {k["id"]: k for k in peak["kpis"]}
    assert peak_kpis["hot_days"]["selected_value"] < 1.0
    assert peak_kpis["mean_temp"]["selected_value"] < kpis["mean_temp"]["selected_value"] - 15.0
