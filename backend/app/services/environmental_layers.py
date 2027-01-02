"""Austrian eBOD Soil Water Retention, HORA Flood Risk & EAWS Alpine Hazard layer services.

Grounded in Austrian Open Government Data:
- BFW eBOD (bodenkarte.at): usable field capacity (nutzbare Feldkapazität, nFK mm)
- BMLUK / HORA (hora.gv.at): HQ30/HQ100/HQ300 river flood corridors + AAR2 return-period shift
- EAWS Lawinenwarndienste & GeoSphere permafrost monitoring: 5-tier avalanche & thaw risk
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from app.modeling.scenarios import (
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    projected_snowline_m,
    resolve_time_mode,
)
from app.models.hazards import (
    AlpineHazardCollectionResponse,
    AlpineHazardFeature,
    AlpineHazardProperties,
    DroughtVulnerability,
    GeoJSONPolygon,
    HoraFloodCollectionResponse,
    HoraFloodFeature,
    HoraFloodProperties,
    SoilRetentionCollectionResponse,
    SoilZoneFeature,
    SoilZoneProperties,
)
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)


@dataclass(frozen=True)
class _SoilRegionSpec:
    zone_id: str
    name: str
    bundesland: str
    soil_type: str
    nfk_mm: int
    land_cover: str
    note: str
    ring: list[tuple[float, float]]


@dataclass(frozen=True)
class _HoraCorridorSpec:
    corridor_id: str
    river_name: str
    region: str
    bundesland: str
    hazard_level: str
    base_rp: int
    exposure_note: str
    ring: list[tuple[float, float]]


@dataclass(frozen=True)
class _AlpineHazardRegionSpec:
    region_id: str
    name: str
    bundesland: str
    peak_elev_m: int
    base_winter_eaws: int
    ring: list[tuple[float, float]]


EBOD_SOIL_ZONES: tuple[_SoilRegionSpec, ...] = (
    _SoilRegionSpec(
        zone_id="ebod_seewinkel",
        name="Seewinkel & Parndorfer Platte",
        bundesland="Burgenland",
        soil_type="Sandy Chernozem / Gravel Terrace",
        nfk_mm=85,
        land_cover="Arable & Vineyards (CORINE 211/221)",
        note="Shallow Pannonian gravel soils with minimal moisture buffer during heatwaves.",
        ring=[
            (16.65, 47.66),
            (17.13, 47.68),
            (17.12, 48.04),
            (16.70, 48.02),
            (16.65, 47.66),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_marchfeld_weinviertel",
        name="Marchfeld & Südliches Weinviertel",
        bundesland="Niederösterreich",
        soil_type="Loess Chernozem over Danube Gravel",
        nfk_mm=110,
        land_cover="Intensive Cropland (CORINE 211)",
        note="Austria's breadbasket; rapid soil-moisture depletion in dry summers.",
        ring=[
            (16.20, 48.18),
            (16.96, 48.18),
            (16.92, 48.72),
            (16.12, 48.72),
            (16.20, 48.18),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_steinfeld",
        name="Steinfeld & Wiener Becken",
        bundesland="Niederösterreich",
        soil_type="Stony Calcareous Pararendzina",
        nfk_mm=72,
        land_cover="Dry Cropland & Pine Forest",
        note="Very low water retention (nFK < 80 mm) over coarse limestone gravel.",
        ring=[
            (16.08, 47.72),
            (16.58, 47.74),
            (16.52, 48.10),
            (16.12, 48.08),
            (16.08, 47.72),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_hausruck_innviertel",
        name="Hausruckviertel & Innviertel Loam Belt",
        bundesland="Oberösterreich",
        soil_type="Deep Loamy Cambisol (Braunerde)",
        nfk_mm=195,
        land_cover="Mixed Agriculture & Forests",
        note="Deep fertile silt-loam soils offering high moisture buffering capacity.",
        ring=[
            (13.05, 48.05),
            (13.95, 48.05),
            (13.98, 48.46),
            (13.10, 48.42),
            (13.05, 48.05),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_welser_heide",
        name="Welser Heide & Traun Terrace",
        bundesland="Oberösterreich",
        soil_type="Gravelly Cambisol over Fluvioglacial Terrace",
        nfk_mm=105,
        land_cover="Arable Cropland & Urban Corridor",
        note="Permeable terrace gravels drain quickly; vulnerable to multi-week dry spells.",
        ring=[
            (13.85, 48.08),
            (14.34, 48.10),
            (14.36, 48.27),
            (13.86, 48.24),
            (13.85, 48.08),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_mostviertel",
        name="Mostviertel & Alpine Foreland",
        bundesland="Niederösterreich",
        soil_type="Deep Pseudogley / Silt Loam",
        nfk_mm=185,
        land_cover="Grassland & Orchards",
        note="High field capacity combined with northern Alpine foreland rainfall.",
        ring=[
            (14.42, 47.94),
            (15.58, 47.98),
            (15.55, 48.26),
            (14.44, 48.24),
            (14.42, 47.94),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_oststeiermark",
        name="Ost- & Südsteirisches Hügelland",
        bundesland="Steiermark",
        soil_type="Clayey Luvisol / Terrace Loam",
        nfk_mm=130,
        land_cover="Orchards, Vineyards & Maize",
        note="Exposed to intensifying Mediterranean-style summer heat & convective dry periods.",
        ring=[
            (15.32, 46.68),
            (16.16, 46.76),
            (16.10, 47.34),
            (15.34, 47.26),
            (15.32, 46.68),
        ],
    ),
    _SoilRegionSpec(
        zone_id="ebod_klagenfurter_becken",
        name="Klagenfurter Becken",
        bundesland="Kärnten",
        soil_type="Alluvial Cambisol & Fluvisol",
        nfk_mm=140,
        land_cover="Cropland & Valley Grassland",
        note="Moderate retention; sensitive to warm southern foehn and dry summer spells.",
        ring=[
            (13.75, 46.55),
            (14.78, 46.56),
            (14.76, 46.84),
            (13.75, 46.82),
            (13.75, 46.55),
        ],
    ),
)

HORA_FLOOD_CORRIDORS: tuple[_HoraCorridorSpec, ...] = (
    _HoraCorridorSpec(
        corridor_id="hora_donau_ooe",
        river_name="Donau",
        region="Eferdinger Becken – Linz – Machland",
        bundesland="Oberösterreich",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note="Historic 2002 & 2013 floodplains; Machland-Damm protection corridor.",
        ring=[
            (13.94, 48.27),
            (14.92, 48.18),
            (14.92, 48.27),
            (13.96, 48.36),
            (13.94, 48.27),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_donau_noe",
        river_name="Donau & Kamp / Traisen",
        region="Wachau – Tullnerfeld – Wien",
        bundesland="Niederösterreich / Wien",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note="Major Danubian retention basins & September 2024 Vb-cyclone corridor.",
        ring=[
            (15.42, 48.34),
            (16.46, 48.16),
            (16.48, 48.28),
            (15.44, 48.44),
            (15.42, 48.34),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_traun_enns",
        river_name="Traun & Enns",
        region="Gmunden – Wels – Steyr",
        bundesland="Oberösterreich",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note="Alpine foreland snowmelt + heavy-rain flood corridor.",
        ring=[
            (13.78, 47.92),
            (14.44, 48.04),
            (14.40, 48.22),
            (13.76, 48.04),
            (13.78, 47.92),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_salzach",
        river_name="Salzach",
        region="Pinzgau – Hallein – Salzburg",
        bundesland="Salzburg",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note="High-gradient Alpine catchment with rapid Vb rain-on-snow runoff.",
        ring=[
            (12.78, 47.28),
            (13.22, 47.78),
            (13.06, 47.96),
            (12.70, 47.34),
            (12.78, 47.28),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_inn",
        river_name="Inn",
        region="Landeck – Innsbruck – Kufstein",
        bundesland="Tirol",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note=(
            "Dense valley infrastructure corridor exposed to intense Alpine precipitation."
        ),
        ring=[
            (10.60, 47.14),
            (12.20, 47.54),
            (12.14, 47.62),
            (10.56, 47.22),
            (10.60, 47.14),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_drau_gail",
        river_name="Drau & Gail",
        region="Lienz – Villach – Lavamünd",
        bundesland="Kärnten / Osttirol",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note="Southern Alpine Adriatic-low heavy precipitation flood corridor.",
        ring=[
            (12.80, 46.78),
            (14.92, 46.60),
            (14.92, 46.70),
            (12.84, 46.86),
            (12.80, 46.78),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_mur",
        river_name="Mur",
        region="Bruck – Graz – Bad Radkersburg",
        bundesland="Steiermark",
        hazard_level="HQ100",
        base_rp=100,
        exposure_note="Urban Graz & southern Styrian valley floodplains.",
        ring=[
            (15.22, 47.38),
            (15.60, 46.70),
            (15.72, 46.72),
            (15.34, 47.42),
            (15.22, 47.38),
        ],
    ),
    _HoraCorridorSpec(
        corridor_id="hora_rhein",
        river_name="Alpenrhein & Ill",
        region="Feldkirch – Bregenz",
        bundesland="Vorarlberg",
        hazard_level="HQ300",
        base_rp=100,
        exposure_note="RHESI flood-protection corridor along the densely populated Rhine valley.",
        ring=[
            (9.54, 47.20),
            (9.76, 47.20),
            (9.78, 47.52),
            (9.56, 47.50),
            (9.54, 47.20),
        ],
    ),
)

ALPINE_HAZARD_REGIONS: tuple[_AlpineHazardRegionSpec, ...] = (
    _AlpineHazardRegionSpec(
        region_id="eaws_arlberg_silvretta",
        name="Vorarlberg / Arlberg & Silvretta",
        bundesland="Vorarlberg / Tirol",
        peak_elev_m=3312,
        base_winter_eaws=3,
        ring=[
            (9.75, 46.86),
            (10.42, 46.88),
            (10.40, 47.32),
            (9.78, 47.30),
            (9.75, 46.86),
        ],
    ),
    _AlpineHazardRegionSpec(
        region_id="eaws_oetztal_stubai",
        name="Ötztaler & Stubaier Alpen",
        bundesland="Tirol",
        peak_elev_m=3768,
        base_winter_eaws=3,
        ring=[
            (10.50, 46.78),
            (11.45, 46.82),
            (11.42, 47.22),
            (10.52, 47.18),
            (10.50, 46.78),
        ],
    ),
    _AlpineHazardRegionSpec(
        region_id="eaws_hohe_tauern",
        name="Hohe Tauern (Großglockner – Sonnblick)",
        bundesland="Salzburg / Kärnten / Tirol",
        peak_elev_m=3798,
        base_winter_eaws=3,
        ring=[
            (12.10, 46.90),
            (13.30, 46.92),
            (13.28, 47.28),
            (12.12, 47.26),
            (12.10, 46.90),
        ],
    ),
    _AlpineHazardRegionSpec(
        region_id="eaws_dachstein_totes",
        name="Dachstein & Totes Gebirge",
        bundesland="Oberösterreich / Steiermark / Salzburg",
        peak_elev_m=2995,
        base_winter_eaws=3,
        ring=[
            (13.42, 47.40),
            (14.32, 47.42),
            (14.30, 47.76),
            (13.44, 47.74),
            (13.42, 47.40),
        ],
    ),
    _AlpineHazardRegionSpec(
        region_id="eaws_niedere_tauern",
        name="Niedere Tauern & Ennstaler Alpen",
        bundesland="Steiermark / Salzburg",
        peak_elev_m=2862,
        base_winter_eaws=2,
        ring=[
            (13.45, 47.12),
            (14.85, 47.18),
            (14.82, 47.48),
            (13.48, 47.40),
            (13.45, 47.12),
        ],
    ),
    _AlpineHazardRegionSpec(
        region_id="eaws_hochschwab_schneeberg",
        name="Hochschwab – Rax – Schneeberg",
        bundesland="Steiermark / Niederösterreich",
        peak_elev_m=2277,
        base_winter_eaws=2,
        ring=[
            (14.95, 47.52),
            (15.92, 47.56),
            (15.90, 47.84),
            (14.96, 47.80),
            (14.95, 47.52),
        ],
    ),
)

EAWS_LABELS: dict[int, str] = {
    1: "1 – Low",
    2: "2 – Moderate",
    3: "3 – Considerable",
    4: "4 – High",
    5: "5 – Very High",
}


def build_soil_retention_layer(
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> SoilRetentionCollectionResponse:
    resolved_year, time_mode = resolve_time_mode(year)
    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    provenance = "modeled_impact" if time_mode == TimeMode.PROJECTION else "reference_geodata"

    features: list[SoilZoneFeature] = []
    for spec in EBOD_SOIL_ZONES:
        c_lon = sum(p[0] for p in spec.ring[:-1]) / max(1, len(spec.ring) - 1)
        c_lat = sum(p[1] for p in spec.ring[:-1]) / max(1, len(spec.ring) - 1)
        p_factor = local_seasonal_precip_factor(c_lon, c_lat, temp_delta, season)
        summer_amp = 1.4 if season == SeasonId.SUMMER else 1.0
        spei_prior = 0.4 - 0.3 * max(0.0, c_lon - 12.6)
        spei = round(
            max(
                -2.6,
                min(2.0, spei_prior + (p_factor - 1.0) * 1.8 - temp_delta * 0.24 * summer_amp),
            ),
            2,
        )

        # Combine low soil field capacity (nFK) with meteorological SPEI drought stress
        soil_stress = max(0.0, (165.0 - spec.nfk_mm) / 100.0)
        combined = (-spei) + soil_stress * 0.9
        if combined >= 2.2:
            vuln = DroughtVulnerability.EXTREME
        elif combined >= 1.35:
            vuln = DroughtVulnerability.HIGH
        elif combined >= 0.65:
            vuln = DroughtVulnerability.MODERATE
        else:
            vuln = DroughtVulnerability.LOW

        features.append(
            SoilZoneFeature(
                id=spec.zone_id,
                geometry=GeoJSONPolygon(coordinates=[spec.ring]),
                properties=SoilZoneProperties(
                    zone_id=spec.zone_id,
                    name=spec.name,
                    bundesland=spec.bundesland,
                    dominant_soil_type=spec.soil_type,
                    nfk_mm=spec.nfk_mm,
                    land_cover_class=spec.land_cover,
                    drought_vulnerability=vuln,
                    projected_spei_3m=spei,
                    provenance_tier=provenance,
                    note=spec.note,
                ),
            )
        )

    return SoilRetentionCollectionResponse(
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        season=season,
        total=len(features),
        features=features,
    )


def build_hora_flood_layer(
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> HoraFloodCollectionResponse:
    resolved_year, time_mode = resolve_time_mode(year)
    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    # Clausius-Clapeyron heavy-precipitation intensification (~+7% per °C warming in Central Europe)
    heavy_precip_pct = round(max(-8.0, temp_delta * 7.0), 1)
    # Historical HQ100 return period compresses as extreme precipitation intensifies
    compression = max(0.30, min(1.25, 1.0 / (1.0 + max(0.0, temp_delta) * 0.24)))
    provenance = "modeled_impact" if time_mode == TimeMode.PROJECTION else "reference_geodata"

    features: list[HoraFloodFeature] = []
    for spec in HORA_FLOOD_CORRIDORS:
        projected_rp = max(20, int(round(spec.base_rp * compression)))
        features.append(
            HoraFloodFeature(
                id=spec.corridor_id,
                geometry=GeoJSONPolygon(coordinates=[spec.ring]),
                properties=HoraFloodProperties(
                    corridor_id=spec.corridor_id,
                    river_name=spec.river_name,
                    region=spec.region,
                    bundesland=spec.bundesland,
                    baseline_return_period_yr=spec.base_rp,
                    projected_return_period_yr=projected_rp,
                    heavy_precip_shift_pct=heavy_precip_pct,
                    hazard_level=spec.hazard_level,
                    provenance_tier=provenance,
                    exposure_note=spec.exposure_note,
                ),
            )
        )

    return HoraFloodCollectionResponse(
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        season=season,
        total=len(features),
        features=features,
    )


EAWS_GEOJSON_PATH = Path(__file__).resolve().parents[1] / "data" / "austria_eaws_regions.geojson"


@lru_cache(maxsize=1)
def _load_alpine_hazard_regions() -> tuple[_AlpineHazardRegionSpec, ...]:
    """Load official EAWS Austrian micro-regions (144 polygons, CC BY 4.0) if bundled."""
    if not EAWS_GEOJSON_PATH.exists():
        return ALPINE_HAZARD_REGIONS
    raw = json.loads(EAWS_GEOJSON_PATH.read_text(encoding="utf-8"))
    specs: list[_AlpineHazardRegionSpec] = []
    for feat in raw.get("features", []):
        props = feat.get("properties", {})
        coords = feat.get("geometry", {}).get("coordinates", [])
        if not coords or not coords[0]:
            continue
        ring = [(float(p[0]), float(p[1])) for p in coords[0]]
        specs.append(
            _AlpineHazardRegionSpec(
                region_id=str(props["region_id"]),
                name=str(props["name"]),
                bundesland=str(props["bundesland"]),
                peak_elev_m=int(props["peak_elev_m"]),
                base_winter_eaws=int(props["base_winter_eaws"]),
                ring=ring,
            )
        )
    return tuple(specs) if specs else ALPINE_HAZARD_REGIONS


def build_alpine_hazards_layer(
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> AlpineHazardCollectionResponse:
    resolved_year, time_mode = resolve_time_mode(year)
    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    snowline_m = projected_snowline_m(1750, temp_delta, season)
    is_warm_season = season in {SeasonId.SUMMER, SeasonId.AUTUMN}
    provenance = "modeled_impact" if time_mode == TimeMode.PROJECTION else "reanalysis"

    features: list[AlpineHazardFeature] = []
    for spec in _load_alpine_hazard_regions():
        # Permafrost thaw index (0..1) rises steeply when 0°C isotherm climbs above 2,600 m
        has_high_permafrost = spec.peak_elev_m >= 2700
        thaw_raw = (
            max(0.0, (snowline_m - 2300.0) / 1600.0) * (1.2 if is_warm_season else 0.45)
            if has_high_permafrost
            else max(0.0, (snowline_m - 2100.0) / 2200.0) * 0.4
        )
        permafrost_index = round(min(1.0, max(0.05, thaw_raw)), 2)

        if is_warm_season:
            primary_mode = "permafrost_rockfall"
            # Map permafrost thaw risk cleanly to 1-5 scale for unified EAWS-style severity visual
            danger = min(5, max(1, int(round(1 + permafrost_index * 3.8))))
            advisory = (
                "High-Alpine permafrost degradation & rockfall instability above 2,800 m."
                if permafrost_index >= 0.55
                else "Moderate seasonal active-layer thawing on sun-exposed Alpine rock faces."
            )
        else:
            primary_mode = "avalanche_eaws"
            # Rain-on-snow wet-snow avalanche boost in warmer winters if peaks remain above snowline
            wet_snow_boost = 1 if (temp_delta >= 2.0 and spec.peak_elev_m > snowline_m + 400) else 0
            low_snow_reduction = -1 if spec.peak_elev_m < snowline_m + 350 else 0
            danger = min(5, max(1, spec.base_winter_eaws + wet_snow_boost + low_snow_reduction))
            advisory = (
                "Elevated wet-snow & glide-snow avalanche risk from higher winter rain-snow line."
                if wet_snow_boost > 0
                else "Classic Alpine slab avalanche regime above treeline."
            )

        features.append(
            AlpineHazardFeature(
                id=spec.region_id,
                geometry=GeoJSONPolygon(coordinates=[spec.ring]),
                properties=AlpineHazardProperties(
                    region_id=spec.region_id,
                    name=spec.name,
                    bundesland=spec.bundesland,
                    primary_mode=primary_mode,
                    eaws_danger_level=danger,
                    eaws_label=EAWS_LABELS[danger],
                    permafrost_thaw_index=permafrost_index,
                    critical_elevation_m=max(1600, snowline_m),
                    provenance_tier=provenance,
                    advisory_note=advisory,
                ),
            )
        )

    return AlpineHazardCollectionResponse(
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        season=season,
        quantile=quantile,
        total=len(features),
        features=features,
    )
