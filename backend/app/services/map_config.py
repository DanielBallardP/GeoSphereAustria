from app.models.map_config import (
    BasemapConfig,
    CameraConfig,
    MapConfigResponse,
    TerrainProviderConfig,
)


def get_map_config() -> MapConfigResponse:
    """Return canonical Austrian 3D map, terrain, and basemap configuration.

    Designed for extensibility: PR #9 appends BEV ALS-DGM Terrain-RGB PMTiles
    here as the default terrain provider without changing frontend contracts.
    """
    return MapConfigResponse(
        country_bbox=(9.53, 46.37, 17.16, 49.02),
        max_bounds=(8.2, 45.4, 18.4, 49.9),
        default_camera=CameraConfig(
            longitude=13.34,
            latitude=47.52,
            zoom=7.1,
            pitch=50.0,
            bearing=-4.0,
            exaggeration=1.6,
        ),
        overlay_labels_tiles=[
            "https://mapsneu.wien.gv.at/basemap/bmapoverlay/normal/google3857/{z}/{y}/{x}.png"
        ],
        terrain_providers=[
            TerrainProviderConfig(
                id="aws_terrarium",
                name="AWS Mapzen Terrarium (Global DEM — Phase 1)",
                encoding="terrarium",
                tiles=["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
                tile_size=256,
                maxzoom=15,
                attribution="Elevation: AWS Open Data / Mapzen Terrarium (SRTM/EU-DEM)",
                source_id="aws_mapzen_terrarium",
                is_default=True,
            )
        ],
        basemaps=[
            BasemapConfig(
                id="bmapgelaende",
                name="LiDAR Relief (Gelände)",
                description="Official 1 m ALS shaded terrain model — ideal under climate overlays",
                tiles=[
                    "https://mapsneu.wien.gv.at/basemap/bmapgelaende/grau/google3857/{z}/{y}/{x}.jpeg"
                ],
                tile_size=256,
                maxzoom=17,
                attribution="Grundkarte: basemap.at Gelände (CC BY 4.0)",
                supports_overlay_labels=True,
                dark_filter=False,
                source_id="basemap_at",
            ),
            BasemapConfig(
                id="bmaporthofoto30cm",
                name="Orthophoto 30cm",
                description="High-resolution Austrian aerial orthophotography draped on 3D terrain",
                tiles=[
                    "https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg"
                ],
                tile_size=256,
                maxzoom=19,
                attribution="Grundkarte: basemap.at Orthofoto (CC BY 4.0)",
                supports_overlay_labels=True,
                dark_filter=False,
                source_id="basemap_at",
            ),
            BasemapConfig(
                id="bmapgrau_dark",
                name="Dark Scientific",
                description="Muted low-contrast basemap optimized for bright climate heatmaps",
                tiles=[
                    "https://mapsneu.wien.gv.at/basemap/bmapgrau/normal/google3857/{z}/{y}/{x}.png"
                ],
                tile_size=256,
                maxzoom=19,
                attribution="Grundkarte: basemap.at Grau (CC BY 4.0)",
                supports_overlay_labels=False,
                dark_filter=True,
                source_id="basemap_at",
            ),
            BasemapConfig(
                id="geolandbasemap",
                name="Geoland Topographic",
                description="Full-color official Austrian topographic map with settlements",
                tiles=[
                    "https://mapsneu.wien.gv.at/basemap/geolandbasemap/normal/google3857/{z}/{y}/{x}.png"
                ],
                tile_size=256,
                maxzoom=19,
                attribution="Grundkarte: basemap.at (CC BY 4.0)",
                supports_overlay_labels=False,
                dark_filter=False,
                source_id="basemap_at",
            ),
        ],
    )
