from datetime import UTC, datetime

import httpx
from fastapi.testclient import TestClient

from app.db.repository import InMemoryTelemetryRepository
from app.ingestion.base import ConnectorRegistry, run_station_sync
from app.ingestion.http_client import ResilientHttpClient
from app.ingestion.hydro.crs import mgi_gk_to_wgs84
from app.ingestion.hydro.ehyd import EhydNationalConnector, map_ehyd_farbcode
from app.ingestion.hydro.kaernten import HydroKaerntenConnector
from app.ingestion.hydro.ooe import HydroOoeConnector, parse_zrxp
from app.ingestion.hydro.tirol import HydroTirolConnector
from app.main import create_app
from app.models.hydro import GroundwaterStatusClass, MonthlyBaseline
from app.services.hydro_analytics import (
    build_groundwater_body_features,
    classify_groundwater_status,
)
from app.services.runtime import get_connector_registry, get_telemetry_repository

SAMPLE_OOE_ZRXP = (
    "#ZRXPVERSION2300.100|*|ZRXPCREATORKiIOSystem|\n"
    "#SANR307777|*|SNAMEMarchtrenk Br. 21.9|*|CNRGWLVL|*|CNAMEGWS|*|\n"
    "#TZUTC+1|*|RINVAL-777|*|\n"
    "#CUNITm|*|\n"
    "#LAYOUT(timestamp,value,status)|*|\n"
    "20270101050000 -777 255\n"
    "20270101060000 301.42 140\n"
    "20270101070000 301.45 140\n"
    "#SANR307371|*|SNAMEStraß|*|CNRGWLVL|*|CNAMEGWS|*|\n"
    "#TZUTC+1|*|RINVAL-777|*|\n"
    "20270101070000 258.64 140\n"
).encode("cp1252")

SAMPLE_TIROL_CSV = (
    "Stationsname;Stationsnummer;Grundwasserkörper;Parameter;Zeitstempel in ISO8601;"
    "Wert;Einheit;Messpunkthöhe;Rechtswert;Hochwert;EPSG-Code\n"
    "Achenkirch Bl 10;360669;Achental;GWA;2027-01-01T05:00:00+0100;392.0;cm;"
    "897.55;253120.32;267724.18;EPSG:31257\n"
).encode("cp1252")

SAMPLE_KTN_GEOJSON = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [13.624451, 46.728138]},
            "properties": {
                "name": "Aifersdorf BL622",
                "id": 2002307,
                "hzbnr": 339002,
                "flussgebiet": "Obere Drau",
                "gok": 512.35,
                "letzter_wert_gws": 511.10,
                "letzter_wert_gws_date": "2027-01-01T05:00:00+01:00",
            },
        }
    ],
}

SAMPLE_EHYD_GW = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [14.1112, 48.1912]},
            "properties": {
                "hzbnr": 307777,
                "messstelle": "Marchtrenk Br. 21.9",
                "wert": 301.40,
                "zeitpunkt": "2026-12-31",
                "bundesland": "Oberösterreich",
                "farbcode": "#FE9A2E",
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [16.68, 48.24]},
            "properties": {
                "hzbnr": 300012,
                "messstelle": "Marchfeld Testbr.",
                "wert": 148.20,
                "zeitpunkt": "2026-12-31",
                "bundesland": "Niederösterreich",
                "farbcode": "#FF0000",
            },
        },
    ],
}

SAMPLE_EHYD_PEGEL = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [14.0289, 48.1654]},
            "properties": {
                "hzbnr": 205419,
                "messstelle": "Wels-Lichtenegg",
                "wert": 84.5,
                "einheit": "m³/s",
                "zeitpunkt": "2027-01-01T21:00:00+01:00",
                "hydrodienst": "Oberösterreich",
                "gewaesser": "Traun",
                "parameter": "Q",
            },
        }
    ],
}


def test_austrian_mgi_gk_to_wgs84_accuracy() -> None:
    # Ground truth directly from Land Kärnten official dual-coordinate feature (Aifersdorf BL622)
    lat, lon = mgi_gk_to_wgs84(472306.0, 176586.0, "EPSG:31258")
    assert abs(lat - 46.728138) < 0.0001
    assert abs(lon - 13.624451) < 0.0001

    # Ground truth Tirol Achenkirch (EPSG:31257 -> northern Tyrol ~47.50N, 11.71E)
    t_lat, t_lon = mgi_gk_to_wgs84(253120.32, 267724.18, "EPSG:31257")
    assert 47.45 < t_lat < 47.55
    assert 11.65 < t_lon < 11.75


def test_ooe_zrxp_tirol_csv_kaernten_geojson_and_ehyd_adapters() -> None:
    # 1. OÖ ZRXP parser (CP1252 Umlaut/ß + -777 sentinel filtering + UTC+1 -> UTC)
    blocks = parse_zrxp(SAMPLE_OOE_ZRXP)
    assert len(blocks) == 2
    assert blocks[0].sanr == "307777"
    assert len(blocks[0].points) == 2
    assert blocks[0].points[-1] == (datetime(2027, 1, 1, 6, 0, tzinfo=UTC), 301.45)
    assert blocks[1].sname == "Straß"

    # 2. Run all 4 mocked connectors into shared TelemetryRepository
    repo = InMemoryTelemetryRepository()

    def ooe_handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=SAMPLE_OOE_ZRXP)

    ooe_conn = HydroOoeConnector(
        http_client=ResilientHttpClient(
            backoff_base=0.0, client=httpx.Client(transport=httpx.MockTransport(ooe_handler))
        ),
        coord_lookup={
            "307777": (48.1912, 14.1112, "Marchtrenk"),
            "307371": (48.273, 14.541, "Straß"),
        },
    )
    assert run_station_sync(ooe_conn, repo).status == "ok"

    def tirol_handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=SAMPLE_TIROL_CSV)

    tirol_conn = HydroTirolConnector(
        http_client=ResilientHttpClient(
            backoff_base=0.0, client=httpx.Client(transport=httpx.MockTransport(tirol_handler))
        )
    )
    tirol_run = run_station_sync(tirol_conn, repo)
    assert tirol_run.status == "ok"
    assert tirol_run.stations_upserted == 1
    tirol_st = repo.list_stations(provider="hydro_tirol")[0]
    assert tirol_st[1]["gw_depth_m"].value == 3.92
    assert tirol_st[1]["gw_level_m_asl"].value == 893.63

    def ktn_handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=SAMPLE_KTN_GEOJSON)

    ktn_conn = HydroKaerntenConnector(
        http_client=ResilientHttpClient(
            backoff_base=0.0, client=httpx.Client(transport=httpx.MockTransport(ktn_handler))
        )
    )
    ktn_run = run_station_sync(ktn_conn, repo)
    assert ktn_run.status == "ok"
    ktn_st = repo.list_stations(provider="hydro_kaernten")[0]
    assert ktn_st[1]["gw_level_m_asl"].value == 511.10
    assert ktn_st[1]["gw_depth_m"].value == 1.25

    def ehyd_handler(req: httpx.Request) -> httpx.Response:
        tn = req.url.params.get("typeNames", "")
        if "grundwasser" in tn:
            return httpx.Response(200, json=SAMPLE_EHYD_GW)
        return httpx.Response(200, json=SAMPLE_EHYD_PEGEL)

    ehyd_conn = EhydNationalConnector(
        http_client=ResilientHttpClient(
            backoff_base=0.0, client=httpx.Client(transport=httpx.MockTransport(ehyd_handler))
        )
    )
    ehyd_run = run_station_sync(ehyd_conn, repo)
    assert ehyd_run.status == "ok"
    assert ehyd_run.stations_upserted == 3

    # Verify HZB deduplication in Welser Heide (307777 appears in both OÖ and eHYD -> 1 station!)
    bodies = {b.id: b for b in build_groundwater_body_features(repo)}
    welser = bodies["welser_heide"].properties
    assert welser.station_count == 1
    assert welser.stations[0].provider == "hydro_ooe"
    assert welser.stations[0].gw_level_m_asl == 301.45
    assert welser.status_class == GroundwaterStatusClass.LOW

    marchfeld = bodies["marchfeld"].properties
    assert marchfeld.station_count == 1
    assert marchfeld.status_class == GroundwaterStatusClass.VERY_LOW

    # Karst systems explicitly disallow 2D spatial surface interpolation
    assert bodies["dachstein_karst"].properties.interpolation_allowed is False


def test_groundwater_percentile_classification_and_hydro_api() -> None:
    baseline = MonthlyBaseline(
        station_id="hydro_ooe:307777",
        parameter_code="gw_level_m_asl",
        calendar_month=1,
        p10=300.5,
        p25=301.0,
        p50=301.5,
        p75=302.0,
        p90=302.5,
        mean_value=301.5,
        unit="m ü. A.",
    )
    assert classify_groundwater_status(300.2, baseline) == (GroundwaterStatusClass.VERY_LOW, -130.0)
    assert classify_groundwater_status(300.8, baseline) == (GroundwaterStatusClass.LOW, -70.0)
    assert classify_groundwater_status(301.5, baseline) == (GroundwaterStatusClass.NORMAL, 0.0)
    assert classify_groundwater_status(302.2, baseline) == (GroundwaterStatusClass.HIGH, 70.0)
    assert classify_groundwater_status(302.8, baseline) == (GroundwaterStatusClass.VERY_HIGH, 130.0)
    assert map_ehyd_farbcode("#FE9A2E") == GroundwaterStatusClass.LOW

    repo = InMemoryTelemetryRepository()
    registry = ConnectorRegistry()
    registry.register(HydroOoeConnector())

    app = create_app()
    app.dependency_overrides[get_telemetry_repository] = lambda: repo
    app.dependency_overrides[get_connector_registry] = lambda: registry
    client = TestClient(app)

    bodies_resp = client.get("/api/v1/hydro/groundwater-bodies", params={"aquifer_type": "porous"})
    assert bodies_resp.status_code == 200
    assert bodies_resp.json()["total"] >= 10
    assert all(
        f["properties"]["aquifer_type"] == "porous" for f in bodies_resp.json()["features"]
    )

    single_resp = client.get("/api/v1/hydro/groundwater-bodies/welser_heide")
    assert single_resp.status_code == 200
    assert single_resp.json()["properties"]["bundesland"] == "Oberösterreich"

    missing_resp = client.get("/api/v1/hydro/groundwater-bodies/nonexistent")
    assert missing_resp.status_code == 404

    providers_resp = client.get("/api/v1/hydro/providers")
    assert providers_resp.status_code == 200
    assert providers_resp.json()["total"] >= 6
