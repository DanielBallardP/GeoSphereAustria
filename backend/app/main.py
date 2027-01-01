from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.hydro_routes import hydro_router
from app.api.layer_routes import layer_router
from app.api.routes import api_v1_router, health_router
from app.api.telemetry_routes import telemetry_router
from app.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Backend API for the GeoSphereAustria 3D Digital Climate Twin of Austria. "
            "Exposes open data provenance, telemetry, and climate extrapolation services."
        ),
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
    return app


app = create_app()
