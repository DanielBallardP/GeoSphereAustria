from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.db.repository import TelemetryRepository
from app.ingestion.base import ConnectorRegistry, run_station_sync
from app.models.system import (
    ProviderHealthState,
    ProviderOperationalStatus,
    SystemStatusResponse,
)
from app.models.telemetry import IngestionRunStatus
from app.services.registry import load_data_sources

logger = logging.getLogger(__name__)

PROVIDER_METADATA: dict[str, tuple[str, str]] = {
    "geosphere_tawes": ("GeoSphere Austria TAWES", "Every 10 min"),
    "ehyd_national": ("eHYD / BMLUK National WFS (GW + 300 River Gauges)", "Every 15–60 min"),
    "hydro_ooe": ("Land Oberösterreich (hydro.ooe.gv.at)", "Hourly"),
    "hydro_tirol": ("Land Tirol Groundwater (hydro.tirol.gv.at)", "Hourly"),
    "hydro_tirol_rivers": ("Land Tirol River Stage (OGD_W.csv)", "Every 15 min"),
    "hydro_kaernten": ("Land Kärnten Groundwater (info.ktn.gv.at)", "Hourly"),
    "hydro_kaernten_rivers": ("Land Kärnten River Discharge & HQ1–HQ100", "Every 15 min"),
}


@dataclass
class ProviderRuntimeMetrics:
    consecutive_failures: int = 0
    circuit_open_until: datetime | None = None
    last_sync_at: datetime | None = None
    last_error: str | None = None


class IngestionScheduler:
    """Periodic Austrian OGD ingestion coordinator with per-provider circuit breaker."""

    def __init__(
        self,
        repository: TelemetryRepository,
        registry: ConnectorRegistry,
        *,
        enabled: bool = False,
        interval_seconds: int = 900,
        initial_delay_seconds: int = 5,
        failure_threshold: int = 3,
    ) -> None:
        self._repository = repository
        self._registry = registry
        self.enabled = enabled
        self.interval_seconds = max(30, interval_seconds)
        self.initial_delay_seconds = max(0, initial_delay_seconds)
        self.failure_threshold = max(1, failure_threshold)
        self.started_at = datetime.now(UTC)
        self.next_scheduled_sync_at: datetime | None = None
        self._metrics: dict[str, ProviderRuntimeMetrics] = {}
        self._task: asyncio.Task[None] | None = None
        self._stop_event: asyncio.Event | None = None

    def _get_metrics(self, provider_id: str) -> ProviderRuntimeMetrics:
        if provider_id not in self._metrics:
            self._metrics[provider_id] = ProviderRuntimeMetrics()
        return self._metrics[provider_id]

    def is_circuit_open(self, provider_id: str, now: datetime | None = None) -> bool:
        metrics = self._get_metrics(provider_id)
        if metrics.circuit_open_until is None:
            return False
        now_ts = now or datetime.now(UTC)
        if now_ts >= metrics.circuit_open_until:
            metrics.circuit_open_until = None
            return False
        return True

    def sync_provider_now(
        self,
        provider_id: str,
        *,
        force: bool = True,
    ) -> IngestionRunStatus | None:
        """Execute a single provider sync and update circuit-breaker metrics."""
        connector = self._registry.get(provider_id)
        if connector is None:
            return None

        now = datetime.now(UTC)
        metrics = self._get_metrics(provider_id)
        if not force and self.is_circuit_open(provider_id, now=now):
            logger.warning(
                "Skipping scheduled sync for '%s' (circuit open until %s)",
                provider_id,
                metrics.circuit_open_until,
            )
            return None

        result = run_station_sync(connector=connector, repository=self._repository)
        metrics.last_sync_at = result.finished_at or datetime.now(UTC)

        if result.status == "ok":
            metrics.consecutive_failures = 0
            metrics.circuit_open_until = None
            metrics.last_error = None
        else:
            metrics.consecutive_failures += 1
            metrics.last_error = result.error_message
            if metrics.consecutive_failures >= self.failure_threshold:
                exponent = metrics.consecutive_failures - self.failure_threshold
                backoff_minutes = min(60, 5 * (3**exponent))
                metrics.circuit_open_until = datetime.now(UTC) + timedelta(minutes=backoff_minutes)
                logger.warning(
                    "Circuit breaker opened for '%s' for %d min after %d consecutive failures",
                    provider_id,
                    backoff_minutes,
                    metrics.consecutive_failures,
                )

        return result

    def run_cycle(self, *, force: bool = False) -> list[IngestionRunStatus]:
        runs: list[IngestionRunStatus] = []
        for provider_id in self._registry.list_provider_ids():
            result = self.sync_provider_now(provider_id, force=force)
            if result is not None:
                runs.append(result)
        return runs

    async def start(self) -> None:
        if not self.enabled or self._task is not None:
            return
        self._stop_event = asyncio.Event()
        self._task = asyncio.create_task(self._loop(), name="geosphere-ingestion-scheduler")
        logger.info(
            "Started background Austrian OGD ingestion scheduler (interval=%ds, initial_delay=%ds)",
            self.interval_seconds,
            self.initial_delay_seconds,
        )

    async def stop(self) -> None:
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
            self.next_scheduled_sync_at = None

    async def _loop(self) -> None:
        assert self._stop_event is not None
        if self.initial_delay_seconds > 0:
            self.next_scheduled_sync_at = datetime.now(UTC) + timedelta(
                seconds=self.initial_delay_seconds
            )
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=self.initial_delay_seconds)
                return
            except TimeoutError:
                pass

        while not self._stop_event.is_set():
            try:
                await asyncio.to_thread(self.run_cycle, False)
            except Exception:
                logger.exception("Unexpected error during scheduled ingestion cycle")

            self.next_scheduled_sync_at = datetime.now(UTC) + timedelta(
                seconds=self.interval_seconds
            )
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=self.interval_seconds)
            except TimeoutError:
                continue

    def build_status_snapshot(self, *, app_version: str, environment: str) -> SystemStatusResponse:
        now = datetime.now(UTC)
        latest_runs = {
            run.provider: run for run in self._repository.list_latest_ingestion_runs()
        }
        providers: list[ProviderOperationalStatus] = []

        for provider_id in self._registry.list_provider_ids():
            display_name, cadence = PROVIDER_METADATA.get(
                provider_id, (provider_id, "Periodic")
            )
            run = latest_runs.get(provider_id)
            metrics = self._get_metrics(provider_id)
            circuit_open = self.is_circuit_open(provider_id, now=now)

            if circuit_open:
                state = ProviderHealthState.CIRCUIT_OPEN
            elif run is None:
                state = ProviderHealthState.IDLE
            elif run.status == "ok":
                state = ProviderHealthState.HEALTHY
            else:
                state = ProviderHealthState.DEGRADED

            providers.append(
                ProviderOperationalStatus(
                    provider_id=provider_id,
                    display_name=display_name,
                    cadence=cadence,
                    status=state,
                    stations_upserted=run.stations_upserted if run else 0,
                    observations_upserted=run.observations_upserted if run else 0,
                    last_sync_at=(
                        (run.finished_at or run.started_at) if run else metrics.last_sync_at
                    ),
                    latest_observation_at=run.latest_observation_at if run else None,
                    consecutive_failures=metrics.consecutive_failures,
                    circuit_open_until=metrics.circuit_open_until,
                    error_message=(
                        run.error_message if run and run.error_message else metrics.last_error
                    ),
                )
            )

        active_sources = sum(1 for s in load_data_sources() if s.status.value == "active")
        total_stations = len(self._repository.list_stations(active_only=False))
        overall_status = (
            "degraded"
            if any(
                p.status in {ProviderHealthState.DEGRADED, ProviderHealthState.CIRCUIT_OPEN}
                for p in providers
            )
            else "ok"
        )

        return SystemStatusResponse(
            status=overall_status,
            app_version=app_version,
            environment=environment,
            uptime_seconds=round((now - self.started_at).total_seconds(), 1),
            storage_backend=self._repository.backend_name,
            auto_sync_enabled=self.enabled,
            auto_sync_interval_seconds=self.interval_seconds,
            next_scheduled_sync_at=self.next_scheduled_sync_at,
            total_stations=total_stations,
            total_active_sources=active_sources,
            providers=providers,
        )
