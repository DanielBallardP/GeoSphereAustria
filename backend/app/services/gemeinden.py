"""All-Austria (~2,118) Gemeinden & 4-digit PLZ search and reverse-geocoding index.

Powered by official Statistik Austria / BEV Verwaltungsgrenzen & GeoNames AT PLZ (CC BY 4.0)
bundled at backend/app/data/austria_gemeinden.json.
"""

from __future__ import annotations

import json
import math
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.services.climate_surface import _estimate_austria_elevation_m

DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "austria_gemeinden.json"


def _normalize(text: str) -> str:
    lowered = text.strip().lower()
    # Fold German digraphs/umlauts consistently so "Soelden", "Sölden", "Solden" all match
    for src, dst in (("ä", "a"), ("ö", "o"), ("ü", "u"), ("ß", "ss")):
        lowered = lowered.replace(src, dst)
    for src, dst in (("ae", "a"), ("oe", "o"), ("ue", "u")):
        lowered = lowered.replace(src, dst)
    decomposed = unicodedata.normalize("NFKD", lowered)
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return " ".join(stripped.replace("-", " ").replace(".", " ").split())


@dataclass(frozen=True, slots=True)
class GemeindeRecord:
    gkz: str
    name: str
    bundesland: str
    bezirk: str
    plz: tuple[str, ...]
    lat: float
    lon: float
    norm_name: str
    norm_bezirk: str
    norm_bundesland: str
    primary_plz: str


@lru_cache(maxsize=1)
def load_austria_gemeinden() -> tuple[GemeindeRecord, ...]:
    raw = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    items: list[GemeindeRecord] = []
    for row in raw.get("gemeinden", []):
        plz_tuple = tuple(str(p) for p in row.get("plz", []) if p)
        items.append(
            GemeindeRecord(
                gkz=str(row["gkz"]),
                name=str(row["name"]),
                bundesland=str(row["bundesland"]),
                bezirk=str(row["bezirk"]),
                plz=plz_tuple,
                lat=float(row["lat"]),
                lon=float(row["lon"]),
                norm_name=_normalize(str(row["name"])),
                norm_bezirk=_normalize(str(row["bezirk"])),
                norm_bundesland=_normalize(str(row["bundesland"])),
                primary_plz=plz_tuple[0] if plz_tuple else "",
            )
        )
    return tuple(items)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def find_nearest_gemeinde(lat: float, lon: float) -> tuple[GemeindeRecord, float] | None:
    """Return the nearest Austrian Gemeinde and its distance in km (<0.5 ms)."""
    records = load_austria_gemeinden()
    if not records:
        return None
    best_rec: GemeindeRecord | None = None
    best_dist = 1e9

    # Fast bounding-box pre-filter (~0.25 deg ≈ 28 km) before exact haversine
    for rec in records:
        if abs(rec.lat - lat) > 0.35 or abs(rec.lon - lon) > 0.45:
            continue
        # Skip aggregate city entry 'Wien' (90001) when individual Gemeindebezirke exist
        if rec.gkz == "90001":
            continue
        d = _haversine_km(lat, lon, rec.lat, rec.lon)
        if d < best_dist:
            best_dist = d
            best_rec = rec

    if best_rec is None:
        for rec in records:
            d = _haversine_km(lat, lon, rec.lat, rec.lon)
            if d < best_dist:
                best_dist = d
                best_rec = rec

    return (best_rec, round(best_dist, 1)) if best_rec is not None else None


def search_gemeinden(query: str, limit: int = 10) -> list[dict[str, Any]]:
    """Instant prefix, umlaut-insensitive, and 4-digit PLZ search across all 2,118 Gemeinden."""
    raw_q = query.strip()
    if not raw_q:
        return []

    records = load_austria_gemeinden()
    digits_only = raw_q.isdigit()
    norm_q = _normalize(raw_q)
    tokens = norm_q.split()

    scored: list[tuple[int, int, str, GemeindeRecord]] = []

    for rec in records:
        score = 0
        if digits_only:
            if raw_q in rec.plz:
                # Exact 4-digit PLZ match: boost Bezirk capital / primary town sharing that PLZ
                score = 120
                if rec.norm_name == rec.norm_bezirk or rec.primary_plz == raw_q:
                    score += 10
                if rec.norm_name == rec.norm_bezirk:
                    score += 8
            elif any(p.startswith(raw_q) for p in rec.plz):
                score = 80
        else:
            if rec.norm_name == norm_q:
                score = 130
            elif rec.norm_name.startswith(norm_q):
                score = 105
            elif f" {norm_q}" in rec.norm_name:
                score = 85
            elif norm_q in rec.norm_name:
                score = 70
            elif len(tokens) > 1 and all(
                t in rec.norm_name
                or t in rec.norm_bezirk
                or t in rec.norm_bundesland
                or any(p.startswith(t) for p in rec.plz)
                for t in tokens
            ):
                score = 75
            elif rec.norm_bezirk.startswith(norm_q):
                score = 45
            elif rec.norm_bundesland.startswith(norm_q):
                score = 30

        if score > 0:
            # Prefer concise primary town names on ties (e.g. 'Grieskirchen' before longer variants)
            scored.append((-score, len(rec.name), rec.name, rec))

    scored.sort(key=lambda item: (item[0], item[1], item[2]))
    results: list[dict[str, Any]] = []
    for _, _, _, rec in scored[: max(1, min(25, limit))]:
        elev = int(round(_estimate_austria_elevation_m(rec.lat, rec.lon)))
        results.append(
            {
                "gkz": rec.gkz,
                "name": rec.name,
                "bundesland": rec.bundesland,
                "bezirk": rec.bezirk,
                "plz": list(rec.plz),
                "primary_plz": rec.primary_plz,
                "latitude": rec.lat,
                "longitude": rec.lon,
                "elevation_m": elev,
            }
        )
    return results
