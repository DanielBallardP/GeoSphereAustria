from __future__ import annotations

from collections import Counter
from dataclasses import dataclass

from app.db.repository import TelemetryRepository
from app.modeling.scenarios import (
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    resolve_time_mode,
)
from app.models.hydro import (
    GeoJSONPoint,
    RiverFloodTier,
    RiverGaugeCollectionResponse,
    RiverGaugeFeature,
    RiverGaugeProperties,
    RiverTrend,
)
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)
from app.models.telemetry import CanonicalParameter, LatestReading, StationRecord

WARNING_TIERS = {
    RiverFloodTier.HQ1_WARNING,
    RiverFloodTier.HQ10_WARNING,
    RiverFloodTier.HQ30_WARNING,
}


@dataclass(frozen=True)
class _ReferenceGauge:
    hzb: str
    name: str
    waterbody: str
    bundesland: str
    lon: float
    lat: float
    elev_m: float
    mq_m3s: float
    hq1_m3s: float
    hq10_m3s: float
    hq30_m3s: float
    hq100_m3s: float
    glacial_share: float  # 0..1 fraction of glacier/snowmelt runoff


# Curated 12 flagship Austrian river gauges (used as immediate reference prior to live sync
# and for 1961–2100 scenario runoff projections).
REFERENCE_AUSTRIAN_GAUGES: tuple[_ReferenceGauge, ...] = (
    _ReferenceGauge(
        "207068", "Linz", "Donau", "Oberösterreich",
        14.285, 48.313, 251.0, 1480.0, 3950.0, 6200.0, 7400.0, 9100.0, 0.18,
    ),
    _ReferenceGauge(
        "207241", "Korneuburg / Wien", "Donau", "Niederösterreich",
        16.332, 48.342, 163.0, 1915.0, 5200.0, 7900.0, 9300.0, 10800.0, 0.15,
    ),
    _ReferenceGauge(
        "207142", "Grein", "Donau", "Oberösterreich",
        14.850, 48.227, 218.0, 1660.0, 4400.0, 6800.0, 8100.0, 9700.0, 0.16,
    ),
    _ReferenceGauge(
        "201525", "Innsbruck", "Inn", "Tirol",
        11.393, 47.270, 567.0, 165.0, 540.0, 820.0, 980.0, 1200.0, 0.45,
    ),
    _ReferenceGauge(
        "203091", "Schärding", "Inn", "Oberösterreich",
        13.429, 48.458, 300.0, 735.0, 2600.0, 4200.0, 5100.0, 6100.0, 0.25,
    ),
    _ReferenceGauge(
        "203554", "Salzburg", "Salzach", "Salzburg",
        13.046, 47.801, 412.0, 178.0, 950.0, 1550.0, 1950.0, 2400.0, 0.30,
    ),
    _ReferenceGauge(
        "205104", "Wels-Lichtenegg", "Traun", "Oberösterreich",
        14.018, 48.151, 311.0, 134.0, 680.0, 1120.0, 1380.0, 1650.0, 0.12,
    ),
    _ReferenceGauge(
        "206409", "Steyr-Ortskai", "Enns", "Oberösterreich",
        14.421, 48.040, 286.0, 195.0, 1050.0, 1720.0, 2150.0, 2600.0, 0.15,
    ),
    _ReferenceGauge(
        "211268", "Graz", "Mur", "Steiermark",
        15.434, 47.071, 342.0, 116.0, 510.0, 840.0, 1050.0, 1300.0, 0.08,
    ),
    _ReferenceGauge(
        "213215", "Amlach / Lienz", "Drau", "Kärnten",
        13.524, 46.774, 523.0, 132.0, 620.0, 1040.0, 1300.0, 1650.0, 0.32,
    ),
    _ReferenceGauge(
        "213496", "Villach", "Drau", "Kärnten",
        13.851, 46.612, 487.0, 172.0, 740.0, 1180.0, 1460.0, 1850.0, 0.28,
    ),
    _ReferenceGauge(
        "200014", "Bangs", "Rhein", "Vorarlberg",
        9.535, 47.274, 425.0, 232.0, 1250.0, 2100.0, 2600.0, 3100.0, 0.35,
    ),
)


def _deduplicate_river_stations(
    rows: list[tuple[StationRecord, dict[str, LatestReading]]],
) -> list[tuple[StationRecord, dict[str, LatestReading]]]:
    """Deduplicate federal eHYD and provincial river gauges by HZB number."""
    by_hzb: dict[str, tuple[StationRecord, dict[str, LatestReading]]] = {}

    for station, latest in rows:
        is_surface = station.metadata.get("station_type") == "surface_water" or any(
            p in station.parameters
            for p in (
                CanonicalParameter.DISCHARGE_M3S.value,
                CanonicalParameter.RIVER_LEVEL_CM.value,
            )
        )
        if not is_surface:
            continue

        hzb = str(station.metadata.get("hzb_number") or station.external_id)
        existing = by_hzb.get(hzb)
        if existing is None:
            by_hzb[hzb] = (station, latest)
            continue

        ex_st, ex_latest = existing
        ex_is_nat = ex_st.provider == "ehyd_national"
        new_is_nat = station.provider == "ehyd_national"
        # Prefer richer provincial metadata (e.g. Kärnten kennwerte) while preserving eHYD fields
        if ex_is_nat and not new_is_nat:
            merged_meta = {**ex_st.metadata, **station.metadata}
            if (
                merged_meta.get("flood_tier") == RiverFloodTier.UNKNOWN.value
                and ex_st.metadata.get("flood_tier")
            ):
                merged_meta["flood_tier"] = ex_st.metadata["flood_tier"]
            by_hzb[hzb] = (
                station.model_copy(update={"metadata": merged_meta}),
                {**ex_latest, **latest},
            )
        elif not ex_is_nat and new_is_nat:
            merged_meta = {**station.metadata, **ex_st.metadata}
            if (
                merged_meta.get("flood_tier") == RiverFloodTier.UNKNOWN.value
                and station.metadata.get("flood_tier")
            ):
                merged_meta["flood_tier"] = station.metadata["flood_tier"]
            by_hzb[hzb] = (
                ex_st.model_copy(update={"metadata": merged_meta}),
                {**latest, **ex_latest},
            )

    return list(by_hzb.values())


def _safe_tier(raw: object) -> RiverFloodTier:
    if isinstance(raw, str):
        try:
            return RiverFloodTier(raw)
        except ValueError:
            pass
    return RiverFloodTier.UNKNOWN


def _safe_trend(raw: object) -> RiverTrend:
    if isinstance(raw, str):
        try:
            return RiverTrend(raw)
        except ValueError:
            pass
    return RiverTrend.UNKNOWN


def _safe_float(raw: object) -> float | None:
    return float(raw) if isinstance(raw, (int, float)) else None


def _build_projected_reference_gauges(
    *,
    year: int,
    time_mode: TimeMode,
    scenario: ClimateScenarioId,
    season: SeasonId,
    quantile: EnsembleQuantile,
    bundesland: str | None = None,
) -> list[RiverGaugeFeature]:
    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=year, scenario=scenario, quantile=quantile, season=season
    )
    features: list[RiverGaugeFeature] = []

    for g in REFERENCE_AUSTRIAN_GAUGES:
        if bundesland and bundesland.lower() not in g.bundesland.lower():
            continue

        p_factor = local_seasonal_precip_factor(g.lon, g.lat, temp_delta, season)
        # Seasonal hydrological runoff response:
        # Winter rain-on-snow increases runoff; summer glacier melt peaks early then drops sharply.
        if season == SeasonId.WINTER:
            q_shift_pct = (p_factor - 1.0) * 100.0 + temp_delta * (9.5 - g.glacial_share * 4.0)
        elif season == SeasonId.SUMMER:
            glacial_deficit = g.glacial_share * max(0.0, temp_delta - 1.2) * 14.0
            q_shift_pct = (p_factor - 1.0) * 100.0 - temp_delta * 6.5 - glacial_deficit
        elif season == SeasonId.SPRING:
            q_shift_pct = (p_factor - 1.0) * 100.0 + temp_delta * (4.0 + g.glacial_share * 5.0)
        else:
            q_shift_pct = (p_factor - 1.0) * 100.0 - temp_delta * (2.5 + g.glacial_share * 3.5)

        q_shift_pct = round(max(-55.0, min(65.0, q_shift_pct)), 1)
        projected_q = round(max(1.0, g.mq_m3s * (1.0 + q_shift_pct / 100.0)), 1)

        if q_shift_pct <= -18.0:
            tier = RiverFloodTier.LOW_WATER
        elif q_shift_pct >= 28.0:
            tier = RiverFloodTier.HQ1_WARNING
        elif q_shift_pct >= 14.0:
            tier = RiverFloodTier.ELEVATED
        else:
            tier = RiverFloodTier.MEAN_WATER

        features.append(
            RiverGaugeFeature(
                id=f"ref_gauge:{g.hzb}",
                geometry=GeoJSONPoint(coordinates=(g.lon, g.lat)),
                properties=RiverGaugeProperties(
                    station_id=f"ref_gauge:{g.hzb}",
                    hzb_number=g.hzb,
                    name=g.name,
                    waterbody=g.waterbody,
                    bundesland=g.bundesland,
                    provider="ehyd_national",
                    elevation_m=g.elev_m,
                    discharge_m3s=projected_q,
                    river_level_cm=None,
                    water_temp_c=None,
                    flood_tier=tier,
                    trend=RiverTrend.NORMAL,
                    hq1_m3s=g.hq1_m3s,
                    hq10_m3s=g.hq10_m3s,
                    hq30_m3s=g.hq30_m3s,
                    hq100_m3s=g.hq100_m3s,
                    projected_q_shift_pct=q_shift_pct,
                    observed_at=None,
                    provenance_tier=(
                        "modeled_impact" if time_mode == TimeMode.PROJECTION else "reanalysis"
                    ),
                ),
            )
        )
    return features


def build_river_gauge_collection(
    repo: TelemetryRepository,
    *,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
    bundesland: str | None = None,
) -> RiverGaugeCollectionResponse:
    resolved_year, time_mode = resolve_time_mode(year)
    features: list[RiverGaugeFeature] = []

    if time_mode == TimeMode.LIVE:
        all_rows = repo.list_stations(active_only=True)
        deduped = _deduplicate_river_stations(all_rows)
        for station, latest in deduped:
            if bundesland and bundesland.lower() not in (station.bundesland or "").lower():
                continue

            q_read = latest.get(CanonicalParameter.DISCHARGE_M3S.value)
            w_read = latest.get(CanonicalParameter.RIVER_LEVEL_CM.value)
            wt_read = latest.get("water_temp_c")
            obs_candidates = [r.observed_at for r in (q_read, w_read, wt_read) if r is not None]
            meta = station.metadata

            features.append(
                RiverGaugeFeature(
                    id=station.station_id,
                    geometry=GeoJSONPoint(coordinates=(station.longitude, station.latitude)),
                    properties=RiverGaugeProperties(
                        station_id=station.station_id,
                        hzb_number=str(meta.get("hzb_number") or station.external_id),
                        name=station.name,
                        waterbody=str(meta.get("waterbody") or "Fließgewässer"),
                        bundesland=station.bundesland or "Österreich",
                        provider=station.provider,
                        elevation_m=station.elevation_m,
                        discharge_m3s=q_read.value if q_read else None,
                        river_level_cm=w_read.value if w_read else None,
                        water_temp_c=wt_read.value if wt_read else None,
                        flood_tier=_safe_tier(meta.get("flood_tier")),
                        trend=_safe_trend(meta.get("trend")),
                        hq1_m3s=_safe_float(meta.get("hq1_m3s")),
                        hq10_m3s=_safe_float(meta.get("hq10_m3s")),
                        hq30_m3s=_safe_float(meta.get("hq30_m3s")),
                        hq100_m3s=_safe_float(meta.get("hq100_m3s")),
                        projected_q_shift_pct=None,
                        observed_at=max(obs_candidates) if obs_candidates else None,
                        provenance_tier="observed",
                        detail_url=(
                            str(meta["detail_url"]) if meta.get("detail_url") else None
                        ),
                    ),
                )
            )

    # Fallback to reference Austrian flagship gauges when in historical/projection mode
    # or prior to initial live sync so the layer is always scientifically informative.
    if not features:
        features = _build_projected_reference_gauges(
            year=resolved_year,
            time_mode=time_mode,
            scenario=scenario,
            season=season,
            quantile=quantile,
            bundesland=bundesland,
        )

    tier_counts = Counter(f.properties.flood_tier.value for f in features)
    warning_count = sum(1 for f in features if f.properties.flood_tier in WARNING_TIERS)

    return RiverGaugeCollectionResponse(
        year=resolved_year,
        time_mode=time_mode.value,
        total=len(features),
        warning_count=warning_count,
        by_tier=dict(tier_counts),
        features=features,
    )
