"""Standard pagination class and helper wrapping lists in the JEEBLI API envelope."""

from __future__ import annotations

from typing import Callable

from django.conf import settings
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class JeebliPagination(PageNumberPagination):
    """Page-number pagination returning JEEBLI standard envelope with count/next/previous."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100

    def get_paginated_response(self, data):
        total = self.page.paginator.count
        return Response(
            {
                "success": True,
                "data": data,
                "meta": {
                    "currency": settings.DEFAULT_CURRENCY,
                    "timezone": settings.TIME_ZONE,
                    "pagination": {
                        "count": total,
                        "next": self.get_next_link(),
                        "previous": self.get_previous_link(),
                        "page": self.page.number,
                        "page_size": self.get_page_size(self.request),
                        "total_items": total,
                        "total_pages": self.page.paginator.num_pages,
                    },
                },
            }
        )


def paginate_queryset_response(
    queryset,
    request,
    serialize_fn: Callable[[list], list],
    *,
    default_page_size: int = 20,
    max_page_size: int = 100,
) -> Response:
    """Paginate any Django queryset in an APIView using JeebliPagination."""
    paginator = JeebliPagination()
    paginator.page_size = default_page_size
    paginator.max_page_size = max_page_size
    page = paginator.paginate_queryset(queryset, request)
    if page is not None:
        return paginator.get_paginated_response(serialize_fn(page))
    items = list(queryset)
    return Response(
        {
            "success": True,
            "data": serialize_fn(items),
            "meta": {
                "currency": settings.DEFAULT_CURRENCY,
                "timezone": settings.TIME_ZONE,
                "pagination": {
                    "count": len(items),
                    "next": None,
                    "previous": None,
                    "page": 1,
                    "page_size": len(items) or default_page_size,
                    "total_items": len(items),
                    "total_pages": 1,
                },
            },
        }
    )
