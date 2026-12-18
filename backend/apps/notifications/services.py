"""Deduplicated notification dispatch service."""

from __future__ import annotations

from apps.notifications.models import Notification


def send_notification(
    *,
    user,
    channel: str,
    event_type: str,
    dedup_key: str,
    title_ar: str,
    body_ar: str,
    campaign=None,
    priority: str = "NORMAL",
    action_url: str = "",
    provider_response: dict | None = None,
) -> tuple[Notification, bool]:
    """Send or return existing notification by unique dedup_key to prevent duplicate alerts."""
    existing = Notification.objects.filter(dedup_key=dedup_key).first()
    if existing is not None:
        return existing, False

    meta = {"adapter": "in_app_or_dev_queue"}
    if isinstance(provider_response, dict):
        meta.update(provider_response)

    notif = Notification.objects.create(
        user=user,
        campaign=campaign,
        channel=channel,
        event_type=event_type,
        dedup_key=dedup_key,
        title_ar=title_ar,
        body_ar=body_ar,
        priority=priority,
        action_url=action_url,
        status=Notification.Status.SENT,
        provider_response=meta,
    )
    return notif, True
