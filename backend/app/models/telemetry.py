from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field

from app.models.sources import ProvenanceTier


class CanonicalParameter(StrEnum):
    """Canonical environmental parameter taxonomy shared across all Austrian data providers."""

    TEMP_AIR_C = "temp_air_c"
    TEMP_MIN_C = "temp_min_c"
    TEMP_MAX_C = "temp_max_c"
    TEMP_ANOMALY_C = "temp_anomaly_c"
    PRECIP_MM = "precip_mm"
    PRECIP_ANOMALY_PCT = "precip_anomaly_pct"
    SNOW_DEPTH_CM = "snow_depth_cm"
    SWE_MM = "swe_mm"
    WIND_SPEED_MS = "wind_speed_ms"
    WIND_DIR_DEG = "wind_dir_deg"
    HUMIDITY_PCT = "humidity_pct"
    SOLAR_RAD_WM2 = "solar_rad_wm2"
    PRESSURE_HPA = "pressure_hpa"
    SUNSHINE_S = "sunshine_s"
    ET0_MM = "et0_mm"
    SPEI_1M = "spei_1m"
    SPEI_3M = "spei_3m"
    SPEI_12M = "spei_12m"
    GW_LEVEL_M_ASL = "gw_level_m_asl"
    GW_DEPTH_M = "gw_depth_m"
    RIVER_LEVEL_CM = "river_level_cm"
    DISCHARGE_M3S = "discharge_m3s"


class AggregationInterval(StrEnum):
    RAW = "raw"
    HOURLY = "1h"
    DAILY = "1d"
    MONTHLY = "1M"


class StationRecord(BaseModel):
    station_id: str
    provider: str
    external_id: str
    name: str
    bundesland: str | None = None
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    elevation_m: float | None = None
    parameters: list[str] = Field(default_factory=list)
    is_active: bool = True
    metadata: dict[str, Any] = Field(default_factory=dict)


class ObservationRecord(BaseModel):
    station_id: str
    observed_at: datetime
    parameter_code: str
    value: float
    unit: str
    quality_flag: str = "raw"
    provenance_tier: ProvenanceTier = ProvenanceTier.OBSERVED


class LatestReading(BaseModel):
    value: float
    unit: str
    observed_at: datetime
    provenance_tier: ProvenanceTier = ProvenanceTier.OBSERVED


class StationFeatureProperties(BaseModel):
    station_id: str
    provider: str
    external_id: str
    name: str
    bundesland: str | None = None
    elevation_m: float | None = None
    is_active: bool
    parameters: list[str]
    latest: dict[str, LatestReading] = Field(default_factory=dict)


class GeoJSONPoint(BaseModel):
    type: str = "Point"
    coordinates: tuple[float, float]


class StationFeature(BaseModel):
    type: str = "Feature"
    id: str
    geometry: GeoJSONPoint
    properties: StationFeatureProperties


class StationFeatureCollection(BaseModel):
    type: str = "FeatureCollection"
    total: int
    features: list[StationFeature]


class TimeSeriesPoint(BaseModel):
    timestamp: datetime
    value: float
    unit: str
    sample_count: int = 1


class StationSeriesResponse(BaseModel):
    station_id: str
    station_name: str
    provider: str
    parameter: str
    aggregation: AggregationInterval
    unit: str | None = None
    provenance_tier: ProvenanceTier = ProvenanceTier.OBSERVED
    points: list[TimeSeriesPoint]


class IngestionRunStatus(BaseModel):
    provider: str
    dataset_id: str
    status: str
    started_at: datetime
    finished_at: datetime | None = None
    stations_upserted: int = 0
    observations_upserted: int = 0
    latest_observation_at: datetime | None = None
    error_message: str | None = None


class IngestionStatusResponse(BaseModel):
    storage_backend: str
    providers: list[IngestionRunStatus]


class GridDatasetInfo(BaseModel):
    id: str
    resource_id: str
    title: str
    provider: str
    api_path: str
    zarr_key: str
    spatial_resolution: str
    temporal_resolution: str
    parameter_map: dict[str, str]
    description: str


class GridCatalogResponse(BaseModel):
    total: int
    datasets: list[GridDatasetInfo]
