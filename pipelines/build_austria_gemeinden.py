"""Build compact CC BY 4.0 Austrian Gemeinden + 4-digit PLZ index.

Merges:
1. Official Statistik Austria / BEV Gemeinden GeoJSON (CC BY 4.0, all ~2,093 municipalities
   with official 5-digit Gemeindekennzahl GKZ and polygon centroids).
2. GeoNames Austria Postal Codes (AT.zip, CC BY 4.0) mapping 4-digit Austrian PLZ codes
   to municipalities, districts (Bezirke), and federal states (Bundesländer).

Outputs a compact JSON file (~200 KB raw, ~55 KB gzipped) at:
  backend/app/data/austria_gemeinden.json
"""

from __future__ import annotations

import csv
import io
import json
import math
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path

import httpx

GEMEINDEN_GEOJSON_URL = (
    "https://raw.githubusercontent.com/ginseng666/GeoJSON-TopoJSON-Austria/"
    "master/2021/simplified-99.9/gemeinden_999_geo.json"
)
GEONAMES_AT_ZIP_URL = "https://download.geonames.org/export/zip/AT.zip"

BUNDESLAND_BY_PREFIX: dict[str, str] = {
    "1": "Burgenland",
    "2": "Kärnten",
    "3": "Niederösterreich",
    "4": "Oberösterreich",
    "5": "Salzburg",
    "6": "Steiermark",
    "7": "Tirol",
    "8": "Vorarlberg",
    "9": "Wien",
}


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text.lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    for src, dst in (("ä", "a"), ("ö", "o"), ("ü", "u"), ("ß", "ss")):
        s = s.replace(src, dst)
    return " ".join(s.replace("-", " ").replace(".", " ").split())


def _ring_centroid(ring: list[list[float]]) -> tuple[float, float, float]:
    """Return (lon, lat, abs_area) for a GeoJSON linear ring using the shoelace formula."""
    if len(ring) < 3:
        lon = sum(p[0] for p in ring) / max(1, len(ring))
        lat = sum(p[1] for p in ring) / max(1, len(ring))
        return lon, lat, 0.0
    area2 = 0.0
    cx = 0.0
    cy = 0.0
    for i in range(len(ring) - 1):
        x0, y0 = ring[i][0], ring[i][1]
        x1, y1 = ring[i + 1][0], ring[i + 1][1]
        cross = x0 * y1 - x1 * y0
        area2 += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    if abs(area2) < 1e-12:
        lon = sum(p[0] for p in ring) / len(ring)
        lat = sum(p[1] for p in ring) / len(ring)
        return lon, lat, 0.0
    return cx / (3.0 * area2), cy / (3.0 * area2), abs(area2) * 0.5


def _geometry_centroid(geometry: dict) -> tuple[float, float]:
    gtype = geometry.get("type")
    coords = geometry.get("coordinates", [])
    if gtype == "Polygon" and coords:
        lon, lat, _ = _ring_centroid(coords[0])
        return round(lat, 5), round(lon, 5)
    if gtype == "MultiPolygon" and coords:
        best_lon, best_lat, best_area = 13.34, 47.52, -1.0
        for poly in coords:
            if poly and poly[0]:
                lon, lat, area = _ring_centroid(poly[0])
                if area > best_area:
                    best_lon, best_lat, best_area = lon, lat, area
        return round(best_lat, 5), round(best_lon, 5)
    return 47.52, 13.34


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def build_austria_gemeinden(output_path: Path) -> dict:
    with httpx.Client(timeout=45.0, follow_redirects=True) as client:
        print(f"Downloading Statistik Austria Gemeinden from {GEMEINDEN_GEOJSON_URL}...")
        gem_resp = client.get(GEMEINDEN_GEOJSON_URL)
        gem_resp.raise_for_status()
        gem_geo = gem_resp.json()

        print(f"Downloading GeoNames Austria PLZ archive from {GEONAMES_AT_ZIP_URL}...")
        zip_resp = client.get(GEONAMES_AT_ZIP_URL)
        zip_resp.raise_for_status()

    # Parse GeoNames AT.txt (tab-separated):
    # 0:country, 1:postal_code, 2:place_name, 3:admin1_name(state), 4:admin1_code,
    # 5:admin2_name(bezirk), 6:admin2_code, 7:admin3_name(gemeinde), 8:admin3_code(gkz),
    # 9:lat, 10:lon, 11:accuracy
    plz_by_gkz: dict[str, set[str]] = defaultdict(set)
    bezirk_by_gkz: dict[str, str] = {}
    plz_by_norm_name: dict[tuple[str, str], set[str]] = defaultdict(set)
    plz_points: list[tuple[str, str, str, str, float, float]] = []

    with zipfile.ZipFile(io.BytesIO(zip_resp.content)) as zf:
        raw_txt = zf.read("AT.txt").decode("utf-8")
        reader = csv.reader(io.StringIO(raw_txt), delimiter="\t")
        for row in reader:
            if len(row) < 11:
                continue
            plz = row[1].strip()
            place_name = row[2].strip()
            state_name = row[3].strip()
            bezirk_name = row[5].strip()
            gkz = row[8].strip()
            try:
                lat = float(row[9])
                lon = float(row[10])
            except ValueError:
                continue
            if not (len(plz) == 4 and plz.isdigit()):
                continue
            if gkz:
                plz_by_gkz[gkz].add(plz)
                if bezirk_name and gkz not in bezirk_by_gkz:
                    bezirk_by_gkz[gkz] = bezirk_name
            if place_name and state_name:
                plz_by_norm_name[(_norm(place_name), _norm(state_name))].add(plz)
            plz_points.append((plz, place_name, state_name, bezirk_name, lat, lon))

    # Build canonical Gemeinde list from official Statistik Austria GeoJSON
    records: list[dict] = []
    for feat in gem_geo.get("features", []):
        props = feat.get("properties", {})
        gkz = str(props.get("iso") or props.get("g_id") or "").strip()
        name = str(props.get("name") or props.get("g_name") or "").strip()
        if not gkz or not name:
            continue
        bundesland = BUNDESLAND_BY_PREFIX.get(gkz[0], "Österreich")
        lat, lon = _geometry_centroid(feat.get("geometry", {}))

        plz_set = set(plz_by_gkz.get(gkz, set()))
        if not plz_set:
            plz_set.update(plz_by_norm_name.get((_norm(name), _norm(bundesland)), set()))

        bezirk = bezirk_by_gkz.get(gkz, "")
        if bezirk.startswith("Politischer Bezirk "):
            bezirk = bezirk.removeprefix("Politischer Bezirk ").strip()

        # Guarantee canonical 1XX0 postal code on every Vienna Gemeindebezirk (90101..92301)
        if len(gkz) == 5 and gkz.startswith("9") and gkz[1:3].isdigit() and gkz[1:3] != "00":
            plz_set.add(f"1{gkz[1:3]}0")

        # Nearest PLZ fallback (within 10 km) if GKZ had no direct GeoNames code match
        if not plz_set:
            best_dist = 10.0
            best_plz = None
            best_bz = ""
            for plz, _pname, _st, bz, plat, plon in plz_points:
                d = _haversine_km(lat, lon, plat, plon)
                if d < best_dist:
                    best_dist = d
                    best_plz = plz
                    best_bz = bz.removeprefix("Politischer Bezirk ").strip()
            if best_plz:
                plz_set.add(best_plz)
                if not bezirk and best_bz:
                    bezirk = best_bz

        records.append(
            {
                "gkz": gkz,
                "name": name,
                "bundesland": bundesland,
                "bezirk": bezirk or bundesland,
                "plz": sorted(plz_set),
                "lat": lat,
                "lon": lon,
            }
        )

    records.sort(key=lambda r: (r["name"].lower(), r["gkz"]))

    payload = {
        "source": "Statistik Austria / BEV Verwaltungsgrenzen & GeoNames AT PLZ (CC BY 4.0)",
        "total": len(records),
        "gemeinden": records,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    size_kb = output_path.stat().st_size / 1024.0
    with_plz = sum(1 for r in records if r["plz"])
    print(
        f"Wrote {len(records)} Austrian Gemeinden ({with_plz} with PLZ) "
        f"to {output_path} ({size_kb:.1f} KB)"
    )
    return payload


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    build_austria_gemeinden(root / "backend" / "app" / "data" / "austria_gemeinden.json")
