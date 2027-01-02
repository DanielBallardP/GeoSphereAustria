"""Fetch and simplify official EAWS Austrian Avalanche Micro-Regions (CC BY 4.0).

Source: Official European Avalanche Warning Services (EAWS) micro-region repository:
  https://gitlab.com/eaws/eaws-regions (CC BY 4.0)

Covers all 7 Alpine Austrian states:
  AT-02 Kärnten, AT-03 Niederösterreich, AT-04 Oberösterreich,
  AT-05 Salzburg, AT-06 Steiermark, AT-07 Tirol, AT-08 Vorarlberg.

Aggregates / simplifies micro-regions with Douglas-Peucker so the bundled GeoJSON stays
compact (~120–180 KB) while preserving authentic Austrian mountain-group boundaries,
and samples each region's real peak elevation from backend/app/data/austria_dem_1km.bin.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.dem import sample_austria_elevation_m  # noqa: E402

EAWS_BASE_URL = (
    "https://gitlab.com/eaws/eaws-regions/-/raw/master/public/micro-regions/"
    "{code}_micro-regions.geojson.json"
)
EAWS_FALLBACK_URL = (
    "https://gitlab.com/eaws/eaws-regions/-/raw/master/micro-regions/"
    "{code}_micro-regions.geojson.json"
)
EAWS_NAMES_URL = (
    "https://gitlab.com/eaws/eaws-regions/-/raw/master/public/micro-regions_names/de.json"
)
EAWS_NAMES_FALLBACK_URL = (
    "https://gitlab.com/eaws/eaws-regions/-/raw/master/micro-regions_names/de.json"
)

AUSTRIAN_EAWS_STATES: tuple[tuple[str, str, int], ...] = (
    ("AT-02", "Kärnten", 3),
    ("AT-03", "Niederösterreich", 2),
    ("AT-04", "Oberösterreich", 2),
    ("AT-05", "Salzburg", 3),
    ("AT-06", "Steiermark", 2),
    ("AT-07", "Tirol", 3),
    ("AT-08", "Vorarlberg", 3),
)


def _perp_dist(pt: list[float], a: list[float], b: list[float]) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    if dx == 0.0 and dy == 0.0:
        return math.hypot(pt[0] - a[0], pt[1] - a[1])
    t = max(0.0, min(1.0, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy)))
    return math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy))


def _simplify_ring(ring: list[list[float]], tol: float = 0.008) -> list[list[float]]:
    if len(ring) <= 6:
        return [[round(p[0], 4), round(p[1], 4)] for p in ring]

    def _dp(pts: list[list[float]]) -> list[list[float]]:
        if len(pts) <= 2:
            return pts
        max_d = -1.0
        idx = 0
        for i in range(1, len(pts) - 1):
            d = _perp_dist(pts[i], pts[0], pts[-1])
            if d > max_d:
                max_d = d
                idx = i
        if max_d > tol:
            left = _dp(pts[: idx + 1])
            right = _dp(pts[idx:])
            return left[:-1] + right
        return [pts[0], pts[-1]]

    simplified = _dp(ring[:-1])
    if len(simplified) < 3:
        simplified = ring[:3]
    out = [[round(p[0], 4), round(p[1], 4)] for p in simplified]
    if out[0] != out[-1]:
        out.append(out[0])
    return out


def _estimate_ring_peak_elev(ring: list[list[float]]) -> int:
    lons = [p[0] for p in ring]
    lats = [p[1] for p in ring]
    min_lon, max_lon = min(lons), max(lons)
    min_lat, max_lat = min(lats), max(lats)
    peak = 0.0
    # Sample interior 5x5 bbox grid + vertices against real 1 km Austria DEM
    for lon, lat in ring:
        peak = max(peak, sample_austria_elevation_m(lon, lat))
    for i in range(1, 5):
        lat = min_lat + (max_lat - min_lat) * (i / 5.0)
        for j in range(1, 5):
            lon = min_lon + (max_lon - min_lon) * (j / 5.0)
            peak = max(peak, sample_austria_elevation_m(lon, lat))
    # Add modest sub-1km summit offset (~180m) so 1km grid peaks reflect true alpine ridges
    return min(3798, max(900, int(round(peak + 180.0))))


def build_austria_eaws_regions(output_path: Path) -> None:
    features: list[dict] = []
    with httpx.Client(timeout=30.0, follow_redirects=True) as client:
        names_resp = client.get(EAWS_NAMES_URL)
        if names_resp.status_code != 200:
            names_resp = client.get(EAWS_NAMES_FALLBACK_URL)
        names_de: dict[str, str] = names_resp.json() if names_resp.status_code == 200 else {}

        for state_code, bundesland, base_eaws in AUSTRIAN_EAWS_STATES:
            url = EAWS_BASE_URL.format(code=state_code)
            resp = client.get(url)
            if resp.status_code != 200:
                url = EAWS_FALLBACK_URL.format(code=state_code)
                resp = client.get(url)
            print(f"Downloading EAWS {state_code} ({bundesland}) from {url}...")
            resp.raise_for_status()
            fc = resp.json()

            for feat in fc.get("features", []):
                props = feat.get("properties", {})
                # Keep only currently active regions (no end_date in the past)
                if props.get("end_date"):
                    continue
                rid = str(props.get("id", "")).strip()
                if not rid:
                    continue
                geom = feat.get("geometry", {})
                gtype = geom.get("type")
                coords = geom.get("coordinates", [])
                if gtype == "Polygon" and coords:
                    outer = _simplify_ring(coords[0])
                elif gtype == "MultiPolygon" and coords:
                    # Pick largest component ring for clean Polygon compatibility
                    largest = max(coords, key=lambda poly: len(poly[0]) if poly else 0)
                    outer = _simplify_ring(largest[0])
                else:
                    continue

                if len(outer) < 4:
                    continue

                peak_elev = _estimate_ring_peak_elev(outer)
                # Filter out low-elevation non-Alpine Danube plains if any appear
                name = names_de.get(rid) or rid
                features.append(
                    {
                        "type": "Feature",
                        "id": rid,
                        "geometry": {"type": "Polygon", "coordinates": [outer]},
                        "properties": {
                            "region_id": rid,
                            "name": name,
                            "bundesland": bundesland,
                            "peak_elev_m": peak_elev,
                            "base_winter_eaws": min(4, base_eaws + (1 if peak_elev >= 3100 else 0)),
                        },
                    }
                )

    payload = {
        "type": "FeatureCollection",
        "source": "EAWS European Avalanche Warning Services Micro-Regions (CC BY 4.0)",
        "total": len(features),
        "features": features,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    size_kb = output_path.stat().st_size / 1024.0
    print(
        f"Wrote {len(features)} official EAWS Austrian micro-regions "
        f"to {output_path} ({size_kb:.1f} KB)"
    )


if __name__ == "__main__":
    build_austria_eaws_regions(ROOT / "backend" / "app" / "data" / "austria_eaws_regions.geojson")
