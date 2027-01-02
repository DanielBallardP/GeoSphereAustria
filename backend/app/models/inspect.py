from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.models.hydro import AquiferType, GroundwaterStatusClass
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)


class InspectRequest(BaseModel):
    latitude: float = Field(ge=45.4, le=49.9)
    longitude: float = Field(ge=8.2, le=18.4)
    elevation_m: float | None = Field(default=None, ge=0.0, le=4500.0)
    year: int = Field(default=2027, ge=1961, le=2100)
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0
    season: SeasonId = SeasonId.ANNUAL
    quantile: EnsembleQuantile = EnsembleQuantile.P50


class NearestStationInfo(BaseModel):
    station_id: str
    name: str
    provider: str
    bundesland: str | None = None
    distance_km: float
    elevation_m: float | None = None
    primary_parameter: str | None = None
    primary_value: float | None = None
    primary_unit: str | None = None
    observed_at: datetime | None = None
    daily_norm_c: float | None = None
    daily_anomaly_c: float | None = None


class ClimateAnalogInfo(BaseModel):
    city_name: str
    country: str
    country_en: str
    analog_annual_mean_c: float
    analog_summer_mean_c: float
    distance_south_km: int
    similarity_score_pct: int
    summary_de: str
    summary_en: str


class EnclosingAquiferInfo(BaseModel):
    body_id: str
    name: str
    bundesland: str
    aquifer_type: AquiferType
    interpolation_allowed: bool
    status_class: GroundwaterStatusClass
    mean_anomaly_cm: float | None = None
    provenance_tier: str
    model_r2: float | None = None


class ClimateKpi(BaseModel):
    id: str
    label: str
    baseline_1991_2020: float
    selected_value: float
    delta: float
    unit: str
    interpretation: str


class MultiScenarioPoint(BaseModel):
    year: int
    historical: float | None = None
    gwl_1_5: float | None = None
    gwl_2_0: float | None = None
    gwl_3_0: float | None = None
    gwl_4_0: float | None = None
    selected_p10: float | None = None
    selected_p90: float | None = None


class TrajectorySeriesBundle(BaseModel):
    temperature_c: list[MultiScenarioPoint]
    spei_3m: list[MultiScenarioPoint]
    precip_anomaly_pct: list[MultiScenarioPoint]


class InspectResponse(BaseModel):
    latitude: float
    longitude: float
    elevation_m: float
    location_label: str
    bundesland: str
    nearest_landmark_km: float
    year: int
    time_mode: TimeMode
    scenario: ClimateScenarioId
    season: SeasonId
    quantile: EnsembleQuantile
    snowline_0c_elevation_m: int
    kpis: list[ClimateKpi]
    climate_analog: ClimateAnalogInfo | None = None
    enclosing_aquifer: EnclosingAquiferInfo | None = None
    nearest_weather_station: NearestStationInfo | None = None
    nearest_hydro_station: NearestStationInfo | None = None
    trajectories: TrajectorySeriesBundle
    attribution: str = (
        "Data: GeoSphere Austria, eHYD/BMLUK, WISA, Land OÖ/Tirol/Kärnten, CCCA/ÖKS15 (CC BY 4.0)"
    )
