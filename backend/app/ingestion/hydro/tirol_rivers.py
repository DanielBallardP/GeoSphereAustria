from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from app.ingestion.http_client import ResilientHttpClient
from app.ingestion.hydro.crs import mgi_gk_to_wgs84
from app.models.hydro import RiverFloodTier, RiverTrend
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

TIROL_RIVER_W_CSV_URL = "https://hydro.tirol.gv.at/ogd/OGD_W.csv"


def _parse_tirol_iso(raw: str) -> datetime | None:
    text = raw.strip()
    if not text:
        return None
    try:
        dt = datetime.fromisoformat(text)
        return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
    except ValueError:
        return None


def _parse_float(raw: str | None) -> float | None:
    if raw is None:
        return None
    cleaned = raw.strip().replace(",", ".")
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


class HydroTirolRiverConnector:
    """Live Tyrol 15-min river water-level (W cm) adapter parsing OGD_W.csv (EPSG:31257)."""

    provider_id = "hydro_tirol_rivers"
    dataset_id = "OGD_W.csv"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        csv_url: str = TIROL_RIVER_W_CSV_URL,
    ) -> None:
        self._http = http_client or ResilientHttpClient(timeout=30.0)
        self._csv_url = csv_url
        self._cached_rows: list[dict[str, str]] | None = None

    def _load_rows(self) -> list[dict[str, str]]:
        response = self._http.get(self._csv_url, headers={"Accept": "text/csv, */*"})
        text = response.content.decode("cp1252", errors="replace")
        reader = csv.DictReader(io.StringIO(text), delimiter=";")
        return list(reader)

    def fetch_stations(self) -> list[StationRecord]:
        self._cached_rows = self._load_rows()
        by_hzb: dict[str, StationRecord] = {}

        for row in self._cached_rows:
            hzb = (row.get("Stationsnummer") or "").strip()
            if not hzb or hzb in by_hzb:
                continue
            easting = _parse_float(row.get("Rechtswert"))
            northing = _parse_float(row.get("Hochwert"))
            epsg = (row.get("EPSG-Code") or "EPSG:31257").strip()
            if easting is None or northing is None:
                continue
            try:
                lat, lon = mgi_gk_to_wgs84(easting, northing, epsg)
            except ValueError:
                continue

            elevation = _parse_float(row.get("Seehöhe"))
            waterbody = (row.get("Gewässer") or "").strip() or "Fließgewässer"
            by_hzb[hzb] = StationRecord(
                station_id=f"{self.provider_id}:{hzb}",
                provider=self.provider_id,
                external_id=hzb,
                name=(row.get("Stationsname") or hzb).strip(),
                bundesland="Tirol",
                latitude=lat,
                longitude=lon,
                elevation_m=elevation,
                parameters=[CanonicalParameter.RIVER_LEVEL_CM.value],
                is_active=True,
                metadata={
                    "hzb_number": hzb,
                    "station_type": "surface_water",
                    "waterbody": waterbody,
                    "flood_tier": RiverFloodTier.MEAN_WATER.value,
                    "trend": RiverTrend.NORMAL.value,
                    "source_epsg": epsg,
                    "detail_url": "https://hydro.tirol.gv.at/",
                },
            )
        return list(by_hzb.values())

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        rows = self._cached_rows if self._cached_rows is not None else self._load_rows()
        valid_ids = {s.station_id for s in stations}

        # Keep latest 4 readings per station (last hour of 15-min data) to keep memory lean
        latest_by_station: dict[str, list[ObservationRecord]] = {}
        for row in rows:
            hzb = (row.get("Stationsnummer") or "").strip()
            station_id = f"{self.provider_id}:{hzb}"
            if valid_ids and station_id not in valid_ids:
                continue
            ts = _parse_tirol_iso(row.get("Zeitstempel in ISO8601") or "")
            val = _parse_float(row.get("Wert"))
            if ts is None or val is None:
                continue
            latest_by_station.setdefault(station_id, []).append(
                ObservationRecord(
                    station_id=station_id,
                    observed_at=ts,
                    parameter_code=CanonicalParameter.RIVER_LEVEL_CM.value,
                    value=val,
                    unit=(row.get("Einheit") or "cm").strip(),
                    quality_flag="raw",
                    provenance_tier=ProvenanceTier.OBSERVED,
                )
            )

        observations: list[ObservationRecord] = []
        for series in latest_by_station.values():
            series.sort(key=lambda o: o.observed_at)
            observations.extend(series[-4:])
        return observations
