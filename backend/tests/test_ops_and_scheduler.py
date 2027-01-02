from __future__ import annotations

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.db.repository import InMemoryTelemetryRepository
from app.ingestion.base import ConnectorRegistry
from app.main import create_app
from app.middleware.rate_limit import SlidingWindowRateLimitMiddleware
from app.modeling.scenarios import get_live_year
from app.models.sources import ProvenanceTier
from app.models.telemetry import ObservationRecord, StationRecord
from app.services.scheduler import IngestionScheduler


class _FlakyConnector:
    provider_id = "flaky_test"
    dataset_id = "flaky-v1"

    def __init__(self, should_fail: bool = True) -> None:
        self.should_fail = should_fail
        self.calls = 0

    def fetch_stations(self) -> list[StationRecord]:
        self.calls += 1
        if self.should_fail:
            raise RuntimeError("Upstream provider timeout")
        return [
            StationRecord(
                station_id="flaky_test:1",
                provider="flaky_test",
                external_id="1",
                name="Test Station",
                latitude=48.2,
                longitude=14.1,
                elevation_m=320.0,
                bundesland="Oberösterreich",
                parameters=["temp_air_c"],
            )
        ]

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        now = datetime.now(UTC)
        return [
            ObservationRecord(
                station_id=s.station_id,
                parameter_code="temp_air_c",
                observed_at=now,
                value=12.4,
                unit="°C",
                provenance_tier=ProvenanceTier.OBSERVED,
            )
            for s in stations
        ]


def test_scheduler_circuit_breaker_and_recovery() -> None:
    repo = InMemoryTelemetryRepository()
    registry = ConnectorRegistry()
    flaky = _FlakyConnector(should_fail=True)
    registry.register(flaky)

    scheduler = IngestionScheduler(
        repository=repo,
        registry=registry,
        enabled=False,
        failure_threshold=2,
    )

    # First two failures open the circuit breaker
    r1 = scheduler.sync_provider_now("flaky_test", force=False)
    r2 = scheduler.sync_provider_now("flaky_test", force=False)
    assert r1 is not None and r1.status == "error"
    assert r2 is not None and r2.status == "error"
    assert scheduler.is_circuit_open("flaky_test") is True

    # Non-forced scheduled tick must skip open circuit
    calls_before = flaky.calls
    r3 = scheduler.sync_provider_now("flaky_test", force=False)
    assert r3 is None
    assert flaky.calls == calls_before

    # Status snapshot reflects degraded / circuit_open state
    snap_open = scheduler.build_status_snapshot(app_version="0.1.0", environment="test")
    assert snap_open.status == "degraded"
    assert snap_open.providers[0].status == "circuit_open"
    assert snap_open.providers[0].consecutive_failures == 2

    # Manual forced sync recovers once upstream is healthy again
    flaky.should_fail = False
    r4 = scheduler.sync_provider_now("flaky_test", force=True)
    assert r4 is not None and r4.status == "ok"
    assert scheduler.is_circuit_open("flaky_test") is False

    snap_ok = scheduler.build_status_snapshot(app_version="0.1.0", environment="test")
    assert snap_ok.status == "ok"
    assert snap_ok.providers[0].status == "healthy"
    assert snap_ok.total_stations == 1


def test_system_status_and_http_cache_headers() -> None:
    client = TestClient(create_app())

    status_res = client.get("/api/v1/system/status")
    assert status_res.status_code == 200
    assert status_res.headers.get("cache-control") == "no-store"
    assert "x-response-time-ms" in status_res.headers
    body = status_res.json()
    assert body["total_active_sources"] == 19
    assert len(body["providers"]) >= 5

    # Reference catalog gets 1-hour public cache
    sources_res = client.get("/api/v1/sources")
    assert sources_res.status_code == 200
    assert "max-age=3600" in sources_res.headers.get("cache-control", "")

    # Projection query (2075) gets 15-minute public cache
    proj_res = client.get("/api/v1/layers/soil-retention?year=2075&scenario=gwl_4_0")
    assert proj_res.status_code == 200
    assert "max-age=900" in proj_res.headers.get("cache-control", "")

    # Live stations bypass stale browser cache after live sync while allowing short CDN s-maxage
    live_res = client.get("/api/v1/stations")
    assert live_res.status_code == 200
    assert "no-cache" in live_res.headers.get("cache-control", "")
    assert "s-maxage=60" in live_res.headers.get("cache-control", "")


def test_ingestion_sync_endpoints_fail_closed_and_accept_bearer_token() -> None:
    # Fail closed (403) when ADMIN_API_TOKEN is not configured
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        environment="production",
        admin_api_token=None,
    )
    client = TestClient(app)
    assert client.post("/api/v1/ingestion/sync-all").status_code == 403
    assert client.post("/api/v1/ingestion/sync/geosphere_tawes").status_code == 403

    # Reject wrong token (401) when ADMIN_API_TOKEN is configured
    app.dependency_overrides[get_settings] = lambda: Settings(
        environment="production",
        admin_api_token="super-secret-token",
    )
    assert (
        client.post(
            "/api/v1/ingestion/sync-all",
            headers={"Authorization": "Bearer wrong-token"},
        ).status_code
        == 401
    )


def test_sliding_window_rate_limiter_enforces_429() -> None:
    mini = FastAPI()
    mini.add_middleware(
        SlidingWindowRateLimitMiddleware,
        enabled=True,
        max_requests=2,
        window_seconds=60,
    )

    @mini.get("/api/v1/ping")
    def _ping() -> dict[str, str]:
        return {"ok": "yes"}

    client = TestClient(mini)
    r1 = client.get("/api/v1/ping")
    r2 = client.get("/api/v1/ping")
    r3 = client.get("/api/v1/ping")
    assert r1.status_code == 200
    assert r1.headers.get("x-ratelimit-remaining") == "1"
    assert r2.status_code == 200
    assert r2.headers.get("x-ratelimit-remaining") == "0"
    assert r3.status_code == 429
    assert int(r3.headers.get("retry-after", "0")) >= 1


def test_dynamic_live_year_respects_override(monkeypatch) -> None:
    get_settings.cache_clear()
    try:
        monkeypatch.setenv("LIVE_YEAR_OVERRIDE", "2028")
        get_settings.cache_clear()
        assert get_live_year() == 2028
    finally:
        monkeypatch.delenv("LIVE_YEAR_OVERRIDE", raising=False)
        get_settings.cache_clear()
