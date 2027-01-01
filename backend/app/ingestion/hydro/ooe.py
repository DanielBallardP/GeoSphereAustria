from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta, timezone

from app.ingestion.http_client import ResilientHttpClient
from app.ingestion.hydro.ehyd import EhydNationalConnector
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

logger = logging.getLogger(__name__)

OOE_GWS_ZRXP_URL = "https://data.ooe.gv.at/files/Hydro/HDOOE_Export_GWS.zrxp"

# Fallback WGS84 coordinates for flagship Upper Austria HZB groundwater stations
# used if the national LFRZ WFS coordinate index is temporarily unreachable.
OOE_FALLBACK_COORDS: dict[str, tuple[float, float]] = {
    "307777": (48.1912, 14.1112),  # Marchtrenk Br. 21.9 (Welser Heide)
    "307371": (48.2730, 14.5410),  # Straß (Machland)
    "308502": (48.1750, 13.9820),  # Hofstetten (Welser Heide)
    "324848": (47.9880, 13.5510),  # Gampern (Vöckla-Ager)
    "324921": (48.5110, 14.5040),  # Freistadt (Mühlviertel)
    "324491": (48.2550, 13.0950),  # St. Peter am Hart (Innviertel)
    "324913": (47.8880, 14.1320),  # Obermicheldorf (Kremstal)
}


@dataclass
class ZrxpSeriesBlock:
    sanr: str
    sname: str
    cname: str = "GWS"
    unit: str = "m"
    tz_offset_hours: int = 1
    invalid_value: float = -777.0
    points: list[tuple[datetime, float]] = field(default_factory=list)


def _parse_tz_offset(raw_tz: str) -> int:
    match = re.search(r"UTC\s*([+-]\d+)", raw_tz.upper())
    if match:
        return int(match.group(1))
    return 1


def parse_zrxp(content: bytes) -> list[ZrxpSeriesBlock]:
    """Parse KISTERS WISKI ZRXP export files (CP1252 encoded) into structured series blocks."""
    text = content.decode("cp1252", errors="replace")
    blocks: list[ZrxpSeriesBlock] = []
    current: ZrxpSeriesBlock | None = None

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        if line.startswith("#"):
            tokens = [tok for tok in line[1:].split("|*|") if tok]
            for tok in tokens:
                if tok.startswith("SANR"):
                    sanr = tok[4:].strip()
                    current = ZrxpSeriesBlock(sanr=sanr, sname=sanr)
                    blocks.append(current)
                elif current is not None:
                    if tok.startswith("SNAME"):
                        current.sname = tok[5:].strip()
                    elif tok.startswith("CNAME"):
                        current.cname = tok[5:].strip()
                    elif tok.startswith("CUNIT"):
                        current.unit = tok[5:].strip()
                    elif tok.startswith("TZ"):
                        current.tz_offset_hours = _parse_tz_offset(tok[2:])
                    elif tok.startswith("RINVAL"):
                        try:
                            current.invalid_value = float(tok[6:].strip())
                        except ValueError:
                            pass
            continue

        if current is None:
            continue

        parts = line.split()
        if len(parts) < 2:
            continue
        ts_raw, val_raw = parts[0], parts[1]
        if len(ts_raw) != 14 or not ts_raw.isdigit():
            continue
        try:
            val = float(val_raw)
        except ValueError:
            continue
        if abs(val - current.invalid_value) < 1e-6:
            continue

        tz = timezone(timedelta(hours=current.tz_offset_hours))
        dt = datetime.strptime(ts_raw, "%Y%m%d%H%M%S").replace(tzinfo=tz).astimezone(UTC)
        current.points.append((dt, val))

    return blocks


class HydroOoeConnector:
    """Live Upper Austria groundwater connector consuming Land OÖ WISKI ZRXP Open Data."""

    provider_id = "hydro_ooe"
    dataset_id = "HDOOE_Export_GWS.zrxp"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        zrxp_url: str = OOE_GWS_ZRXP_URL,
        coord_lookup: dict[str, tuple[float, float, str | None]] | None = None,
    ) -> None:
        self._http = http_client or ResilientHttpClient(timeout=30.0)
        self._zrxp_url = zrxp_url
        self._coord_lookup = coord_lookup
        self._cached_blocks: list[ZrxpSeriesBlock] | None = None

    def _load_blocks(self) -> list[ZrxpSeriesBlock]:
        response = self._http.get(self._zrxp_url, headers={"Accept": "text/plain, */*"})
        return parse_zrxp(response.content)

    def _resolve_coord_lookup(self) -> dict[str, tuple[float, float, str | None]]:
        if self._coord_lookup is not None:
            return self._coord_lookup
        try:
            ehyd = EhydNationalConnector(http_client=self._http)
            self._coord_lookup = ehyd.fetch_hzb_coordinate_index("i000501:messstellen_gw")
        except Exception as exc:
            logger.warning("Could not load LFRZ HZB coordinate index (%s); using OÖ fallback", exc)
            self._coord_lookup = {}
        return self._coord_lookup

    def fetch_stations(self) -> list[StationRecord]:
        self._cached_blocks = self._load_blocks()
        coords_index = self._resolve_coord_lookup()
        stations: list[StationRecord] = []
        seen: set[str] = set()

        for block in self._cached_blocks:
            if block.sanr in seen:
                continue
            lat_lon: tuple[float, float] | None = None
            if block.sanr in coords_index:
                lat_lon = (coords_index[block.sanr][0], coords_index[block.sanr][1])
            elif block.sanr in OOE_FALLBACK_COORDS:
                lat_lon = OOE_FALLBACK_COORDS[block.sanr]
            if lat_lon is None:
                continue

            seen.add(block.sanr)
            stations.append(
                StationRecord(
                    station_id=f"{self.provider_id}:{block.sanr}",
                    provider=self.provider_id,
                    external_id=block.sanr,
                    name=block.sname,
                    bundesland="Oberösterreich",
                    latitude=lat_lon[0],
                    longitude=lat_lon[1],
                    parameters=[CanonicalParameter.GW_LEVEL_M_ASL.value],
                    is_active=True,
                    metadata={
                        "hzb_number": block.sanr,
                        "station_type": "groundwater",
                        "source_format": "WISKI-ZRXP",
                        "portal_url": "https://hydro.ooe.gv.at/",
                    },
                )
            )
        return stations

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        blocks = self._cached_blocks if self._cached_blocks is not None else self._load_blocks()
        valid_ids = {s.station_id for s in stations}
        observations: list[ObservationRecord] = []

        for block in blocks:
            station_id = f"{self.provider_id}:{block.sanr}"
            if valid_ids and station_id not in valid_ids:
                continue
            # Keep last 24 hourly readings per sync to preserve recent trend cleanly
            for ts, val in block.points[-24:]:
                observations.append(
                    ObservationRecord(
                        station_id=station_id,
                        observed_at=ts,
                        parameter_code=CanonicalParameter.GW_LEVEL_M_ASL.value,
                        value=val,
                        unit="m ü. A.",
                        quality_flag="raw",
                        provenance_tier=ProvenanceTier.OBSERVED,
                    )
                )
        return observations
