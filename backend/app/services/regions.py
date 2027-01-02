from __future__ import annotations

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.db.repository import TelemetryRepository
from app.modeling.scenarios import (
    SEASON_BASE_TEMP_OFFSET_C,
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    projected_snowline_m,
    resolve_time_mode,
)
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)
from app.services.climate_surface import ALPINE_LAPSE_RATE
from app.services.hydro_analytics import point_in_ring
from app.services.river_gauges import WARNING_TIERS, build_river_gauge_collection

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
BUNDESLAENDER_GEOJSON_PATH = DATA_DIR / "austria_bundeslaender.geojson"
BEZIRKE_GEOJSON_PATH = DATA_DIR / "austria_bezirke.geojson"

# Representative elevation & sampling coordinates per Bundesland (ISO 1–9)
_BUNDESLAND_STATS: dict[str, tuple[float, float, float]] = {
    # iso: (mean_elev_m, sample_lon, sample_lat)
    "1": (245.0, 16.52, 47.62),  # Burgenland
    "2": (1180.0, 13.86, 46.76),  # Kärnten
    "3": (435.0, 15.72, 48.29),  # Niederösterreich
    "4": (560.0, 13.95, 48.16),  # Oberösterreich
    "5": (1320.0, 13.15, 47.42),  # Salzburg
    "6": (990.0, 15.16, 47.25),  # Steiermark
    "7": (1760.0, 11.42, 47.22),  # Tirol
    "8": (1240.0, 9.88, 47.24),  # Vorarlberg
    "9": (195.0, 16.37, 48.21),  # Wien
}


@dataclass(frozen=True)
class IndexedMultiPolygon:
    iso: str
    name: str
    bbox: tuple[float, float, float, float]  # min_lon, min_lat, max_lon, max_lat
    # List of polygons; each polygon is (outer_ring, [hole_rings...])
    polygons: tuple[tuple[list[tuple[float, float]], tuple[list[tuple[float, float]], ...]], ...]


def _extract_polygons(
    geometry: dict[str, Any],
) -> tuple[
    tuple[float, float, float, float],
    tuple[tuple[list[tuple[float, float]], tuple[list[tuple[float, float]], ...]], ...],
]:
    gtype = geometry.get("type")
    raw_coords = geometry.get("coordinates") or []
    raw_polys = [raw_coords] if gtype == "Polygon" else raw_coords

    min_lon = 999.0
    min_lat = 999.0
    max_lon = -999.0
    max_lat = -999.0
    parsed_polys: list[
        tuple[list[tuple[float, float]], tuple[list[tuple[float, float]], ...]]
    ] = []

    for poly in raw_polys:
        if not poly:
            continue
        outer = [(float(pt[0]), float(pt[1])) for pt in poly[0]]
        for x, y in outer:
            if x < min_lon:
                min_lon = x
            if x > max_lon:
                max_lon = x
            if y < min_lat:
                min_lat = y
            if y > max_lat:
                max_lat = y
        holes = tuple([(float(pt[0]), float(pt[1])) for pt in ring] for ring in poly[1:])
        parsed_polys.append((outer, holes))

    return (min_lon, min_lat, max_lon, max_lat), tuple(parsed_polys)


def _point_in_indexed_multipolygon(lon: float, lat: float, mp: IndexedMultiPolygon) -> bool:
    min_lon, min_lat, max_lon, max_lat = mp.bbox
    if lon < min_lon or lon > max_lon or lat < min_lat or lat > max_lat:
        return False
    for outer, holes in mp.polygons:
        if point_in_ring(lon, lat, outer):
            if any(point_in_ring(lon, lat, hole) for hole in holes):
                continue
            return True
    return False


@lru_cache(maxsize=1)
def load_bundeslaender_geojson() -> dict[str, Any]:
    return json.loads(BUNDESLAENDER_GEOJSON_PATH.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def load_bezirke_geojson() -> dict[str, Any]:
    return json.loads(BEZIRKE_GEOJSON_PATH.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _indexed_bundeslaender() -> tuple[IndexedMultiPolygon, ...]:
    data = load_bundeslaender_geojson()
    items: list[IndexedMultiPolygon] = []
    for feat in data.get("features", []):
        props = feat.get("properties") or {}
        bbox, polys = _extract_polygons(feat.get("geometry") or {})
        items.append(
            IndexedMultiPolygon(
                iso=str(props.get("iso") or ""),
                name=str(props.get("name") or ""),
                bbox=bbox,
                polygons=polys,
            )
        )
    # Check Wien (iso "9") before Niederösterreich (iso "3") for enclave accuracy
    items.sort(key=lambda item: (0 if item.iso == "9" else 1, item.iso))
    return tuple(items)


@lru_cache(maxsize=1)
def _indexed_bezirke() -> tuple[IndexedMultiPolygon, ...]:
    data = load_bezirke_geojson()
    items: list[IndexedMultiPolygon] = []
    for feat in data.get("features", []):
        props = feat.get("properties") or {}
        bbox, polys = _extract_polygons(feat.get("geometry") or {})
        items.append(
            IndexedMultiPolygon(
                iso=str(props.get("iso") or ""),
                name=str(props.get("name") or ""),
                bbox=bbox,
                polygons=polys,
            )
        )
    return tuple(items)


def point_in_austria_official(lon: float, lat: float) -> bool:
    """Exact point-in-Austria test using official BEV / Statistik Austria Bundesländer polygons."""
    if lon < 9.50 or lon > 17.20 or lat < 46.35 or lat > 49.05:
        return False
    return any(
        _point_in_indexed_multipolygon(lon, lat, state) for state in _indexed_bundeslaender()
    )


def locate_admin_region(lon: float, lat: float) -> tuple[str | None, str | None, str | None]:
    """Return (bezirk_name, bundesland_name, bundesland_iso) for an Austrian WGS84 coordinate."""
    matched_state: IndexedMultiPolygon | None = None
    for state in _indexed_bundeslaender():
        if _point_in_indexed_multipolygon(lon, lat, state):
            matched_state = state
            break

    if matched_state is None:
        return None, None, None

    matched_bezirk: str | None = None
    for bezirk in _indexed_bezirke():
        if _point_in_indexed_multipolygon(lon, lat, bezirk):
            matched_bezirk = bezirk.name
            break

    return matched_bezirk, matched_state.name, matched_state.iso


def build_bundesland_climate_summary(
    repo: TelemetryRepository,
    *,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> dict[str, Any]:
    """Return official 9-Bundesländer GeoJSON enriched with regional climate & telemetry stats."""
    resolved_year, time_mode = resolve_time_mode(year)
    austria_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    season_offset = SEASON_BASE_TEMP_OFFSET_C[season]
    snowline_m = projected_snowline_m(
        base_snowline_m=1750, temp_delta_c=austria_delta, season=season
    )

    # Count live stations & river flood alerts per Bundesland
    station_counts: dict[str, int] = {}
    for station, _ in repo.list_stations(active_only=True):
        st_name = (station.bundesland or "").strip()
        if st_name:
            station_counts[st_name] = station_counts.get(st_name, 0) + 1

    river_alerts: dict[str, int] = {}
    if time_mode == TimeMode.LIVE:
        gauges = build_river_gauge_collection(repo=repo, year=resolved_year)
        for feat in gauges.features:
            if feat.properties.flood_tier in WARNING_TIERS:
                bl = feat.properties.bundesland
                river_alerts[bl] = river_alerts.get(bl, 0) + 1

    raw = load_bundeslaender_geojson()
    enriched_features: list[dict[str, Any]] = []

    for feat in raw.get("features", []):
        props = feat.get("properties") or {}
        iso = str(props.get("iso") or "")
        name = str(props.get("name") or "")
        mean_elev, s_lon, s_lat = _BUNDESLAND_STATS.get(iso, (650.0, 13.5, 47.6))

        edw_factor = 1.0 + 0.12 * max(0.0, (mean_elev - 1500.0) / 1800.0)
        local_delta = round(austria_delta * edw_factor, 2)
        east_bias = 0.28 * (s_lon - 13.0)
        mean_temp_c = round(
            11.4 + season_offset + east_bias + ALPINE_LAPSE_RATE * mean_elev + local_delta, 1
        )
        p_factor = local_seasonal_precip_factor(s_lon, s_lat, local_delta, season)
        precip_anom_pct = round((p_factor - 1.0) * 100.0, 1)

        spei_prior = 0.45 - 0.32 * max(0.0, s_lon - 12.5) + 0.00022 * (mean_elev - 500.0)
        summer_amp = 1.45 if season == SeasonId.SUMMER else 1.0
        raw_spei = spei_prior + (p_factor - 1.0) * 1.8 - local_delta * 0.24 * summer_amp
        mean_spei = round(max(-2.6, min(2.2, raw_spei)), 2)

        # Composite regional climate stress classification
        if local_delta >= 3.5 or mean_spei <= -1.6:
            risk_level = "severe"
        elif local_delta >= 2.2 or mean_spei <= -1.0:
            risk_level = "elevated"
        elif local_delta >= 1.0 or mean_spei <= -0.5:
            risk_level = "moderate"
        else:
            risk_level = "low"

        enriched_features.append(
            {
                "type": "Feature",
                "id": f"bundesland_{iso}",
                "geometry": feat["geometry"],
                "properties": {
                    "iso": iso,
                    "name": name,
                    "mean_elevation_m": int(mean_elev),
                    "mean_temp_c": mean_temp_c,
                    "temp_anomaly_c": local_delta,
                    "precip_anomaly_pct": precip_anom_pct,
                    "mean_spei_3m": mean_spei,
                    "snowline_0c_elevation_m": snowline_m,
                    "live_station_count": station_counts.get(name, 0),
                    "live_river_alerts": river_alerts.get(name, 0),
                    "risk_level": risk_level,
                    "provenance_tier": (
                        "modeled_impact"
                        if time_mode == TimeMode.PROJECTION
                        else "reanalysis"
                    ),
                },
            }
        )

    return {
        "type": "FeatureCollection",
        "attribution": "Verwaltungsgrenzen: Statistik Austria / BEV (CC BY 4.0)",
        "year": resolved_year,
        "time_mode": time_mode.value,
        "scenario": scenario.value,
        "season": season.value,
        "quantile": quantile.value,
        "total": len(enriched_features),
        "features": enriched_features,
    }
