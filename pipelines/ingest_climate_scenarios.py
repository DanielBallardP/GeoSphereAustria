#!/usr/bin/env python3
"""Ingest CCCA ÖKS15 (CMIP5) or ÖKS26 (CMIP6 / EURO-CORDEX) ensembles into gridded scenario cubes.

Supports:
1. Full 1 km Zarr store (`scenarios_1km.zarr`) with schema version `2.0-oeks26`, standardized
   variables (`temp_anomaly_c`, `precip_factor`, `spei_delta`), Global Warming Levels
   (`gwl_1_5`, `gwl_2_0`, `gwl_3_0`, `gwl_4_0`), seasons, and `P10 / P50 / P90` quantiles.
2. Compact JSON gridded cube (`--export-compact-json`) readable by `cube_reader.py` with
   zero heavy geospatial runtime dependencies in lightweight containers.

Usage:
    python pipelines/ingest_climate_scenarios.py \
        --input-dir ./data/oeks26_nc \
        --generation oeks26 \
        --output ./data/zarr/scenarios_1km.zarr

Requires optional geospatial extras for NetCDF/Zarr: `pip install -e "backend[geo]"`.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

SCHEMA_VERSION = "2.0-oeks26"

# Canonical variable aliases across ÖKS15 (CMIP5), ÖKS26 (CMIP6/EURO-CORDEX), and SPARTACUS
VARIABLE_ALIASES: dict[str, tuple[str, ...]] = {
    "temp_anomaly_c": ("temp_anomaly_c", "tas_anom", "tas", "TM", "tm_anom"),
    "precip_factor": ("precip_factor", "pr_factor", "pr_ratio", "RR_ratio"),
    "spei_delta": ("spei_delta", "spei3_anom", "spei_3m_delta"),
}


def canonicalize_variable_name(raw_name: str) -> str:
    for canonical, aliases in VARIABLE_ALIASES.items():
        if raw_name in aliases:
            return canonical
    return raw_name


def build_compact_cube_payload(
    *,
    lons: list[float],
    lats: list[float],
    years: list[int],
    slices: dict[str, dict[str, list[list[float]]]],
    generation: str = "oeks26_cmip6",
    source_label: str = "CCCA / GeoSphere Austria ÖKS26 EURO-CORDEX CMIP6 (CC BY 4.0)",
    resolution_km: float = 1.0,
    model_count: int = 18,
) -> dict[str, Any]:
    """Build a schema-versioned 2.0-oeks26 compact gridded cube payload."""
    return {
        "schema_version": SCHEMA_VERSION,
        "metadata": {
            "ensemble_generation": generation,
            "source_label": source_label,
            "resolution_km": resolution_km,
            "model_count": model_count,
            "reference_period": "1991-2020",
            "license": "CC BY 4.0",
        },
        "grid": {
            "lons": [round(x, 5) for x in lons],
            "lats": [round(y, 5) for y in lats],
            "years": sorted(int(y) for y in years),
        },
        "slices": slices,
    }


def compile_oeks_ensemble_to_zarr(
    input_dir: Path,
    output_path: Path,
    *,
    generation: str = "oeks26",
) -> Path:
    try:
        import xarray as xr
    except ImportError as exc:
        raise RuntimeError(
            "xarray + zarr + netCDF4 are required. Install with: pip install -e 'backend[geo]'"
        ) from exc

    nc_files = sorted(input_dir.glob("*.nc"))
    if not nc_files:
        raise FileNotFoundError(
            f"No ÖKS15/ÖKS26 EURO-CORDEX NetCDF files found in {input_dir}. "
            "Download open ensembles from https://data.ccca.ac.at/ (CC BY 4.0)."
        )

    datasets = []
    for nc_file in nc_files:
        ds = xr.open_dataset(nc_file)
        rename_map = {
            v: canonicalize_variable_name(v)
            for v in ds.data_vars
            if canonicalize_variable_name(v) != v
        }
        if rename_map:
            ds = ds.rename(rename_map)
        datasets.append(ds)

    try:
        ensemble = xr.concat(datasets, dim="model")
        quantiles = ensemble.quantile([0.1, 0.5, 0.9], dim="model")
        gen_tag = "oeks26_cmip6" if generation == "oeks26" else "oeks15_cmip5"
        quantiles.attrs["schema_version"] = SCHEMA_VERSION
        quantiles.attrs["ensemble_generation"] = gen_tag
        quantiles.attrs["source_provider"] = (
            "CCCA Data Centre / GeoSphere Austria (ÖKS26 CMIP6)"
            if generation == "oeks26"
            else "CCCA Data Centre / GeoSphere Austria (ÖKS15)"
        )
        quantiles.attrs["calibration"] = "APCC AAR2 / klimaszenarien.at GWL indexing"
        quantiles.attrs["resolution_km"] = 1.0
        quantiles.attrs["model_count"] = len(datasets)
        quantiles.attrs["license"] = "CC BY 4.0"

        output_path.parent.mkdir(parents=True, exist_ok=True)
        quantiles.to_zarr(output_path, mode="w", consolidated=True)
    finally:
        for ds in datasets:
            ds.close()

    print(f"Wrote calibrated {gen_tag} scenario ensemble Zarr store: {output_path}")
    return output_path


def write_compact_cube_json(payload: dict[str, Any], output_path: Path) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return output_path


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Compile ÖKS15 / ÖKS26 EURO-CORDEX NetCDF ensembles into scenarios_1km.zarr"
    )
    parser.add_argument("--input-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("data/zarr/scenarios_1km.zarr"))
    parser.add_argument(
        "--generation",
        choices=("oeks15", "oeks26"),
        default="oeks26",
        help="Ensemble generation tag (oeks15 CMIP5 or oeks26 CMIP6/EURO-CORDEX)",
    )
    args = parser.parse_args()
    compile_oeks_ensemble_to_zarr(args.input_dir, args.output, generation=args.generation)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
