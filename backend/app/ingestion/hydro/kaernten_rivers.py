from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.ingestion.http_client import ResilientHttpClient
from app.models.hydro import RiverFloodTier, RiverTrend
from app.models.sources import ProvenanceTier
from app.models.telemetry import CanonicalParameter, ObservationRecord, StationRecord

KTN_RIVER_GEOJSON_URL = "https://info.ktn.gv.at/asp/hydro/daten/json/hdkaernten_abfluss.json"


def _parse_iso(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(str(raw).strip().replace("Z", "+00:00"))
        return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)
    except ValueError:
        return None


def classify_discharge_against_kennwerte(
    q_m3s: float | None,
    kennwerte: dict[str, Any] | None,
) -> RiverFloodTier:
    if q_m3s is None or not isinstance(kennwerte, dict):
        return RiverFloodTier.UNKNOWN

    def _f(key: str) -> float | None:
        v = kennwerte.get(key)
        return float(v) if isinstance(v, (int, float)) else None

    hq30 = _f("hq30")
    hq10 = _f("hq10")
    hq1 = _f("hq1")
    mq = _f("mq")
    mjnq = _f("mjnq")

    if hq30 is not None and q_m3s >= hq30:
        return RiverFloodTier.HQ30_WARNING
    if hq10 is not None and q_m3s >= hq10:
        return RiverFloodTier.HQ10_WARNING
    if hq1 is not None and q_m3s >= hq1:
        return RiverFloodTier.HQ1_WARNING
    if mq is not None and q_m3s >= mq * 1.8:
        return RiverFloodTier.ELEVATED
    if mjnq is not None and q_m3s <= mjnq * 1.15:
        return RiverFloodTier.LOW_WATER
    if mq is not None:
        return RiverFloodTier.MEAN_WATER
    return RiverFloodTier.UNKNOWN


def _infer_trend(series: list[dict[str, Any]] | None) -> RiverTrend:
    if not series or len(series) < 2:
        return RiverTrend.NORMAL
    vals = [
        float(pt["value"])
        for pt in series[-6:]
        if isinstance(pt, dict) and isinstance(pt.get("value"), (int, float))
    ]
    if len(vals) < 2:
        return RiverTrend.NORMAL
    delta = vals[-1] - vals[0]
    rel = abs(delta) / max(0.5, abs(vals[0]))
    if rel < 0.03:
        return RiverTrend.STEADY
    return RiverTrend.RISING if delta > 0 else RiverTrend.FALLING


class HydroKaerntenRiverConnector:
    """Live Carinthia river discharge, stage & water temp adapter (with HQ1–HQ100 thresholds)."""

    provider_id = "hydro_kaernten_rivers"
    dataset_id = "hdkaernten_abfluss.json"

    def __init__(
        self,
        http_client: ResilientHttpClient | None = None,
        geojson_url: str = KTN_RIVER_GEOJSON_URL,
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

            kennwerte = props.get("kennwerte") if isinstance(props.get("kennwerte"), dict) else {}
            q_val = props.get("letzter_wert_q")
            q_num = float(q_val) if isinstance(q_val, (int, float)) else None
            flood_tier = classify_discharge_against_kennwerte(q_num, kennwerte)

            werte = props.get("werte") if isinstance(props.get("werte"), dict) else {}
            trend = _infer_trend(werte.get("abfluss"))

            pnp = props.get("pnp")
            elevation = float(pnp) if isinstance(pnp, (int, float)) else None

            params: list[str] = []
            if q_num is not None:
                params.append(CanonicalParameter.DISCHARGE_M3S.value)
            if isinstance(props.get("letzter_wert_w"), (int, float)):
                params.append(CanonicalParameter.RIVER_LEVEL_CM.value)
            if isinstance(props.get("letzter_wert_wt"), (int, float)):
                params.append("water_temp_c")
            if not params:
                params.append(CanonicalParameter.DISCHARGE_M3S.value)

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
                    parameters=params,
                    is_active=True,
                    metadata={
                        "hzb_number": hzb,
                        "station_type": "surface_water",
                        "waterbody": props.get("gewaesser") or "Fließgewässer",
                        "river_basin": props.get("flussgebiet"),
                        "flood_tier": flood_tier.value,
                        "trend": trend.value,
                        "hq1_m3s": kennwerte.get("hq1"),
                        "hq10_m3s": kennwerte.get("hq10"),
                        "hq30_m3s": kennwerte.get("hq30"),
                        "hq100_m3s": kennwerte.get("hq100"),
                        "mq_m3s": kennwerte.get("mq"),
                        "detail_url": props.get("grafik_url") or "https://hydrographie.ktn.gv.at/",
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

            q_val = props.get("letzter_wert_q")
            q_ts = _parse_iso(props.get("letzter_wert_q_date"))
            if isinstance(q_val, (int, float)) and q_ts is not None:
                observations.append(
                    ObservationRecord(
                        station_id=station_id,
                        observed_at=q_ts,
                        parameter_code=CanonicalParameter.DISCHARGE_M3S.value,
                        value=float(q_val),
                        unit="m³/s",
                        quality_flag="raw",
                        provenance_tier=ProvenanceTier.OBSERVED,
                    )
                )

            w_val = props.get("letzter_wert_w")
            w_ts = _parse_iso(props.get("letzter_wert_w_date"))
            if isinstance(w_val, (int, float)) and w_ts is not None:
                observations.append(
                    ObservationRecord(
                        station_id=station_id,
                        observed_at=w_ts,
                        parameter_code=CanonicalParameter.RIVER_LEVEL_CM.value,
                        value=float(w_val),
                        unit="cm",
                        quality_flag="raw",
                        provenance_tier=ProvenanceTier.OBSERVED,
                    )
                )

            wt_val = props.get("letzter_wert_wt")
            wt_ts = _parse_iso(props.get("letzter_wert_wt_date"))
            if isinstance(wt_val, (int, float)) and wt_ts is not None:
                observations.append(
                    ObservationRecord(
                        station_id=station_id,
                        observed_at=wt_ts,
                        parameter_code="water_temp_c",
                        value=float(wt_val),
                        unit="°C",
                        quality_flag="raw",
                        provenance_tier=ProvenanceTier.OBSERVED,
                    )
                )

        return observations
