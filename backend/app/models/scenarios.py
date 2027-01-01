from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field


class TimeMode(StrEnum):
    HISTORICAL = "historical"
    LIVE = "live"
    PROJECTION = "projection"


class ClimateScenarioId(StrEnum):
    GWL_1_5 = "gwl_1_5"
    GWL_2_0 = "gwl_2_0"
    GWL_3_0 = "gwl_3_0"
    GWL_4_0 = "gwl_4_0"


class SeasonId(StrEnum):
    ANNUAL = "annual"
    WINTER = "winter"
    SPRING = "spring"
    SUMMER = "summer"
    AUTUMN = "autumn"


class EnsembleQuantile(StrEnum):
    P10 = "p10"
    P50 = "p50"
    P90 = "p90"


class ClimateScenarioDefinition(BaseModel):
    id: ClimateScenarioId
    name: str
    short_label: str
    global_warming_2100_c: float
    austria_warming_2100_vs_preindustrial_c: float
    austria_delta_2100_vs_1991_2020_c: float
    pathway_reference: str
    color_hex: str
    description: str


class MethodologySection(BaseModel):
    topic: str
    summary: str
    sources: list[str]
    caveat: str


class ScenariosCatalogResponse(BaseModel):
    reference_period: str = "1991-2020"
    historical_min_year: int = 1961
    live_year: int = 2027
    projection_max_year: int = 2100
    austria_amplification_factor: float = 1.95
    scenarios: list[ClimateScenarioDefinition]
    seasons: list[SeasonId] = Field(
        default_factory=lambda: [
            SeasonId.ANNUAL,
            SeasonId.WINTER,
            SeasonId.SPRING,
            SeasonId.SUMMER,
            SeasonId.AUTUMN,
        ]
    )
    quantiles: list[EnsembleQuantile] = Field(
        default_factory=lambda: [
            EnsembleQuantile.P10,
            EnsembleQuantile.P50,
            EnsembleQuantile.P90,
        ]
    )
    methodology: list[MethodologySection]
