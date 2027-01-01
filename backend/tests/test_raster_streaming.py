from __future__ import annotations

import struct
import sys
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.services.raster_renderer import DEFAULT_RASTER_HEIGHT, DEFAULT_RASTER_WIDTH

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from pipelines.build_geosphere_cogs import build_titiler_xyz_url  # noqa: E402


def test_climate_raster_png_renders_valid_rgba_across_variables() -> None:
    client = TestClient(create_app())

    for variable in ("temperature", "precipitation", "aridity_spei", "snow_snowline"):
        res = client.get(
            "/api/v1/layers/climate-raster.png",
            params={
                "variable": variable,
                "year": 2085,
                "scenario": "gwl_4_0",
                "season": "winter" if variable == "snow_snowline" else "summer",
            },
        )
        assert res.status_code == 200
        assert res.headers["content-type"] == "image/png"
        assert "max-age=900" in res.headers.get("cache-control", "")

        png = res.content
        assert png[:8] == b"\x89PNG\r\n\x1a\n"
        assert png[12:16] == b"IHDR"
        width, height = struct.unpack(">II", png[16:24])
        assert width == DEFAULT_RASTER_WIDTH
        assert height == DEFAULT_RASTER_HEIGHT
        assert len(png) > 1500


def test_raster_config_switches_between_dynamic_png_and_titiler_cog(
    monkeypatch,
) -> None:
    get_settings.cache_clear()
    client = TestClient(create_app())

    # Default zero-Docker mode uses fast terrain-draped dynamic PNG
    res_dyn = client.get(
        "/api/v1/layers/raster-config",
        params={"variable": "temperature", "year": 2075, "scenario": "gwl_3_0"},
    )
    assert res_dyn.status_code == 200
    body_dyn = res_dyn.json()
    assert body_dyn["mode"] == "dynamic_png"
    assert "/api/v1/layers/climate-raster.png" in body_dyn["url"]
    assert len(body_dyn["coordinates"]) == 4

    # When GEOSPHERE_COG_BASE_URL is configured, automatically upgrades to TiTiler COG XYZ tiles
    monkeypatch.setenv("GEOSPHERE_COG_BASE_URL", "https://r2.example.at/cogs")
    get_settings.cache_clear()
    try:
        res_cog = client.get(
            "/api/v1/layers/raster-config",
            params={"variable": "temperature", "year": 2075, "scenario": "gwl_3_0"},
        )
        assert res_cog.status_code == 200
        body_cog = res_cog.json()
        assert body_cog["mode"] == "titiler_cog"
        assert "/cog/tiles/WebMercatorQuad/{z}/{x}/{y}@2x.png" in body_cog["url"]
    finally:
        get_settings.cache_clear()


def test_build_titiler_xyz_url_encodes_cog_path() -> None:
    url = build_titiler_xyz_url(
        titiler_base_url="/tiles/",
        cog_url="s3://geosphere-austria/cogs/spartacus_tm.tif",
        colormap_name="turbo",
        rescale="-15,32",
    )
    assert url.startswith("/tiles/cog/tiles/WebMercatorQuad/{z}/{x}/{y}@2x.png?url=")
    assert "s3%3A%2F%2Fgeosphere-austria" in url
