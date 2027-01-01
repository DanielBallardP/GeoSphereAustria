from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from app.config import get_settings
from app.models.map_config import MapConfigResponse
from app.models.sources import (
    DataSource,
    DataSourceCategory,
    HealthResponse,
    IntegrationStatus,
    ProvenanceTier,
    ServiceComponentHealth,
    SourceRegistryResponse,
)
from app.models.system import SystemStatusResponse
from app.services.map_config import get_map_config
from app.services.registry import (
    filter_data_sources,
    get_data_source_by_id,
    load_data_sources,
)
from app.services.runtime import (
    get_connector_registry,
    get_ingestion_scheduler,
    get_telemetry_repository,
)

health_router = APIRouter(tags=["system"])
api_v1_router = APIRouter(prefix="/api/v1", tags=["v1"])


@health_router.get("/health", response_model=HealthResponse)
def get_health() -> HealthResponse:
    settings = get_settings()
    registry_count = len(load_data_sources())
    repo = get_telemetry_repository()
    connectors = get_connector_registry().list_provider_ids()
    return HealthResponse(
        status="ok",
        version=settings.app_version,
        environment=settings.environment,
        timestamp_utc=datetime.now(UTC).isoformat(),
        components=[
            ServiceComponentHealth(
                name="source_registry",
                status="ok",
                detail=f"{registry_count} Austrian open data sources loaded",
            ),
            ServiceComponentHealth(
                name="telemetry_storage",
                status="ok",
                detail=(
                    f"Active backend: {repo.backend_name} "
                    f"(connectors: {', '.join(connectors)})"
                ),
            ),
            ServiceComponentHealth(
                name="object_storage",
                status="configured",
                detail=f"S3/MinIO bucket '{settings.s3_bucket}' (Zarr/COG/PMTiles)",
            ),
        ],
    )


@api_v1_router.get("/sources", response_model=SourceRegistryResponse)
def list_sources(
    category: Annotated[DataSourceCategory | None, Query()] = None,
    tier: Annotated[ProvenanceTier | None, Query()] = None,
    status: Annotated[IntegrationStatus | None, Query()] = None,
) -> SourceRegistryResponse:
    sources = filter_data_sources(category=category, tier=tier, status=status)
    return SourceRegistryResponse(total=len(sources), sources=sources)


@api_v1_router.get("/sources/{source_id}", response_model=DataSource)
def get_source(source_id: str) -> DataSource:
    source = get_data_source_by_id(source_id)
    if source is None:
        raise HTTPException(status_code=404, detail=f"Data source '{source_id}' not found")
    return source


@api_v1_router.get("/map/config", response_model=MapConfigResponse)
def read_map_config() -> MapConfigResponse:
    return get_map_config()


@api_v1_router.get("/system/status", response_model=SystemStatusResponse)
def read_system_status() -> SystemStatusResponse:
    settings = get_settings()
    scheduler = get_ingestion_scheduler()
    return scheduler.build_status_snapshot(
        app_version=settings.app_version,
        environment=settings.environment,
    )
