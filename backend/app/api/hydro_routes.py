from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from app.db.repository import TelemetryRepository
from app.ingestion.base import ConnectorRegistry
from app.ingestion.hydro.ehyd import LFRZ_HYDRO_WFS_URL
from app.ingestion.hydro.kaernten import KTN_GW_GEOJSON_URL
from app.ingestion.hydro.kaernten_rivers import KTN_RIVER_GEOJSON_URL
from app.ingestion.hydro.ooe import OOE_GWS_ZRXP_URL
from app.ingestion.hydro.tirol import TIROL_GWA_CSV_URL
from app.ingestion.hydro.tirol_rivers import TIROL_RIVER_W_CSV_URL
from app.models.hydro import (
    AquiferType,
    GroundwaterBodyFeature,
    GroundwaterBodyFeatureCollection,
    HydroProviderInfo,
    HydroProvidersResponse,
    RiverGaugeCollectionResponse,
)
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId
from app.services.hydro_analytics import build_groundwater_body_features
from app.services.river_gauges import build_river_gauge_collection
from app.services.runtime import get_connector_registry, get_telemetry_repository

hydro_router = APIRouter(prefix="/api/v1/hydro", tags=["hydrography"])


@hydro_router.get("/groundwater-bodies", response_model=GroundwaterBodyFeatureCollection)
def list_groundwater_bodies(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    aquifer_type: Annotated[AquiferType | None, Query()] = None,
    bundesland: Annotated[str | None, Query()] = None,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> GroundwaterBodyFeatureCollection:
    features = build_groundwater_body_features(
        repo=repo,
        aquifer_type=aquifer_type,
        bundesland=bundesland,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )
    return GroundwaterBodyFeatureCollection(total=len(features), features=features)


@hydro_router.get("/groundwater-bodies/{body_id}", response_model=GroundwaterBodyFeature)
def get_groundwater_body(
    body_id: str,
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
) -> GroundwaterBodyFeature:
    for feature in build_groundwater_body_features(repo=repo):
        if feature.id == body_id:
            return feature
    raise HTTPException(status_code=404, detail=f"Groundwater body '{body_id}' not found")


@hydro_router.get("/river-gauges", response_model=RiverGaugeCollectionResponse)
def list_river_gauges(
    repo: Annotated[TelemetryRepository, Depends(get_telemetry_repository)],
    bundesland: Annotated[str | None, Query()] = None,
    year: Annotated[int | None, Query(ge=1961, le=2100)] = None,
    scenario: Annotated[ClimateScenarioId, Query()] = ClimateScenarioId.GWL_3_0,
    season: Annotated[SeasonId, Query()] = SeasonId.ANNUAL,
    quantile: Annotated[EnsembleQuantile, Query()] = EnsembleQuantile.P50,
) -> RiverGaugeCollectionResponse:
    return build_river_gauge_collection(
        repo=repo,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
        bundesland=bundesland,
    )


@hydro_router.get("/providers", response_model=HydroProvidersResponse)
def list_hydro_providers(
    registry: Annotated[ConnectorRegistry, Depends(get_connector_registry)],
) -> HydroProvidersResponse:
    registered = set(registry.list_provider_ids())
    providers = [
        HydroProviderInfo(
            provider_id="ehyd_national",
            name="eHYD / BMLUK National Hydrography WFS",
            coverage="All 9 Austrian Bundesländer (232+ GW wells, 300+ river gauges)",
            dataset_url=LFRZ_HYDRO_WFS_URL,
            format="OGC WFS 2.0 GeoJSON (EPSG:4326)",
            registered="ehyd_national" in registered,
            metadata={"layers": ["i000501:grundwasser_aktuell", "i000501:pegel_aktuell"]},
        ),
        HydroProviderInfo(
            provider_id="hydro_ooe",
            name="Hydrographischer Dienst Oberösterreich (hydro.ooe.gv.at)",
            coverage="Oberösterreich (53+ live hourly groundwater wells)",
            dataset_url=OOE_GWS_ZRXP_URL,
            format="KISTERS WISKI ZRXP (CP1252)",
            registered="hydro_ooe" in registered,
            metadata={"portal": "https://hydro.ooe.gv.at/"},
        ),
        HydroProviderInfo(
            provider_id="hydro_tirol",
            name="Hydrographischer Dienst Tirol (hydro.tirol.gv.at)",
            coverage="Tirol (hourly groundwater depth & level)",
            dataset_url=TIROL_GWA_CSV_URL,
            format="CSV (EPSG:31257 MGI GK M28 -> WGS84)",
            registered="hydro_tirol" in registered,
            metadata={"portal": "https://hydro.tirol.gv.at/"},
        ),
        HydroProviderInfo(
            provider_id="hydro_kaernten",
            name="Hydrographischer Dienst Kärnten (info.ktn.gv.at)",
            coverage="Kärnten (59+ live groundwater stations)",
            dataset_url=KTN_GW_GEOJSON_URL,
            format="GeoJSON (WGS84)",
            registered="hydro_kaernten" in registered,
            metadata={"portal": "https://hydrographie.ktn.gv.at/"},
        ),
        HydroProviderInfo(
            provider_id="hydro_kaernten_rivers",
            name="Hydrographischer Dienst Kärnten — River Discharge & HQ Thresholds",
            coverage="Kärnten (74 live river gauges with Q, W, WT & HQ1–HQ100)",
            dataset_url=KTN_RIVER_GEOJSON_URL,
            format="GeoJSON (WGS84)",
            registered="hydro_kaernten_rivers" in registered,
            metadata={"portal": "https://hydrographie.ktn.gv.at/"},
        ),
        HydroProviderInfo(
            provider_id="hydro_tirol_rivers",
            name="Hydrographischer Dienst Tirol — 15-min River Stage (OGD_W)",
            coverage="Tirol (15-min live Alpine river gauges)",
            dataset_url=TIROL_RIVER_W_CSV_URL,
            format="CSV (EPSG:31257 MGI GK M28 -> WGS84)",
            registered="hydro_tirol_rivers" in registered,
            metadata={"portal": "https://hydro.tirol.gv.at/"},
        ),
    ]
    return HydroProvidersResponse(total=len(providers), providers=providers)
