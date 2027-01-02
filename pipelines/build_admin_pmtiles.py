#!/usr/bin/env python3
"""Build austria_admin.pmtiles from official BEV Verwaltungsgrenzen (VGD) Open Data.

Usage:
    python pipelines/build_admin_pmtiles.py \\
        --input-dir ./data/bev_vgd --output ./data/austria_admin.pmtiles

Expected input files in --input-dir (downloadable as CC BY 4.0 from https://data.bev.gv.at/):
    - austria_state.geojson       (National boundary)
    - austria_bundeslaender.geojson (9 Federal States)
    - austria_bezirke.geojson     (94 Districts)
    - austria_gemeinden.geojson   (2,093 Municipalities)

Requires `tippecanoe` on PATH (https://github.com/felt/tippecanoe).
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

LAYER_SPECS: list[tuple[str, str, int, int]] = [
    ("state", "austria_state.geojson", 4, 14),
    ("bundeslaender", "austria_bundeslaender.geojson", 5, 14),
    ("bezirke", "austria_bezirke.geojson", 7, 14),
    ("gemeinden", "austria_gemeinden.geojson", 9, 14),
]


def build_pmtiles(input_dir: Path, output_file: Path) -> None:
    if shutil.which("tippecanoe") is None:
        raise RuntimeError(
            "tippecanoe is not installed or not on PATH. "
            "Install tippecanoe (e.g. via Homebrew/apt/Docker) before building PMTiles."
        )

    layer_args: list[str] = []
    for layer_name, filename, minzoom, maxzoom in LAYER_SPECS:
        src = input_dir / filename
        if not src.exists():
            print(f"[skip] Missing optional layer file: {src}", file=sys.stderr)
            continue
        layer_args.extend(
            [
                f"--named-layer={layer_name}:{src}",
                f"--minimum-zoom={minzoom}",
                f"--maximum-zoom={maxzoom}",
            ]
        )

    if not layer_args:
        raise FileNotFoundError(
            f"No BEV VGD GeoJSON inputs found in {input_dir}. "
            "Download Verwaltungsgrenzen from https://data.bev.gv.at/ (CC BY 4.0)."
        )

    output_file.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "tippecanoe",
        "--output",
        str(output_file),
        "--force",
        "--coalesce-densest-as-needed",
        "--extend-zooms-if-still-dropping",
        "--detect-shared-borders",
        "--attribution",
        "Verwaltungsgrenzen: BEV — data.bev.gv.at (CC BY 4.0)",
        *layer_args,
    ]
    print("Running:", " ".join(cmd))
    subprocess.run(cmd, check=True)
    print(f"Successfully generated {output_file}")


def main() -> int:
    repo_default_data = Path(__file__).resolve().parent.parent / "backend" / "app" / "data"
    parser = argparse.ArgumentParser(
        description="Compile BEV VGD GeoJSONs to austria_admin.pmtiles"
    )
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=repo_default_data,
        help="Directory with austria_bundeslaender.geojson / austria_bezirke.geojson",
    )
    parser.add_argument("--output", type=Path, default=Path("data/austria_admin.pmtiles"))
    args = parser.parse_args()
    build_pmtiles(args.input_dir, args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
