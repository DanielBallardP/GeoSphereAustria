from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.ingestion.http_client import ResilientHttpClient
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

KTN_GW_GEOJSON_URL = "https://info.ktn.gv.at/asp/hydro/daten/json/hdkaernten_grundwasser.json"


def _parse_iso(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(str(raw).strip().replace("Z", "+00:00"))
        return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
    except ValueError:
        return None


class HydroKaerntenConnector:
    """Live Carinthia groundwater GeoJSON adapter consuming info.ktn.gv.at Open Data."""

    provider_id = "hydro_kaernten"
    dataset_id = "hdkaernten_grundwasser.json"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        geojson_url: str = KTN_GW_GEOJSON_URL,
    ) -> None:
        self._http = http_client or ResilientHttpClient(timeout=30.0)
        self._geojson_url = geojson_url
        self._cached_features: list[dict[str, Any]] | None = None

    def _load_features(self) -> list[dict[str, Any]]:
        payload = self._http.get_json(self._geojson_url)
        return list(payload.get("features", []))

    def fetch_stations(self) -> list[StationRecord]:
        self._cached_features = self._load_features()
        stations: list[StationRecord] = []

        for feat in self._cached_features:
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or []
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or props.get("id") or "").strip()
            if not hzb or len(coords) < 2:
                continue

            gok = props.get("gok")
            elevation = float(gok) if isinstance(gok, (int, float)) else None
            stations.append(
                StationRecord(
                    station_id=f"{self.provider_id}:{hzb}",
                    provider=self.provider_id,
                    external_id=hzb,
                    name=str(props.get("name") or hzb).strip(),
                    bundesland="Kärnten",
                    latitude=float(coords[1]),
                    longitude=float(coords[0]),
                    elevation_m=elevation,
                    parameters=[
                        CanonicalParameter.GW_LEVEL_M_ASL.value,
                        CanonicalParameter.GW_DEPTH_M.value,
                    ],
                    is_active=True,
                    metadata={
                        "hzb_number": hzb,
                        "station_type": "groundwater",
                        "river_basin": props.get("flussgebiet"),
                        "portal_url": "https://hydrographie.ktn.gv.at/",
                    },
                )
            )
        return stations

    def fetch_current_observations(
        self, stations: list[StationRecord]
    ) -> list[ObservationRecord]:
        features = (
            self._cached_features if self._cached_features is not None else self._load_features()
        )
        valid_ids = {s.station_id for s in stations}
        observations: list[ObservationRecord] = []

        for feat in features:
            props = feat.get("properties") or {}
            hzb = str(props.get("hzbnr") or props.get("id") or "").strip()
            station_id = f"{self.provider_id}:{hzb}"
            if valid_ids and station_id not in valid_ids:
                continue

            gws = props.get("letzter_wert_gws")
            ts = _parse_iso(props.get("letzter_wert_gws_date"))
            if not isinstance(gws, (int, float)) or ts is None:
                continue

            observations.append(
                ObservationRecord(
                    station_id=station_id,
                    observed_at=ts,
                    parameter_code=CanonicalParameter.GW_LEVEL_M_ASL.value,
                    value=float(gws),
                    unit="m ü. A.",
                    quality_flag="raw",
                    provenance_tier=ProvenanceTier.OBSERVED,
                )
            )

            gok = props.get("gok")
            if isinstance(gok, (int, float)):
                depth_m = round(float(gok) - float(gws), 3)
                if depth_m >= 0:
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

        return observations
