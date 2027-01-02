from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app
from app.services.regions import locate_admin_region, point_in_austria_official


def test_official_austria_admin_point_in_polygon_and_vienna_enclave() -> None:
    # Vienna enclave inside Lower Austria must resolve to Wien, not Niederösterreich
    bezirk_vienna, state_vienna, iso_vienna = locate_admin_region(16.3738, 48.2082)
    assert state_vienna == "Wien"
    assert iso_vienna == "9"
    assert bezirk_vienna is not None

    # Grieskirchen in Upper Austria
    bezirk_gr, state_gr, iso_gr = locate_admin_region(13.8317, 48.2347)
    assert state_gr == "Oberösterreich"
    assert iso_gr == "4"
    assert bezirk_gr == "Grieskirchen"

    # East Tyrol (Osttirol / Lienz MultiPolygon) must resolve to Tirol
    bezirk_lienz, state_lienz, iso_lienz = locate_admin_region(12.7690, 46.8289)
    assert state_lienz == "Tirol"
    assert iso_lienz == "7"
    assert bezirk_lienz == "Lienz"

    # Point outside Austria (Munich, Germany)
    assert point_in_austria_official(11.58, 48.14) is False
    assert locate_admin_region(11.58, 48.14) == (None, None, None)


def test_region_boundaries_and_climate_summary_endpoints() -> None:
    client = TestClient(create_app())

    states_res = client.get("/api/v1/regions/bundeslaender")
    assert states_res.status_code == 200
    assert "max-age=3600" in states_res.headers.get("cache-control", "")
    assert len(states_res.json()["features"]) == 9

    bezirke_res = client.get("/api/v1/regions/bezirke")
    assert bezirke_res.status_code == 200
    assert len(bezirke_res.json()["features"]) == 117

    sum_1991 = client.get(
        "/api/v1/regions/summary",
        params={"year": 1991, "scenario": "gwl_2_0", "season": "annual"},
    )
    sum_2085 = client.get(
        "/api/v1/regions/summary",
        params={"year": 2085, "scenario": "gwl_4_0", "season": "summer"},
    )
    assert sum_1991.status_code == 200
    assert sum_2085.status_code == 200
    assert "max-age=900" in sum_2085.headers.get("cache-control", "")

    f_1991 = {f["properties"]["name"]: f["properties"] for f in sum_1991.json()["features"]}
    f_2085 = {f["properties"]["name"]: f["properties"] for f in sum_2085.json()["features"]}
    assert len(f_2085) == 9
    assert (
        f_2085["Oberösterreich"]["temp_anomaly_c"]
        > f_1991["Oberösterreich"]["temp_anomaly_c"] + 3.0
    )
    assert f_2085["Burgenland"]["risk_level"] == "severe"


def test_all_austria_gemeinden_and_plz_search_and_reverse_geocoding() -> None:
    client = TestClient(create_app())

    # Exact 4-digit PLZ search -> Grieskirchen (4710) ranked first
    plz_res = client.get("/api/v1/regions/gemeinden/search", params={"q": "4710"})
    assert plz_res.status_code == 200
    assert "max-age=3600" in plz_res.headers.get("cache-control", "")
    plz_body = plz_res.json()
    assert plz_body["total_indexed"] >= 2090
    assert plz_body["results"][0]["name"] == "Grieskirchen"
    assert "4710" in plz_body["results"][0]["plz"]

    # Small municipality + umlaut folding ('Soelden' -> 'Sölden', 'Bad Schallerbach')
    soelden_res = client.get("/api/v1/regions/gemeinden/search", params={"q": "Soelden"})
    assert soelden_res.status_code == 200
    assert soelden_res.json()["results"][0]["name"] == "Sölden"
    assert "6450" in soelden_res.json()["results"][0]["plz"]

    schaller_res = client.get("/api/v1/regions/gemeinden/search", params={"q": "4701"})
    assert schaller_res.status_code == 200
    names_4701 = [r["name"] for r in schaller_res.json()["results"]]
    assert "Bad Schallerbach" in names_4701

    # Vienna district PLZ (1010 -> Wien-Innere Stadt)
    vienna_res = client.get("/api/v1/regions/gemeinden/search", params={"q": "1010"})
    assert vienna_res.status_code == 200
    assert any("Innere Stadt" in r["name"] for r in vienna_res.json()["results"])

    # Reverse geocoding via /api/v1/inspect resolves small town Bad Schallerbach directly
    insp = client.post(
        "/api/v1/inspect",
        json={"latitude": 48.2391, "longitude": 13.9067, "year": 2050, "scenario": "gwl_2_0"},
    )
    assert insp.status_code == 200
    assert "Bad Schallerbach" in insp.json()["location_label"]
    assert insp.json()["bundesland"] == "Oberösterreich"
