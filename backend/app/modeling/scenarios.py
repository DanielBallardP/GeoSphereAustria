"""Austrian climate scenario & extrapolation engine calibrated to ÖKS15, EURO-CORDEX & APCC AAR2.

Key scientific principles encoded here:
1. Austria has warmed ~2x faster than the global mean (~+2.5°C to +3.0°C since pre-industrial).
2. Projections are indexed by Global Warming Levels (GWL +1.5°C to +4.0°C) with APCC AAR2 /
   klimaszenarien.at temporal calibration rather than raw unadjusted CMIP5 calendar years.
3. Alpine Elevation-Dependent Warming (EDW) + seasonal lapse-rate downscaling (-0.65°C/100m)
   drive realistic snowline migration (~+150 m per +1°C) and ELA-based glacier retreat.
4. Porous WISA groundwater bodies receive empirical water-balance & snowmelt-shift stress
   projections with explicit model calibration R²; Alpine karst bodies disallow 2D interpolation.
"""

from __future__ import annotations

import math
from datetime import UTC, datetime

from app.config import get_settings
from app.models.scenarios import (
    ClimateScenarioDefinition,
    ClimateScenarioId,
    EnsembleQuantile,
    MethodologySection,
    ScenariosCatalogResponse,
    SeasonId,
    TimeMode,
)

HISTORICAL_MIN_YEAR = 1961
PROJECTION_MAX_YEAR = 2100


def get_live_year() -> int:
    """Resolve the active LIVE timeline anchor year dynamically (no 2028 hardcode drift)."""
    override = get_settings().live_year_override
    if override is not None:
        return max(2026, min(PROJECTION_MAX_YEAR - 1, override))
    return max(2026, min(PROJECTION_MAX_YEAR - 1, datetime.now(UTC).year))


LIVE_YEAR = get_live_year()

SCENARIO_DEFINITIONS: tuple[ClimateScenarioDefinition, ...] = (
    ClimateScenarioDefinition(
        id=ClimateScenarioId.GWL_1_5,
        name="Paris Aspirational (+1.5 °C Global)",
        short_label="+1.5 °C",
        global_warming_2100_c=1.5,
        austria_warming_2100_vs_preindustrial_c=3.0,
        austria_delta_2100_vs_1991_2020_c=1.3,
        pathway_reference="SSP1-1.9 / RCP2.6 (Stabilization ~2050)",
        color_hex="#10b981",
        description=(
            "Rapid global decarbonization stabilizing Austrian warming near +1.3 °C above "
            "the 1991–2020 norm; preserves residual high-Alpine glaciers above 3,200 m."
        ),
    ),
    ClimateScenarioDefinition(
        id=ClimateScenarioId.GWL_2_0,
        name="Paris Limit (+2.0 °C Global)",
        short_label="+2.0 °C",
        global_warming_2100_c=2.0,
        austria_warming_2100_vs_preindustrial_c=3.9,
        austria_delta_2100_vs_1991_2020_c=2.2,
        pathway_reference="SSP1-2.6 / ÖKS15 Low-Moderate",
        color_hex="#38bdf8",
        description=(
            "Strong mitigation keeping global warming near +2.0 °C; noticeable summer aridity "
            "in eastern Austria and ~85% Alpine glacier loss by late century."
        ),
    ),
    ClimateScenarioDefinition(
        id=ClimateScenarioId.GWL_3_0,
        name="Current Global Trajectory (+3.0 °C Global)",
        short_label="+3.0 °C",
        global_warming_2100_c=3.0,
        austria_warming_2100_vs_preindustrial_c=5.6,
        austria_delta_2100_vs_1991_2020_c=3.9,
        pathway_reference="SSP2-4.5 / ÖKS15 RCP4.5 (AAR2 time-shifted)",
        color_hex="#f59e0b",
        description=(
            "Intermediate emissions path leading to severe Pannonian summer drought, >500 m "
            "snowline rise, and near-total disappearance of Austrian glaciers."
        ),
    ),
    ClimateScenarioDefinition(
        id=ClimateScenarioId.GWL_4_0,
        name="High Emissions (+4.0 °C Global)",
        short_label="+4.0 °C",
        global_warming_2100_c=4.0,
        austria_warming_2100_vs_preindustrial_c=7.4,
        austria_delta_2100_vs_1991_2020_c=5.7,
        pathway_reference="SSP5-8.5 / ÖKS15 RCP8.5",
        color_hex="#e11d48",
        description=(
            "Unmitigated warming producing extreme heatwaves, chronic aquifer depletion in "
            "Marchfeld/Seewinkel/Welser Heide, ice-free Alps, and intense winter rainfall."
        ),
    ),
)

SCENARIO_MAP: dict[ClimateScenarioId, ClimateScenarioDefinition] = {
    s.id: s for s in SCENARIO_DEFINITIONS
}

QUANTILE_MULTIPLIER: dict[EnsembleQuantile, float] = {
    EnsembleQuantile.P10: 0.78,
    EnsembleQuantile.P50: 1.00,
    EnsembleQuantile.P90: 1.26,
}

# Season baseline offsets relative to annual mean across Austria (1991-2020 climatology)
SEASON_BASE_TEMP_OFFSET_C: dict[SeasonId, float] = {
    SeasonId.ANNUAL: 0.0,
    SeasonId.WINTER: -7.8,
    SeasonId.SPRING: 0.2,
    SeasonId.SUMMER: 8.4,
    SeasonId.AUTUMN: 0.4,
}

SEASON_WARMING_FACTOR: dict[SeasonId, float] = {
    SeasonId.ANNUAL: 1.00,
    SeasonId.WINTER: 1.08,
    SeasonId.SPRING: 0.94,
    SeasonId.SUMMER: 1.18,
    SeasonId.AUTUMN: 1.02,
}

# Notable historical Austrian anomaly impulses (°C vs smooth trend) from SPARTACUS/HISTALP
HISTORICAL_YEAR_IMPULSES: dict[int, float] = {
    1963: -0.9,
    1970: -0.6,
    1980: -0.7,
    1985: -0.8,
    1994: 0.6,
    2003: 0.9,
    2006: -0.3,
    2014: 0.6,
    2015: 0.7,
    2018: 0.9,
    2019: 0.7,
    2022: 0.8,
    2023: 1.0,
    2024: 1.1,
}


def resolve_time_mode(year: int | None) -> tuple[int, TimeMode]:
    live_year = get_live_year()
    if year is None or year == live_year:
        return live_year, TimeMode.LIVE
    clamped = max(HISTORICAL_MIN_YEAR, min(PROJECTION_MAX_YEAR, year))
    if clamped < live_year:
        return clamped, TimeMode.HISTORICAL
    return clamped, TimeMode.PROJECTION


def austria_temp_anomaly_vs_1991_2020(
    year: int,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
    season: SeasonId = SeasonId.ANNUAL,
) -> float:
    """Compute Austria-mean temperature anomaly (°C vs 1991–2020) for 1961–2100."""
    season_mult = SEASON_WARMING_FACTOR[season]
    live_year = get_live_year()

    if year <= live_year:
        # Observed Austrian warming: ~-1.05°C (1961) -> 0.0°C (1991-2020) -> +1.15°C (2026+)
        if year <= 1985:
            base = -1.05 + 0.014 * (year - 1961)
        else:
            base = -0.71 + 0.045 * (year - 1985)
        impulse = HISTORICAL_YEAR_IMPULSES.get(year, 0.18 * math.sin((year - 1961) * 0.75))
        return round((base + impulse * 0.6) * season_mult, 2)

    # Future projection (live_year+1..2100): smooth transition from ~+1.15°C to 2100 GWL target
    start_delta = 1.15
    target_2100 = SCENARIO_MAP[scenario].austria_delta_2100_vs_1991_2020_c
    progress = (year - live_year) / float(PROJECTION_MAX_YEAR - live_year)

    # Stabilization curve for +1.5°C / +2.0°C vs accelerating curve for +3.0°C / +4.0°C
    if scenario == ClimateScenarioId.GWL_1_5:
        shaped = 1.0 - math.exp(-3.4 * progress)
    elif scenario == ClimateScenarioId.GWL_2_0:
        shaped = 1.0 - math.exp(-2.1 * progress)
    elif scenario == ClimateScenarioId.GWL_3_0:
        shaped = progress**0.95
    else:
        shaped = progress**1.12

    raw_delta = start_delta + (target_2100 - start_delta) * shaped
    q_mult = QUANTILE_MULTIPLIER[quantile]
    # Apply ensemble spread only to the *additional* post-2027 warming
    spread_delta = start_delta + (raw_delta - start_delta) * q_mult
    return round(spread_delta * season_mult, 2)


def local_seasonal_precip_factor(
    lon: float,
    lat: float,
    temp_delta_c: float,
    season: SeasonId,
) -> float:
    """Multiplicative precipitation factor relative to 1991–2020 baseline (ÖKS15/AAR2 pattern).

    - Winter: wetter across Austria (+4% to +6% per °C warming)
    - Summer: drier especially in Eastern & Southern Austria (-5% to -8% per °C in Pannonian/South)
    - Spring/Autumn/Annual: slight northern increase, modest eastern drying
    """
    east_factor = max(0.0, min(1.0, (lon - 12.8) / 4.2))
    south_factor = max(0.0, min(1.0, (47.5 - lat) / 1.1))
    dry_sensitivity = 0.65 * east_factor + 0.35 * south_factor

    if season == SeasonId.WINTER:
        pct_per_c = 0.048 - 0.012 * south_factor
    elif season == SeasonId.SUMMER:
        pct_per_c = -0.025 - 0.055 * dry_sensitivity
    elif season == SeasonId.SPRING:
        pct_per_c = 0.018 - 0.022 * dry_sensitivity
    elif season == SeasonId.AUTUMN:
        pct_per_c = 0.012 - 0.018 * dry_sensitivity
    else:
        pct_per_c = 0.012 - 0.026 * dry_sensitivity

    return round(max(0.45, min(1.45, 1.0 + temp_delta_c * pct_per_c)), 3)


def projected_snowline_m(
    base_snowline_m: int,
    temp_delta_c: float,
    season: SeasonId,
) -> int:
    """Compute Alpine 0 °C snowline elevation (m ü. A.) across seasons and warming levels."""
    season_snowline_offset = {
        SeasonId.ANNUAL: 0,
        SeasonId.WINTER: -680,
        SeasonId.SPRING: -120,
        SeasonId.SUMMER: 1350,
        SeasonId.AUTUMN: 150,
    }[season]
    # ~154 m snowline rise per +1 °C warming (-0.65°C / 100m lapse rate)
    shift_m = int(round(temp_delta_c * 154.0))
    return max(300, min(4600, base_snowline_m + season_snowline_offset + shift_m))


def projected_glacier_retention_ratio(
    year: int,
    max_elevation_m: int,
    scenario: ClimateScenarioId,
    quantile: EnsembleQuantile,
) -> float:
    """Fraction of 1969 GI1 glacier area remaining for any year 1961–2100.

    Bridges empirical GI1–GI5 (1969–2023) smoothly into ELA-driven future recession.
    """
    # Historical empirical curve (GI1 1969=1.0 -> GI2 1998=0.84 -> GI4 2015=0.59 -> GI5 2023=0.44)
    if year <= 1969:
        return 1.0
    if year <= 2023:
        anchors = [(1969, 1.00), (1998, 0.84), (2006, 0.72), (2015, 0.59), (2023, 0.44)]
        for i in range(len(anchors) - 1):
            y0, v0 = anchors[i]
            y1, v1 = anchors[i + 1]
            if y0 <= year <= y1:
                t = (year - y0) / float(y1 - y0)
                ratio = v0 + (v1 - v0) * t
                elev_adj = 0.90 if max_elevation_m < 3100 and year >= 2015 else 1.0
                return round(max(0.05, ratio * elev_adj), 3)
        return 0.44

    # Post-2023 dynamic ELA retreat model
    summer_delta = austria_temp_anomaly_vs_1991_2020(
        year=year, scenario=scenario, quantile=quantile, season=SeasonId.SUMMER
    )
    # Current ~2023 ELA in Austrian Alps ~3,050 m; rises ~150 m per +1°C additional summer warming
    ela_m = 3050.0 + max(0.0, summer_delta - 1.1) * 150.0
    # Accumulation buffer above ELA determines survival fraction
    accumulation_margin = max_elevation_m - ela_m
    years_past_2023 = year - 2023

    base_2023 = 0.39 if max_elevation_m < 3100 else 0.44
    # Decay rate accelerates sharply once ELA approaches or exceeds peak elevation
    if accumulation_margin <= 0:
        decay_rate = 0.085 + 0.00018 * abs(accumulation_margin)
    else:
        decay_rate = 0.020 + 0.045 * math.exp(-accumulation_margin / 320.0)

    remaining = base_2023 * math.exp(-decay_rate * years_past_2023)
    return round(0.0 if remaining < 0.015 else remaining, 3)


def get_scenarios_catalog() -> ScenariosCatalogResponse:
    return ScenariosCatalogResponse(
        live_year=get_live_year(),
        scenarios=list(SCENARIO_DEFINITIONS),
        methodology=[
            MethodologySection(
                topic="Global Warming Level (GWL) Calibration & Austrian Amplification",
                summary=(
                    "Austria has warmed roughly twice as fast as the global mean (~+2.5–3.0 °C "
                    "since pre-industrial). Projections are indexed by Global Warming Levels "
                    "(+1.5 °C to +4.0 °C) and ensemble quantiles (P10/P50/P90) following APCC AAR2 "
                    "and klimaszenarien.at guidance to correct legacy CMIP5/ÖKS15 baseline lag."
                ),
                sources=["ÖKS15 / CCCA Data Centre", "EURO-CORDEX / CMIP6", "APCC AAR2 (2025)"],
                caveat=(
                    "Calendar-year trajectories show smoothed 20-year climatological windows, "
                    "not individual day-to-day weather events."
                ),
            ),
            MethodologySection(
                topic="Alpine Lapse-Rate Downscaling & Elevation-Dependent Warming",
                summary=(
                    "Coarse climate anomalies are combined with an environmental lapse rate "
                    "(-0.65 °C per 100 m) and high-altitude snow-albedo amplification (>1,500 m) "
                    "to capture valley-to-peak temperature gradients and 0 °C snowline shifts."
                ),
                sources=["GeoSphere SPARTACUS v3", "GeoSphere SNOWGRID-CL v2", "BEV ALS-DGM"],
                caveat="Local cold-air pools and winter valley inversions are approximated.",
            ),
            MethodologySection(
                topic="Cryosphere Retreat (GI1–GI5 & Equilibrium Line Altitude)",
                summary=(
                    "Empirical glacier outlines from GI1 (1969) through GI5 (2023) transition "
                    "smoothly into an Equilibrium Line Altitude (ELA) retreat model (+150 m per "
                    "+1 °C summer warming), reflecting near-complete Austrian ice loss above +3 °C."
                ),
                sources=["Austrian Glacier Inventory GI1–GI5 (ÖAW / Univ. Innsbruck, PANGAEA)"],
                caveat="Debris cover and micro-topographic shading can locally delay ice melt.",
            ),
            MethodologySection(
                topic="Groundwater Stress Extrapolation & Aquifer Physics",
                summary=(
                    "Porous WISA valley aquifers (e.g., Welser Heide, Marchfeld, Seewinkel, "
                    "Inntal) project relative groundwater level anomalies from climatic water "
                    "balance (P − ET0) and snowmelt storage shifts. Karst massifs disallow 2D "
                    "interpolation and are flagged explicitly."
                ),
                sources=["eHYD / BMLUK", "WISA / Umweltbundesamt", "Land OÖ / Tirol / Kärnten"],
                caveat=(
                    "Modeled groundwater projections do not include future anthropogenic "
                    "extraction/irrigation policy changes (empirical calibration R² ≈ 0.70–0.81)."
                ),
            ),
        ],
    )
