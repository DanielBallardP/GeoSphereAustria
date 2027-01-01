from __future__ import annotations

from pydantic import BaseModel

from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)


class CompareStateSnapshot(BaseModel):
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    quantile: EnsembleQuantile
    austria_mean_anomaly_c: float
    snowline_0c_elevation_m: int
    glacier_area_km2: float
    glaciers_vanished: int
    total_glaciers: int
    hora_hq100_projected_yr: int
    mean_spei_3m: float


class CompareDeltaSummary(BaseModel):
    temp_delta_c: float
    snowline_shift_m: int
    glacier_area_change_km2: float
    glacier_area_change_pct: float
    hora_return_period_shift_yr: int
    spei_delta: float


class CompareSummaryResponse(BaseModel):
    left: CompareStateSnapshot
    right: CompareStateSnapshot
    delta: CompareDeltaSummary
