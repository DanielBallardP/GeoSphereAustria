from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.ingestion.http_client import ResilientHttpClient
from app.models.hydro import GroundwaterStatusClass
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

LFRZ_HYDRO_WFS_URL = "https://gis.lfrz.gv.at/api/geodata/i000501/wfs"

# Official eHYD/LFRZ groundwater status color palette -> canonical GroundwaterStatusClass
EHYD_FARBCODE_STATUS_MAP: dict[str, GroundwaterStatusClass] = {
    "#FF0000": GroundwaterStatusClass.VERY_LOW,
    "#D92B2B": GroundwaterStatusClass.VERY_LOW,
    "#FE9A2E": GroundwaterStatusClass.LOW,
    "#FFA500": GroundwaterStatusClass.LOW,
    "#FFFF00": GroundwaterStatusClass.LOW,
    "#00FF00": GroundwaterStatusClass.NORMAL,
    "#33CC33": GroundwaterStatusClass.NORMAL,
    "#00B050": GroundwaterStatusClass.NORMAL,
    "#00B0F0": GroundwaterStatusClass.HIGH,
    "#3399FF": GroundwaterStatusClass.HIGH,
    "#0000FF": GroundwaterStatusClass.VERY_HIGH,
    "#0033CC": GroundwaterStatusClass.VERY_HIGH,
}


def _parse_ehyd_timestamp(raw: str | None) -> datetime | None:
    if not raw:
        return None
    text = str(raw).strip()
    if not text:
        return None
    try:
        if len(text) == 10 and text[4] == "-" and text[7] == "-":
            return datetime.fromisoformat(f"{text}T00:00:00+00:00")
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
    except ValueError:
        return None


def map_ehyd_farbcode(farbcode: str | None) -> GroundwaterStatusClass:
    if not farbcode:
        return GroundwaterStatusClass.UNKNOWN
    return EHYD_FARBCODE_STATUS_MAP.get(farbcode.strip().upper(), GroundwaterStatusClass.UNKNOWN)


class EhydNationalConnector:
    """National Austrian hydrography & groundwater backbone via BMLUK/LFRZ WFS (all 9 states)."""

    provider_id = "ehyd_national"
    dataset_id = "i000501:grundwasser_aktuell+pegel_aktuell"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        wfs_url: str = LFRZ_HYDRO_WFS_URL,
    ) -> None:
        self._http = http_client or ResilientHttpClient(timeout=30.0)
        self._wfs_url = wfs_url
        self._cached_gw_features: list[dict[str, Any]] | None = None
        self._cached_pegel_features: list[dict[str, Any]] | None = None

    def _fetch_wfs_geojson(self, type_name: str) -> list[dict[str, Any]]:
        payload = self._http.get_json(
            self._wfs_url,
            params={
                "service": "WFS",
                "version": "2.0.0",
                "request": "GetFeature",
                "typeNames": type_name,
                "outputFormat": "application/json",
                "srsName": "EPSG:4326",
            },
        )
        return list(payload.get("features", []))

    def fetch_hzb_coordinate_index(
        self, type_name: str = "i000501:messstellen_gw"
    ) -> dict[str, tuple[float, float, str | None]]:
        """Return {hzbnr: (lat, lon, name)} lookup for enriching ZRXP provincial feeds."""
        index: dict[str, tuple[float, float, str | None]] = {}
        for feat in self._fetch_wfs_geojson(type_name):
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or "").strip()
            if hzb and len(coords) >= 2:
                index[hzb] = (float(coords[1]), float(coords[0]), props.get("name"))
        return index

    def fetch_stations(self) -> list[StationRecord]:
        self._cached_gw_features = self._fetch_wfs_geojson("i000501:grundwasser_aktuell")
        self._cached_pegel_features = self._fetch_wfs_geojson("i000501:pegel_aktuell")

        by_hzb: dict[str, StationRecord] = {}

        for feat in self._cached_gw_features:
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or "").strip()
            if not hzb or len(coords) < 2:
                continue
            status_hint = map_ehyd_farbcode(props.get("farbcode"))
            by_hzb[hzb] = StationRecord(
                station_id=f"{self.provider_id}:{hzb}",
                provider=self.provider_id,
                external_id=hzb,
                name=str(props.get("messstelle") or hzb).strip(),
                bundesland=props.get("bundesland"),
                latitude=float(coords[1]),
                longitude=float(coords[0]),
                parameters=[CanonicalParameter.GW_LEVEL_M_ASL.value],
                is_active=True,
                metadata={
                    "hzb_number": hzb,
                    "station_type": "groundwater",
                    "farbcode": props.get("farbcode"),
                    "status_hint": status_hint.value,
                    "detail_url": props.get("internet"),
                },
            )

        for feat in self._cached_pegel_features:
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or "").strip()
            if not hzb or len(coords) < 2:
                continue
            raw_param = str(props.get("parameter") or "").upper()
            canonical = (
                CanonicalParameter.DISCHARGE_M3S.value
                if raw_param == "Q"
                else CanonicalParameter.RIVER_LEVEL_CM.value
            )
            if hzb in by_hzb:
                if canonical not in by_hzb[hzb].parameters:
                    by_hzb[hzb].parameters.append(canonical)
                continue
            by_hzb[hzb] = StationRecord(
                station_id=f"{self.provider_id}:{hzb}",
                provider=self.provider_id,
                external_id=hzb,
                name=str(props.get("messstelle") or hzb).strip(),
                bundesland=props.get("hydrodienst"),
                latitude=float(coords[1]),
                longitude=float(coords[0]),
                parameters=[canonical],
                is_active=True,
                metadata={
                    "hzb_number": hzb,
                    "station_type": "surface_water",
                    "waterbody": props.get("gewaesser"),
                    "detail_url": props.get("internet"),
                },
            )

        return list(by_hzb.values())

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        gw_features = (
            self._cached_gw_features
            if self._cached_gw_features is not None
            else self._fetch_wfs_geojson("i000501:grundwasser_aktuell")
        )
        pegel_features = (
            self._cached_pegel_features
            if self._cached_pegel_features is not None
            else self._fetch_wfs_geojson("i000501:pegel_aktuell")
        )
        valid_ids = {s.station_id for s in stations}
        observations: list[ObservationRecord] = []

        for feat in gw_features:
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or "").strip()
            station_id = f"{self.provider_id}:{hzb}"
            if valid_ids and station_id not in valid_ids:
                continue
            val = props.get("wert")
            ts = _parse_ehyd_timestamp(props.get("zeitpunkt"))
            if val is None or ts is None:
                continue
            observations.append(
                ObservationRecord(
                    station_id=station_id,
                    observed_at=ts,
                    parameter_code=CanonicalParameter.GW_LEVEL_M_ASL.value,
                    value=float(val),
                    unit="m ü. A.",
                    quality_flag="raw",
                    provenance_tier=ProvenanceTier.OBSERVED,
                )
            )

        for feat in pegel_features:
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or "").strip()
            station_id = f"{self.provider_id}:{hzb}"
            if valid_ids and station_id not in valid_ids:
                continue
            val = props.get("wert")
            ts = _parse_ehyd_timestamp(props.get("zeitpunkt"))
            if val is None or ts is None:
                continue
            raw_param = str(props.get("parameter") or "").upper()
            if raw_param == "Q":
                code, unit = CanonicalParameter.DISCHARGE_M3S.value, "m³/s"
            else:
                code, unit = CanonicalParameter.RIVER_LEVEL_CM.value, "cm"
            observations.append(
                ObservationRecord(
                    station_id=station_id,
                    observed_at=ts,
                    parameter_code=code,
                    value=float(val),
                    unit=unit,
                    quality_flag="raw",
                    provenance_tier=ProvenanceTier.OBSERVED,
                )
            )

        return observations
