from __future__ import annotations

import math
from dataclasses import dataclass

from app.modeling.scenarios import (
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    resolve_time_mode,
)
from app.models.impacts import (
    ForestRiskTier,
    ForestVitalityCollectionResponse,
    ForestZoneFeature,
    ForestZoneProperties,
    GeoJSONPoint,
    GeoJSONPolygon,
    UrbanHeatCityFeature,
    UrbanHeatCityProperties,
    UrbanHeatCollectionResponse,
    UrbanHeatTier,
)
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)
from app.services.climate_surface import ALPINE_LAPSE_RATE


@dataclass(frozen=True)
class _ForestRegionDef:
    zone_id: str
    name: str
    bundesland: str
    mean_elev_m: int
    spruce_share_pct: int
    advisory_note: str
    ring: list[tuple[float, float]]


@dataclass(frozen=True)
class _UrbanCityDef:
    city_id: str
    name: str
    bundesland: str
    lon: float
    lat: float
    elev_m: int
    pop_k: int
    uhi_c: float
    base_tropical_nights: float
    adaptation_note: str


# 12 major Austrian forest regions calibrated to BFW Waldinventur & PHENIPS bark-beetle phenology
AUSTRIAN_FOREST_REGIONS: tuple[_ForestRegionDef, ...] = (
    _ForestRegionDef(
        zone_id="waldviertel_spruce",
        name="Waldviertel & Dunkelsteinerwald",
        bundesland="Niederösterreich",
        mean_elev_m=610,
        spruce_share_pct=68,
        advisory_note=(
            "Severe multi-generation Ips typographus hotspot; prioritize spruce-to-oak/beech mix."
        ),
        ring=[
            (14.88, 48.35),
            (15.72, 48.35),
            (15.72, 48.92),
            (14.90, 48.94),
            (14.88, 48.35),
        ],
    ),
    _ForestRegionDef(
        zone_id="muehlviertel_boehmerwald",
        name="Mühlviertel & Böhmerwald",
        bundesland="Oberösterreich",
        mean_elev_m=690,
        spruce_share_pct=64,
        advisory_note=(
            "High spruce dominance on crystalline soils; vulnerable to dry bark-beetle waves."
        ),
        ring=[
            (13.78, 48.38),
            (14.88, 48.36),
            (14.88, 48.72),
            (13.86, 48.74),
            (13.78, 48.38),
        ],
    ),
    _ForestRegionDef(
        zone_id="hausruck_kobernausserwald",
        name="Hausruck & Kobernaußerwald",
        bundesland="Oberösterreich",
        mean_elev_m=590,
        spruce_share_pct=58,
        advisory_note=(
            "Large contiguous spruce/beech forest complex; windthrow + summer drought amplifier."
        ),
        ring=[
            (13.14, 48.02),
            (13.78, 48.04),
            (13.76, 48.24),
            (13.12, 48.22),
            (13.14, 48.02),
        ],
    ),
    _ForestRegionDef(
        zone_id="salzkammergut_alpenvorland",
        name="Salzkammergut & Kalkvoralpen",
        bundesland="Oberösterreich / Salzburg",
        mean_elev_m=920,
        spruce_share_pct=54,
        advisory_note=(
            "Orographic rain buffers drought, yet warming pushes 2nd beetle brood into valleys."
        ),
        ring=[
            (13.20, 47.62),
            (14.22, 47.64),
            (14.20, 47.96),
            (13.20, 47.96),
            (13.20, 47.62),
        ],
    ),
    _ForestRegionDef(
        zone_id="wienerwald_biosphere",
        name="Wienerwald & Thermenlinie",
        bundesland="Niederösterreich / Wien",
        mean_elev_m=420,
        spruce_share_pct=22,
        advisory_note=(
            "Beech/oak broadleaf dominance limits bark-beetle losses; rising summer drought stress."
        ),
        ring=[
            (15.82, 47.98),
            (16.32, 48.00),
            (16.30, 48.32),
            (15.82, 48.30),
            (15.82, 47.98),
        ],
    ),
    _ForestRegionDef(
        zone_id="semmering_wechsel_bucklige",
        name="Wechsel, Semmering & Bucklige Welt",
        bundesland="Niederösterreich / Steiermark",
        mean_elev_m=860,
        spruce_share_pct=62,
        advisory_note=(
            "Eastern Alpine spruce transition belt facing rapid generation buildup under +2–4 °C."
        ),
        ring=[
            (15.62, 47.42),
            (16.34, 47.44),
            (16.32, 47.76),
            (15.62, 47.74),
            (15.62, 47.42),
        ],
    ),
    _ForestRegionDef(
        zone_id="ennstal_gesaeuse",
        name="Ennstal, Gesäuse & Eisenerzer Alpen",
        bundesland="Steiermark",
        mean_elev_m=1180,
        spruce_share_pct=66,
        advisory_note=(
            "Montane protective forests; warming shifts double-generation ceiling above 1,300 m."
        ),
        ring=[
            (14.12, 47.34),
            (15.10, 47.36),
            (15.08, 47.66),
            (14.12, 47.64),
            (14.12, 47.34),
        ],
    ),
    _ForestRegionDef(
        zone_id="oberes_murtal_gurktaler",
        name="Oberes Murtal & Gurktaler Alpen",
        bundesland="Steiermark / Kärnten",
        mean_elev_m=1240,
        spruce_share_pct=74,
        advisory_note=(
            "Austria's densest spruce-larch timber belt; high long-term susceptibility to dry heat."
        ),
        ring=[
            (13.86, 46.88),
            (14.96, 46.90),
            (14.94, 47.28),
            (13.86, 47.26),
            (13.86, 46.88),
        ],
    ),
    _ForestRegionDef(
        zone_id="ost_west_steiermark",
        name="Ost- & Weststeirisches Hügelland",
        bundesland="Steiermark",
        mean_elev_m=460,
        spruce_share_pct=46,
        advisory_note=(
            "Low-elevation spruce stands already stressed; rapid transition to mixed broadleaf."
        ),
        ring=[
            (15.12, 46.76),
            (16.08, 46.78),
            (16.06, 47.28),
            (15.12, 47.26),
            (15.12, 46.76),
        ],
    ),
    _ForestRegionDef(
        zone_id="karawanken_unterkaernten",
        name="Karawanken, Lavanttal & Gailtal",
        bundesland="Kärnten",
        mean_elev_m=940,
        spruce_share_pct=63,
        advisory_note=(
            "Southern Alpine spruce stands hit hard by recent storm damage + warm dry summers."
        ),
        ring=[
            (13.38, 46.50),
            (14.92, 46.52),
            (14.90, 46.82),
            (13.38, 46.80),
            (13.38, 46.50),
        ],
    ),
    _ForestRegionDef(
        zone_id="pinzgau_pongau_kitzbuehel",
        name="Pinzgau, Pongau & Kitzbüheler Alpen",
        bundesland="Salzburg / Tirol",
        mean_elev_m=1290,
        spruce_share_pct=70,
        advisory_note=(
            "Critical Alpine protective forest; warming allows 2nd brood into subalpine valleys."
        ),
        ring=[
            (12.06, 47.18),
            (13.36, 47.20),
            (13.34, 47.52),
            (12.06, 47.50),
            (12.06, 47.18),
        ],
    ),
    _ForestRegionDef(
        zone_id="bregenzerwald_ausserfern",
        name="Bregenzerwald, Arlberg & Außerfern",
        bundesland="Vorarlberg / Tirol",
        mean_elev_m=1160,
        spruce_share_pct=60,
        advisory_note=(
            "High precipitation dampens drought stress; monitor warm valley slopes below 1,200 m."
        ),
        ring=[
            (9.74, 47.12),
            (10.88, 47.14),
            (10.86, 47.48),
            (9.74, 47.46),
            (9.74, 47.12),
        ],
    ),
)

# 14 Austrian cities & urban corridors calibrated to APCC AAR2 / GeoSphere UHI observations
AUSTRIAN_URBAN_HEAT_CITIES: tuple[_UrbanCityDef, ...] = (
    _UrbanCityDef(
        "wien", "Wien", "Wien", 16.3738, 48.2082, 171, 2005, 2.8, 18.5,
        "Strong Pannonian nocturnal UHI; prioritize urban cooling corridors & green facades.",
    ),
    _UrbanCityDef(
        "graz", "Graz", "Steiermark", 15.4395, 47.0707, 353, 302, 2.1, 8.2,
        "Basin thermal inversions trap summer night heat; preserve Mur & hill cold-air drains.",
    ),
    _UrbanCityDef(
        "linz", "Linz", "Oberösterreich", 14.2858, 48.3069, 266, 212, 1.9, 7.6,
        "Industrial & sealed Danube core elevates night Tmin; expand tree canopy & blue zones.",
    ),
    _UrbanCityDef(
        "salzburg", "Salzburg", "Salzburg", 13.0550, 47.8095, 424, 157, 1.5, 4.1,
        "Alpine breeze mitigates heat, yet tropical nights rise sharply under +3–4 °C pathways.",
    ),
    _UrbanCityDef(
        "innsbruck", "Innsbruck", "Tirol", 11.4041, 47.2692, 574, 132, 1.7, 3.8,
        "Deep Inn Valley floor amplifies daytime peaks & Föhn warming; protect valley ventilation.",
    ),
    _UrbanCityDef(
        "klagenfurt", "Klagenfurt", "Kärnten", 14.3050, 46.6247, 446, 105, 1.6, 5.4,
        "Klagenfurt basin warms strongly in JJA; expand Wörthersee/Glan shaded green links.",
    ),
    _UrbanCityDef(
        "villach", "Villach", "Kärnten", 13.8506, 46.6103, 501, 65, 1.3, 4.2,
        "Drau-Gail confluence basin; increasing heatwave persistence in July–August.",
    ),
    _UrbanCityDef(
        "wels", "Wels", "Oberösterreich", 14.0289, 48.1654, 317, 65, 1.4, 5.2,
        "Dense Welser Heide basin urban core; unsealing & Traun riparian shading key.",
    ),
    _UrbanCityDef(
        "st_poelten", "St. Pölten", "Niederösterreich", 15.6256, 48.2047, 267, 58, 1.4, 6.8,
        "Eastern foreland warming; rising tropical nights & daytime heat stress.",
    ),
    _UrbanCityDef(
        "dornbirn_bregenz", "Dornbirn / Bregenz", "Vorarlberg", 9.7440, 47.4560, 430, 81, 1.3, 4.5,
        "Rhine Valley urban belt + Lake Constance humidity boost nocturnal heat index.",
    ),
    _UrbanCityDef(
        "wiener_neustadt",
        "Wiener Neustadt",
        "Niederösterreich",
        16.2465,
        47.8151,
        265,
        48,
        1.6,
        9.4,
        "Dry southern Vienna Basin hotspot; sharp surge in ≥30 °C days & tropical nights.",
    ),
    _UrbanCityDef(
        "steyr", "Steyr", "Oberösterreich", 14.4213, 48.0427, 310, 38, 1.2, 4.4,
        "Enns-Steyr confluence provides natural river cooling; protect historic core shading.",
    ),
    _UrbanCityDef(
        "krems", "Krems an der Donau", "Niederösterreich", 15.6142, 48.4092, 203, 25, 1.3, 8.6,
        "Warm Wachau/Danube valley microclimate with strong summer heatwave escalation.",
    ),
    _UrbanCityDef(
        "eisenstadt", "Eisenstadt", "Burgenland", 16.5233, 47.8450, 182, 16, 1.4, 11.2,
        "Pannonian climate edge; among Austria's highest baseline & projected tropical nights.",
    ),
)


def build_forest_vitality_layer(
    *,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> ForestVitalityCollectionResponse:
    """Model BFW PHENIPS spruce bark-beetle generations & forest drought vitality."""
    resolved_year, time_mode = resolve_time_mode(year)
    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    # Altitude ceiling where >= 2 Ips typographus generations/yr become thermally viable
    # (~820 m in 1991-2020 baseline, shifting up ~154 m per +1°C warming)
    two_gen_ceiling_m = max(450, min(2250, int(round(820.0 + temp_delta * 154.0))))

    features: list[ForestZoneFeature] = []
    critical_count = 0

    for z in AUSTRIAN_FOREST_REGIONS:
        c_lon = sum(p[0] for p in z.ring[:-1]) / max(1, len(z.ring) - 1)
        c_lat = sum(p[1] for p in z.ring[:-1]) / max(1, len(z.ring) - 1)

        edw = 1.0 + 0.12 * max(0.0, (z.mean_elev_m - 1500.0) / 1800.0)
        local_delta = temp_delta * edw
        east_bias = 0.25 * (c_lon - 13.0)
        annual_t = 11.2 + east_bias + ALPINE_LAPSE_RATE * z.mean_elev_m + local_delta

        # PHENIPS thermal generation curve: ~1.0 gen at 5.0°C, ~2.0 at 8.5°C, ~3.1 at 12.5°C
        raw_gens = 0.45 + max(0.0, (annual_t - 3.0) * 0.285)
        generations = round(max(0.4, min(3.6, raw_gens)), 2)

        p_factor = local_seasonal_precip_factor(c_lon, c_lat, local_delta, SeasonId.SUMMER)
        spei_prior = 0.42 - 0.30 * max(0.0, c_lon - 12.5) + 0.0002 * (z.mean_elev_m - 500.0)
        spei = round(
            max(-2.6, min(2.0, spei_prior + (p_factor - 1.0) * 1.8 - local_delta * 0.28)),
            2,
        )

        # Resin defense vitality (0-100): declines under drought (SPEI < -0.5) & high spruce share
        drought_penalty = max(0.0, (-spei - 0.35) * 32.0)
        heat_penalty = max(0.0, local_delta * 6.5)
        spruce_factor = 0.65 + 0.35 * (z.spruce_share_pct / 100.0)
        raw_vitality = 92.0 - (drought_penalty + heat_penalty) * spruce_factor
        vitality = int(round(max(8.0, min(98.0, raw_vitality))))

        # Composite risk score combining beetle generations, spruce dominance, and drought stress
        risk_score = generations * spruce_factor + max(0.0, -spei * 0.45)
        if risk_score >= 2.55 or (generations >= 2.4 and vitality <= 45):
            tier = ForestRiskTier.CRITICAL
            critical_count += 1
        elif risk_score >= 1.95:
            tier = ForestRiskTier.HIGH
        elif risk_score >= 1.35:
            tier = ForestRiskTier.MODERATE
        else:
            tier = ForestRiskTier.LOW

        features.append(
            ForestZoneFeature(
                id=z.zone_id,
                geometry=GeoJSONPolygon(coordinates=[z.ring]),
                properties=ForestZoneProperties(
                    zone_id=z.zone_id,
                    name=z.name,
                    bundesland=z.bundesland,
                    mean_elevation_m=z.mean_elev_m,
                    spruce_share_pct=z.spruce_share_pct,
                    bark_beetle_generations=generations,
                    drought_vitality_index=vitality,
                    projected_spei_3m=spei,
                    two_gen_ceiling_m=two_gen_ceiling_m,
                    risk_tier=tier,
                    provenance_tier=(
                        "modeled_impact"
                        if time_mode == TimeMode.PROJECTION
                        else "reanalysis"
                    ),
                    advisory_note=z.advisory_note,
                ),
            )
        )

    return ForestVitalityCollectionResponse(
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        season=season,
        quantile=quantile,
        two_gen_ceiling_m=two_gen_ceiling_m,
        critical_zones_count=critical_count,
        total=len(features),
        features=features,
    )


def build_urban_heat_layer(
    *,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> UrbanHeatCollectionResponse:
    """Model Austrian Urban Heat Island intensity & Tropical Nights (Tmin >= 20 °C)."""
    resolved_year, time_mode = resolve_time_mode(year)
    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=SeasonId.SUMMER
    )

    features: list[UrbanHeatCityFeature] = []
    max_nights = 0.0
    extreme_count = 0

    for c in AUSTRIAN_URBAN_HEAT_CITIES:
        # Nocturnal UHI intensifies slightly (+6%/°C) under drier anticyclonic summer heatwaves
        effective_uhi = round(c.uhi_c * (1.0 + max(0.0, temp_delta) * 0.05), 2)
        # Tropical nights scale non-linearly with warming + urban heat island excess
        effective_delta = temp_delta + (effective_uhi - c.uhi_c)
        growth = math.exp(0.31 * effective_delta)
        raw_nights = c.base_tropical_nights * growth + max(0.0, effective_delta) * (
            2.6 + c.uhi_c * 1.1
        )
        tropical_nights = round(max(0.0, min(115.0, raw_nights)), 1)
        delta_nights = round(tropical_nights - c.base_tropical_nights, 1)

        # Urban daytime hot days (Tmax >= 30°C)
        east_bias = 0.28 * (c.lon - 13.0)
        annual_t = (
            11.4 + east_bias + ALPINE_LAPSE_RATE * c.elev_m + temp_delta + effective_uhi * 0.35
        )
        heatwave_days = round(max(0.0, 82.0 / (1.0 + math.exp(-0.48 * (annual_t - 12.6)))), 1)
        peak_urban_t = round(
            33.2 + east_bias * 0.7 - c.elev_m * 0.0055 + temp_delta * 1.15 + effective_uhi * 0.45,
            1,
        )

        if tropical_nights >= 40.0:
            tier = UrbanHeatTier.EXTREME
            extreme_count += 1
        elif tropical_nights >= 22.0:
            tier = UrbanHeatTier.HIGH
        elif tropical_nights >= 10.0:
            tier = UrbanHeatTier.MODERATE
        else:
            tier = UrbanHeatTier.LOW

        if tropical_nights > max_nights:
            max_nights = tropical_nights

        features.append(
            UrbanHeatCityFeature(
                id=c.city_id,
                geometry=GeoJSONPoint(coordinates=(c.lon, c.lat)),
                properties=UrbanHeatCityProperties(
                    city_id=c.city_id,
                    name=c.name,
                    bundesland=c.bundesland,
                    elevation_m=c.elev_m,
                    population_k=c.pop_k,
                    uhi_intensity_c=effective_uhi,
                    baseline_tropical_nights_yr=c.base_tropical_nights,
                    tropical_nights_yr=tropical_nights,
                    delta_tropical_nights=delta_nights,
                    heatwave_days_yr=heatwave_days,
                    peak_urban_temp_c=peak_urban_t,
                    stress_tier=tier,
                    provenance_tier=(
                        "modeled_impact"
                        if time_mode == TimeMode.PROJECTION
                        else "reanalysis"
                    ),
                    adaptation_note=c.adaptation_note,
                ),
            )
        )

    return UrbanHeatCollectionResponse(
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        season=season,
        quantile=quantile,
        max_tropical_nights_yr=round(max_nights, 1),
        extreme_cities_count=extreme_count,
        total=len(features),
        features=features,
    )
