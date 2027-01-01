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
from app.ingestion.hydro.ooe import HydroOoeConnector
from app.ingestion.hydro.tirol import HydroTirolConnector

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
    return registry
