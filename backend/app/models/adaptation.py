from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field

from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    TimeMode,
)


class SectorStatusTier(StrEnum):
    RESILIENT = "resilient"
    SHIFTING = "shifting"
    VULNERABLE = "vulnerable"


class HydropowerSiteResult(BaseModel):
    site_id: str
    name: str
    operator: str
    bundesland: str
    river_or_group: str
    latitude: float
    longitude: float
    plant_type: str  # "glacier_storage" | "alpine_storage" | "run_of_river"
    glacier_dependency_pct: int = Field(ge=0, le=100)
    baseline_gwh_yr: float
    projected_gwh_yr: float
    winter_shift_pct: float
    summer_shift_pct: float
    annual_shift_pct: float
    status_tier: SectorStatusTier
    adaptation_note: str


class SnowmakingSiteResult(BaseModel):
    site_id: str
    name: str
    bundesland: str
    latitude: float
    longitude: float
    base_elevation_m: int
    summit_elevation_m: int
    baseline_snow_days: int
    projected_snow_days: int
    snowmaking_hours_nov_dec: int  # Wet-bulb <= -2°C hours
    reliability_pct: int = Field(ge=0, le=100)
    status_tier: SectorStatusTier
    adaptation_note: str


class AgricultureRegionResult(BaseModel):
    region_id: str
    name: str
    bundesland: str
    latitude: float
    longitude: float
    dominant_crops: str
    baseline_gdd_10c: int
    projected_gdd_10c: int
    baseline_irrigation_deficit_mm: int
    projected_irrigation_deficit_mm: int
    delta_irrigation_mm: int
    heat_stress_days_yr: float
    status_tier: SectorStatusTier
    adaptation_note: str


class AdaptationPortfolioSummary(BaseModel):
    total_hydro_baseline_gwh: float
    total_hydro_projected_gwh: float
    hydro_annual_shift_pct: float
    viable_ski_regions: int
    total_ski_regions: int
    mean_snowmaking_reliability_pct: int
    mean_irrigation_deficit_mm: int
    severe_agri_regions: int


class SectorAdaptationResponse(BaseModel):
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    quantile: EnsembleQuantile
    adaptation_level_pct: int = Field(ge=0, le=100)
    austria_temp_delta_c: float
    summary: AdaptationPortfolioSummary
    hydropower: list[HydropowerSiteResult]
    snowmaking: list[SnowmakingSiteResult]
    agriculture: list[AgricultureRegionResult]
    attribution: str = (
        "Sector Calibration: APCC AAR2, GeoSphere Austria ÖKS15, E-Control, BFW (CC BY 4.0)"
    )
