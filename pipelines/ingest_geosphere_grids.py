#!/usr/bin/env python3
"""Ingest GeoSphere Austria gridded NetCDF datasets into cloud-native Zarr archives.

Supports:
    - inca_hourly       (inca-v2-1h-1km)
    - spartacus_monthly (spartacus-v3-1m-1km)
    - winfore_daily     (winfore-v2-1d-1km)
    - snowgrid_daily    (snowgrid_cl-v2-1d-1km)

Usage:
    python pipelines/ingest_geosphere_grids.py \
        --dataset spartacus_monthly \
        --start 2025-01-01 \
        --end 2026-12-01 \
        --output ./data/zarr/spartacus_monthly.zarr

Requires optional geospatial extras: `pip install -e "backend[geo]"`.
"""

from __future__ import annotations

import argparse
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path

# Allow running directly from repo root without installing backend editable first
REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ingestion.geosphere.grids import (  # noqa: E402
    GEOSPHERE_GRID_CATALOG,
    GeoSphereGridClient,
    get_grid_dataset_info,
)


def ingest_grid_to_zarr(
    dataset_id: str,
    start: datetime,
    end: datetime,
    output_path: Path,
    parameters: list[str] | None = None,
) -> Path:
    info = get_grid_dataset_info(dataset_id)
    if info is None:
        valid = ", ".join(d.id for d in GEOSPHERE_GRID_CATALOG)
        raise ValueError(f"Unknown dataset '{dataset_id}'. Choose one of: {valid}")

    try:
        import xarray as xr
    except ImportError as exc:
        raise RuntimeError(
            "xarray (and netCDF4 + zarr) are required for NetCDF -> Zarr ingestion. "
            "Install with: pip install -e 'backend[geo]'"
        ) from exc

    selected_params = parameters or list(info.parameter_map.keys())
    client = GeoSphereGridClient()
    print(f"Downloading {info.resource_id} ({', '.join(selected_params)}) {start} -> {end}...")
    nc_bytes = client.download_netcdf_bytes(
        resource_id=info.resource_id,
        parameters=selected_params,
        start=start,
        end=end,
    )

    with tempfile.NamedTemporaryFile(suffix=".nc", delete=False) as tmp:
        tmp.write(nc_bytes)
        tmp_path = Path(tmp.name)

    try:
        ds = xr.open_dataset(tmp_path)
        rename_map = {k: v for k, v in info.parameter_map.items() if k in ds.data_vars}
        if rename_map:
            ds = ds.rename(rename_map)

        ds.attrs["source_provider"] = "GeoSphere Austria"
        ds.attrs["source_resource_id"] = info.resource_id
        ds.attrs["license"] = "CC BY 4.0"
        ds.attrs["attribution"] = f"Datenquelle: GeoSphere Austria — {info.resource_id} (CC BY 4.0)"

        output_path.parent.mkdir(parents=True, exist_ok=True)
        ds.chunk({"time": 12}).to_zarr(output_path, mode="w", consolidated=True)
        ds.close()
    finally:
        tmp_path.unlink(missing_ok=True)

    print(f"Wrote cloud-native Zarr store: {output_path}")
    return output_path


def _parse_date(raw: str) -> datetime:
    dt = datetime.fromisoformat(raw)
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest GeoSphere Austria grids into Zarr")
    parser.add_argument(
        "--dataset",
        required=True,
        choices=[d.id for d in GEOSPHERE_GRID_CATALOG],
    )
    parser.add_argument("--start", required=True, help="ISO start date/time (e.g. 2025-01-01)")
    parser.add_argument("--end", required=True, help="ISO end date/time (e.g. 2026-12-01)")
    parser.add_argument("--output", type=Path, required=True, help="Output .zarr directory path")
    parser.add_argument(
        "--parameters",
        nargs="*",
        default=None,
        help="Optional subset of raw GeoSphere parameter codes",
    )
    args = parser.parse_args()
    ingest_grid_to_zarr(
        dataset_id=args.dataset,
        start=_parse_date(args.start),
        end=_parse_date(args.end),
        output_path=args.output,
        parameters=args.parameters,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
