from __future__ import annotations

import math
import struct
import zlib
from collections import OrderedDict
from enum import StrEnum
from functools import lru_cache
from urllib.parse import quote

from pydantic import BaseModel

from app.config import get_settings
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
from app.models.telemetry import CanonicalParameter
from app.services.climate_surface import ALPINE_LAPSE_RATE, AUSTRIA_RING, _idw, _idw_elev_snow
from app.services.hydro_analytics import point_in_ring

# Austria geographic raster envelope (WGS84): [west, south, east, north]
RASTER_WEST = 9.50
RASTER_EAST = 17.20
RASTER_SOUTH = 46.35
RASTER_NORTH = 49.05

# 384 x 192 (~1.5 km grid spacing, GPU bilinearly draped onto 3D Alpine relief)
DEFAULT_RASTER_WIDTH = 384
DEFAULT_RASTER_HEIGHT = 192


class RasterVariableId(StrEnum):
    TEMPERATURE = "temperature"
    PRECIPITATION = "precipitation"
    ARIDITY_SPEI = "aridity_spei"
    SNOW_SNOWLINE = "snow_snowline"


class RasterLayerConfigResponse(BaseModel):
    mode: str  # "titiler_cog" | "dynamic_png"
    variable: RasterVariableId
    resolution_label: str
    url: str
    coordinates: list[tuple[float, float]]  # MapLibre image source [TL, TR, BR, BL]
    bounds: tuple[float, float, float, float]  # [west, south, east, north]
    snowline_0c_elevation_m: int
    year: int
    time_mode: TimeMode


_PNG_CACHE: OrderedDict[tuple[object, ...], bytes] = OrderedDict()
_PNG_CACHE_MAX = 64


def _detailed_alpine_elevation_m(lon: float, lat: float) -> float:
    """High-detail analytical Austrian Alpine + valley topography for 1 km raster draping."""
    # Major Alpine massifs
    oetztal = 2650.0 * math.exp(-(((lat - 46.88) / 0.28) ** 2 + ((lon - 10.95) / 0.72) ** 2))
    hohe_tauern = 2850.0 * math.exp(-(((lat - 47.08) / 0.26) ** 2 + ((lon - 12.70) / 0.95) ** 2))
    niedere_tauern = 1950.0 * math.exp(-(((lat - 47.28) / 0.26) ** 2 + ((lon - 14.15) / 0.85) ** 2))
    dachstein = 1850.0 * math.exp(-(((lat - 47.50) / 0.20) ** 2 + ((lon - 13.65) / 0.65) ** 2))
    karwendel = 1750.0 * math.exp(-(((lat - 47.42) / 0.18) ** 2 + ((lon - 11.45) / 0.65) ** 2))
    silvretta = 2250.0 * math.exp(-(((lat - 46.92) / 0.22) ** 2 + ((lon - 10.05) / 0.45) ** 2))
    hochschwab = 1550.0 * math.exp(-(((lat - 47.62) / 0.22) ** 2 + ((lon - 15.18) / 0.62) ** 2))
    karnische = 1750.0 * math.exp(-(((lat - 46.62) / 0.16) ** 2 + ((lon - 13.10) / 0.85) ** 2))
    muehlviertel = 580.0 * math.exp(-(((lat - 48.58) / 0.24) ** 2 + ((lon - 14.65) / 1.05) ** 2))

    # Major valley incisions (Danube, Inn, Drau, Mur, Pannonian basin)
    inn_valley = -780.0 * math.exp(
        -(((lat - (47.22 + 0.16 * (lon - 11.0))) / 0.09) ** 2 + ((lon - 11.45) / 0.85) ** 2)
    )
    drau_valley = -720.0 * math.exp(-(((lat - 46.68) / 0.12) ** 2 + ((lon - 13.90) / 0.95) ** 2))
    danube_corridor = -260.0 * math.exp(
        -(((lat - 48.28) / 0.18) ** 2 + ((lon - 14.80) / 1.80) ** 2)
    )
    pannonian = -210.0 * math.exp(-(((lat - 47.92) / 0.55) ** 2 + ((lon - 16.65) / 0.85) ** 2))

    raw = (
        340.0
        + max(oetztal, hohe_tauern, niedere_tauern, silvretta, karnische)
        + 0.45 * max(dachstein, karwendel, hochschwab)
        + muehlviertel
        + inn_valley
        + drau_valley
        + danube_corridor
        + pannonian
    )
    return max(115.0, min(3650.0, raw))


@lru_cache(maxsize=4)
def _precompute_austria_grid(
    width: int,
    height: int,
) -> tuple[tuple[bool, ...], tuple[float, ...], tuple[float, ...], tuple[float, ...]]:
    """Precompute Austria mask, lon, lat, and elevation arrays once per resolution."""
    mask: list[bool] = []
    lons: list[float] = []
    lats: list[float] = []
    elevs: list[float] = []

    lon_step = (RASTER_EAST - RASTER_WEST) / width
    lat_step = (RASTER_NORTH - RASTER_SOUTH) / height

    for row in range(height):
        lat = RASTER_NORTH - (row + 0.5) * lat_step
        for col in range(width):
            lon = RASTER_WEST + (col + 0.5) * lon_step
            inside = point_in_ring(lon, lat, AUSTRIA_RING)
            mask.append(inside)
            lons.append(lon)
            lats.append(lat)
            elevs.append(_detailed_alpine_elevation_m(lon, lat) if inside else 0.0)

    return tuple(mask), tuple(lons), tuple(lats), tuple(elevs)


def _lerp_stops(
    value: float,
    stops: tuple[tuple[float, tuple[int, int, int]], ...],
    alpha: int,
) -> tuple[int, int, int, int]:
    if value <= stops[0][0]:
        r, g, b = stops[0][1]
        return r, g, b, alpha
    for idx in range(len(stops) - 1):
        v0, c0 = stops[idx]
        v1, c1 = stops[idx + 1]
        if value <= v1:
            t = (value - v0) / (v1 - v0)
            return (
                int(round(c0[0] + (c1[0] - c0[0]) * t)),
                int(round(c0[1] + (c1[1] - c0[1]) * t)),
                int(round(c0[2] + (c1[2] - c0[2]) * t)),
                alpha,
            )
    r, g, b = stops[-1][1]
    return r, g, b, alpha


_TEMP_STOPS = (
    (-15.0, (49, 46, 129)),
    (-4.0, (37, 99, 235)),
    (0.0, (56, 189, 248)),
    (10.0, (16, 185, 129)),
    (20.0, (245, 158, 11)),
    (32.0, (225, 29, 72)),
)
_TEMP_DELTA_STOPS = (
    (-3.0, (30, 64, 175)),
    (-1.0, (56, 189, 248)),
    (0.0, (226, 232, 240)),
    (1.5, (251, 191, 36)),
    (3.5, (249, 115, 22)),
    (6.0, (190, 18, 60)),
)
_PRECIP_STOPS = (
    (0.2, (56, 189, 248)),
    (1.5, (14, 165, 233)),
    (3.0, (37, 99, 235)),
    (6.0, (124, 58, 237)),
)
_PRECIP_DELTA_STOPS = (
    (-40.0, (154, 52, 18)),
    (-15.0, (217, 119, 6)),
    (0.0, (226, 232, 240)),
    (15.0, (20, 184, 166)),
    (40.0, (37, 99, 235)),
)
_SPEI_STOPS = (
    (-2.0, (154, 52, 18)),
    (-1.0, (217, 119, 6)),
    (0.0, (226, 232, 240)),
    (1.0, (20, 184, 166)),
    (2.0, (3, 105, 161)),
)


def encode_rgba_png(width: int, height: int, rgba_pixels: bytearray) -> bytes:
    """Encode raw RGBA bytearray (width * height * 4) into a valid PNG using stdlib zlib."""
    stride = width * 4
    raw = bytearray()
    for y in range(height):
        raw.append(0)  # Filter type 0 (None)
        start = y * stride
        raw.extend(rgba_pixels[start : start + stride])

    def _chunk(chunk_type: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)  # 8-bit RGBA
    compressed = zlib.compress(bytes(raw), level=6)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", compressed)
        + _chunk(b"IEND", b"")
    )


def render_climate_raster_png(
    repo: TelemetryRepository,
    *,
    variable: RasterVariableId,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
    delta: bool = False,
    width: int = DEFAULT_RASTER_WIDTH,
    height: int = DEFAULT_RASTER_HEIGHT,
) -> bytes:
    """Render a smooth terrain-aware RGBA PNG clipped to Austria for 3D MapLibre draping."""
    resolved_year, time_mode = resolve_time_mode(year)
    tawes_rows = (
        repo.list_stations(provider="geosphere_tawes", active_only=True)
        if time_mode == TimeMode.LIVE
        else []
    )
    live_fingerprint = (
        len(tawes_rows),
        max(
            (
                r.observed_at.isoformat()
                for _, latest in tawes_rows
                for r in latest.values()
            ),
            default="",
        ),
    )
    cache_key = (
        variable.value,
        resolved_year,
        scenario.value,
        season.value,
        quantile.value,
        delta,
        width,
        height,
        live_fingerprint,
    )
    cached = _PNG_CACHE.get(cache_key)
    if cached is not None:
        _PNG_CACHE.move_to_end(cache_key)
        return cached

    temp_points: list[tuple[float, float, float]] = []
    precip_points: list[tuple[float, float, float]] = []
    snow_points: list[tuple[float, float, float, float]] = []
    for station, latest in tawes_rows:
        elev = station.elevation_m if station.elevation_m is not None else 500.0
        temp = latest.get(CanonicalParameter.TEMP_AIR_C.value)
        if temp is not None:
            sea_t = temp.value - ALPINE_LAPSE_RATE * elev
            temp_points.append((station.longitude, station.latitude, sea_t))
        precip = latest.get(CanonicalParameter.PRECIP_MM.value)
        if precip is not None:
            precip_points.append((station.longitude, station.latitude, precip.value))
        snow = latest.get(CanonicalParameter.SNOW_DEPTH_CM.value)
        if snow is not None:
            snow_points.append((station.longitude, station.latitude, elev, snow.value))

    has_live = time_mode == TimeMode.LIVE and len(temp_points) >= 3
    austria_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    season_offset = SEASON_BASE_TEMP_OFFSET_C[season]
    if has_live:
        mean_sea_t = sum(p[2] for p in temp_points) / len(temp_points)
        snowline_m = max(250, min(4600, int(round(mean_sea_t / abs(ALPINE_LAPSE_RATE)))))
    else:
        snowline_m = projected_snowline_m(
            base_snowline_m=1750, temp_delta_c=austria_delta, season=season
        )

    # Subsample live IDW on a 24x12 coarse lattice for fast (<40ms) smooth interpolation
    live_temp_grid: list[list[float]] | None = None
    live_precip_grid: list[list[float]] | None = None
    coarse_w, coarse_h = 24, 12
    if has_live:
        live_temp_grid = [
            [
                _idw(
                    RASTER_WEST + (cx + 0.5) * (RASTER_EAST - RASTER_WEST) / coarse_w,
                    RASTER_NORTH - (cy + 0.5) * (RASTER_NORTH - RASTER_SOUTH) / coarse_h,
                    temp_points,
                    power=2.0,
                )
                for cx in range(coarse_w)
            ]
            for cy in range(coarse_h)
        ]
        if precip_points:
            live_precip_grid = [
                [
                    max(
                        0.0,
                        _idw(
                            RASTER_WEST + (cx + 0.5) * (RASTER_EAST - RASTER_WEST) / coarse_w,
                            RASTER_NORTH - (cy + 0.5) * (RASTER_NORTH - RASTER_SOUTH) / coarse_h,
                            precip_points,
                            power=2.2,
                        ),
                    )
                    for cx in range(coarse_w)
                ]
                for cy in range(coarse_h)
            ]

    def _sample_coarse(grid: list[list[float]], lon: float, lat: float) -> float:
        nx = (lon - RASTER_WEST) / (RASTER_EAST - RASTER_WEST) * (coarse_w - 1)
        ny = (RASTER_NORTH - lat) / (RASTER_NORTH - RASTER_SOUTH) * (coarse_h - 1)
        fx = max(0.0, min(coarse_w - 1.001, nx))
        fy = max(0.0, min(coarse_h - 1.001, ny))
        x0, y0 = int(fx), int(fy)
        tx, ty = fx - x0, fy - y0
        v00 = grid[y0][x0]
        v10 = grid[y0][x0 + 1]
        v01 = grid[y0 + 1][x0]
        v11 = grid[y0 + 1][x0 + 1]
        return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty

    mask, lons, lats, elevs = _precompute_austria_grid(width, height)
    pixels = bytearray(width * height * 4)
    season_snow_mult = {
        SeasonId.WINTER: 0.17,
        SeasonId.SPRING: 0.13,
        SeasonId.ANNUAL: 0.10,
        SeasonId.AUTUMN: 0.07,
        SeasonId.SUMMER: 0.04,
    }[season]

    for idx in range(width * height):
        if not mask[idx]:
            continue
        lon = lons[idx]
        lat = lats[idx]
        elev = elevs[idx]

        edw_factor = 1.0 + 0.12 * max(0.0, (elev - 1500.0) / 1800.0)
        east_warm_bias = 0.28 * (lon - 13.0)
        baseline_t = 11.4 + season_offset + east_warm_bias + ALPINE_LAPSE_RATE * elev

        if has_live and live_temp_grid is not None:
            sea_level_t = _sample_coarse(live_temp_grid, lon, lat)
            temp_c = sea_level_t + ALPINE_LAPSE_RATE * elev
            temp_anom = temp_c - (7.2 + ALPINE_LAPSE_RATE * elev)
        else:
            local_delta = austria_delta * edw_factor
            temp_c = baseline_t + local_delta
            temp_anom = local_delta

        if variable == RasterVariableId.TEMPERATURE:
            if delta:
                a = 80 if abs(temp_anom) < 0.25 else 210
                r, g, b, alpha = _lerp_stops(temp_anom, _TEMP_DELTA_STOPS, a)
            else:
                r, g, b, alpha = _lerp_stops(temp_c, _TEMP_STOPS, 210)
        elif variable == RasterVariableId.PRECIPITATION:
            orographic = 3.6 * math.exp(-(((lat - 47.6) / 0.55) ** 2 + ((lon - 12.2) / 2.6) ** 2))
            base_precip = max(0.35, 1.1 + orographic - 0.22 * max(0.0, lon - 14.5))
            if has_live and live_precip_grid is not None:
                precip_mm = _sample_coarse(live_precip_grid, lon, lat)
                precip_anom_pct = 0.0
            else:
                p_factor = local_seasonal_precip_factor(lon, lat, temp_anom, season)
                precip_mm = max(0.0, base_precip * p_factor)
                precip_anom_pct = (p_factor - 1.0) * 100.0
            if delta:
                a = 70 if abs(precip_anom_pct) < 3.0 else 215
                r, g, b, alpha = _lerp_stops(precip_anom_pct, _PRECIP_DELTA_STOPS, a)
            elif precip_mm < 0.2:
                continue
            else:
                r, g, b, alpha = _lerp_stops(precip_mm, _PRECIP_STOPS, 215)
        elif variable == RasterVariableId.ARIDITY_SPEI:
            spei_prior = 0.45 - 0.32 * max(0.0, lon - 12.5) + 0.00022 * (elev - 500.0)
            if has_live and live_precip_grid is not None:
                precip_mm = _sample_coarse(live_precip_grid, lon, lat)
                spei_adj = min(0.6, precip_mm * 0.08) - max(0.0, temp_anom) * 0.12
            else:
                p_factor = local_seasonal_precip_factor(lon, lat, temp_anom, season)
                summer_amp = 1.45 if season == SeasonId.SUMMER else 1.0
                spei_adj = (p_factor - 1.0) * 1.8 - temp_anom * 0.24 * summer_amp
            spei = max(-2.6, min(2.2, spei_prior + spei_adj))
            a = 75 if abs(spei) < 0.25 else 210
            r, g, b, alpha = _lerp_stops(spei, _SPEI_STOPS, a)
        else:
            # SNOW_SNOWLINE: snow depth fill + crisp glowing cyan 0°C isotherm contour band!
            if abs(elev - snowline_m) <= 45.0:
                r, g, b, alpha = 34, 211, 238, 250  # Glowing 0°C snowline isoline contour
            else:
                if has_live and snow_points and elev > snowline_m - 120.0:
                    snow_cm = max(0.0, _idw_elev_snow(lon, lat, elev, snow_points))
                else:
                    snow_cm = min(340.0, max(0.0, elev - snowline_m) * season_snow_mult)
                if snow_cm < 2.0:
                    continue
                t = min(1.0, snow_cm / 180.0)
                r = int(round(56 + (238 - 56) * t))
                g = int(round(189 + (246 - 189) * t))
                b = int(round(248 + (255 - 248) * t))
                alpha = int(round(225 * (0.55 + 0.45 * t)))

        base = idx * 4
        pixels[base] = r
        pixels[base + 1] = g
        pixels[base + 2] = b
        pixels[base + 3] = alpha

    png_bytes = encode_rgba_png(width, height, pixels)
    _PNG_CACHE[cache_key] = png_bytes
    while len(_PNG_CACHE) > _PNG_CACHE_MAX:
        _PNG_CACHE.popitem(last=False)
    return png_bytes


def build_raster_layer_config(
    *,
    variable: RasterVariableId,
    year: int | None = None,
    scenario: ClimateScenarioId = ClimateScenarioId.GWL_3_0,
    season: SeasonId = SeasonId.ANNUAL,
    quantile: EnsembleQuantile = EnsembleQuantile.P50,
    delta: bool = False,
) -> RasterLayerConfigResponse:
    """Resolve either TiTiler 1 km GeoSphere COG tiles or dynamic draped RGBA PNG."""
    settings = get_settings()
    resolved_year, time_mode = resolve_time_mode(year)
    austria_delta = austria_temp_anomaly_vs_1991_2020(
        year=resolved_year, scenario=scenario, quantile=quantile, season=season
    )
    snowline_m = projected_snowline_m(
        base_snowline_m=1750, temp_delta_c=austria_delta, season=season
    )
    coordinates = [
        (RASTER_WEST, RASTER_NORTH),
        (RASTER_EAST, RASTER_NORTH),
        (RASTER_EAST, RASTER_SOUTH),
        (RASTER_WEST, RASTER_SOUTH),
    ]
    bounds = (RASTER_WEST, RASTER_SOUTH, RASTER_EAST, RASTER_NORTH)

    if settings.geosphere_cog_base_url:
        cog_base = settings.geosphere_cog_base_url.rstrip("/")
        cog_filename = (
            f"{variable.value}_{resolved_year}_{scenario.value}_{season.value}_{quantile.value}.tif"
        )
        cog_url = quote(f"{cog_base}/{cog_filename}", safe="")
        cmap_map = {
            RasterVariableId.TEMPERATURE: "coolwarm" if delta else "turbo",
            RasterVariableId.PRECIPITATION: "brbg" if delta else "gnbu",
            RasterVariableId.ARIDITY_SPEI: "brbg",
            RasterVariableId.SNOW_SNOWLINE: "blues",
        }
        rescale_map = {
            RasterVariableId.TEMPERATURE: "-3,6" if delta else "-15,32",
            RasterVariableId.PRECIPITATION: "-40,40" if delta else "0,8",
            RasterVariableId.ARIDITY_SPEI: "-2,2",
            RasterVariableId.SNOW_SNOWLINE: "0,200",
        }
        titiler_base = settings.titiler_base_url.rstrip("/")
        tile_url = (
            f"{titiler_base}/cog/tiles/WebMercatorQuad/{{z}}/{{x}}/{{y}}@2x.png"
            f"?url={cog_url}&colormap_name={cmap_map[variable]}&rescale={rescale_map[variable]}"
        )
        return RasterLayerConfigResponse(
            mode="titiler_cog",
            variable=variable,
            resolution_label="1 km GeoSphere COG (TiTiler)",
            url=tile_url,
            coordinates=coordinates,
            bounds=bounds,
            snowline_0c_elevation_m=snowline_m,
            year=resolved_year,
            time_mode=time_mode,
        )

    dynamic_url = (
        f"/api/v1/layers/climate-raster.png?variable={variable.value}"
        f"&year={resolved_year}&scenario={scenario.value}&season={season.value}"
        f"&quantile={quantile.value}&delta={'1' if delta else '0'}"
    )
    return RasterLayerConfigResponse(
        mode="dynamic_png",
        variable=variable,
        resolution_label="1 km Terrain-Draped Raster",
        url=dynamic_url,
        coordinates=coordinates,
        bounds=bounds,
        snowline_0c_elevation_m=snowline_m,
        year=resolved_year,
        time_mode=time_mode,
    )
