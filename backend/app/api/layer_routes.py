from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.db.repository import TelemetryRepository
from app.modeling.cube_reader import ClimateCubeStatusResponse, get_climate_cube_status
from app.modeling.scenarios import get_scenarios_catalog
from app.models.adaptation import SectorAdaptationResponse
from app.models.compare import CompareSummaryResponse
from app.models.hazards import (
    AlpineHazardCollectionResponse,
    HoraFloodCollectionResponse,
    SoilRetentionCollectionResponse,
)
from app.models.impacts import (
    ForestVitalityCollectionResponse,
    UrbanHeatCollectionResponse,
)
from app.models.inspect import InspectRequest, InspectResponse
from app.models.layers import ClimateSurfaceResponse, GlacierCollectionResponse
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    ScenariosCatalogResponse,
    SeasonId,
)
from app.services.adaptation import build_sector_adaptation_report
from app.services.climate_surface import build_climate_surface
from app.services.compare import build_compare_summary
from app.services.environmental_layers import (
    build_alpine_hazards_layer,
    build_hora_flood_layer,
    build_soil_retention_layer,
)
from app.services.glaciers import get_glaciers_for_epoch
from app.services.impacts import build_forest_vitality_layer, build_urban_heat_layer
from app.services.inspector import inspect_austria_location
from app.services.raster_renderer import (
    RasterLayerConfigResponse,
    RasterVariableId,
    build_raster_layer_config,
    render_climate_raster_png,
)
from app.services.runtime import get_telemetry_repository

layer_router = APIRouter(prefix="/api/v1", tags=["layers"])


@layer_router.get("/scenarios", response_model=ScenariosCatalogResponse)
def read_scenarios_catalog() -> ScenariosCatalogResponse:
    return get_scenarios_catalog()


@layer_router.get("/scenarios/cube-status", response_model=ClimateCubeStatusResponse)
def read_climate_cube_status() -> ClimateCubeStatusResponse:
    """Report active gridded ÖKS15/ÖKS26 cube, real 1 km DEM & TiTiler COG status."""
    return get_climate_cube_status()


@layer_router.get("/layers/climate-surface", response_model=ClimateSurfaceResponse)
def read_climate_surface(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    cell_size_deg: Annotated[float, Query(ge=0.08, le=0.35)] = 0.14,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> ClimateSurfaceResponse:
    return build_climate_surface(
        repo=repo,
        cell_size_deg=cell_size_deg,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )


@layer_router.get("/cryosphere/glaciers", response_model=GlacierCollectionResponse)
def read_glaciers(
    epoch: Annotated[
        int, Query(ge=1961, le=2100, description="Target year (1961–2100; GI1–GI5 & ELA future)")
    ] = 2023,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> GlacierCollectionResponse:
    return get_glaciers_for_epoch(
        epoch_year=epoch,
        scenario=scenario,
        quantile=quantile,
    )


@layer_router.post("/inspect", response_model=InspectResponse)
def inspect_location(
    payload: InspectRequest,
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
) -> InspectResponse:
    return inspect_austria_location(request=payload, repo=repo)


@layer_router.get("/layers/soil-retention", response_model=SoilRetentionCollectionResponse)
def read_soil_retention(
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> SoilRetentionCollectionResponse:
    return build_soil_retention_layer(
        year=year, scenario=scenario, season=season, quantile=quantile
    )


@layer_router.get("/layers/hora-flood-zones", response_model=HoraFloodCollectionResponse)
def read_hora_flood_zones(
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> HoraFloodCollectionResponse:
    return build_hora_flood_layer(year=year, scenario=scenario, season=season, quantile=quantile)


@layer_router.get("/layers/alpine-hazards", response_model=AlpineHazardCollectionResponse)
def read_alpine_hazards(
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> AlpineHazardCollectionResponse:
    return build_alpine_hazards_layer(
        year=year, scenario=scenario, season=season, quantile=quantile
    )


@layer_router.get("/layers/forest-vitality", response_model=ForestVitalityCollectionResponse)
def read_forest_vitality(
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> ForestVitalityCollectionResponse:
    return build_forest_vitality_layer(
        year=year, scenario=scenario, season=season, quantile=quantile
    )


@layer_router.get("/layers/urban-heat", response_model=UrbanHeatCollectionResponse)
def read_urban_heat(
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> UrbanHeatCollectionResponse:
    return build_urban_heat_layer(
        year=year, scenario=scenario, season=season, quantile=quantile
    )


@layer_router.get("/adaptation/sectors", response_model=SectorAdaptationResponse)
def read_sector_adaptation(
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
    adaptation_level_pct: Annotated[int, Query(ge=0, le=100)] = 0,
) -> SectorAdaptationResponse:
    return build_sector_adaptation_report(
        year=year,
        scenario=scenario,
        quantile=quantile,
        adaptation_level_pct=adaptation_level_pct,
    )


@layer_router.get("/layers/compare-summary", response_model=CompareSummaryResponse)
def read_compare_summary(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    year_a: Annotated[int, Query(ge=1961, le=2100)] = 1991,
    scenario_a: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season_a: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile_a: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
    year_b: Annotated[int, Query(ge=1961, le=2100)] = 2085,
    scenario_b: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_4_0,
    season_b: Annotated[SeasonId, Query()] = SeasonId.SUMMER,
    quantile_b: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> CompareSummaryResponse:
    return build_compare_summary(
        repo=repo,
        year_a=year_a,
        scenario_a=scenario_a,
        season_a=season_a,
        quantile_a=quantile_a,
        year_b=year_b,
        scenario_b=scenario_b,
        season_b=season_b,
        quantile_b=quantile_b,
    )


@layer_router.get("/layers/raster-config", response_model=RasterLayerConfigResponse)
def read_raster_layer_config(
    variable: Annotated[RasterVariableId, Query()] = RasterVariableId.TEMPERATURE,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
    delta: Annotated[bool, Query()] = False,
) -> RasterLayerConfigResponse:
    return build_raster_layer_config(
        variable=variable,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
        delta=delta,
    )


@layer_router.get("/layers/climate-raster.png")
def read_climate_raster_png(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    variable: Annotated[RasterVariableId, Query()] = RasterVariableId.TEMPERATURE,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
    delta: Annotated[bool, Query()] = False,
) -> Response:
    png_bytes = render_climate_raster_png(
        repo=repo,
        variable=variable,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
        delta=delta,
    )
    return Response(content=png_bytes, media_type="image/png")
