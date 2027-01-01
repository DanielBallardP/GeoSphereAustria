from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from app.ingestion.http_client import ResilientHttpClient
from app.ingestion.hydro.crs import mgi_gk_to_wgs84
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

TIROL_GWA_CSV_URL = "https://hydro.tirol.gv.at/ogd/OGD_GWA.csv"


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


class HydroTirolConnector:
    """Live Tyrol groundwater adapter parsing OGD_GWA.csv (EPSG:31257 -> WGS84)."""

    provider_id = "hydro_tirol"
    dataset_id = "OGD_GWA.csv"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        csv_url: str = TIROL_GWA_CSV_URL,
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

            mp_height = _parse_float(row.get("Messpunkthöhe"))
            gw_body = (row.get("Grundwasserkörper") or "").strip() or None
            by_hzb[hzb] = StationRecord(
                station_id=f"{self.provider_id}:{hzb}",
                provider=self.provider_id,
                external_id=hzb,
                name=(row.get("Stationsname") or hzb).strip(),
                bundesland="Tirol",
                latitude=lat,
                longitude=lon,
                elevation_m=mp_height,
                parameters=[
                    CanonicalParameter.GW_DEPTH_M.value,
                    CanonicalParameter.GW_LEVEL_M_ASL.value,
                ],
                is_active=True,
                metadata={
                    "hzb_number": hzb,
                    "station_type": "groundwater",
                    "groundwater_body_name": gw_body,
                    "source_epsg": epsg,
                    "portal_url": "https://hydro.tirol.gv.at/",
                },
            )
        return list(by_hzb.values())

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        rows = self._cached_rows if self._cached_rows is not None else self._load_rows()
        valid_ids = {s.station_id for s in stations}
        observations: list[ObservationRecord] = []

        for row in rows:
            hzb = (row.get("Stationsnummer") or "").strip()
            station_id = f"{self.provider_id}:{hzb}"
            if valid_ids and station_id not in valid_ids:
                continue

            ts = _parse_tirol_iso(row.get("Zeitstempel in ISO8601") or "")
            raw_val = _parse_float(row.get("Wert"))
            if ts is None or raw_val is None:
                continue

            unit_raw = (row.get("Einheit") or "cm").strip().lower()
            depth_m = round(raw_val / 100.0, 3) if unit_raw == "cm" else round(raw_val, 3)
            observations.append(
                ObservationRecord(
                    station_id=station_id,
                    observed_at=ts,
                    parameter_code=CanonicalParameter.GW_DEPTH_M.value,
                    value=depth_m,
                    unit="m",
                    quality_flag="raw",
                    provenance_tier=ProvenanceTier.OBSERVED,
                )
            )

            mp_height = _parse_float(row.get("Messpunkthöhe"))
            if mp_height is not None:
                observations.append(
                    ObservationRecord(
                        station_id=station_id,
                        observed_at=ts,
                        parameter_code=CanonicalParameter.GW_LEVEL_M_ASL.value,
                        value=round(mp_height - depth_m, 3),
                        unit="m ü. A.",
                        quality_flag="raw",
                        provenance_tier=ProvenanceTier.OBSERVED,
                    )
                )

        return observations
