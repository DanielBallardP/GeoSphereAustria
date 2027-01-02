from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field

from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)


class ForestRiskTier(StrEnum):
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    CRITICAL = "critical"


class UrbanHeatTier(StrEnum):
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    EXTREME = "extreme"


class GeoJSONPolygon(BaseModel):
    type: str = "Polygon"
    coordinates: list[list[tuple[float, float]]]


class GeoJSONPoint(BaseModel):
    type: str = "Point"
    coordinates: tuple[float, float]


class ForestZoneProperties(BaseModel):
    zone_id: str
    name: str
    bundesland: str
    mean_elevation_m: int
    spruce_share_pct: int = Field(ge=0, le=100)
    bark_beetle_generations: float  # BFW PHENIPS annual Ips typographus generations
    drought_vitality_index: int = Field(ge=0, le=100)  # 100 = healthy resin defense
    projected_spei_3m: float
    two_gen_ceiling_m: int  # Max altitude where >=2 beetle generations/yr are viable
    risk_tier: ForestRiskTier
    provenance_tier: str
    advisory_note: str


class ForestZoneFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPolygon
    properties: ForestZoneProperties


class ForestVitalityCollectionResponse(BaseModel):
    type: str = "FeatureCollection"
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    quantile: EnsembleQuantile
    two_gen_ceiling_m: int
    critical_zones_count: int
    total: int
    features: list[ForestZoneFeature]


class UrbanHeatCityProperties(BaseModel):
    city_id: str
    name: str
    bundesland: str
    elevation_m: int
    population_k: int
    uhi_intensity_c: float  # Nocturnal urban-rural heat island excess (°C)
    baseline_tropical_nights_yr: float  # 1991-2020 Tmin >= 20°C nights/yr
    tropical_nights_yr: float
    delta_tropical_nights: float
    heatwave_days_yr: float  # Urban Tmax >= 30°C days/yr
    peak_urban_temp_c: float
    stress_tier: UrbanHeatTier
    provenance_tier: str
    adaptation_note: str


class UrbanHeatCityFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPoint
    properties: UrbanHeatCityProperties


class UrbanHeatCollectionResponse(BaseModel):
    type: str = "FeatureCollection"
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    quantile: EnsembleQuantile
    max_tropical_nights_yr: float
    extreme_cities_count: int
    total: int
    features: list[UrbanHeatCityFeature]
