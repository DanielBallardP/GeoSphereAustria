from datetime import UTC, datetime

import httpx
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.db.repository import InMemoryTelemetryRepository
from app.ingestion.base import ConnectorRegistry, run_station_sync
from app.ingestion.geosphere.tawes import TawesConnector
from app.ingestion.http_client import ResilientHttpClient
from app.main import create_app
from app.models.telemetry import AggregationInterval, ObservationRecord
from app.services.runtime import get_connector_registry, get_telemetry_repository

SAMPLE_TAWES_METADATA = {
    "title": "TAWES 10min",
    "stations": [
        {
            "type": "INDIVIDUAL",
            "id": "11010",
            "name": "LINZ-STADT",
            "state": "Oberösterreich",
            "lat": 48.2975,
            "lon": 14.2869,
            "altitude": 263.0,
            "is_active": True,
        },
        {
            "type": "INDIVIDUAL",
            "id": "11343",
            "name": "SONNBLICK",
            "state": "Salzburg",
            "lat": 47.0542,
            "lon": 12.9575,
            "altitude": 3109.0,
            "is_active": True,
        },
        {
            "type": "INDIVIDUAL",
            "id": "99999",
            "name": "DECOMMISSIONED STATION",
            "state": "Tirol",
            "lat": 47.2,
            "lon": 11.4,
            "altitude": 600.0,
            "is_active": False,
        },
    ],
}

SAMPLE_TAWES_CURRENT = {
    "type": "FeatureCollection",
    "timestamps": ["2027-01-01T21:10+00:00", "2027-01-01T21:20+00:00"],
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [14.2869, 48.2975]},
            "properties": {
                "station": "11010",
                "parameters": {
                    "TL": {"name": "Lufttemperatur", "unit": "°C", "data": [3.2, 3.4]},
                    "RR": {"name": "Niederschlag", "unit": "mm", "data": [0.4, 0.6]},
                    "SCHNEE": {"name": "Schneehöhe", "unit": "cm", "data": [None, 0.0]},
                },
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [12.9575, 47.0542]},
            "properties": {
                "station": "11343",
                "parameters": {
                    "TL": {"name": "Lufttemperatur", "unit": "°C", "data": [-11.5, -11.2]},
                    "SCHNEE": {"name": "Schneehöhe", "unit": "cm", "data": [245.0, 246.0]},
                },
            },
        },
    ],
}


def _mock_tawes_connector(fail_first_with_429: bool = False) -> TawesConnector:
    state = {"calls": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        state["calls"] += 1
        if fail_first_with_429 and state["calls"] == 1:
            return httpx.Response(429, headers={"Retry-After": "0"})
        if request.url.path.endswith("/metadata"):
            return httpx.Response(200, json=SAMPLE_TAWES_METADATA)
        if request.url.path.endswith("/tawes-v1-10min"):
            return httpx.Response(200, json=SAMPLE_TAWES_CURRENT)
        return httpx.Response(404)

    mock_client = httpx.Client(transport=httpx.MockTransport(handler))
    http = ResilientHttpClient(backoff_base=0.0, max_retries=2, client=mock_client)
    return TawesConnector(http_client=http, batch_size=2)


def test_tawes_connector_parses_stations_and_handles_retry_429() -> None:
    connector = _mock_tawes_connector(fail_first_with_429=True)
    repo = InMemoryTelemetryRepository()

    run = run_station_sync(connector=connector, repository=repo)
    assert run.status == "ok"
    assert run.stations_upserted == 3
    # Linz: 2 TL + 2 RR + 1 non-null SCHNEE = 5; Sonnblick: 2 TL + 2 SCHNEE = 4 -> total 9
    assert run.observations_upserted == 9
    assert run.latest_observation_at == datetime(2027, 1, 1, 21, 20, tzinfo=UTC)

    active = repo.list_stations(active_only=True)
    assert len(active) == 2

    ooe_only = repo.list_stations(bundesland="Oberösterreich")
    assert len(ooe_only) == 1
    station, latest = ooe_only[0]
    assert station.station_id == "geosphere_tawes:11010"
    assert latest["temp_air_c"].value == 3.4
    assert latest["precip_mm"].value == 0.6

    # Hourly aggregation sums precipitation and averages temperature
    hourly_temp = repo.get_series(
        "geosphere_tawes:11010", "temp_air_c", aggregation=AggregationInterval.HOURLY
    )
    assert len(hourly_temp) == 1
    assert hourly_temp[0].value == 3.3
    assert hourly_temp[0].sample_count == 2

    hourly_precip = repo.get_series(
        "geosphere_tawes:11010", "precip_mm", aggregation=AggregationInterval.HOURLY
    )
    assert len(hourly_precip) == 1
    assert hourly_precip[0].value == 1.0


def test_telemetry_api_endpoints_sync_stations_series_and_grids() -> None:
    repo = InMemoryTelemetryRepository()
    registry = ConnectorRegistry()
    registry.register(_mock_tawes_connector())

    app = create_app()
    app.dependency_overrides[get_telemetry_repository] = lambda: repo
    app.dependency_overrides[get_connector_registry] = lambda: registry
    app.dependency_overrides[get_settings] = lambda: Settings(
        environment="test",
        admin_api_token="test-admin-secret",
    )
    client = TestClient(app)

    # Unauthenticated sync must fail with 401
    unauth = client.post("/api/v1/ingestion/sync/geosphere_tawes")
    assert unauth.status_code == 401

    # Trigger authorized on-demand sync via X-Admin-Token
    admin_headers = {"X-Admin-Token": "test-admin-secret"}
    sync_resp = client.post("/api/v1/ingestion/sync/geosphere_tawes", headers=admin_headers)
    assert sync_resp.status_code == 200
    assert sync_resp.json()["status"] == "ok"
    assert sync_resp.json()["stations_upserted"] == 3

    # Unknown provider -> 404
    bad_sync = client.post("/api/v1/ingestion/sync/unknown_provider", headers=admin_headers)
    assert bad_sync.status_code == 404

    # GeoJSON stations with bbox covering Upper Austria only
    stations_resp = client.get(
        "/api/v1/stations",
        params={"bbox": "13.5,47.8,14.8,48.6", "parameter": "temp_air_c"},
    )
    assert stations_resp.status_code == 200
    body = stations_resp.json()
    assert body["type"] == "FeatureCollection"
    assert body["total"] == 1
    assert body["features"][0]["properties"]["name"] == "LINZ-STADT"
    assert body["features"][0]["properties"]["latest"]["temp_air_c"]["value"] == 3.4

    # Invalid bbox -> 422
    bad_bbox = client.get("/api/v1/stations", params={"bbox": "15,48,14,47"})
    assert bad_bbox.status_code == 422

    # Station time series endpoint
    series_resp = client.get(
        "/api/v1/stations/geosphere_tawes:11343/series",
        params={"parameter": "snow_depth_cm", "agg": "raw"},
    )
    assert series_resp.status_code == 200
    series_data = series_resp.json()
    assert series_data["station_name"] == "SONNBLICK"
    assert len(series_data["points"]) == 2
    assert series_data["points"][-1]["value"] == 246.0

    # Grid catalog & ingestion status
    grids_resp = client.get("/api/v1/grids")
    assert grids_resp.status_code == 200
    grid_ids = {g["id"] for g in grids_resp.json()["datasets"]}
    assert {"inca_hourly", "spartacus_monthly", "winfore_daily", "snowgrid_daily"}.issubset(
        grid_ids
    )

    status_resp = client.get("/api/v1/ingestion/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["storage_backend"] == "memory"
    assert len(status_resp.json()["providers"]) == 1


def test_observation_upsert_is_idempotent() -> None:
    repo = InMemoryTelemetryRepository()
    ts = datetime(2027, 1, 1, 12, 0, tzinfo=UTC)
    obs = ObservationRecord(
        station_id="geosphere_tawes:11010",
        observed_at=ts,
        parameter_code="temp_air_c",
        value=2.0,
        unit="°C",
    )
    repo.upsert_observations([obs])
    repo.upsert_observations([obs.model_copy(update={"value": 2.5})])

    series = repo.get_series("geosphere_tawes:11010", "temp_air_c")
    assert len(series) == 1
    assert series[0].value == 2.5
