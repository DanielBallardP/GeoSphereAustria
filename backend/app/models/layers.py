from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.sources import ProvenanceTier


class ClimateGridCell(BaseModel):
    lon: float
    lat: float
    elevation_m: float
    temp_air_c: float
    temp_anomaly_c: float
    precip_mm: float
    spei_3m: float
    snow_depth_cm: float


class ClimateSurfaceResponse(BaseModel):
    generated_at: datetime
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
    available_epochs: list[int]
    total_glaciers: int
    total_area_km2: float
    features: list[GlacierFeature]
