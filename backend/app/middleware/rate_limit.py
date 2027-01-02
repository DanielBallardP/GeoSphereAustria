"""Lightweight sliding-window IP rate limiter for public API protection."""

from __future__ import annotations

import math
import time
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp


def _resolve_client_ip(request: Request) -> str:
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


class SlidingWindowRateLimitMiddleware(BaseHTTPMiddleware):
    """Per-IP sliding-window rate limiter protecting /api/v1/* endpoints from abuse."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        enabled: bool = True,
        max_requests: int = 240,
        window_seconds: int = 60,
    ) -> None:
        super().__init__(app)
        self.enabled = enabled
        self.max_requests = max(1, max_requests)
        self.window_seconds = max(1, window_seconds)
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        if (
            not self.enabled
            or request.method == "OPTIONS"
            or not request.url.path.startswith("/api/v1/")
        ):
            return await call_next(request)

        now = time.monotonic()
        cutoff = now - self.window_seconds
        client_ip = _resolve_client_ip(request)
        bucket = self._hits[client_ip]

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            retry_after = max(1, math.ceil(self.window_seconds - (now - bucket[0])))
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Rate limit exceeded. Please retry shortly.",
                    "retry_after_seconds": retry_after,
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(self.max_requests),
                    "X-RateLimit-Remaining": "0",
                },
            )

        bucket.append(now)
        remaining = max(0, self.max_requests - len(bucket))

        # Periodic light eviction to prevent unbounded dict growth on high-cardinality scans
        if len(self._hits) > 4096:
            stale_ips = [ip for ip, dq in self._hits.items() if not dq or dq[-1] <= cutoff]
            for ip in stale_ips:
                del self._hits[ip]

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.max_requests)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response
