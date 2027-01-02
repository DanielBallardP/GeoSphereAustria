from __future__ import annotations

import time
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.modeling.scenarios import get_live_year

STATIC_CACHE_PATHS = (
    "/api/v1/sources",
    "/api/v1/map/config",
    "/api/v1/scenarios",
    "/api/v1/grids",
    "/api/v1/hydro/providers",
    "/api/v1/regions/bundeslaender",
    "/api/v1/regions/bezirke",
    "/api/v1/regions/gemeinden/search",
)

NO_STORE_PATHS = (
    "/health",
    "/api/v1/system/status",
    "/api/v1/ingestion/status",
)

TEMPORAL_LAYER_PATHS = (
    "/api/v1/layers/",
    "/api/v1/cryosphere/glaciers",
    "/api/v1/hydro/groundwater-bodies",
    "/api/v1/hydro/river-gauges",
    "/api/v1/regions/summary",
    "/api/v1/adaptation/sectors",
)


def compute_cache_control(request: Request) -> str | None:
    if request.method != "GET":
        return None

    path = request.url.path
    if any(path.startswith(prefix) for prefix in NO_STORE_PATHS):
        return "no-store"

    if any(path.startswith(prefix) for prefix in STATIC_CACHE_PATHS):
        return "public, max-age=3600, stale-while-revalidate=86400"

    if any(path.startswith(prefix) for prefix in TEMPORAL_LAYER_PATHS):
        raw_year = request.query_params.get("year") or request.query_params.get("epoch")
        if raw_year is not None:
            try:
                year_val = int(raw_year)
                if year_val != get_live_year():
                    # Historical archives & calibrated ÖKS15/AAR2 projections are deterministic
                    return "public, max-age=900, stale-while-revalidate=3600"
            except ValueError:
                pass
        return "public, no-cache, s-maxage=60"

    if path.startswith("/api/v1/stations"):
        return "public, no-cache, s-maxage=60"

    return None


class HttpCacheAndTimingMiddleware(BaseHTTPMiddleware):
    """Applies differentiated Cache-Control policies and X-Response-Time-Ms diagnostics."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        started = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.1f}"

        if response.status_code < 400 and "cache-control" not in response.headers:
            policy = compute_cache_control(request)
            if policy is not None:
                response.headers["Cache-Control"] = policy

        return response
