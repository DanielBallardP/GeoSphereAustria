from enum import StrEnum

from pydantic import BaseModel, Field, HttpUrl


class DataSourceCategory(StrEnum):
    METEOROLOGY = "meteorology"
    HYDROGRAPHY = "hydrography"
    TOPOGRAPHY = "topography"
    CRYOSPHERE = "cryosphere"
    SOIL_LANDCOVER = "soil_landcover"
    CLIMATE_SCENARIOS = "climate_scenarios"
    HAZARDS = "hazards"


class ProvenanceTier(StrEnum):
    OBSERVED = "observed"
    REANALYSIS = "reanalysis"
    PROJECTION_ENSEMBLE = "projection_ensemble"
    MODELED_IMPACT = "modeled_impact"
    REFERENCE_GEODATA = "reference_geodata"


class IntegrationStatus(StrEnum):
    PLANNED = "planned"
    ACTIVE = "active"
    DEGRADED = "degraded"


class DataSource(BaseModel):
    id: str = Field(..., pattern=r"^[a-z0-9_]+$")
    name: str
    provider: str
    category: DataSourceCategory
    provenance_tier: ProvenanceTier
    license: str
    attribution: str
    url: HttpUrl
    api_endpoint: str | None = None
    spatial_resolution: str
    temporal_resolution: str
    coverage: str
    update_cadence: str
    target_pr: str
    status: IntegrationStatus = IntegrationStatus.PLANNED
    description: str


class SourceRegistryResponse(BaseModel):
    total: int
    sources: list[DataSource]


class ServiceComponentHealth(BaseModel):
    name: str
    status: str
    detail: str


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    timestamp_utc: str
    components: list[ServiceComponentHealth]
