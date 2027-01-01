#!/usr/bin/env python3
"""Build 1 km × 1 km Cloud-Optimized GeoTIFFs (COGs) from GeoSphere Austria grids for TiTiler.

Converts downloaded GeoSphere Data Hub v1 NetCDF/GeoTIFF grids
(INCA 1 km, SPARTACUS 1 km, WINFORE 1 km, SNOWGRID 1 km) into web-optimized
EPSG:3857 Cloud-Optimized GeoTIFFs with internal DEFLATE compression and overviews
ready for MinIO / Cloudflare R2 + TiTiler XYZ streaming.

Usage:
    python pipelines/build_geosphere_cogs.py \
        --input ./data/spartacus_tm_2026.nc \
        --variable TM \
        --output ./data/cogs/temperature_2026_gwl_3_0_annual_p50.tif
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
from pathlib import Path
from urllib.parse import quote


def build_titiler_xyz_url(
    *,
    titiler_base_url: str,
    cog_url: str,
    colormap_name: str = "turbo",
    rescale: str = "-15,32",
) -> str:
    """Return a TiTiler WebMercatorQuad @2x PNG tile template URL for a hosted 1 km COG."""
    base = titiler_base_url.rstrip("/")
    encoded_cog = quote(cog_url, safe="")
    return (
        f"{base}/cog/tiles/WebMercatorQuad/{{z}}/{{x}}/{{y}}@2x.png"
        f"?url={encoded_cog}&colormap_name={colormap_name}&rescale={rescale}"
    )


def convert_to_cog(
    input_path: Path,
    output_cog_path: Path,
    *,
    variable: str | None = None,
    target_crs: str = "EPSG:3857",
) -> Path:
    """Reproject and translate a NetCDF/GeoTIFF grid into a TiTiler-ready COG via GDAL."""
    gdalwarp = shutil.which("gdalwarp")
    gdal_translate = shutil.which("gdal_translate")
    if not gdalwarp or not gdal_translate:
        raise RuntimeError(
            "GDAL CLI tools (gdalwarp, gdal_translate) are required to build COGs. "
            "Install GDAL or run inside the geospatial pipeline container."
        )

    output_cog_path.parent.mkdir(parents=True, exist_ok=True)
    src_spec = (
        f'NETCDF:"{input_path}":{variable}'
        if variable and input_path.suffix.lower() == ".nc"
        else str(input_path)
    )
    warped_tmp = output_cog_path.with_suffix(".warped.tif")

    try:
        subprocess.run(
            [
                gdalwarp,
                "-t_srs",
                target_crs,
                "-r",
                "bilinear",
                "-overwrite",
                src_spec,
                str(warped_tmp),
            ],
            check=True,
        )
        subprocess.run(
            [
                gdal_translate,
                "-of",
                "COG",
                "-co",
                "COMPRESS=DEFLATE",
                "-co",
                "OVERVIEW_RESAMPLING=BILINEAR",
                "-co",
                "BLOCKSIZE=256",
                str(warped_tmp),
                str(output_cog_path),
            ],
            check=True,
        )
    finally:
        warped_tmp.unlink(missing_ok=True)

    return output_cog_path


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build 1 km GeoSphere Austria Cloud-Optimized GeoTIFFs for TiTiler"
    )
    parser.add_argument("--input", type=Path, required=True, help="Input NetCDF or GeoTIFF path")
    parser.add_argument("--output", type=Path, required=True, help="Output COG .tif path")
    parser.add_argument("--variable", default=None, help="NetCDF subdataset variable (e.g. TM)")
    args = parser.parse_args()

    out = convert_to_cog(args.input, args.output, variable=args.variable)
    print(f"Created TiTiler-ready 1 km COG: {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
