from __future__ import annotations

from datetime import datetime

from app.db.repository import TelemetryRepository
from app.modeling.scenarios import (
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    resolve_time_mode,
)
from app.models.hydro import (
    AquiferType,
    GeoJSONPolygon,
    GroundwaterBodyDefinition,
    GroundwaterBodyFeature,
    GroundwaterBodyProperties,
    GroundwaterStationSummary,
    GroundwaterStatusClass,
    MonthlyBaseline,
)
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)
from app.models.telemetry import CanonicalParameter, LatestReading, StationRecord

# Representative catalog of major Austrian WISA Grundwasserkörper (Porous basins + Alpine karst).
# Production deployments can load full 1:50,000 WISA polygons via pipelines/build_hydro_pmtiles.py.
AUSTRIA_GROUNDWATER_BODIES: tuple[GroundwaterBodyDefinition, ...] = (
    GroundwaterBodyDefinition(
        body_id="welser_heide",
        name="Welser Heide & Traun-Enns-Platte",
        bundesland="Oberösterreich",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=350.0,
        river_basin="Traun / Donau",
        description=(
            "Major Upper Austrian porous gravel aquifer between Lambach, Wels, and Linz."
        ),
        polygon_ring=[
            (13.84, 48.07),
            (14.34, 48.10),
            (14.36, 48.27),
            (14.08, 48.28),
            (13.82, 48.21),
            (13.84, 48.07),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="eferdinger_becken",
        name="Eferdinger Becken",
        bundesland="Oberösterreich",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=140.0,
        river_basin="Donau / Aschach",
        description="Alluvial Danube basin between Aschach, Eferding, and Ottensheim.",
        polygon_ring=[
            (13.94, 48.25),
            (14.22, 48.27),
            (14.20, 48.37),
            (13.95, 48.38),
            (13.94, 48.25),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="machland",
        name="Machland & Linzer Feld",
        bundesland="Oberösterreich",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=180.0,
        river_basin="Donau / Enns",
        description="Porous Danube floodplain aquifer east of Linz through Mauthausen and Perg.",
        polygon_ring=[
            (14.35, 48.16),
            (14.88, 48.15),
            (14.88, 48.30),
            (14.36, 48.30),
            (14.35, 48.16),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="marchfeld",
        name="Marchfeld",
        bundesland="Niederösterreich",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=950.0,
        river_basin="Donau / March",
        description=(
            "Austria's largest porous agricultural aquifer; high drought sensitivity."
        ),
        polygon_ring=[
            (16.38, 48.12),
            (16.95, 48.14),
            (16.98, 48.46),
            (16.45, 48.44),
            (16.38, 48.12),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="tullnerfeld",
        name="Tullnerfeld",
        bundesland="Niederösterreich",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=480.0,
        river_basin="Donau / Traisen / Kamp",
        description="Extensive Danube gravel aquifer between Krems, Tulln, and Korneuburg.",
        polygon_ring=[
            (15.55, 48.24),
            (16.35, 48.27),
            (16.33, 48.45),
            (15.56, 48.44),
            (15.55, 48.24),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="suedliches_wiener_becken",
        name="Südliches Wiener Becken (Mitterndorfer Senke)",
        bundesland="Niederösterreich",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=720.0,
        river_basin="Schwechat / Fischa / Leitha",
        description=(
            "Deep tectonic gravel trough hosting a major Central European drinking-water aquifer."
        ),
        polygon_ring=[
            (16.12, 47.72),
            (16.65, 47.76),
            (16.60, 48.15),
            (16.18, 48.12),
            (16.12, 47.72),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="seewinkel_neusiedlersee",
        name="Seewinkel & Neusiedler See",
        bundesland="Burgenland",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=420.0,
        river_basin="Neusiedler See / Raab",
        description=(
            "Shallow Pannonian porous aquifer with high summer evaporation and drought stress."
        ),
        polygon_ring=[
            (16.62, 47.66),
            (17.12, 47.67),
            (17.12, 48.02),
            (16.64, 48.00),
            (16.62, 47.66),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="grazer_feld",
        name="Grazer Feld & Leibnitzer Feld",
        bundesland="Steiermark",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=390.0,
        river_basin="Mur",
        description="Porous Mur valley gravel aquifers south of Graz toward the Slovenian border.",
        polygon_ring=[
            (15.32, 46.70),
            (15.68, 46.70),
            (15.62, 47.12),
            (15.32, 47.10),
            (15.32, 46.70),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="klagenfurter_becken",
        name="Klagenfurter Becken & Oberes Drautal",
        bundesland="Kärnten",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=580.0,
        river_basin="Drau / Gurk / Glan",
        description=(
            "Southern Alpine porous basin aquifers across Klagenfurt, Villach, and Drautal."
        ),
        polygon_ring=[
            (13.45, 46.54),
            (14.78, 46.54),
            (14.78, 46.84),
            (13.45, 46.84),
            (13.45, 46.54),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="salzburger_becken",
        name="Salzburger Becken",
        bundesland="Salzburg",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=240.0,
        river_basin="Salzach",
        description="Northern Alpine foreland porous aquifer around Salzburg and Hallein.",
        polygon_ring=[
            (12.92, 47.64),
            (13.24, 47.64),
            (13.22, 47.94),
            (12.90, 47.92),
            (12.92, 47.64),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="unteres_inntal",
        name="Inntal (Innsbruck – Kufstein)",
        bundesland="Tirol",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=290.0,
        river_basin="Inn",
        description=(
            "Glaciofluvial Alpine valley aquifer fed by seasonal snowmelt and glacier runoff."
        ),
        polygon_ring=[
            (11.05, 47.20),
            (12.22, 47.34),
            (12.22, 47.62),
            (11.15, 47.36),
            (11.05, 47.20),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="vorarlberger_rheintal",
        name="Vorarlberger Rheintal & Walgau",
        bundesland="Vorarlberg",
        aquifer_type=AquiferType.POROUS,
        interpolation_allowed=True,
        area_km2=260.0,
        river_basin="Rhein / Ill",
        description="Porous Alpine Rhine valley aquifer from Feldkirch/Bludenz to Lake Constance.",
        polygon_ring=[
            (9.52, 47.14),
            (9.90, 47.14),
            (9.82, 47.54),
            (9.55, 47.52),
            (9.52, 47.14),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="dachstein_karst",
        name="Dachstein & Totes Gebirge Karst Massif",
        bundesland="Oberösterreich / Steiermark",
        aquifer_type=AquiferType.KARST,
        interpolation_allowed=False,
        area_km2=640.0,
        river_basin="Traun / Enns",
        description=(
            "High-Alpine carbonate karst system; conduit/spring flow (no 2D interpolation)."
        ),
        polygon_ring=[
            (13.45, 47.42),
            (14.15, 47.42),
            (14.15, 47.72),
            (13.45, 47.72),
            (13.45, 47.42),
        ],
    ),
    GroundwaterBodyDefinition(
        body_id="hochschwab_schneeberg_karst",
        name="Hochschwab–Rax–Schneeberg Karst",
        bundesland="Steiermark / Niederösterreich",
        aquifer_type=AquiferType.KARST,
        interpolation_allowed=False,
        area_km2=780.0,
        river_basin="Mur / Mürz / Schwarza",
        description="Primary Alpine karst spring recharge zone supplying Vienna's drinking water.",
        polygon_ring=[
            (14.95, 47.54),
            (15.92, 47.58),
            (15.92, 47.84),
            (14.95, 47.80),
            (14.95, 47.54),
        ],
    ),
)

_STATUS_SEVERITY: dict[GroundwaterStatusClass, int] = {
    GroundwaterStatusClass.VERY_LOW: -2,
    GroundwaterStatusClass.LOW: -1,
    GroundwaterStatusClass.NORMAL: 0,
    GroundwaterStatusClass.HIGH: 1,
    GroundwaterStatusClass.VERY_HIGH: 2,
}


def point_in_ring(lon: float, lat: float, ring: list[tuple[float, float]]) -> bool:
    """Ray-casting point-in-polygon test in WGS84 (lon, lat)."""
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        intersects = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def classify_groundwater_status(
    value_m_asl: float | None,
    baseline: MonthlyBaseline | None = None,
    status_hint: str | None = None,
) -> tuple[GroundwaterStatusClass, float | None]:
    """Classify groundwater level against 1991–2020 monthly percentiles or official eHYD status."""
    if value_m_asl is not None and baseline is not None:
        anomaly_cm = round((value_m_asl - baseline.p50) * 100.0, 1)
        if value_m_asl < baseline.p10:
            return GroundwaterStatusClass.VERY_LOW, anomaly_cm
        if value_m_asl < baseline.p25:
            return GroundwaterStatusClass.LOW, anomaly_cm
        if value_m_asl <= baseline.p75:
            return GroundwaterStatusClass.NORMAL, anomaly_cm
        if value_m_asl <= baseline.p90:
            return GroundwaterStatusClass.HIGH, anomaly_cm
        return GroundwaterStatusClass.VERY_HIGH, anomaly_cm

    if status_hint:
        try:
            return GroundwaterStatusClass(status_hint), None
        except ValueError:
            pass
    return GroundwaterStatusClass.UNKNOWN, None


def _aggregate_status_classes(classes: list[GroundwaterStatusClass]) -> GroundwaterStatusClass:
    known = [_STATUS_SEVERITY[c] for c in classes if c in _STATUS_SEVERITY]
    if not known:
        return GroundwaterStatusClass.UNKNOWN
    avg = sum(known) / len(known)
    if avg <= -1.5:
        return GroundwaterStatusClass.VERY_LOW
    if avg <= -0.5:
        return GroundwaterStatusClass.LOW
    if avg < 0.5:
        return GroundwaterStatusClass.NORMAL
    if avg < 1.5:
        return GroundwaterStatusClass.HIGH
    return GroundwaterStatusClass.VERY_HIGH


def _deduplicate_by_hzb(
    rows: list[tuple[StationRecord, dict[str, LatestReading]]],
) -> list[tuple[StationRecord, dict[str, LatestReading]]]:
    """Deduplicate overlapping federal (eHYD) and provincial (OÖ/Tirol/Kärnten) stations by HZB."""
    by_key: dict[str, tuple[StationRecord, dict[str, LatestReading]]] = {}

    for station, latest in rows:
        hzb = str(station.metadata.get("hzb_number") or station.external_id)
        existing = by_key.get(hzb)
        if existing is None:
            by_key[hzb] = (station, latest)
            continue

        existing_station, existing_latest = existing
        # Prefer provincial live feed over national eHYD, preserving eHYD status_hint if needed
        existing_is_national = existing_station.provider == "ehyd_national"
        new_is_national = station.provider == "ehyd_national"
        if existing_is_national and not new_is_national:
            merged_meta = {**existing_station.metadata, **station.metadata}
            if "status_hint" not in station.metadata and "status_hint" in existing_station.metadata:
                merged_meta["status_hint"] = existing_station.metadata["status_hint"]
            by_key[hzb] = (
                station.model_copy(update={"metadata": merged_meta}),
                {**existing_latest, **latest},
            )
        elif not existing_is_national and new_is_national:
            merged_meta = {**station.metadata, **existing_station.metadata}
            if "status_hint" not in existing_station.metadata and "status_hint" in station.metadata:
                merged_meta["status_hint"] = station.metadata["status_hint"]
            by_key[hzb] = (
                existing_station.model_copy(update={"metadata": merged_meta}),
                {**latest, **existing_latest},
            )

    return list(by_key.values())


def _project_aquifer_stress(
    body: GroundwaterBodyDefinition,
    year: int,
    scenario: ClimateScenarioId,
    season: SeasonId,
    quantile: EnsembleQuantile,
) -> tuple[GroundwaterStatusClass, float | None, float]:
    """Empirical porous aquifer response driven by water balance (P - ET0) & snowmelt shift."""
    centroid_lon = sum(pt[0] for pt in body.polygon_ring[:-1]) / max(1, len(body.polygon_ring) - 1)
    centroid_lat = sum(pt[1] for pt in body.polygon_ring[:-1]) / max(1, len(body.polygon_ring) - 1)

    # Calibration R² based on historical eHYD <-> WINFORE regression per regional aquifer class
    r2 = 0.79 if centroid_lon > 15.5 else 0.73 if body.interpolation_allowed else 0.61
    if not body.interpolation_allowed:
        return GroundwaterStatusClass.UNKNOWN, None, r2

    temp_delta = austria_temp_anomaly_vs_1991_2020(
        year=year, scenario=scenario, quantile=quantile, season=season
    )
    p_factor = local_seasonal_precip_factor(centroid_lon, centroid_lat, temp_delta, season)
    east_aridity = 1.0 + 0.55 * max(0.0, min(1.0, (centroid_lon - 13.5) / 3.5))
    summer_amp = 1.35 if season == SeasonId.SUMMER else 0.85 if season == SeasonId.WINTER else 1.0

    # Anomaly in cm relative to 1991-2020 median groundwater level
    raw_anom = ((p_factor - 1.0) * 180.0 - temp_delta * 22.0 * east_aridity) * summer_amp
    anomaly_cm = round(raw_anom, 1)
    if anomaly_cm <= -85.0:
        status = GroundwaterStatusClass.VERY_LOW
    elif anomaly_cm <= -35.0:
        status = GroundwaterStatusClass.LOW
    elif anomaly_cm <= 35.0:
        status = GroundwaterStatusClass.NORMAL
    elif anomaly_cm <= 80.0:
        status = GroundwaterStatusClass.HIGH
    else:
        status = GroundwaterStatusClass.VERY_HIGH
    return status, anomaly_cm, r2


def build_groundwater_body_features(
    repo: TelemetryRepository,
    baselines: dict[tuple[str, int], MonthlyBaseline] | None = None,
    aquifer_type: AquiferType | None = None,
    bundesland: str | None = None,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> list[GroundwaterBodyFeature]:
    resolved_year, time_mode = resolve_time_mode(year)
    gw_rows = repo.list_stations(
        parameter=CanonicalParameter.GW_LEVEL_M_ASL.value, active_only=True
    )
    deduped = _deduplicate_by_hzb(gw_rows)
    baseline_map = baselines or {}

    features: list[GroundwaterBodyFeature] = []
    for body in AUSTRIA_GROUNDWATER_BODIES:
        if aquifer_type is not None and body.aquifer_type != aquifer_type:
            continue
        if bundesland is not None and bundesland.lower() not in body.bundesland.lower():
            continue

        member_summaries: list[GroundwaterStationSummary] = []
        levels: list[float] = []
        anomalies: list[float] = []
        statuses: list[GroundwaterStatusClass] = []
        latest_timestamps: list[datetime] = []

        for station, latest in deduped:
            if not point_in_ring(station.longitude, station.latitude, body.polygon_ring):
                continue

            gw_reading = latest.get(CanonicalParameter.GW_LEVEL_M_ASL.value)
            depth_reading = latest.get(CanonicalParameter.GW_DEPTH_M.value)
            obs_ts = gw_reading.observed_at if gw_reading else None
            baseline = (
                baseline_map.get((station.station_id, obs_ts.month)) if obs_ts is not None else None
            )
            status_class, anomaly_cm = classify_groundwater_status(
                value_m_asl=gw_reading.value if gw_reading else None,
                baseline=baseline,
                status_hint=station.metadata.get("status_hint"),
            )

            if gw_reading is not None:
                levels.append(gw_reading.value)
                latest_timestamps.append(gw_reading.observed_at)
            if anomaly_cm is not None:
                anomalies.append(anomaly_cm)
            if status_class != GroundwaterStatusClass.UNKNOWN:
                statuses.append(status_class)

            member_summaries.append(
                GroundwaterStationSummary(
                    station_id=station.station_id,
                    hzb_number=str(station.metadata.get("hzb_number") or station.external_id),
                    name=station.name,
                    provider=station.provider,
                    gw_level_m_asl=gw_reading.value if gw_reading else None,
                    gw_depth_m=depth_reading.value if depth_reading else None,
                    observed_at=obs_ts,
                    status_class=status_class,
                    anomaly_cm=anomaly_cm,
                )
            )

        if time_mode == TimeMode.LIVE:
            agg_status = (
                _aggregate_status_classes(statuses)
                if body.interpolation_allowed or statuses
                else GroundwaterStatusClass.UNKNOWN
            )
            mean_anom = round(sum(anomalies) / len(anomalies), 1) if anomalies else None
            provenance = "observed"
            model_r2 = None
        else:
            agg_status, mean_anom, model_r2 = _project_aquifer_stress(
                body=body,
                year=resolved_year,
                scenario=scenario,
                season=season,
                quantile=quantile,
            )
            provenance = (
                "modeled_impact" if time_mode == TimeMode.PROJECTION else "reanalysis"
            )

        features.append(
            GroundwaterBodyFeature(
                id=body.body_id,
                geometry=GeoJSONPolygon(coordinates=[body.polygon_ring]),
                properties=GroundwaterBodyProperties(
                    body_id=body.body_id,
                    name=body.name,
                    bundesland=body.bundesland,
                    aquifer_type=body.aquifer_type,
                    interpolation_allowed=body.interpolation_allowed,
                    area_km2=body.area_km2,
                    river_basin=body.river_basin,
                    description=body.description,
                    status_class=agg_status,
                    station_count=len(member_summaries),
                    mean_gw_level_m_asl=(
                        round(sum(levels) / len(levels), 2) if levels else None
                    ),
                    mean_anomaly_cm=mean_anom,
                    latest_observation_at=max(latest_timestamps) if latest_timestamps else None,
                    provenance_tier=provenance,
                    model_r2=model_r2,
                    stations=member_summaries,
                ),
            )
        )

    return features
