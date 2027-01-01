from __future__ import annotations

import logging
from functools import lru_cache

from app.config import get_settings
from app.db.repository import (
    InMemoryTelemetryRepository,
    PostgresTelemetryRepository,
    TelemetryRepository,
)
from app.ingestion.base import ConnectorRegistry
from app.ingestion.geosphere.tawes import TawesConnector
from app.ingestion.hydro.ehyd import EhydNationalConnector
from app.ingestion.hydro.kaernten import HydroKaerntenConnector
from app.ingestion.hydro.kaernten_rivers import HydroKaerntenRiverConnector
from app.ingestion.hydro.ooe import HydroOoeConnector
from app.ingestion.hydro.tirol import HydroTirolConnector
from app.ingestion.hydro.tirol_rivers import HydroTirolRiverConnector
from app.services.scheduler import IngestionScheduler

logger = logging.getLogger(__name__)


@lru_cache
def get_telemetry_repository() -> TelemetryRepository:
    """Return PostgreSQL+PostGIS+TimescaleDB repository if reachable, else in-memory fallback."""
    settings = get_settings()
    if settings.environment != "test" and settings.database_url.startswith("postgresql"):
        pg_repo = PostgresTelemetryRepository(settings.database_url)
        if pg_repo.ping():
            logger.info("Connected to PostgreSQL + PostGIS + TimescaleDB telemetry store")
            return pg_repo
        logger.warning(
            "PostgreSQL not reachable at configured DATABASE_URL; "
            "falling back to InMemoryTelemetryRepository"
        )
    return InMemoryTelemetryRepository()


@lru_cache
def get_connector_registry() -> ConnectorRegistry:
    registry = ConnectorRegistry()
    registry.register(TawesConnector())
    registry.register(EhydNationalConnector())
    registry.register(HydroOoeConnector())
    registry.register(HydroTirolConnector())
    registry.register(HydroKaerntenConnector())
    registry.register(HydroKaerntenRiverConnector())
    registry.register(HydroTirolRiverConnector())
    return registry


@lru_cache
def get_ingestion_scheduler() -> IngestionScheduler:
    settings = get_settings()
    return IngestionScheduler(
        repository=get_telemetry_repository(),
        registry=get_connector_registry(),
        enabled=settings.auto_sync_enabled,
        interval_seconds=settings.auto_sync_interval_seconds,
        initial_delay_seconds=settings.auto_sync_initial_delay_seconds,
        failure_threshold=settings.scheduler_circuit_breaker_threshold,
    )
