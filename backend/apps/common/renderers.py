"""Custom JSON renderer wrapping DRF responses in the standard JEEBLI envelope."""

from django.conf import settings
from rest_framework.renderers import JSONRenderer


class JeebliJSONRenderer(JSONRenderer):
    """Ensures every JSON API response follows the {success, data/error, meta} contract."""

    def render(self, data, accepted_media_type=None, renderer_context=None):
        response = renderer_context.get("response") if renderer_context else None
        if response is not None and response.status_code == 204:
            return super().render(data, accepted_media_type, renderer_context)

        if isinstance(data, dict) and "success" in data:
            return super().render(data, accepted_media_type, renderer_context)

        envelope = {
            "success": True,
            "data": data,
            "meta": {
                "currency": settings.DEFAULT_CURRENCY,
                "timezone": settings.TIME_ZONE,
            },
        }
        return super().render(envelope, accepted_media_type, renderer_context)
