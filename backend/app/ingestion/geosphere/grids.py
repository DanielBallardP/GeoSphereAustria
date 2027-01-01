from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.ingestion.geosphere.tawes import GEOSPHERE_API_BASE
from app.ingestion.http_client import ResilientHttpClient
from app.models.telemetry import CanonicalParameter, GridDatasetInfo

# Canonical Austrian bounding box (south, west, north, east) for GeoSphere Grid API bbox param
AUSTRIA_GRID_BBOX_SWNE = (46.35, 9.50, 49.05, 17.20)

GEOSPHERE_GRID_CATALOG: tuple[GridDatasetInfo, ...] = (
    GridDatasetInfo(
        id="inca_hourly",
        resource_id="inca-v2-1h-1km",
        title="INCA v2 Hourly Meteorological Analysis (1 km)",
        provider="geosphere_inca",
        api_path="/grid/historical/inca-v2-1h-1km",
        zarr_key="zarr/inca_hourly.zarr",
        spatial_resolution="1 km x 1 km",
        temporal_resolution="1 hour",
        parameter_map={
            "2t": CanonicalParameter.TEMP_AIR_C.value,
            "tp": CanonicalParameter.PRECIP_MM.value,
            "10u": "wind_u_ms",
            "10v": "wind_v_ms",
            "2r": CanonicalParameter.HUMIDITY_PCT.value,
            "ssrd": CanonicalParameter.SOLAR_RAD_WM2.value,
        },
        description="High-resolution hourly meteorological spatial analysis over Austria.",
    ),
    GridDatasetInfo(
        id="spartacus_monthly",
        resource_id="spartacus-v3-1m-1km",
        title="SPARTACUS v3 Monthly Climate Reanalysis (1 km, 1961–present)",
        provider="geosphere_spartacus",
        api_path="/grid/historical/spartacus-v3-1m-1km",
        zarr_key="zarr/spartacus_monthly.zarr",
        spatial_resolution="1 km x 1 km",
        temporal_resolution="1 month",
        parameter_map={
            "TM": CanonicalParameter.TEMP_AIR_C.value,
            "TMa_1991_2020": CanonicalParameter.TEMP_ANOMALY_C.value,
            "TX": CanonicalParameter.TEMP_MAX_C.value,
            "TN": CanonicalParameter.TEMP_MIN_C.value,
            "RR": CanonicalParameter.PRECIP_MM.value,
            "RRa_1991_2020": CanonicalParameter.PRECIP_ANOMALY_PCT.value,
            "SA": CanonicalParameter.SUNSHINE_S.value,
        },
        description=(
            "Gold-standard monthly historical climate archive with 1991–2020 anomalies."
        ),
    ),
    GridDatasetInfo(
        id="winfore_daily",
        resource_id="winfore-v2-1d-1km",
        title="WINFORE v2 Evapotranspiration & SPEI Drought Grid (1 km, 1961–present)",
        provider="geosphere_winfore",
        api_path="/grid/historical/winfore-v2-1d-1km",
        zarr_key="zarr/winfore_daily.zarr",
        spatial_resolution="1 km x 1 km",
        temporal_resolution="1 day",
        parameter_map={
            "ET0": CanonicalParameter.ET0_MM.value,
            "SPEI30": CanonicalParameter.SPEI_1M.value,
            "SPEI90": CanonicalParameter.SPEI_3M.value,
            "SPEI365": CanonicalParameter.SPEI_12M.value,
        },
        description="Potential evapotranspiration and 1/3/12-month SPEI drought indices.",
    ),
    GridDatasetInfo(
        id="snowgrid_daily",
        resource_id="snowgrid_cl-v2-1d-1km",
        title="SNOWGRID-CL v2 Snowpack & Snow Water Equivalent (1 km, 1961–present)",
        provider="geosphere_snowgrid",
        api_path="/grid/historical/snowgrid_cl-v2-1d-1km",
        zarr_key="zarr/snowgrid_daily.zarr",
        spatial_resolution="1 km x 1 km",
        temporal_resolution="1 day",
        parameter_map={
            "snow_depth": CanonicalParameter.SNOW_DEPTH_CM.value,
            "swe_tot": CanonicalParameter.SWE_MM.value,
        },
        description="Daily spatial snow depth and SWE across the Austrian Alps.",
    ),
)


def get_grid_dataset_info(dataset_id: str) -> GridDatasetInfo | None:
    for item in GEOSPHERE_GRID_CATALOG:
        if item.id == dataset_id or item.resource_id == dataset_id:
            return item
    return None


class GeoSphereGridClient:
    """Client for querying GeoSphere Austria gridded NetCDF & point timeseries endpoints."""

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        api_base: str = GEOSPHERE_API_BASE,
    ) -> None:
        self._http = http_client or ResilientHttpClient(timeout=60.0)
        self._api_base = api_base.rstrip("/")

    def fetch_metadata(self, resource_id: str) -> dict[str, Any]:
        return dict(
            self._http.get_json(f"{self._api_base}/grid/historical/{resource_id}/metadata")
        )

    def download_netcdf_bytes(
        self,
        resource_id: str,
        parameters: list[str],
        start: datetime,
        end: datetime,
        bbox_swne: tuple[float, float, float, float] = AUSTRIA_GRID_BBOX_SWNE,
    ) -> bytes:
        bbox_str = ",".join(str(v) for v in bbox_swne)
        query: list[tuple[str, str]] = [("parameters", p) for p in parameters]
        query.extend(
            [
                ("start", start.astimezone(UTC).strftime("%Y-%m-%dT%H:%M")),
                ("end", end.astimezone(UTC).strftime("%Y-%m-%dT%H:%M")),
                ("bbox", bbox_str),
                ("output_format", "netcdf"),
            ]
        )
        response = self._http.get(
            f"{self._api_base}/grid/historical/{resource_id}",
            params=query,
            headers={"Accept": "application/x-netcdf, application/octet-stream"},
        )
        return response.content

    def fetch_point_timeseries(
        self,
        resource_id: str,
        latitude: float,
        longitude: float,
        parameters: list[str],
        start: datetime,
        end: datetime,
    ) -> dict[str, Any]:
        query: list[tuple[str, str]] = [("parameters", p) for p in parameters]
        query.extend(
            [
                ("lat_lon", f"{latitude},{longitude}"),
                ("start", start.astimezone(UTC).strftime("%Y-%m-%dT%H:%M")),
                ("end", end.astimezone(UTC).strftime("%Y-%m-%dT%H:%M")),
            ]
        )
        return dict(
            self._http.get_json(
                f"{self._api_base}/timeseries/historical/{resource_id}",
                params=query,
            )
        )
