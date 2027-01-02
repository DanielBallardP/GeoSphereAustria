"""Gridded ÖKS15 / ÖKS26 (CMIP6 / EURO-CORDEX) climate scenario cube reader.

Supports two zero-downtime backends configured via `SCENARIO_CUBE_PATH`:
1. Compact JSON gridded cube (`*.json`, schema_version `2.0-oeks26`) — zero heavy runtime
   dependencies, instant in-memory bilinear spatial + linear temporal interpolation.
2. Full `xarray` + Zarr 1 km scenario store (`*.zarr`) — automatically loaded when
   `backend[geo]` (`xarray`, `zarr`) is installed.

When no external gridded cube is configured, returns `None` cleanly so callers fall back
to the APCC AAR2 / ÖKS15 calibrated parametric engine and transparently report
`provenance_honesty_tier = "simplified_model"`.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import BaseModel

from app.config import get_settings
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId
from app.services.dem import is_real_dem_loaded

logger = logging.getLogger(__name__)

SUPPORTED_CUBE_SCHEMA_VERSION = "2.0-oeks26"


@dataclass(frozen=True, slots=True)
class GriddedClimateSample:
    temp_anomaly_c: float
    precip_factor: float
    spei_delta: float
    ensemble_generation: str
    source_label: str


class ClimateCubeStatusResponse(BaseModel):
    schema_version: str = SUPPORTED_CUBE_SCHEMA_VERSION
    cube_active: bool
    engine: str  # "zarr_xarray" | "compact_grid" | "parametric_fallback"
    ensemble_generation: str  # "oeks26_cmip6" | "oeks15_cmip5" | "calibrated_parametric"
    source_label: str
    resolution_km: float | None = None
    model_count: int | None = None
    real_dem_active: bool
    cog_streaming_active: bool
    gridded_rasters_official: bool
    oeks26_schema_ready: bool = True


class _CompactCubeStore:
    """In-memory bilinear spatial + linear temporal interpolator for compact gridded cubes."""

    def __init__(self, payload: dict[str, Any]) -> None:
        meta = payload.get("metadata", {})
        self.ensemble_generation = str(meta.get("ensemble_generation", "oeks26_cmip6"))
        self.source_label = str(
            meta.get("source_label", "CCCA / GeoSphere Austria Gridded Ensemble (CC BY 4.0)")
        )
        self.resolution_km = float(meta.get("resolution_km", 1.0))
        self.model_count = int(meta.get("model_count", 13))

        grid = payload["grid"]
        self.lons: list[float] = [float(x) for x in grid["lons"]]
        self.lats: list[float] = [float(y) for y in grid["lats"]]
        self.years: list[int] = sorted(int(y) for y in grid["years"])
        self.slices: dict[str, dict[str, list[list[float]]]] = payload.get("slices", {})

    def _bilinear(self, matrix: list[list[float]], lon: float, lat: float) -> float:
        nx, ny = len(self.lons), len(self.lats)
        if nx == 0 or ny == 0:
            return 0.0
        # Locate enclosing indices (lons ascending, lats ascending)
        lon_min, lon_max = self.lons[0], self.lons[-1]
        lat_min, lat_max = self.lats[0], self.lats[-1]
        lon_span = lon_max - lon_min
        lat_span = lat_max - lat_min
        fx = 0.0 if nx == 1 or lon_span == 0 else (lon - lon_min) / lon_span * (nx - 1)
        fy = 0.0 if ny == 1 or lat_span == 0 else (lat - lat_min) / lat_span * (ny - 1)
        fx = max(0.0, min(float(nx - 1), fx))
        fy = max(0.0, min(float(ny - 1), fy))

        x0 = int(fx)
        y0 = int(fy)
        x1 = min(nx - 1, x0 + 1)
        y1 = min(ny - 1, y0 + 1)
        dx = fx - x0
        dy = fy - y0

        v00 = float(matrix[y0][x0])
        v10 = float(matrix[y0][x1])
        v01 = float(matrix[y1][x0])
        v11 = float(matrix[y1][x1])
        top = v00 + (v10 - v00) * dx
        bot = v01 + (v11 - v01) * dx
        return top + (bot - top) * dy

    def _slice_key(
        self,
        year: int,
        scenario: ClimateScenarioId,
        season: SeasonId,
        quantile: EnsembleQuantile,
    ) -> str:
        return f"{year}|{scenario.value}|{season.value}|{quantile.value}"

    def sample(
        self,
        lon: float,
        lat: float,
        year: int,
        scenario: ClimateScenarioId,
        season: SeasonId,
        quantile: EnsembleQuantile,
    ) -> GriddedClimateSample | None:
        if not self.years:
            return None

        # Bracket target year for clean temporal linear interpolation
        if year <= self.years[0]:
            y_lo = y_hi = self.years[0]
            w = 0.0
        elif year >= self.years[-1]:
            y_lo = y_hi = self.years[-1]
            w = 0.0
        else:
            y_lo = self.years[0]
            y_hi = self.years[-1]
            for i in range(len(self.years) - 1):
                if self.years[i] <= year <= self.years[i + 1]:
                    y_lo, y_hi = self.years[i], self.years[i + 1]
                    break
            w = 0.0 if y_hi == y_lo else (year - y_lo) / float(y_hi - y_lo)

        s_lo = self.slices.get(self._slice_key(y_lo, scenario, season, quantile))
        s_hi = self.slices.get(self._slice_key(y_hi, scenario, season, quantile))
        if s_lo is None or s_hi is None:
            return None

        def _interp(var_name: str, default: float) -> float:
            m_lo = s_lo.get(var_name)
            m_hi = s_hi.get(var_name)
            if m_lo is None or m_hi is None:
                return default
            v_lo = self._bilinear(m_lo, lon, lat)
            v_hi = self._bilinear(m_hi, lon, lat)
            return v_lo + (v_hi - v_lo) * w

        return GriddedClimateSample(
            temp_anomaly_c=round(_interp("temp_anomaly_c", 0.0), 2),
            precip_factor=round(max(0.45, min(1.50, _interp("precip_factor", 1.0))), 3),
            spei_delta=round(_interp("spei_delta", 0.0), 2),
            ensemble_generation=self.ensemble_generation,
            source_label=self.source_label,
        )


class _ZarrCubeStore:
    """Optional xarray+zarr adapter for full 1 km ÖKS15 / ÖKS26 Zarr scenario archives."""

    def __init__(self, path: Path) -> None:
        import xarray as xr

        self._ds = xr.open_zarr(path, consolidated=True)
        attrs = self._ds.attrs or {}
        self.ensemble_generation = str(attrs.get("ensemble_generation", "oeks26_cmip6"))
        self.source_label = str(
            attrs.get("source_provider", "CCCA / GeoSphere Austria Zarr Ensemble (CC BY 4.0)")
        )
        self.resolution_km = float(attrs.get("resolution_km", 1.0))
        self.model_count = int(attrs.get("model_count", 13))

    def sample(
        self,
        lon: float,
        lat: float,
        year: int,
        scenario: ClimateScenarioId,
        season: SeasonId,
        quantile: EnsembleQuantile,
    ) -> GriddedClimateSample | None:
        q_float = {"p10": 0.1, "p50": 0.5, "p90": 0.9}[quantile.value]
        try:
            sel = self._ds.sel(
                scenario=scenario.value,
                season=season.value,
                quantile=q_float,
                method="nearest",
            ).interp(lon=lon, lat=lat, year=year)
            t_anom = float(sel["temp_anomaly_c"].values)
            p_fac = float(sel["precip_factor"].values) if "precip_factor" in sel else 1.0
            spei_d = float(sel["spei_delta"].values) if "spei_delta" in sel else 0.0
            return GriddedClimateSample(
                temp_anomaly_c=round(t_anom, 2),
                precip_factor=round(max(0.45, min(1.50, p_fac)), 3),
                spei_delta=round(spei_d, 2),
                ensemble_generation=self.ensemble_generation,
                source_label=self.source_label,
            )
        except Exception:
            logger.debug(
                "Zarr cube lookup fallback for (%s, %s, %s)", lon, lat, year, exc_info=True
            )
            return None


@lru_cache(maxsize=4)
def _load_cube_from_path(raw_path: str) -> tuple[str, _CompactCubeStore | _ZarrCubeStore] | None:
    path = Path(raw_path)
    if not path.exists():
        logger.warning("Configured SCENARIO_CUBE_PATH does not exist: %s", path)
        return None
    if path.is_dir() or path.suffix.lower() == ".zarr":
        try:
            return "zarr_xarray", _ZarrCubeStore(path)
        except ImportError:
            logger.warning("xarray/zarr not installed; falling back to parametric climate model")
            return None
        except Exception:
            logger.exception("Failed to open Zarr climate cube at %s", path)
            return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        return "compact_grid", _CompactCubeStore(payload)
    except Exception:
        logger.exception("Failed to load compact JSON climate cube at %s", path)
        return None


def sample_gridded_climate_deltas(
    *,
    lon: float,
    lat: float,
    year: int,
    scenario: ClimateScenarioId,
    season: SeasonId,
    quantile: EnsembleQuantile,
) -> GriddedClimateSample | None:
    """Sample gridded ÖKS15/ÖKS26 scenario deltas if SCENARIO_CUBE_PATH is configured."""
    cube_path = get_settings().scenario_cube_path
    if not cube_path:
        return None
    loaded = _load_cube_from_path(cube_path)
    if loaded is None:
        return None
    _, store = loaded
    return store.sample(
        lon=lon,
        lat=lat,
        year=year,
        scenario=scenario,
        season=season,
        quantile=quantile,
    )


def get_climate_cube_status() -> ClimateCubeStatusResponse:
    settings = get_settings()
    cog_active = bool(settings.geosphere_cog_base_url)
    dem_active = is_real_dem_loaded()

    if settings.scenario_cube_path:
        loaded = _load_cube_from_path(settings.scenario_cube_path)
        if loaded is not None:
            engine, store = loaded
            return ClimateCubeStatusResponse(
                cube_active=True,
                engine=engine,
                ensemble_generation=store.ensemble_generation,
                source_label=store.source_label,
                resolution_km=store.resolution_km,
                model_count=store.model_count,
                real_dem_active=dem_active,
                cog_streaming_active=cog_active,
                gridded_rasters_official=True,
            )

    return ClimateCubeStatusResponse(
        cube_active=False,
        engine="parametric_fallback",
        ensemble_generation="calibrated_parametric",
        source_label=(
            "GeoSphere Austria 1 km COGs via TiTiler (CC BY 4.0)"
            if cog_active
            else "APCC AAR2 / ÖKS15 Calibrated Parametric Model + Real 1 km DEM"
        ),
        resolution_km=1.0 if (cog_active or dem_active) else None,
        model_count=None,
        real_dem_active=dem_active,
        cog_streaming_active=cog_active,
        gridded_rasters_official=cog_active,
    )
