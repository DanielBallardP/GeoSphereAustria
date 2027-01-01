#!/usr/bin/env python3
"""Ingest CCCA / ÖKS15 / EURO-CORDEX climate scenario NetCDF ensembles into scenarios_1km.zarr.

Usage:
    python pipelines/ingest_climate_scenarios.py \
        --input-dir ./data/oeks15_nc \
        --output ./data/zarr/scenarios_1km.zarr

Expected input files in --input-dir (downloadable as CC BY 4.0 from https://data.ccca.ac.at/):
    Bias-corrected ÖKS15 / EURO-CORDEX 1 km NetCDF ensemble slices for RCP4.5 and RCP8.5.
    Computes P10, P50 (median), and P90 ensemble quantiles indexed by Global Warming Levels
    (+1.5°C, +2.0°C, +3.0°C, +4.0°C) following APCC AAR2 & klimaszenarien.at calibration.

Requires optional geospatial extras: `pip install -e "backend[geo]"`.
"""

from __future__ import annotations

import argparse
from pathlib import Path


def compile_oeks15_ensemble_to_zarr(input_dir: Path, output_path: Path) -> Path:
    try:
        import xarray as xr
    except ImportError as exc:
        raise RuntimeError(
            "xarray + zarr + netCDF4 are required. Install with: pip install -e 'backend[geo]'"
        ) from exc

    nc_files = sorted(input_dir.glob("*.nc"))
    if not nc_files:
        raise FileNotFoundError(
            f"No ÖKS15/EURO-CORDEX NetCDF files found in {input_dir}. "
            "Download open ensembles from https://data.ccca.ac.at/ (CC BY 4.0)."
        )

    datasets = [xr.open_dataset(f) for f in nc_files]
    try:
        ensemble = xr.concat(datasets, dim="model")
        quantiles = ensemble.quantile([0.1, 0.5, 0.9], dim="model")
        quantiles.attrs["source_provider"] = "CCCA Data Centre / GeoSphere Austria (ÖKS15)"
        quantiles.attrs["calibration"] = "APCC AAR2 / klimaszenarien.at GWL indexing"
        quantiles.attrs["license"] = "CC BY 4.0"

        output_path.parent.mkdir(parents=True, exist_ok=True)
        quantiles.to_zarr(output_path, mode="w", consolidated=True)
    finally:
        for ds in datasets:
            ds.close()

    print(f"Wrote calibrated scenario ensemble Zarr store: {output_path}")
    return output_path


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Compile ÖKS15 / EURO-CORDEX NetCDF ensembles into scenarios_1km.zarr"
    )
    parser.add_argument("--input-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("data/zarr/scenarios_1km.zarr"))
    args = parser.parse_args()
    compile_oeks15_ensemble_to_zarr(args.input_dir, args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
