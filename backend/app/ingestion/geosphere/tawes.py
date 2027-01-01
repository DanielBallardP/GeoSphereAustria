from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.ingestion.http_client import ResilientHttpClient
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

GEOSPHERE_API_BASE = "https://dataset.api.hub.geosphere.at/v1"

# Mapping from GeoSphere TAWES parameter codes -> (canonical_code, normalized_unit)
TAWES_PARAMETER_MAP: dict[str, tuple[CanonicalParameter, str]] = {
    "TL": (CanonicalParameter.TEMP_AIR_C, "°C"),
    "RR": (CanonicalParameter.PRECIP_MM, "mm"),
    "FF": (CanonicalParameter.WIND_SPEED_MS, "m/s"),
    "DD": (CanonicalParameter.WIND_DIR_DEG, "°"),
    "RF": (CanonicalParameter.HUMIDITY_PCT, "%"),
    "SCHNEE": (CanonicalParameter.SNOW_DEPTH_CM, "cm"),
    "GLOW": (CanonicalParameter.SOLAR_RAD_WM2, "W/m²"),
    "P": (CanonicalParameter.PRESSURE_HPA, "hPa"),
}


def _parse_iso_utc(raw_ts: str) -> datetime:
    dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _chunked(items: list[str], size: int) -> list[list[str]]:
    return [items[i : i + size] for i in range(0, len(items), size)]


class TawesConnector:
    """Connector for GeoSphere Austria's TAWES 10-minute automated weather station network."""

    provider_id = "geosphere_tawes"
    dataset_id = "tawes-v1-10min"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        api_base: str = GEOSPHERE_API_BASE,
        batch_size: int = 50,
    ) -> None:
        self._http = http_client or ResilientHttpClient()
        self._api_base = api_base.rstrip("/")
        self._batch_size = batch_size

    @property
    def _current_url(self) -> str:
        return f"{self._api_base}/station/current/{self.dataset_id}"

    @property
    def _historical_url(self) -> str:
        return f"{self._api_base}/station/historical/{self.dataset_id}"

    def fetch_stations(self) -> list[StationRecord]:
        payload = self._http.get_json(f"{self._current_url}/metadata")
        canonical_params = [param.value for param, _ in TAWES_PARAMETER_MAP.values()]
        stations: list[StationRecord] = []

        for raw in payload.get("stations", []):
            lat = raw.get("lat")
            lon = raw.get("lon")
            ext_id = str(raw.get("id", "")).strip()
            if not ext_id or lat is None or lon is None:
                continue
            stations.append(
                StationRecord(
                    station_id=f"{self.provider_id}:{ext_id}",
                    provider=self.provider_id,
                    external_id=ext_id,
                    name=str(raw.get("name", ext_id)).strip(),
                    bundesland=raw.get("state"),
                    latitude=float(lat),
                    longitude=float(lon),
                    elevation_m=(
                        float(raw["altitude"]) if raw.get("altitude") is not None else None
                    ),
                    parameters=canonical_params,
                    is_active=bool(raw.get("is_active", True)),
                    metadata={
                        "type": raw.get("type"),
                        "has_sunshine": raw.get("has_sunshine"),
                        "has_global_radiation": raw.get("has_global_radiation"),
                        "valid_from": raw.get("valid_from"),
                    },
                )
            )
        return stations

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        if not stations:
            return []

        station_ids = [s.external_id for s in stations]
        param_codes = ",".join(TAWES_PARAMETER_MAP.keys())
        observations: list[ObservationRecord] = []

        for batch in _chunked(station_ids, self._batch_size):
            payload = self._http.get_json(
                self._current_url,
                params={
                    "parameters": param_codes,
                    "station_ids": ",".join(batch),
                },
            )
            observations.extend(self.parse_geojson_observations(payload))

        return observations

    def fetch_historical_observations(
        self,
        external_station_ids: list[str],
        start: datetime,
        end: datetime,
        parameters: list[str] | None = None,
    ) -> list[ObservationRecord]:
        param_codes = ",".join(parameters or list(TAWES_PARAMETER_MAP.keys()))
        payload = self._http.get_json(
            self._historical_url,
            params={
                "parameters": param_codes,
                "station_ids": ",".join(external_station_ids),
                "start": start.astimezone(UTC).strftime("%Y-%m-%dT%H:%M"),
                "end": end.astimezone(UTC).strftime("%Y-%m-%dT%H:%M"),
            },
        )
        return self.parse_geojson_observations(payload)

    def parse_geojson_observations(self, payload: dict[str, Any]) -> list[ObservationRecord]:
        raw_timestamps = payload.get("timestamps", [])
        parsed_timestamps = [_parse_iso_utc(ts) for ts in raw_timestamps]
        results: list[ObservationRecord] = []

        for feature in payload.get("features", []):
            props = feature.get("properties", {})
            ext_id = str(props.get("station", "")).strip()
            if not ext_id:
                continue
            station_id = f"{self.provider_id}:{ext_id}"
            raw_params = props.get("parameters", {})

            for raw_code, (canonical_param, canonical_unit) in TAWES_PARAMETER_MAP.items():
                param_block = raw_params.get(raw_code)
                if not param_block:
                    continue
                values = param_block.get("data", [])
                for ts, val in zip(parsed_timestamps, values, strict=False):
                    if val is None:
                        continue
                    try:
                        numeric = float(val)
                    except (TypeError, ValueError):
                        continue
                    results.append(
                        ObservationRecord(
                            station_id=station_id,
                            observed_at=ts,
                            parameter_code=canonical_param.value,
                            value=numeric,
                            unit=canonical_unit,
                            quality_flag="raw",
                            provenance_tier=ProvenanceTier.OBSERVED,
                        )
                    )
        return results
