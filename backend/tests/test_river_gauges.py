from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.db.repository import InMemoryTelemetryRepository
from app.ingestion.base import run_station_sync
from app.ingestion.hydro.ehyd import decode_ehyd_gesamtcode
from app.ingestion.hydro.kaernten_rivers import (
    HydroKaerntenRiverConnector,
    classify_discharge_against_kennwerte,
)
from app.ingestion.hydro.tirol_rivers import HydroTirolRiverConnector
from app.main import create_app
from app.models.hydro import RiverFloodTier, RiverTrend
from app.services.river_gauges import build_river_gauge_collection


class _FakeHttp:
    def __init__(self, json_payload: Any = None, raw_bytes: bytes = b"") -> None:
        self._json = json_payload
        self._bytes = raw_bytes

    def get_json(self, _url: str, **_kwargs: Any) -> Any:
        return self._json

    def get(self, _url: str, **_kwargs: Any) -> Any:
        class _Resp:
            def __init__(self, content: bytes) -> None:
                self.content = content

        return _Resp(self._bytes)


def test_decode_ehyd_gesamtcode_flood_tiers_and_trends() -> None:
    assert decode_ehyd_gesamtcode(130) == (RiverFloodTier.LOW_WATER, RiverTrend.NORMAL, False)
    assert decode_ehyd_gesamtcode(230) == (RiverFloodTier.MEAN_WATER, RiverTrend.NORMAL, False)
    assert decode_ehyd_gesamtcode(310) == (RiverFloodTier.ELEVATED, RiverTrend.RISING, False)
    assert decode_ehyd_gesamtcode(410) == (RiverFloodTier.HQ1_WARNING, RiverTrend.RISING, False)
    assert decode_ehyd_gesamtcode(521) == (RiverFloodTier.HQ10_WARNING, RiverTrend.FALLING, True)
    assert decode_ehyd_gesamtcode(600) == (RiverFloodTier.HQ30_WARNING, RiverTrend.STEADY, False)
    assert decode_ehyd_gesamtcode(930) == (RiverFloodTier.UNKNOWN, RiverTrend.NORMAL, False)


def test_kaernten_and_tirol_river_connectors_and_deduplication() -> None:
    ktn_payload = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [13.5235, 46.7743]},
                "properties": {
                    "name": "Amlach",
                    "hzbnr": 213215,
                    "gewaesser": "Drau",
                    "flussgebiet": "Obere Drau",
                    "pnp": 522.78,
                    "letzter_wert_q": 680.0,
                    "letzter_wert_q_date": "2027-01-02T00:00:00+01:00",
                    "letzter_wert_w": 245.0,
                    "letzter_wert_w_date": "2027-01-02T00:00:00+01:00",
                    "letzter_wert_wt": 4.9,
                    "letzter_wert_wt_date": "2027-01-02T00:00:00+01:00",
                    "kennwerte": {
                        "mjnq": 30.7,
                        "mq": 132.0,
                        "hq1": 620.0,
                        "hq10": 1040.0,
                        "hq30": 1300.0,
                        "hq100": 1650.0,
                    },
                    "werte": {
                        "abfluss": [
                            {"date": "2027-01-01T23:00:00+01:00", "value": 600.0},
                            {"date": "2027-01-02T00:00:00+01:00", "value": 680.0},
                        ]
                    },
                },
            }
        ],
    }

    tirol_csv = (
        "Stationsname;Stationsnummer;Gewässer;Parameter;Zeitstempel in ISO8601;"
        "Wert;Einheit;Seehöhe;Rechtswert;Hochwert;EPSG-Code\n"
        "Außervillgraten;212225;Winkeltalbach;W;2027-01-01T23:45:00+0100;"
        "24.5;cm;1256.56;310135.93;185196.61;EPSG:31257\n"
    ).encode("cp1252")

    assert (
        classify_discharge_against_kennwerte(680.0, {"mq": 132.0, "hq1": 620.0, "hq10": 1040.0})
        == RiverFloodTier.HQ1_WARNING
    )

    repo = InMemoryTelemetryRepository()
    ktn_conn = HydroKaerntenRiverConnector(http_client=_FakeHttp(json_payload=ktn_payload))  # type: ignore[arg-type]
    tirol_conn = HydroTirolRiverConnector(http_client=_FakeHttp(raw_bytes=tirol_csv))  # type: ignore[arg-type]

    r_ktn = run_station_sync(ktn_conn, repo)
    r_tirol = run_station_sync(tirol_conn, repo)
    assert r_ktn.status == "ok"
    assert r_ktn.stations_upserted == 1
    assert r_ktn.observations_upserted == 3
    assert r_tirol.status == "ok" and r_tirol.stations_upserted == 1

    collection = build_river_gauge_collection(repo=repo)
    assert collection.total == 2
    assert collection.warning_count == 1
    amlach = next(f for f in collection.features if f.properties.name == "Amlach")
    assert amlach.properties.waterbody == "Drau"
    assert amlach.properties.discharge_m3s == 680.0
    assert amlach.properties.river_level_cm == 245.0
    assert amlach.properties.water_temp_c == 4.9
    assert amlach.properties.flood_tier == RiverFloodTier.HQ1_WARNING
    assert amlach.properties.trend == RiverTrend.RISING
    assert amlach.properties.hq100_m3s == 1650.0


def test_river_gauges_endpoint_returns_projected_and_reference_gauges() -> None:
    client = TestClient(create_app())

    res = client.get(
        "/api/v1/hydro/river-gauges",
        params={"year": 2085, "scenario": "gwl_4_0", "season": "summer"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 12
    assert body["time_mode"] == "projection"
    # Summer +4.0°C 2085 should produce low-water drought stress across Austrian rivers
    assert body["by_tier"].get("low_water", 0) >= 6
    assert any(f["properties"]["waterbody"] == "Donau" for f in body["features"])
