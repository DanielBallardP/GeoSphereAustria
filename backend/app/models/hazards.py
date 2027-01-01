from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field

from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)


class DroughtVulnerability(StrEnum):
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    EXTREME = "extreme"


class GeoJSONPolygon(BaseModel):
    type: str = "Polygon"
    coordinates: list[list[tuple[float, float]]]


class SoilZoneProperties(BaseModel):
    zone_id: str
    name: str
    bundesland: str
    dominant_soil_type: str
    nfk_mm: int  # Nutzbare Feldkapazität (usable field capacity in mm)
    land_cover_class: str
    drought_vulnerability: DroughtVulnerability
    projected_spei_3m: float
    provenance_tier: str
    note: str


class SoilZoneFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPolygon
    properties: SoilZoneProperties


class SoilRetentionCollectionResponse(BaseModel):
    type: str = "FeatureCollection"
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    total: int
    features: list[SoilZoneFeature]


class HoraFloodProperties(BaseModel):
    corridor_id: str
    river_name: str
    region: str
    bundesland: str
    baseline_return_period_yr: int  # e.g. 100 (HQ100)
    projected_return_period_yr: int  # Compressed return period under warming
    heavy_precip_shift_pct: float
    hazard_level: str  # "HQ30" | "HQ100" | "HQ300"
    provenance_tier: str
    exposure_note: str


class HoraFloodFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPolygon
    properties: HoraFloodProperties


class HoraFloodCollectionResponse(BaseModel):
    type: str = "FeatureCollection"
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    total: int
    features: list[HoraFloodFeature]


class AlpineHazardProperties(BaseModel):
    region_id: str
    name: str
    bundesland: str
    primary_mode: str  # "avalanche_eaws" | "permafrost_rockfall"
    eaws_danger_level: int = Field(ge=1, le=5)
    eaws_label: str
    permafrost_thaw_index: float = Field(ge=0.0, le=1.0)
    critical_elevation_m: int
    provenance_tier: str
    advisory_note: str


class AlpineHazardFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPolygon
    properties: AlpineHazardProperties


class AlpineHazardCollectionResponse(BaseModel):
    type: str = "FeatureCollection"
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    quantile: EnsembleQuantile
    total: int
    features: list[AlpineHazardFeature]
