from pydantic import BaseModel, Field


class CameraConfig(BaseModel):
    longitude: float
    latitude: float
    zoom: float
    pitch: float = Field(ge=0, le=85)
    bearing: float = Field(ge=-180, le=180)
    exaggeration: float = Field(ge=0.5, le=4.0)


class TerrainProviderConfig(BaseModel):
    id: str
    name: str
    encoding: str
    tiles: list[str]
    tile_size: int = 256
    maxzoom: int = 15
    attribution: str
    source_id: str | None = None
    is_default: bool = False


class BasemapConfig(BaseModel):
    id: str
    name: str
    description: str
    tiles: list[str]
    tile_size: int = 256
    maxzoom: int = 19
    attribution: str
    supports_overlay_labels: bool = False
    dark_filter: bool = False
    source_id: str


class MapConfigResponse(BaseModel):
    country_bbox: tuple[float, float, float, float]
    max_bounds: tuple[float, float, float, float]
    default_camera: CameraConfig
    overlay_labels_tiles: list[str]
    terrain_providers: list[TerrainProviderConfig]
    basemaps: list[BasemapConfig]
