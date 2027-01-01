#!/usr/bin/env python3
"""Build austria_hydro.pmtiles from official WISA Grundwasserkörper & Einzugsgebiete Open Data.

Usage:
    python pipelines/build_hydro_pmtiles.py \
        --input-dir ./data/wisa \
        --output ./data/austria_hydro.pmtiles

Expected input files in --input-dir (downloadable as CC BY 4.0 from https://wisa.umweltbundesamt.at/
or https://www.data.gv.at/):
    - wisa_grundwasserkoerper.geojson
    - wisa_einzugsgebiete.geojson
    - wisa_berichtsgewaessernetz.geojson

Requires `tippecanoe` on PATH.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
from pathlib import Path

HYDRO_LAYERS: list[tuple[str, str, int, int]] = [
    ("groundwater_bodies", "wisa_grundwasserkoerper.geojson", 5, 14),
    ("catchments", "wisa_einzugsgebiete.geojson", 5, 13),
    ("rivers", "wisa_berichtsgewaessernetz.geojson", 6, 14),
]


def build_hydro_pmtiles(input_dir: Path, output_file: Path) -> None:
    if shutil.which("tippecanoe") is None:
        raise RuntimeError("tippecanoe is not installed or not on PATH.")

    layer_args: list[str] = []
    for layer_name, filename, minzoom, maxzoom in HYDRO_LAYERS:
        src = input_dir / filename
        if not src.exists():
            print(f"[skip] Missing optional hydro layer: {src}", file=sys.stderr)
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
            f"No WISA GeoJSON inputs found in {input_dir}. "
            "Download Grundwasserkörper/Einzugsgebiete from data.gv.at (CC BY 4.0)."
        )

    output_file.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "tippecanoe",
        "--output",
        str(output_file),
        "--force",
        "--coalesce-densest-as-needed",
        "--detect-shared-borders",
        "--attribution",
        "Datenquelle: Umweltbundesamt / WISA (CC BY 4.0)",
        *layer_args,
    ]
    subprocess.run(cmd, check=True)
    print(f"Successfully generated {output_file}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Compile WISA hydrography GeoJSONs to austria_hydro.pmtiles"
    )
    parser.add_argument("--input-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("data/austria_hydro.pmtiles"))
    args = parser.parse_args()
    build_hydro_pmtiles(args.input_dir, args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
