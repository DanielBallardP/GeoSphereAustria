from datetime import UTC, datetime

from fastapi.testclient import TestClient

from app.db.repository import InMemoryTelemetryRepository
from app.main import create_app
from app.models.telemetry import ObservationRecord, StationRecord
from app.services.runtime import get_telemetry_repository


def test_climate_surface_uses_lapse_rate_and_live_tawes_when_present() -> None:
    repo = InMemoryTelemetryRepository()
    app = create_app()
    app.dependency_overrides[get_telemetry_repository] = lambda: repo
    client = TestClient(app)

    # Prior mode when no stations ingested yet
    prior_resp = client.get("/api/v1/layers/climate-surface", params={"cell_size_deg": 0.25})
    assert prior_resp.status_code == 200
    prior = prior_resp.json()
    assert prior["station_sample_count"] == 0
    assert len(prior["cells"]) > 50
    assert 250 <= prior["snowline_0c_elevation_m"] <= 4200

    # Ingest 3 live TAWES stations across elevation gradient -> reanalysis mode
    ts = datetime(2027, 1, 1, 21, 0, tzinfo=UTC)
    stations = [
        StationRecord(
            station_id="geosphere_tawes:11010",
            provider="geosphere_tawes",
            external_id="11010",
            name="LINZ",
            bundesland="Oberösterreich",
            latitude=48.30,
            longitude=14.29,
            elevation_m=263.0,
            parameters=["temp_air_c", "precip_mm"],
        ),
        StationRecord(
            station_id="geosphere_tawes:11343",
            provider="geosphere_tawes",
            external_id="11343",
            name="SONNBLICK",
            bundesland="Salzburg",
            latitude=47.05,
            longitude=12.96,
            elevation_m=3109.0,
            parameters=["temp_air_c", "snow_depth_cm"],
        ),
        StationRecord(
            station_id="geosphere_tawes:11035",
            provider="geosphere_tawes",
            external_id="11035",
            name="WIEN HOHE WARTE",
            bundesland="Wien",
            latitude=48.25,
            longitude=16.36,
            elevation_m=198.0,
            parameters=["temp_air_c", "precip_mm"],
        ),
    ]
    repo.upsert_stations(stations)
    repo.upsert_observations(
        [
            ObservationRecord(
                station_id="geosphere_tawes:11010",
                observed_at=ts,
                parameter_code="temp_air_c",
                value=8.0,
                unit="°C",
            ),
            ObservationRecord(
                station_id="geosphere_tawes:11343",
                observed_at=ts,
                parameter_code="temp_air_c",
                value=-10.0,
                unit="°C",
            ),
            ObservationRecord(
                station_id="geosphere_tawes:11343",
                observed_at=ts,
                parameter_code="snow_depth_cm",
                value=240.0,
                unit="cm",
            ),
            ObservationRecord(
                station_id="geosphere_tawes:11035",
                observed_at=ts,
                parameter_code="temp_air_c",
                value=9.0,
                unit="°C",
            ),
        ]
    )

    live_resp = client.get("/api/v1/layers/climate-surface", params={"cell_size_deg": 0.25})
    assert live_resp.status_code == 200
    live = live_resp.json()
    assert live["station_sample_count"] == 3
    assert live["provenance_tier"] == "reanalysis"
    # Verify high-Alpine cells are colder than eastern lowland cells
    cells = live["cells"]
    highest = max(cells, key=lambda c: c["elevation_m"])
    lowest = min(cells, key=lambda c: c["elevation_m"])
    assert highest["temp_air_c"] < lowest["temp_air_c"]


def test_glaciers_gi1_to_gi5_recession_api() -> None:
    client = TestClient(create_app())
    g1969 = client.get("/api/v1/cryosphere/glaciers", params={"epoch": 1969}).json()
    g2023 = client.get("/api/v1/cryosphere/glaciers", params={"epoch": 2023}).json()

    assert g1969["epoch_year"] == 1969
    assert g2023["epoch_year"] == 2023
    assert g1969["total_glaciers"] == 10
    assert g2023["total_area_km2"] < g1969["total_area_km2"] * 0.5

    pasterze_2023 = next(
        f for f in g2023["features"] if f["properties"]["glacier_id"] == "pasterze"
    )
    assert pasterze_2023["properties"]["inventory_code"] == "GI5"
    assert pasterze_2023["properties"]["area_loss_pct"] > 50.0
