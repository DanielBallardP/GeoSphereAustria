from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "KlimaAtlas 3D Österreich API"
    app_version: str = "0.1.0"
    environment: str = "development"
    cors_origins: str = "http://localhost:5173"
    database_url: str = "postgresql+psycopg://geosphere:geosphere_dev@localhost:5432/geosphere_austria"
    s3_endpoint_url: str = "http://localhost:9000"
    s3_bucket: str = "geosphere-austria"
    bev_terrain_tiles_url: str | None = None
    titiler_base_url: str = "/tiles"
    geosphere_cog_base_url: str | None = None
    scenario_cube_path: str | None = None
    auto_sync_enabled: bool = False
    auto_sync_interval_seconds: int = 900
    auto_sync_initial_delay_seconds: int = 5
    scheduler_circuit_breaker_threshold: int = 3
    admin_api_token: str | None = None
    rate_limit_enabled: bool = True
    rate_limit_requests_per_minute: int = 240
    live_year_override: int | None = None

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
