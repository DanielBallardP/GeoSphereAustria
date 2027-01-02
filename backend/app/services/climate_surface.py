from __future__ import annotations

import math
from datetime import UTC, datetime

from app.db.repository import TelemetryRepository
from app.modeling.cube_reader import get_climate_cube_status, sample_gridded_climate_deltas
from app.modeling.scenarios import (
    SEASON_BASE_TEMP_OFFSET_C,
    austria_temp_anomaly_vs_1991_2020,
    local_seasonal_precip_factor,
    projected_snowline_m,
    resolve_time_mode,
)
from app.models.layers import ClimateGridCell, ClimateSurfaceResponse
from app.models.scenarios import (
    ClimateScenarioId,
    EnsembleQuantile,
    SeasonId,
    TimeMode,
)
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter
from app.services.dem import sample_austria_elevation_m
from app.services.hydro_analytics import point_in_ring

AUSTRIA_RING: list[tuple[float, float]] = [
    (9.53, 47.27),
    (9.63, 47.54),
    (9.87, 47.55),
    (10.17, 47.37),
    (10.45, 47.56),
    (10.89, 47.42),
    (11.43, 47.48),
    (12.17, 47.66),
    (12.92, 47.74),
    (12.78, 48.02),
    (13.06, 48.29),
    (13.45, 48.57),
    (13.84, 48.77),
    (14.34, 48.61),
    (14.90, 48.99),
    (15.65, 48.87),
    (16.36, 48.76),
    (16.95, 48.61),
    (17.16, 48.01),
    (16.86, 47.69),
    (16.53, 47.50),
    (16.46, 47.06),
    (16.11, 46.87),
    (15.96, 46.67),
    (15.27, 46.64),
    (14.63, 46.44),
    (13.71, 46.52),
    (12.95, 46.62),
    (12.22, 46.72),
    (11.51, 47.01),
    (10.97, 46.77),
    (10.47, 46.86),
    (10.09, 46.86),
    (9.80, 47.05),
    (9.53, 47.27),
]

ALPINE_LAPSE_RATE = -0.0065  # °C per meter (-0.65°C / 100 m)


def _estimate_austria_elevation_m(lon: float, lat: float) -> float:
    """Sample real ~1 km Austria DEM elevation (with parametric fallback if DEM missing)."""
    return sample_austria_elevation_m(lon, lat)


def build_climate_surface(
    repo: TelemetryRepository,
    cell_size_deg: float = 0.14,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
) -> ClimateSurfaceResponse:
    """Build elevation-aware Austrian climate grid across Past (1961+), Live, or Future (2100)."""
    resolved_year, time_mode = resolve_time_mode(year)
    tawes_rows = (
        repo.list_stations(provider="geosphere_tawes", active_only=True)
        if time_mode == TimeMode.LIVE
        else []
    )

    temp_points: list[tuple[float, float, float]] = []
    precip_points: list[tuple[float, float, float]] = []
    snow_points: list[tuple[float, float, float, float]] = []

    for station, latest in tawes_rows:
        elev = station.elevation_m if station.elevation_m is not None else 500.0
        temp = latest.get(CanonicalParameter.TEMP_AIR_C.value)
        if temp is not None:
            sea_level_t = temp.value - (ALPINE_LAPSE_RATE * elev)
            temp_points.append((station.longitude, station.latitude, sea_level_t))
        precip = latest.get(CanonicalParameter.PRECIP_MM.value)
        if precip is not None:
            precip_points.append((station.longitude, station.latitude, precip.value))
        snow = latest.get(CanonicalParameter.SNOW_DEPTH_CM.value)
        if snow is not None:
            snow_points.append((station.longitude, station.latitude, elev, snow.value))

    has_live = time_mode == TimeMode.LIVE and len(temp_points) >= 3
    austria_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year,
        scenario=scenario,
        quantile=quantile,
        season=season,
    )

    if time_mode == TimeMode.PROJECTION:
        provenance = ProvenanceTier.PROJECTION_ENSEMBLE
    elif time_mode == TimeMode.HISTORICAL or has_live:
        provenance = ProvenanceTier.REANALYSIS
    else:
        provenance = ProvenanceTier.MODELED_IMPACT

    # 1991-2020 sea-level annual baseline across Austria (~11.4°C at 0m -> ~9.5°C in Vienna/Wels)
    season_offset = SEASON_BASE_TEMP_OFFSET_C[season]
    if has_live:
        mean_sea_level_t = sum(p[2] for p in temp_points) / len(temp_points)
        snowline_m = max(250, min(4600, int(round(mean_sea_level_t / abs(ALPINE_LAPSE_RATE)))))
    else:
        mean_sea_level_t = 11.4 + season_offset + austria_delta
        snowline_m = projected_snowline_m(
            base_snowline_m=1750, temp_delta_c=austria_delta, season=season
        )

    cube_status = get_climate_cube_status()
    use_gridded_cube = not has_live and cube_status.cube_active

    cells: list[ClimateGridCell] = []
    lat = 46.42
    while lat <= 48.98:
        lon = 9.58
        while lon <= 17.12:
            if point_in_ring(lon, lat, AUSTRIA_RING):
                elev = _estimate_austria_elevation_m(lon, lat)
                # Elevation-Dependent Warming (EDW): +12% amplification above 1,500 m
                edw_factor = 1.0 + 0.12 * max(0.0, (elev - 1500.0) / 1800.0)
                east_warm_bias = 0.28 * (lon - 13.0)
                baseline_t = 11.4 + season_offset + east_warm_bias + ALPINE_LAPSE_RATE * elev

                gridded = (
                    sample_gridded_climate_deltas(
                        lon=lon,
                        lat=lat,
                        year=resolved_year,
                        scenario=scenario,
                        season=season,
                        quantile=quantile,
                    )
                    if use_gridded_cube
                    else None
                )

                if has_live:
                    sea_level_t = _idw(lon, lat, temp_points, power=2.0)
                    temp_c = round(sea_level_t + ALPINE_LAPSE_RATE * elev, 2)
                    temp_anom = round(temp_c - (7.2 + ALPINE_LAPSE_RATE * elev), 2)
                elif gridded is not None:
                    temp_anom = round(gridded.temp_anomaly_c, 2)
                    temp_c = round(baseline_t + temp_anom, 2)
                else:
                    local_delta = austria_delta * edw_factor
                    temp_c = round(baseline_t + local_delta, 2)
                    temp_anom = round(local_delta, 2)

                # Base Austrian precipitation pattern (orographic northern Alps stau vs dry East)
                orographic = 3.6 * math.exp(
                    -(((lat - 47.6) / 0.55) ** 2 + ((lon - 12.2) / 2.6) ** 2)
                )
                base_precip = max(0.35, 1.1 + orographic - 0.22 * max(0.0, lon - 14.5))
                if has_live and precip_points:
                    precip_mm = round(max(0.0, _idw(lon, lat, precip_points, power=2.2)), 2)
                    precip_anom_pct = 0.0
                elif gridded is not None:
                    precip_mm = round(max(0.0, base_precip * gridded.precip_factor), 2)
                    precip_anom_pct = round((gridded.precip_factor - 1.0) * 100.0, 1)
                else:
                    p_factor = local_seasonal_precip_factor(lon, lat, temp_anom, season)
                    precip_mm = round(max(0.0, base_precip * p_factor), 2)
                    precip_anom_pct = round((p_factor - 1.0) * 100.0, 1)

                # Aridity / SPEI-3: East-West moisture gradient + warming ET0 drought stress
                spei_prior = 0.45 - 0.32 * max(0.0, lon - 12.5) + 0.00022 * (elev - 500.0)
                if has_live:
                    spei_adj = min(0.6, precip_mm * 0.08) - max(0.0, temp_anom) * 0.12
                elif gridded is not None:
                    spei_adj = gridded.spei_delta
                else:
                    summer_drought_amp = 1.45 if season == SeasonId.SUMMER else 1.0
                    et0_stress = temp_anom * 0.24 * summer_drought_amp
                    precip_relief = (precip_anom_pct / 100.0) * 1.8
                    spei_adj = precip_relief - et0_stress
                spei_3m = round(max(-2.6, min(2.2, spei_prior + spei_adj)), 2)

                if has_live and snow_points:
                    snow_cm = round(max(0.0, _idw_elev_snow(lon, lat, elev, snow_points)), 1)
                else:
                    above_snowline = max(0.0, elev - snowline_m)
                    season_snow_mult = {
                        SeasonId.WINTER: 0.17,
                        SeasonId.SPRING: 0.13,
                        SeasonId.ANNUAL: 0.10,
                        SeasonId.AUTUMN: 0.07,
                        SeasonId.SUMMER: 0.04,
                    }[season]
                    snow_cm = round(min(340.0, above_snowline * season_snow_mult), 1)

                cells.append(
                    ClimateGridCell(
                        lon=round(lon, 4),
                        lat=round(lat, 4),
                        elevation_m=elev,
                        temp_air_c=temp_c,
                        temp_anomaly_c=temp_anom,
                        precip_mm=precip_mm,
                        precip_anomaly_pct=precip_anom_pct,
                        spei_3m=spei_3m,
                        snow_depth_cm=snow_cm,
                    )
                )
            lon += cell_size_deg
        lat += cell_size_deg

    method_label = (
        "Live TAWES Lapse-Rate IDW"
        if has_live
        else (
            f"ÖKS15/AAR2 {scenario.value.upper()} ({quantile.value.upper()}, {season.value})"
            if time_mode == TimeMode.PROJECTION
            else f"SPARTACUS/WINFORE Historical Reanalysis ({resolved_year}, {season.value})"
        )
    )

    return ClimateSurfaceResponse(
        generated_at=datetime.now(UTC),
        year=resolved_year,
        time_mode=time_mode,
        scenario=scenario,
        season=season,
        quantile=quantile,
        austria_mean_anomaly_c=austria_delta,
        provenance_tier=provenance,
        station_sample_count=len(temp_points),
        cell_size_deg=cell_size_deg,
        snowline_0c_elevation_m=snowline_m,
        cells=cells,
        metadata={
            "method": method_label,
            "climate_cube_engine": cube_status.engine,
            "ensemble_generation": cube_status.ensemble_generation,
            "real_dem_active": cube_status.real_dem_active,
            "gridded_rasters_official": cube_status.gridded_rasters_official,
        },
    )


def _idw(
    lon: float, lat: float, pts: list[tuple[float, float, float]], power: float = 2.0
) -> float:
    w_sum = 0.0
    v_sum = 0.0
    for px, py, val in pts:
        dist = math.hypot((lon - px) * 0.68, lat - py)
        if dist < 1e-5:
            return val
        w = 1.0 / (dist**power)
        w_sum += w
        v_sum += w * val
    return v_sum / w_sum if w_sum > 0 else 0.0


def _idw_elev_snow(
    lon: float,
    lat: float,
    elev: float,
    pts: list[tuple[float, float, float, float]],
) -> float:
    w_sum = 0.0
    v_sum = 0.0
    for px, py, pelev, snow in pts:
        horiz = math.hypot((lon - px) * 0.68, lat - py)
        vert = abs(elev - pelev) / 1800.0
        dist = math.hypot(horiz, vert)
        if dist < 1e-5:
            return snow
        w = 1.0 / (dist**2.2)
        w_sum += w
        v_sum += w * snow
    return v_sum / w_sum if w_sum > 0 else 0.0
