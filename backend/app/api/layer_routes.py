from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.db.repository import TelemetryRepository
from app.models.layers import ClimateSurfaceResponse, GlacierCollectionResponse
from app.services.climate_surface import build_climate_surface
from app.services.glaciers import get_glaciers_for_epoch
from app.services.runtime import get_telemetry_repository

layer_router = APIRouter(prefix="/api/v1", tags=["layers"])


@layer_router.get("/layers/climate-surface", response_model=ClimateSurfaceResponse)
def read_climate_surface(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    cell_size_deg: Annotated[float, Query(ge=0.08, le=0.35)] = 0.14,
) -> ClimateSurfaceResponse:
    return build_climate_surface(repo=repo, cell_size_deg=cell_size_deg)


@layer_router.get("/cryosphere/glaciers", response_model=GlacierCollectionResponse)
def read_glaciers(
    epoch: Annotated[
        int, Query(description="Glacier inventory epoch (1969, 1998, 2006, 2015, 2023)")
    ] = 2023,
) -> GlacierCollectionResponse:
    return get_glaciers_for_epoch(epoch_year=epoch)
