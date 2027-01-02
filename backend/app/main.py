from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.hydro_routes import hydro_router
from app.api.layer_routes import layer_router
from app.api.region_routes import region_router
from app.api.routes import api_v1_router, health_router
from app.api.share_routes import share_router
from app.api.telemetry_routes import telemetry_router
from app.config import get_settings
from app.middleware.caching import HttpCacheAndTimingMiddleware
from app.middleware.rate_limit import SlidingWindowRateLimitMiddleware
from app.services.runtime import get_ingestion_scheduler


@asynccontextmanager
async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
    scheduler = get_ingestion_scheduler()
    await scheduler.start()
    try:
        yield
    finally:
        await scheduler.stop()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Backend API for KlimaAtlas 3D Österreich (independent open-source 3D climate twin "
            "built on Austrian CC BY 4.0 open data; not affiliated with GeoSphere Austria)."
        ),
        lifespan=_lifespan,
    )

    app.add_middleware(HttpCacheAndTimingMiddleware)
    app.add_middleware(
        SlidingWindowRateLimitMiddleware,
        enabled=settings.rate_limit_enabled and settings.environment != "test",
        max_requests=settings.rate_limit_requests_per_minute,
        window_seconds=60,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(api_v1_router)
    app.include_router(telemetry_router)
    app.include_router(hydro_router)
    app.include_router(layer_router)
    app.include_router(region_router)
    app.include_router(share_router)
    return app


app = create_app()
