from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)
from app.models.sources import ProvenanceTier


class ClimateGridCell(BaseModel):
    lon: float
    lat: float
    elevation_m: float
    temp_air_c: float
    temp_anomaly_c: float
    precip_mm: float
    precip_anomaly_pct: float = 0.0
    spei_3m: float
    snow_depth_cm: float


class ClimateSurfaceResponse(BaseModel):
    generated_at: datetime
    year: int = 2027
    time_mode: TimeMode = TimeMode.LIVE
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0
    season: SeasonId = SeasonId.ANNUAL
    quantile: EnsembleQuantile = EnsembleQuantile.P50
    austria_mean_anomaly_c: float = 0.0
    provenance_tier: ProvenanceTier
    station_sample_count: int
    cell_size_deg: float
    snowline_0c_elevation_m: int
    lapse_rate_c_per_100m: float = -0.65
    cells: list[ClimateGridCell]
    metadata: dict[str, Any] = Field(default_factory=dict)


class GlacierProperties(BaseModel):
    glacier_id: str
    name: str
    mountain_group: str
    bundesland: str
    epoch_year: int
    inventory_code: str
    provenance_tier: ProvenanceTier = ProvenanceTier.OBSERVED
    area_km2: float
    area_1969_km2: float
    area_loss_pct: float
    min_elevation_m: int
    max_elevation_m: int
    status_note: str


class GeoJSONPolygon(BaseModel):
    type: str = "Polygon"
    coordinates: list[list[tuple[float, float]]]


class GlacierFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPolygon
    properties: GlacierProperties


class GlacierCollectionResponse(BaseModel):
    type: str = "FeatureCollection"
    epoch_year: int
    time_mode: TimeMode = TimeMode.LIVE
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0
    quantile: EnsembleQuantile = EnsembleQuantile.P50
    available_epochs: list[int]
    total_glaciers: int
    vanished_count: int = 0
    total_area_km2: float
    total_area_1969_km2: float = 87.5
    features: list[GlacierFeature]
