"""Standardized DRF exception handler producing localized JEEBLI error envelopes."""

from __future__ import annotations

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler


def jeebli_exception_handler(exc: Exception, context: dict) -> Response | None:
    """Wrap DRF and Django validation/permission errors into standard JSON error format."""
    if isinstance(exc, DjangoPermissionDenied):
        return Response(
            {
                "success": False,
                "error": {
                    "code": "PERMISSION_DENIED",
                    "message": str(exc) or "ليس لديك صلاحية لتنفيذ هذا الإجراء.",
                    "details": {},
                },
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    if isinstance(exc, Http404):
        return Response(
            {
                "success": False,
                "error": {
                    "code": "NOT_FOUND",
                    "message": "العنصر المطلوب غير موجود.",
                    "details": {},
                },
            },
            status=status.HTTP_404_NOT_FOUND,
        )

    response = exception_handler(exc, context)
    if response is None:
        return None

    code = "API_ERROR"
    message = "حدث خطأ أثناء معالجة الطلب."
    details = response.data if isinstance(response.data, dict) else {"errors": response.data}

    if isinstance(exc, APIException):
        raw_codes = exc.get_codes()
        if isinstance(raw_codes, str) and raw_codes:
            code = raw_codes.upper()
        else:
            default_code = getattr(exc, "default_code", "error")
            code = str(default_code).upper()
        if isinstance(response.data, dict) and "detail" in response.data:
            message = str(response.data["detail"])
        elif isinstance(response.data, list) and response.data:
            message = str(response.data[0])
        elif isinstance(response.data, dict):
            first_val = next(iter(response.data.values()), None)
            if isinstance(first_val, list) and first_val:
                message = str(first_val[0])
            elif first_val:
                message = str(first_val)

    response.data = {
        "success": False,
        "error": {
            "code": code,
            "message": message,
            "details": details,
        },
    }
    return response
