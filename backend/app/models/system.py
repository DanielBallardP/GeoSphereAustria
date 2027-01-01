from __future__ import annotations

from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


class ProviderHealthState(StrEnum):
    IDLE = "idle"
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    CIRCUIT_OPEN = "circuit_open"


class ProviderOperationalStatus(BaseModel):
    provider_id: str
    display_name: str
    cadence: str
    status: ProviderHealthState
    stations_upserted: int = 0
    observations_upserted: int = 0
    last_sync_at: datetime | None = None
    latest_observation_at: datetime | None = None
    consecutive_failures: int = 0
    circuit_open_until: datetime | None = None
    error_message: str | None = None


class SystemStatusResponse(BaseModel):
    status: str
    app_version: str
    environment: str
    uptime_seconds: float
    storage_backend: str
    auto_sync_enabled: bool
    auto_sync_interval_seconds: int
    next_scheduled_sync_at: datetime | None = None
    total_stations: int
    total_active_sources: int
    providers: list[ProviderOperationalStatus]
