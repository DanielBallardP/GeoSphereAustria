#!/usr/bin/env python3
"""Compile official BEV ALS-DGM (10m / 5m / 1m) GeoTIFFs into Terrarium Terrain-RGB tiles.

Optionally blends a Copernicus GLO-30 border mosaic around Austria so neighboring Alpine
peaks (Bavaria, Dolomites, Swiss Alps, Julian Alps) transition seamlessly with zero cliff edges.

Usage:
    python pipelines/build_bev_terrain.py \
        --bev-dir ./data/bev_dgm_10m \
        --border-dem ./data/copernicus_glo30_alps.tif \
        --output-dir ./data/terrain_rgb_tiles \
        --minzoom 5 --maxzoom 14

Terrarium encoding (MapLibre GL native `encoding: "terrarium"`):
    value = elevation_m + 32768.0
    R = floor(value / 256)
    G = floor(value) % 256
    B = floor((value - floor(value)) * 256)

Requires GDAL CLI (`gdalbuildvrt`, `gdalwarp`, `gdal2tiles.py`) and `rio-rgbify` on PATH.
Data source: BEV — data.bev.gv.at (CC BY 4.0).
"""

from __future__ import annotations

import argparse
import math
import shutil
import subprocess
from pathlib import Path


def encode_terrarium_rgb(elevation_m: float) -> tuple[int, int, int]:
    """Encode elevation in meters to MapLibre Terrarium (R, G, B) uint8 triplet."""
    shifted = max(0.0, min(65535.996, elevation_m + 32768.0))
    r = int(math.floor(shifted / 256.0))
    g = int(math.floor(shifted)) % 256
    b = int(math.floor((shifted - math.floor(shifted)) * 256.0))
    return r, g, b


def decode_terrarium_rgb(r: int, g: int, b: int) -> float:
    """Decode Terrarium (R, G, B) triplet back to meters above sea level."""
    return (r * 256.0 + g + b / 256.0) - 32768.0


def build_bev_terrain(
    bev_dir: Path,
    output_dir: Path,
    border_dem: Path | None = None,
    minzoom: int = 5,
    maxzoom: int = 14,
) -> Path:
    for binary in ("gdalbuildvrt", "gdalwarp", "rio", "gdal2tiles.py"):
        if shutil.which(binary) is None:
            raise RuntimeError(
                f"Required tool '{binary}' not found on PATH. "
                "Install GDAL and rio-rgbify before compiling BEV ALS-DGM terrain."
            )

    tifs = sorted(bev_dir.glob("*.tif")) + sorted(bev_dir.glob("*.tiff"))
    if not tifs:
        raise FileNotFoundError(
            f"No BEV ALS-DGM GeoTIFF/COG files found in {bev_dir}. "
            "Download free 10m/1m DGM tiles from https://data.bev.gv.at/ (CC BY 4.0)."
        )

    work_dir = output_dir.parent / "_bev_work"
    work_dir.mkdir(parents=True, exist_ok=True)
    mosaic_vrt = work_dir / "austria_mosaic.vrt"
    warped_tif = work_dir / "austria_3857.tif"
    rgb_tif = work_dir / "austria_terrarium_rgb.tif"

    # Put border DEM first so BEV high-res ALS-DGM overwrites everywhere inside Austria
    vrt_inputs = ([str(border_dem)] if border_dem and border_dem.exists() else []) + [
        str(p) for p in tifs
    ]
    subprocess.run(["gdalbuildvrt", str(mosaic_vrt), *vrt_inputs], check=True)

    # Reproject to Web Mercator EPSG:3857 using bilinear resampling for smooth slopes
    subprocess.run(
        [
            "gdalwarp",
            "-t_srs",
            "EPSG:3857",
            "-r",
            "bilinear",
            "-co",
            "TILED=YES",
            "-co",
            "COMPRESS=DEFLATE",
            "-overwrite",
            str(mosaic_vrt),
            str(warped_tif),
        ],
        check=True,
    )

    # Encode to Terrarium RGB via rio-rgbify (base -32768, interval 1/256)
    subprocess.run(
        [
            "rio",
            "rgbify",
            "-b",
            "-32768",
            "-i",
            "0.00390625",
            str(warped_tif),
            str(rgb_tif),
        ],
        check=True,
    )

    output_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "gdal2tiles.py",
            "--xyz",
            f"--zoom={minzoom}-{maxzoom}",
            "--resampling=near",
            "--processes=4",
            str(rgb_tif),
            str(output_dir),
        ],
        check=True,
    )

    print(f"BEV ALS-DGM Terrarium Terrain-RGB tiles written to {output_dir}")
    print("Set BEV_TERRAIN_TILES_URL=http://localhost:9000/geosphere-austria/terrain/{z}/{x}/{y}.png")
    return output_dir


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build BEV ALS-DGM Terrain-RGB tiles for MapLibre 3D"
    )
    parser.add_argument("--bev-dir", type=Path, required=True)
    parser.add_argument("--border-dem", type=Path, default=None)
    parser.add_argument("--output-dir", type=Path, default=Path("data/terrain_rgb_tiles"))
    parser.add_argument("--minzoom", type=int, default=5)
    parser.add_argument("--maxzoom", type=int, default=14)
    args = parser.parse_args()
    build_bev_terrain(
        bev_dir=args.bev_dir,
        output_dir=args.output_dir,
        border_dem=args.border_dem,
        minzoom=args.minzoom,
        maxzoom=args.maxzoom,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
