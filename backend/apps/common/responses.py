"""Unified API response helpers."""

from __future__ import annotations

from typing import Any

from django.conf import settings
from rest_framework import status as http_status
from rest_framework.response import Response


def api_success(
    data: Any = None,
    meta: dict[str, Any] | None = None,
    status_code: int = http_status.HTTP_200_OK,
) -> Response:
    """Return data wrapped in the standard JEEBLI API success envelope."""
    envelope_meta: dict[str, Any] = {
        "currency": settings.DEFAULT_CURRENCY,
        "timezone": settings.TIME_ZONE,
    }
    if meta:
        envelope_meta.update(meta)
    return Response({"success": True, "data": data, "meta": envelope_meta}, status=status_code)
