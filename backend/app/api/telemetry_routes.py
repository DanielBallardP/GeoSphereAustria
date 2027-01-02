from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.auth import require_admin_token
from app.db.repository import TelemetryRepository
from app.ingestion.base import ConnectorRegistry
from app.ingestion.geosphere.grids import GEOSPHERE_GRID_CATALOG
from app.models.telemetry import (
    AggregationInterval,
    GeoJSONPoint,
    GridCatalogResponse,
    IngestionRunStatus,
    IngestionStatusResponse,
    StationFeature,
    StationFeatureCollection,
    StationFeatureProperties,
    StationSeriesResponse,
)
from app.services.runtime import (
    get_connector_registry,
    get_ingestion_scheduler,
    get_telemetry_repository,
)
from app.services.scheduler import IngestionScheduler

telemetry_router = APIRouter(prefix="/api/v1", tags=["telemetry"])


def _parse_bbox(raw_bbox: str | None) -> tuple[float, float, float, float] | None:
    if raw_bbox is None:
        return None
    parts = [p.strip() for p in raw_bbox.split(",")]
    if len(parts) != 4:
        raise HTTPException(
            status_code=422,
            detail="bbox must contain 4 comma-separated floats: minLon,minLat,maxLon,maxLat",
        )
    try:
        min_lon, min_lat, max_lon, max_lat = (float(p) for p in parts)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="bbox values must be valid numbers") from exc
    if min_lon >= max_lon or min_lat >= max_lat:
        raise HTTPException(
            status_code=422,
            detail="bbox must satisfy minLon < maxLon and minLat < maxLat",
        )
    return (min_lon, min_lat, max_lon, max_lat)


@telemetry_router.get("/stations", response_model=StationFeatureCollection)
def list_stations(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    provider: Annotated[str | None, Query()] = None,
    bundesland: Annotated[str | None, Query()] = None,
    parameter: Annotated[str | None, Query()] = None,
    bbox: Annotated[str | None, Query(description="minLon,minLat,maxLon,maxLat")] = None,
    active_only: Annotated[bool, Query()] = True,
) -> StationFeatureCollection:
    parsed_bbox = _parse_bbox(bbox)
    rows = repo.list_stations(
        provider=provider,
        bundesland=bundesland,
        parameter=parameter,
        bbox=parsed_bbox,
        active_only=active_only,
    )
    features = [
        StationFeature(
            id=station.station_id,
            geometry=GeoJSONPoint(coordinates=(station.longitude, station.latitude)),
            properties=StationFeatureProperties(
                station_id=station.station_id,
                provider=station.provider,
                external_id=station.external_id,
                name=station.name,
                bundesland=station.bundesland,
                elevation_m=station.elevation_m,
                is_active=station.is_active,
                parameters=station.parameters,
                latest=latest,
            ),
        )
        for station, latest in rows
    ]
    return StationFeatureCollection(total=len(features), features=features)


@telemetry_router.get("/stations/{station_id}/series", response_model=StationSeriesResponse)
def get_station_series(
    station_id: str,
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    parameter: Annotated[str, Query(description="Canonical parameter code, e.g. temp_air_c")],
    from_ts: Annotated[datetime | None, Query(alias="from")] = None,
    to_ts: Annotated[datetime | None, Query(alias="to")] = None,
    agg: Annotated[AggregationInterval, Query()] = AggregationInterval.RAW,
) -> StationSeriesResponse:
    station = repo.get_station(station_id)
    if station is None:
        raise HTTPException(status_code=404, detail=f"Station '{station_id}' not found")

    points = repo.get_series(
        station_id=station_id,
        parameter=parameter,
        from_ts=from_ts,
        to_ts=to_ts,
        aggregation=agg,
    )
    return StationSeriesResponse(
        station_id=station.station_id,
        station_name=station.name,
        provider=station.provider,
        parameter=parameter,
        aggregation=agg,
        unit=points[0].unit if points else None,
        points=points,
    )


@telemetry_router.get("/grids", response_model=GridCatalogResponse)
def list_grid_datasets() -> GridCatalogResponse:
    datasets = list(GEOSPHERE_GRID_CATALOG)
    return GridCatalogResponse(total=len(datasets), datasets=datasets)


@telemetry_router.get("/ingestion/status", response_model=IngestionStatusResponse)
def get_ingestion_status(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
) -> IngestionStatusResponse:
    return IngestionStatusResponse(
        storage_backend=repo.backend_name,
        providers=repo.list_latest_ingestion_runs(),
    )


@telemetry_router.post(
    "/ingestion/sync/{provider}",
    response_model=IngestionRunStatus,
    dependencies=[Depends(require_admin_token)],
)
def trigger_provider_sync(
    provider: str,
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    registry: Annotated[ConnectorRegistry, Depends(get_connector_registry)],
    scheduler: Annotated[IngestionScheduler, Depends(get_ingestion_scheduler)],
) -> IngestionRunStatus:
    connector = registry.get(provider)
    if connector is None:
        available = ", ".join(registry.list_provider_ids())
        raise HTTPException(
            status_code=404,
            detail=f"Unknown ingestion provider '{provider}'. Registered: {available}",
        )
    # Use scheduler directly when default runtime matches, else wrap cleanly for overridden tests
    if scheduler._registry is registry and scheduler._repository is repo:
        result = scheduler.sync_provider_now(provider, force=True)
        assert result is not None
        return result
    temp_scheduler = IngestionScheduler(repository=repo, registry=registry)
    result = temp_scheduler.sync_provider_now(provider, force=True)
    assert result is not None
    return result


@telemetry_router.post(
    "/ingestion/sync-all",
    response_model=IngestionStatusResponse,
    dependencies=[Depends(require_admin_token)],
)
def trigger_all_providers_sync(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    registry: Annotated[ConnectorRegistry, Depends(get_connector_registry)],
    scheduler: Annotated[IngestionScheduler, Depends(get_ingestion_scheduler)],
) -> IngestionStatusResponse:
    if scheduler._registry is registry and scheduler._repository is repo:
        runs = scheduler.run_cycle(force=True)
    else:
        temp_scheduler = IngestionScheduler(repository=repo, registry=registry)
        runs = temp_scheduler.run_cycle(force=True)
    return IngestionStatusResponse(storage_backend=repo.backend_name, providers=runs)
