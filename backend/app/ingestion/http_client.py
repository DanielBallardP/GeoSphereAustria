from __future__ import annotations

import logging
import time
from typing import Any

import httpx

logger = logging.getLogger(__name__)

RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
DEFAULT_HEADERS = {
    "User-Agent": "GeoSphereAustria-DigitalTwin/0.1 (+https://github.com/DanielBallardP/GeoSphereAustria)",
    "Accept": "application/json",
}


class ResilientHttpClient:
    """HTTP client with bounded exponential backoff for Austrian open-data APIs."""

    def __init__(
        self,
        timeout: float = 20.0,
        max_retries: int = 3,
        backoff_base: float = 0.5,
        client: httpx.Client | None = None,
    ) -> None:
        self._timeout = timeout
        self._max_retries = max_retries
        self._backoff_base = backoff_base
        self._client = client

    def get(
        self,
        url: str,
        params: dict[str, Any] | list[tuple[str, Any]] | None = None,
        headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        merged_headers = {**DEFAULT_HEADERS, **(headers or {})}
        owns_client = self._client is None
        client = self._client or httpx.Client(timeout=self._timeout, follow_redirects=True)
        try:
            last_exc: Exception | None = None
            for attempt in range(self._max_retries + 1):
                try:
                    response = client.get(url, params=params, headers=merged_headers)
                    if (
                        response.status_code in RETRYABLE_STATUS_CODES
                        and attempt < self._max_retries
                    ):
                        retry_after = response.headers.get("Retry-After")
                        delay = (
                            float(retry_after)
                            if retry_after and retry_after.replace(".", "", 1).isdigit()
                            else self._backoff_base * (2**attempt)
                        )
                        logger.warning(
                            "Retryable HTTP %s for %s (attempt %d/%d), sleeping %.2fs",
                            response.status_code,
                            url,
                            attempt + 1,
                            self._max_retries,
                            delay,
                        )
                        time.sleep(delay)
                        continue
                    response.raise_for_status()
                    return response
                except httpx.TimeoutException as exc:
                    last_exc = exc
                    if attempt < self._max_retries:
                        delay = self._backoff_base * (2**attempt)
                        time.sleep(delay)
                        continue
                    raise
                except httpx.TransportError as exc:
                    last_exc = exc
                    if attempt < self._max_retries:
                        delay = self._backoff_base * (2**attempt)
                        time.sleep(delay)
                        continue
                    raise
            if last_exc is not None:
                raise last_exc
            raise RuntimeError(f"Exhausted retries for {url}")
        finally:
            if owns_client:
                client.close()

    def get_json(
        self,
        url: str,
        params: dict[str, Any] | list[tuple[str, Any]] | None = None,
    ) -> Any:
        return self.get(url, params=params).json()
