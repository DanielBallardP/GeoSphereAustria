"""Admin authentication dependency for protected operational endpoints."""

from __future__ import annotations

import hmac
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from app.config import Settings, get_settings


def _extract_presented_token(
    x_admin_token: str | None,
    authorization: str | None,
) -> str | None:
    if x_admin_token:
        return x_admin_token.strip()
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def require_admin_token(
    settings: Annotated[Settings, Depends(get_settings)],
    x_admin_token: Annotated[str | None, Header(alias="X-Admin-Token")] = None,
    authorization: Annotated[str | None, Header(alias="Authorization")] = None,
) -> None:
    """Fail-closed admin gate for manual ingestion triggers.

    - If ADMIN_API_TOKEN is unset, returns 403 Forbidden so public deployments
      cannot be forced into upstream OGD crawl storms.
    - If ADMIN_API_TOKEN is configured, verifies the presented token in constant time.
    """
    expected = (settings.admin_api_token or "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Manual ingestion sync endpoints are disabled on public instances. "
                "Rely on the background IngestionScheduler or configure ADMIN_API_TOKEN."
            ),
        )

    presented = _extract_presented_token(x_admin_token, authorization)
    if not presented or not hmac.compare_digest(presented, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid admin API token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
