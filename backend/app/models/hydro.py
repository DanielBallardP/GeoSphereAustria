from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


class AquiferType(StrEnum):
    POROUS = "porous"
    KARST = "karst"
    FRACTURED = "fractured"


class GroundwaterStatusClass(StrEnum):
    VERY_LOW = "very_low"
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    VERY_HIGH = "very_high"
    UNKNOWN = "unknown"


class MonthlyBaseline(BaseModel):
    station_id: str
    parameter_code: str
    calendar_month: int = Field(ge=1, le=12)
    reference_period: str = "1991-2020"
    p10: float
    p25: float
    p50: float
    p75: float
    p90: float
    mean_value: float
    unit: str


class GroundwaterBodyDefinition(BaseModel):
    body_id: str
    name: str
    bundesland: str
    aquifer_type: AquiferType
    interpolation_allowed: bool
    area_km2: float
    river_basin: str
    description: str
    polygon_ring: list[tuple[float, float]]


class GroundwaterStationSummary(BaseModel):
    station_id: str
    hzb_number: str | None = None
    name: str
    provider: str
    gw_level_m_asl: float | None = None
    gw_depth_m: float | None = None
    observed_at: datetime | None = None
    status_class: GroundwaterStatusClass = GroundwaterStatusClass.UNKNOWN
    anomaly_cm: float | None = None


class GeoJSONPolygon(BaseModel):
    type: str = "Polygon"
    coordinates: list[list[tuple[float, float]]]


class GroundwaterBodyProperties(BaseModel):
    body_id: str
    name: str
    bundesland: str
    aquifer_type: AquiferType
    interpolation_allowed: bool
    area_km2: float
    river_basin: str
    description: str
    status_class: GroundwaterStatusClass
    station_count: int
    mean_gw_level_m_asl: float | None = None
    mean_anomaly_cm: float | None = None
    latest_observation_at: datetime | None = None
    provenance_tier: str = "observed"
    model_r2: float | None = None
    stations: list[GroundwaterStationSummary] = Field(default_factory=list)


class GroundwaterBodyFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPolygon
    properties: GroundwaterBodyProperties


class GroundwaterBodyFeatureCollection(BaseModel):
    type: str = "FeatureCollection"
    total: int
    features: list[GroundwaterBodyFeature]


class HydroProviderInfo(BaseModel):
    provider_id: str
    name: str
    coverage: str
    dataset_url: str
    format: str
    registered: bool
    metadata: dict[str, Any] = Field(default_factory=dict)


class HydroProvidersResponse(BaseModel):
    total: int
    providers: list[HydroProviderInfo]
