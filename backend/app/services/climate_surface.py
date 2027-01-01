from __future__ import annotations

import math
from datetime import UTC, datetime

from app.db.repository import TelemetryRepository
from app.models.layers import ClimateGridCell, ClimateSurfaceResponse
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter
from app.services.hydro_analytics import point_in_ring

# Simplified national polygon matching frontend/src/data/austriaData.ts for cell masking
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
    """Smooth parametric elevation proxy (m ü. A.) across the Austrian Alps & basins.

    Used for lightweight spatial grid synthesis prior to 1 km Zarr/TiTiler cubes (PR #6/#7).
    """
    # Western/Central Alpine ridge crest along ~47.05°N from 10.2°E to 13.8°E
    alpine_core = 2450.0 * math.exp(-(((lat - 47.05) / 0.42) ** 2 + ((lon - 12.1) / 2.2) ** 2))
    dachstein_ridge = 1150.0 * math.exp(-(((lat - 47.50) / 0.25) ** 2 + ((lon - 13.7) / 0.9) ** 2))
    northern_bohemian = 420.0 * math.exp(-(((lat - 48.62) / 0.28) ** 2 + ((lon - 14.8) / 1.1) ** 2))
    pannonian_lowland = -160.0 * math.exp(
        -(((lat - 47.95) / 0.55) ** 2 + ((lon - 16.6) / 0.9) ** 2)
    )
    elev = 320.0 + alpine_core + dachstein_ridge + northern_bohemian + pannonian_lowland
    return round(max(115.0, min(3350.0, elev)), 1)


def build_climate_surface(
    repo: TelemetryRepository,
    cell_size_deg: float = 0.14,
) -> ClimateSurfaceResponse:
    """Build an elevation-aware Austrian climate grid from live TAWES stations (or seasonal prior).

    Applies environmental lapse-rate reduction to sea-level temperature prior to IDW interpolation,
    then re-applies local grid elevation so Alpine valleys and peaks stay physically consistent.
    """
    tawes_rows = repo.list_stations(provider="geosphere_tawes", active_only=True)
    temp_points: list[tuple[float, float, float]] = []  # (lon, lat, sea_level_temp_c)
    precip_points: list[tuple[float, float, float]] = []  # (lon, lat, precip_mm)
    snow_points: list[tuple[float, float, float, float]] = []  # (lon, lat, elev, snow_cm)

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

    has_live = len(temp_points) >= 3
    provenance = ProvenanceTier.REANALYSIS if has_live else ProvenanceTier.MODELED_IMPACT

    # Compute Austria-wide mean 0 °C isotherm altitude (snowline)
    if has_live:
        mean_sea_level_t = sum(p[2] for p in temp_points) / len(temp_points)
    else:
        mean_sea_level_t = 9.2  # Winter-mild climatological fallback
    snowline_m = max(250, min(4200, int(round(mean_sea_level_t / abs(ALPINE_LAPSE_RATE)))))

    cells: list[ClimateGridCell] = []
    lat = 46.42
    while lat <= 48.98:
        lon = 9.58
        while lon <= 17.12:
            if point_in_ring(lon, lat, AUSTRIA_RING):
                elev = _estimate_austria_elevation_m(lon, lat)

                if has_live:
                    sea_level_t = _idw(lon, lat, temp_points, power=2.0)
                    temp_c = round(sea_level_t + ALPINE_LAPSE_RATE * elev, 2)
                else:
                    # Realistic West-East + elevation thermal prior
                    east_offset = 0.25 * (lon - 13.0)
                    temp_c = round(mean_sea_level_t + east_offset + ALPINE_LAPSE_RATE * elev, 2)

                # Reference 1991-2020 annual-seasonal baseline proxy (~2.1°C warming offset in Alps)
                baseline_t = 7.2 + ALPINE_LAPSE_RATE * elev
                temp_anom = round(temp_c - baseline_t, 2)

                if precip_points:
                    precip_mm = round(max(0.0, _idw(lon, lat, precip_points, power=2.2)), 2)
                else:
                    # Orographic northern Alpine stau precipitation gradient (mm/day equivalent)
                    orographic = 3.2 * math.exp(
                        -(((lat - 47.6) / 0.55) ** 2 + ((lon - 12.2) / 2.6) ** 2)
                    )
                    precip_mm = round(max(0.0, 0.4 + orographic - 0.15 * max(0.0, lon - 15.0)), 2)

                # Aridity / SPEI-3 gradient: drier Pannonian East (Marchfeld/Seewinkel) vs wet Alps
                spei_prior = 0.55 - 0.34 * max(0.0, lon - 12.5) + 0.00025 * (elev - 500.0)
                spei_live_adj = min(0.6, precip_mm * 0.08) - max(0.0, temp_anom) * 0.12
                spei_3m = round(max(-2.4, min(2.0, spei_prior + spei_live_adj)), 2)

                if snow_points:
                    snow_cm = round(max(0.0, _idw_elev_snow(lon, lat, elev, snow_points)), 1)
                else:
                    above_snowline = max(0.0, elev - snowline_m)
                    snow_cm = round(min(320.0, above_snowline * 0.14), 1)

                cells.append(
                    ClimateGridCell(
                        lon=round(lon, 4),
                        lat=round(lat, 4),
                        elevation_m=elev,
                        temp_air_c=temp_c,
                        temp_anomaly_c=temp_anom,
                        precip_mm=precip_mm,
                        spei_3m=spei_3m,
                        snow_depth_cm=snow_cm,
                    )
                )
            lon += cell_size_deg
        lat += cell_size_deg

    return ClimateSurfaceResponse(
        generated_at=datetime.now(UTC),
        provenance_tier=provenance,
        station_sample_count=len(temp_points),
        cell_size_deg=cell_size_deg,
        snowline_0c_elevation_m=snowline_m,
        cells=cells,
        metadata={
            "method": (
                "Lapse-Rate IDW from live TAWES" if has_live else "Climatological Alpine prior"
            ),
            "note": "Call POST /api/v1/ingestion/sync-all to refresh from live Austrian stations.",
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
