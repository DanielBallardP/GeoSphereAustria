import sys
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.modeling.cube_reader import _load_cube_from_path
from app.modeling.scenarios import (
    austria_temp_anomaly_vs_1991_2020,
    projected_glacier_retention_ratio,
)
from app.models.scenarios import ClimateScenarioId, EnsembleQuantile, SeasonId

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from pipelines.ingest_climate_scenarios import (  # noqa: E402
    build_compact_cube_payload,
    canonicalize_variable_name,
    write_compact_cube_json,
)

client = TestClient(create_app())


def test_scenarios_catalog_endpoint() -> None:
    resp = client.get("/api/v1/scenarios")
    assert resp.status_code == 200
    body = resp.json()
    assert body["reference_period"] == "1991-2020"
    assert body["historical_min_year"] == 1961
    assert body["projection_max_year"] == 2100
    ids = [s["id"] for s in body["scenarios"]]
    assert ids == ["gwl_1_5", "gwl_2_0", "gwl_3_0", "gwl_4_0"]
    assert len(body["methodology"]) >= 4


def test_monotonic_warming_across_gwls_and_quantiles() -> None:
    t15 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_1_5)
    t20 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_2_0)
    t30 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_3_0)
    t40 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_4_0)
    assert t15 < t20 < t30 < t40

    p10 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_3_0, EnsembleQuantile.P10)
    p50 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_3_0, EnsembleQuantile.P50)
    p90 = austria_temp_anomaly_vs_1991_2020(2085, ClimateScenarioId.GWL_3_0, EnsembleQuantile.P90)
    assert p10 < p50 < p90

    # 1961 was cooler than the 1991-2020 baseline
    assert austria_temp_anomaly_vs_1991_2020(1961) < -0.5
    # Summer warming exceeds winter/annual in Austria
    summer = austria_temp_anomaly_vs_1991_2020(
        2085, ClimateScenarioId.GWL_4_0, season=SeasonId.SUMMER
    )
    annual = austria_temp_anomaly_vs_1991_2020(
        2085, ClimateScenarioId.GWL_4_0, season=SeasonId.ANNUAL
    )
    assert summer > annual


def test_time_aware_climate_surface_glaciers_and_groundwater_projections() -> None:
    past = client.get(
        "/api/v1/layers/climate-surface",
        params={"year": 1970, "season": "winter", "cell_size_deg": 0.25},
    ).json()
    future_hot = client.get(
        "/api/v1/layers/climate-surface",
        params={"year": 2090, "scenario": "gwl_4_0", "season": "winter", "cell_size_deg": 0.25},
    ).json()

    assert past["time_mode"] == "historical"
    assert future_hot["time_mode"] == "projection"
    assert future_hot["provenance_tier"] == "projection_ensemble"
    assert future_hot["snowline_0c_elevation_m"] > past["snowline_0c_elevation_m"] + 400
    assert future_hot["austria_mean_anomaly_c"] > past["austria_mean_anomaly_c"] + 4.0

    # Summer +4°C dries Eastern Austria (Marchfeld / Burgenland lon > 16)
    summer_2090 = client.get(
        "/api/v1/layers/climate-surface",
        params={"year": 2090, "scenario": "gwl_4_0", "season": "summer", "cell_size_deg": 0.25},
    ).json()
    east_cells = [c for c in summer_2090["cells"] if c["lon"] >= 16.2]
    assert east_cells
    assert all(c["precip_anomaly_pct"] < 0 for c in east_cells)
    assert all(c["spei_3m"] < -1.0 for c in east_cells)

    # Glaciers shrink monotonically and vanish sharply under +4°C by 2090
    g_1969 = client.get("/api/v1/cryosphere/glaciers", params={"epoch": 1969}).json()
    g_2023 = client.get("/api/v1/cryosphere/glaciers", params={"epoch": 2023}).json()
    g_2090 = client.get(
        "/api/v1/cryosphere/glaciers", params={"epoch": 2090, "scenario": "gwl_4_0"}
    ).json()
    assert g_1969["total_area_km2"] > g_2023["total_area_km2"] > g_2090["total_area_km2"]
    assert g_2090["vanished_count"] >= 5
    assert projected_glacier_retention_ratio(
        2060, 2940, ClimateScenarioId.GWL_3_0, EnsembleQuantile.P50
    ) <= projected_glacier_retention_ratio(
        2060, 3650, ClimateScenarioId.GWL_3_0, EnsembleQuantile.P50
    )

    # Porous aquifers show deeper drought under +4°C summer while karst stays non-interpolated
    gw_2090 = client.get(
        "/api/v1/hydro/groundwater-bodies",
        params={"year": 2090, "scenario": "gwl_4_0", "season": "summer"},
    ).json()
    by_id = {f["id"]: f["properties"] for f in gw_2090["features"]}
    assert by_id["marchfeld"]["provenance_tier"] == "modeled_impact"
    assert by_id["marchfeld"]["status_class"] == "very_low"
    assert by_id["marchfeld"]["model_r2"] is not None
    assert by_id["dachstein_karst"]["interpolation_allowed"] is False


def test_gridded_oeks26_cube_reader_and_automatic_provenance_upgrade(tmp_path, monkeypatch) -> None:
    assert canonicalize_variable_name("tas") == "temp_anomaly_c"
    assert canonicalize_variable_name("pr_ratio") == "precip_factor"

    # 1. Default status without SCENARIO_CUBE_PATH: real DEM active, cube in parametric fallback
    default_status = client.get("/api/v1/scenarios/cube-status").json()
    assert default_status["cube_active"] is False
    assert default_status["engine"] == "parametric_fallback"
    assert default_status["real_dem_active"] is True
    assert default_status["oeks26_schema_ready"] is True
    assert default_status["gridded_rasters_official"] is False

    # 2. Write a compact ÖKS26 CMIP6 gridded cube (2050 & 2070) and point SCENARIO_CUBE_PATH to it
    cube_file = tmp_path / "oeks26_test_cube.json"
    payload = build_compact_cube_payload(
        lons=[9.5, 17.2],
        lats=[46.3, 49.1],
        years=[2050, 2070],
        slices={
            "2050|gwl_3_0|annual|p50": {
                "temp_anomaly_c": [[2.0, 4.0], [2.0, 4.0]],
                "precip_factor": [[1.05, 0.85], [1.05, 0.85]],
                "spei_delta": [[-0.2, -1.0], [-0.2, -1.0]],
            },
            "2070|gwl_3_0|annual|p50": {
                "temp_anomaly_c": [[3.0, 5.0], [3.0, 5.0]],
                "precip_factor": [[1.05, 0.75], [1.05, 0.75]],
                "spei_delta": [[-0.4, -1.4], [-0.4, -1.4]],
            },
        },
        generation="oeks26_cmip6",
        model_count=18,
    )
    write_compact_cube_json(payload, cube_file)

    monkeypatch.setenv("SCENARIO_CUBE_PATH", str(cube_file))
    get_settings.cache_clear()
    _load_cube_from_path.cache_clear()
    try:
        active_status = client.get("/api/v1/scenarios/cube-status").json()
        assert active_status["cube_active"] is True
        assert active_status["engine"] == "compact_grid"
        assert active_status["ensemble_generation"] == "oeks26_cmip6"
        assert active_status["model_count"] == 18
        assert active_status["gridded_rasters_official"] is True

        # Midpoint year (2060) & midpoint lon (13.35) interpolates cleanly to +3.5 °C anomaly
        insp = client.post(
            "/api/v1/inspect",
            json={
                "latitude": 47.7,
                "longitude": 13.35,
                "year": 2060,
                "scenario": "gwl_3_0",
                "season": "annual",
            },
        )
        assert insp.status_code == 200
        kpis = {k["id"]: k for k in insp.json()["kpis"]}
        assert abs(kpis["mean_temp"]["delta"] - 3.5) < 0.05

        surface = client.get(
            "/api/v1/layers/climate-surface",
            params={"year": 2060, "scenario": "gwl_3_0", "cell_size_deg": 0.30},
        ).json()
        assert surface["metadata"]["climate_cube_engine"] == "compact_grid"
        assert surface["metadata"]["gridded_rasters_official"] is True
    finally:
        monkeypatch.delenv("SCENARIO_CUBE_PATH", raising=False)
        get_settings.cache_clear()
        _load_cube_from_path.cache_clear()
