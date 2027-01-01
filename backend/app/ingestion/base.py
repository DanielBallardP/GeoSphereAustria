from __future__ import annotations

from datetime import UTC, datetime
from typing import Protocol

from app.db.repository import TelemetryRepository
from app.models.telemetry import IngestionRunStatus, ObservationRecord, StationRecord


class StationConnector(Protocol):
    """Pluggable provider adapter interface shared across GeoSphere, eHYD, and Bundesländer."""

    provider_id: str
    dataset_id: str

    def fetch_stations(self) -> list[StationRecord]: ...

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]: ...


def run_station_sync(
    connector: StationConnector,
    repository: TelemetryRepository,
) -> IngestionRunStatus:
    """Execute an idempotent station + observation sync and record telemetry health."""
    started_at = datetime.now(UTC)
    try:
        stations = connector.fetch_stations()
        stations_count = repository.upsert_stations(stations)

        active_stations = [s for s in stations if s.is_active]
        observations = connector.fetch_current_observations(active_stations)
        obs_count = repository.upsert_observations(observations)

        latest_ts = max((o.observed_at for o in observations), default=None)
        run = IngestionRunStatus(
            provider=connector.provider_id,
            dataset_id=connector.dataset_id,
            status="ok",
            started_at=started_at,
            finished_at=datetime.now(UTC),
            stations_upserted=stations_count,
            observations_upserted=obs_count,
            latest_observation_at=latest_ts,
        )
        repository.record_ingestion_run(run)
        return run
    except Exception as exc:
        run = IngestionRunStatus(
            provider=connector.provider_id,
            dataset_id=connector.dataset_id,
            status="error",
            started_at=started_at,
            finished_at=datetime.now(UTC),
            error_message=str(exc),
        )
        repository.record_ingestion_run(run)
        return run


class ConnectorRegistry:
    """Registry of live station ingestion connectors (extensible across PRs #3, #4+)."""

    def __init__(self) -> None:
        self._connectors: dict[str, StationConnector] = {}

    def register(self, connector: StationConnector) -> None:
        self._connectors[connector.provider_id] = connector

    def get(self, provider_id: str) -> StationConnector | None:
        return self._connectors.get(provider_id)

    def list_provider_ids(self) -> list[str]:
        return sorted(self._connectors)
