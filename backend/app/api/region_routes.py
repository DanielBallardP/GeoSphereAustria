from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.db.repository import TelemetryRepository
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId
from app.services.gemeinden import load_austria_gemeinden, search_gemeinden
from app.services.regions import (
    build_bundesland_climate_summary,
    load_bezirke_geojson,
    load_bundeslaender_geojson,
)
from app.services.runtime import get_telemetry_repository

region_router = APIRouter(prefix="/api/v1/regions", tags=["regions"])


@region_router.get("/bundeslaender")
def get_bundeslaender_boundaries() -> dict[str, Any]:
    """Return official simplified Austrian Bundesländer (9 federal states, CC BY 4.0)."""
    return load_bundeslaender_geojson()


@region_router.get("/bezirke")
def get_bezirke_boundaries() -> dict[str, Any]:
    """Return official simplified Austrian Politische Bezirke (117 districts, CC BY 4.0)."""
    return load_bezirke_geojson()


@region_router.get("/gemeinden/search")
def search_austria_gemeinden(
    q: Annotated[str, Query(min_length=1, max_length=80)],
    limit: Annotated[int, Query(ge=1, le=25)] = 10,
) -> dict[str, Any]:
    """Search all ~2,118 Austrian Gemeinden and 4-digit PLZ postal codes (CC BY 4.0)."""
    matches = search_gemeinden(q, limit=limit)
    return {
        "query": q,
        "total_indexed": len(load_austria_gemeinden()),
        "total": len(matches),
        "results": matches,
    }


@region_router.get("/summary")
def get_regional_climate_summary(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> dict[str, Any]:
    """Return 9-Bundesländer GeoJSON enriched with climate & live telemetry summaries."""
    return build_bundesland_climate_summary(
        repo=repo,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )
