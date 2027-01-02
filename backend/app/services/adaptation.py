from __future__ import annotations

import math
from dataclasses import dataclass

from app.modeling.scenarios import (
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    resolve_time_mode,
)
from app.models.adaptation import (
    AdaptationPortfolioSummary,
    AgricultureRegionResult,
    HydropowerSiteResult,
    SectorAdaptationResponse,
    SectorStatusTier,
    SnowmakingSiteResult,
)
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId
from app.services.climate_surface import ALPINE_LAPSE_RATE


@dataclass(frozen=True)
class _HydroDef:
    site_id: str
    name: str
    operator: str
    bundesland: str
    river_or_group: str
    lat: float
    lon: float
    plant_type: str
    glacier_dep_pct: int
    baseline_gwh: float
    note: str


@dataclass(frozen=True)
class _SkiDef:
    site_id: str
    name: str
    bundesland: str
    lat: float
    lon: float
    base_m: int
    summit_m: int
    base_snow_days: int
    base_nov_dec_hours: int
    note: str


@dataclass(frozen=True)
class _AgriDef:
    region_id: str
    name: str
    bundesland: str
    lat: float
    lon: float
    elev_m: int
    crops: str
    base_gdd: int
    base_deficit_mm: int
    note: str


HYDROPOWER_SITES: tuple[_HydroDef, ...] = (
    _HydroDef(
        "kaprun", "Kraftwerksgruppe Glockner-Kaprun", "Verbund", "Salzburg", "Hohe Tauern",
        47.185, 12.724, "glacier_storage", 65, 810.0,
        "Glacier-fed high storage; winter inflow rises while post-2050 summer ice melt declines.",
    ),
    _HydroDef(
        "kaunertal", "Kraftwerk Kaunertal (Gepatsch)", "TIWAG", "Tirol", "Ötztaler Alpen",
        46.960, 10.742, "glacier_storage", 72, 660.0,
        "Strong Gepatschferner dependency; prioritize seasonal pumped-storage flexibility.",
    ),
    _HydroDef(
        "malta_reisseck",
        "Kraftwerksgruppe Malta-Reißeck",
        "Verbund",
        "Kärnten",
        "Ankogel / Kreuzeck",
        47.078,
        13.346,
        "alpine_storage",
        38,
        1215.0,
        "Austria's highest-head pumped storage; strong winter balancing potential.",
    ),
    _HydroDef(
        "illwerke",
        "Illwerke Montafon / Silvretta",
        "illwerke vkw",
        "Vorarlberg",
        "Silvretta / Ill",
        46.968,
        10.062,
        "alpine_storage",
        44,
        1850.0,
        "High-Alpine storage buffers seasonal runoff shift; expand pump-turbine capacity.",
    ),
    _HydroDef(
        "donau_ooe",
        "Donaukraftwerke OÖ (Aschach–Wallsee)",
        "Verbund",
        "Oberösterreich",
        "Donau",
        48.270,
        14.310,
        "run_of_river",
        16,
        6120.0,
        "Large Danube chain gains winter rain-on-snow output; summer low-water drought dip.",
    ),
    _HydroDef(
        "donau_noe_wien",
        "Donaukraftwerke NÖ/Wien (Ybbs–Freudenau)",
        "Verbund",
        "Niederösterreich / Wien",
        "Donau",
        48.210,
        16.480,
        "run_of_river",
        14,
        7650.0,
        "Backbone Austrian baseload; summer low flow & warmer river cooling constraints.",
    ),
    _HydroDef(
        "drau_chain",
        "Draukraftwerke Kärnten",
        "Verbund",
        "Kärnten",
        "Drau",
        46.618,
        14.120,
        "run_of_river",
        24,
        2180.0,
        "Southern Alpine runoff shifts earlier into spring; monitor dry late-summer discharge.",
    ),
    _HydroDef(
        "inn_salzach",
        "Inn- & Salzach-Kraftwerkskette",
        "Verbund / Salzburg AG",
        "Oberösterreich / Salzburg",
        "Inn / Salzach",
        48.260,
        13.180,
        "run_of_river",
        28,
        3420.0,
        "Strong Alpine glacier/snowmelt signal; winter runoff increases while August drops.",
    ),
)

SKI_REGIONS: tuple[_SkiDef, ...] = (
    _SkiDef(
        "soelden",
        "Sölden / Ötztal Arena",
        "Tirol",
        46.966,
        11.007,
        1350,
        3340,
        175,
        420,
        "High-elevation glacier terrain stays viable longest; adapt lower valley runs.",
    ),
    _SkiDef(
        "arlberg",
        "Ski Arlberg (St. Anton / Lech)",
        "Tirol / Vorarlberg",
        47.129,
        10.264,
        1300,
        2811,
        165,
        385,
        "Strong northwest snow shadow & altitude buffer maintain high reliability.",
    ),
    _SkiDef(
        "saalbach",
        "Skicircus Saalbach-Hinterglemm",
        "Salzburg",
        47.391,
        12.636,
        1000,
        2096,
        128,
        295,
        "Mid-altitude slopes rely heavily on cold Nov–Dec wet-bulb snowmaking windows.",
    ),
    _SkiDef(
        "kitzbuehel",
        "Kitzbühel / Brixental",
        "Tirol",
        47.446,
        12.391,
        800,
        2000,
        112,
        245,
        "Lower valley stations face sharp snowmaking compression under +3–4 °C.",
    ),
    _SkiDef(
        "schladming",
        "Schladming-Dachstein (Planai)",
        "Steiermark",
        47.392,
        13.689,
        745,
        1900,
        118,
        260,
        "High-efficiency snow storage & summer alpine tourism diversification key.",
    ),
    _SkiDef(
        "montafon",
        "Silvretta Montafon",
        "Vorarlberg",
        47.040,
        9.955,
        700,
        2430,
        135,
        310,
        "Upper bowl remains snow-sure while valley descents become increasingly rain-prone.",
    ),
    _SkiDef(
        "nassfeld",
        "Nassfeld / Hermagor",
        "Kärnten",
        46.561,
        13.275,
        610,
        2002,
        114,
        240,
        "Adriatic moisture brings heavy storms but rising freezing levels shorten season.",
    ),
    _SkiDef(
        "semmering",
        "Semmering / Zauberberg",
        "Niederösterreich",
        47.638,
        15.830,
        1000,
        1340,
        88,
        195,
        "Eastern pre-Alpine elevation ceiling makes technical snowmaking marginal post-2050.",
    ),
)

AGRI_REGIONS: tuple[_AgriDef, ...] = (
    _AgriDef(
        "marchfeld",
        "Marchfeld",
        "Niederösterreich",
        48.240,
        16.680,
        150,
        "Field vegetables, onions, wheat, sugar beet",
        1210,
        195,
        "Austria's vegetable breadbasket; requires drip irrigation & Danube canal recharge.",
    ),
    _AgriDef(
        "seewinkel",
        "Seewinkel & Neusiedler See",
        "Burgenland",
        47.780,
        16.840,
        118,
        "Viticulture, tomatoes, peppers, arable",
        1285,
        225,
        "Highest Pannonian ET0 deficit; transition to heat-tolerant red wine & deficit drip.",
    ),
    _AgriDef(
        "weinviertel_wachau",
        "Weinviertel & Wachau",
        "Niederösterreich",
        48.520,
        16.240,
        220,
        "Grüner Veltliner, Riesling, winter wheat",
        1165,
        175,
        "Earlier harvest dates & rising sunburn/drought risk; canopy shading & soil mulch.",
    ),
    _AgriDef(
        "welser_heide_eferding",
        "Welser Heide & Eferdinger Becken",
        "Oberösterreich",
        48.230,
        14.040,
        295,
        "Fresh vegetables, maize, winter grains",
        1045,
        95,
        "High-value vegetable corridor; precision irrigation protects Traun/Danube aquifers.",
    ),
    _AgriDef(
        "grazer_feld",
        "Grazer & Leibnitzer Feld",
        "Steiermark",
        46.880,
        15.510,
        310,
        "Styrian pumpkin, maize, apples, orchards",
        1140,
        120,
        "Expanding GDD favors soy/sorghum; hail nets & orchard cooling irrigation essential.",
    ),
    _AgriDef(
        "klagenfurter_becken",
        "Klagenfurter Becken",
        "Kärnten",
        46.650,
        14.320,
        445,
        "Maize, cereals, forage grassland",
        1030,
        90,
        "Longer growing season paired with late-summer dry spells on gravelly soils.",
    ),
    _AgriDef(
        "innviertel_hausruck",
        "Innviertel & Hausruckviertel",
        "Oberösterreich",
        48.240,
        13.560,
        385,
        "Mixed arable, winter wheat, dairy grassland",
        975,
        65,
        "Relatively resilient precipitation regime; monitor heat stress in dairy & maize.",
    ),
)


def build_sector_adaptation_report(
    *,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
    adaptation_level_pct: int = 0,
) -> SectorAdaptationResponse:
    """Compute Austrian Hydropower, Snowmaking Reliability, and Agriculture Adaptation KPIs."""
    resolved_year, time_mode = resolve_time_mode(year)
    adapt = max(0.0, min(1.0, adaptation_level_pct / 100.0))

    annual_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=SeasonId.ANNUAL
    )
    winter_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=SeasonId.WINTER
    )
    summer_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=SeasonId.SUMMER
    )

    # 1. Hydropower
    hydro_results: list[HydropowerSiteResult] = []
    tot_base_gwh = 0.0
    tot_proj_gwh = 0.0

    for h in HYDROPOWER_SITES:
        p_win = local_seasonal_precip_factor(h.lon, h.lat, winter_delta, SeasonId.WINTER)
        p_sum = local_seasonal_precip_factor(h.lon, h.lat, summer_delta, SeasonId.SUMMER)
        g_frac = h.glacier_dep_pct / 100.0

        # Winter generation increases via rain-on-snow; pumped storage captures extra winter surplus
        win_shift = (p_win - 1.0) * 95.0 + winter_delta * (5.8 - g_frac * 2.2) + adapt * 4.5
        # Summer loses glacier runoff post-peak-water + faces ET0 drought drop
        glacier_post_peak_loss = g_frac * max(0.0, summer_delta - 1.1) * 11.5
        raw_sum_shift = (p_sum - 1.0) * 95.0 - summer_delta * 4.2 - glacier_post_peak_loss
        # Storage & modernization adaptation mitigates up to 35% of negative summer drops
        sum_shift = raw_sum_shift * (1.0 - 0.35 * adapt) if raw_sum_shift < 0 else raw_sum_shift

        ann_shift = round(0.42 * win_shift + 0.58 * sum_shift, 1)
        proj_gwh = round(max(10.0, h.baseline_gwh * (1.0 + ann_shift / 100.0)), 1)
        tot_base_gwh += h.baseline_gwh
        tot_proj_gwh += proj_gwh

        if ann_shift <= -10.0 or sum_shift <= -24.0:
            tier = SectorStatusTier.VULNERABLE
        elif abs(sum_shift) >= 12.0 or abs(win_shift) >= 12.0:
            tier = SectorStatusTier.SHIFTING
        else:
            tier = SectorStatusTier.RESILIENT

        hydro_results.append(
            HydropowerSiteResult(
                site_id=h.site_id,
                name=h.name,
                operator=h.operator,
                bundesland=h.bundesland,
                river_or_group=h.river_or_group,
                latitude=h.lat,
                longitude=h.lon,
                plant_type=h.plant_type,
                glacier_dependency_pct=h.glacier_dep_pct,
                baseline_gwh_yr=h.baseline_gwh,
                projected_gwh_yr=proj_gwh,
                winter_shift_pct=round(win_shift, 1),
                summer_shift_pct=round(sum_shift, 1),
                annual_shift_pct=ann_shift,
                status_tier=tier,
                adaptation_note=h.note,
            )
        )

    # 2. Alpine Snowmaking Reliability (wet-bulb <= -2°C hours in Nov-Dec)
    ski_results: list[SnowmakingSiteResult] = []
    viable_ski = 0
    rel_sum = 0

    for s in SKI_REGIONS:
        mid_elev = 0.45 * s.base_m + 0.55 * s.summit_m
        # Higher elevation buffers warming; adaptation (high-efficiency lances + snow farming)
        # lowers effective threshold by up to ~0.7°C equivalent
        effective_delta = winter_delta - adapt * 0.7
        elev_sensitivity = max(0.45, min(1.35, (2350.0 - mid_elev) / 950.0))

        snow_days_loss_pct = max(0.0, effective_delta * 13.5 * elev_sensitivity)
        proj_snow_days = int(round(max(5.0, s.base_snow_days * (1.0 - snow_days_loss_pct / 100.0))))

        # Nov-Dec wet-bulb <= -2°C snowmaking hours drop sharply with warming
        hours_factor = math.exp(-0.24 * max(-1.0, effective_delta) * elev_sensitivity)
        proj_hours = int(round(max(15.0, min(650.0, s.base_nov_dec_hours * hours_factor))))
        # ~180 hrs in Nov-Dec needed for reliable Christmas opening; scaled 0-100%
        reliability = int(round(max(5.0, min(100.0, (proj_hours / 215.0) * 100.0))))
        rel_sum += reliability

        if reliability >= 72:
            tier = SectorStatusTier.RESILIENT
            viable_ski += 1
        elif reliability >= 45:
            tier = SectorStatusTier.SHIFTING
        else:
            tier = SectorStatusTier.VULNERABLE

        ski_results.append(
            SnowmakingSiteResult(
                site_id=s.site_id,
                name=s.name,
                bundesland=s.bundesland,
                latitude=s.lat,
                longitude=s.lon,
                base_elevation_m=s.base_m,
                summit_elevation_m=s.summit_m,
                baseline_snow_days=s.base_snow_days,
                projected_snow_days=proj_snow_days,
                snowmaking_hours_nov_dec=proj_hours,
                reliability_pct=reliability,
                status_tier=tier,
                adaptation_note=s.note,
            )
        )

    # 3. Agriculture: Growing-Degree-Days (GDD base 10°C) & Summer Irrigation Deficit
    agri_results: list[AgricultureRegionResult] = []
    deficit_sum = 0
    severe_agri = 0

    for a in AGRI_REGIONS:
        p_sum = local_seasonal_precip_factor(a.lon, a.lat, summer_delta, SeasonId.SUMMER)
        # +1°C warming adds ~175 GDD (base 10°C) across the Austrian vegetation period
        proj_gdd = int(round(max(400.0, a.base_gdd + annual_delta * 175.0)))

        # ET0 increases ~28 mm per +1°C summer warming; precipitation deficit compounds it
        precip_delta_mm = (p_sum - 1.0) * 260.0
        raw_deficit = max(15.0, a.base_deficit_mm + summer_delta * 28.5 - precip_delta_mm)
        # Drip irrigation + drought-tolerant cultivars cut irrigation water demand up to 38%
        proj_deficit = int(round(raw_deficit * (1.0 - 0.38 * adapt)))
        delta_deficit = proj_deficit - a.base_deficit_mm
        deficit_sum += proj_deficit

        east_bias = 0.28 * (a.lon - 13.0)
        annual_t = 11.4 + east_bias + ALPINE_LAPSE_RATE * a.elev_m + annual_delta
        heat_days = round(max(0.0, 68.0 / (1.0 + math.exp(-0.52 * (annual_t - 12.8)))), 1)

        if proj_deficit >= 235 or heat_days >= 38.0:
            tier = SectorStatusTier.VULNERABLE
            severe_agri += 1
        elif proj_deficit >= 140 or heat_days >= 20.0:
            tier = SectorStatusTier.SHIFTING
        else:
            tier = SectorStatusTier.RESILIENT

        agri_results.append(
            AgricultureRegionResult(
                region_id=a.region_id,
                name=a.name,
                bundesland=a.bundesland,
                latitude=a.lat,
                longitude=a.lon,
                dominant_crops=a.crops,
                baseline_gdd_10c=a.base_gdd,
                projected_gdd_10c=proj_gdd,
                baseline_irrigation_deficit_mm=a.base_deficit_mm,
                projected_irrigation_deficit_mm=proj_deficit,
                delta_irrigation_mm=delta_deficit,
                heat_stress_days_yr=heat_days,
                status_tier=tier,
                adaptation_note=a.note,
            )
        )

    hydro_shift_pct = (
        round(((tot_proj_gwh - tot_base_gwh) / tot_base_gwh) * 100.0, 1)
        if tot_base_gwh > 0
        else 0.0
    )

    return SectorAdaptationResponse(
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        quantile=quantile,
        adaptation_level_pct=adaptation_level_pct,
        austria_temp_delta_c=round(annual_delta, 2),
        summary=AdaptationPortfolioSummary(
            total_hydro_baseline_gwh=round(tot_base_gwh, 1),
            total_hydro_projected_gwh=round(tot_proj_gwh, 1),
            hydro_annual_shift_pct=hydro_shift_pct,
            viable_ski_regions=viable_ski,
            total_ski_regions=len(ski_results),
            mean_snowmaking_reliability_pct=int(round(rel_sum / max(1, len(ski_results)))),
            mean_irrigation_deficit_mm=int(round(deficit_sum / max(1, len(agri_results)))),
            severe_agri_regions=severe_agri,
        ),
        hydropower=hydro_results,
        snowmaking=ski_results,
        agriculture=agri_results,
    )
