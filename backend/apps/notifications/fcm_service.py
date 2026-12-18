"""Firebase Cloud Messaging (FCM) infrastructure with strict env-only credentials,
deep links, role-specific alert sounds, device token revocation, and auditable delivery log.

Push remains publicly disabled (`is_fcm_configured() == False`) until real Firebase
credentials (`FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON` or `FCM_SERVER_KEY`) are
provided via server environment variables. No secrets are ever stored in code.
"""

from __future__ import annotations

import json
import os
import uuid
from urllib import request as urlreq

from django.utils import timezone

from apps.notifications.models import DeviceToken, Notification, NotificationTemplate


def is_fcm_configured() -> bool:
    """Return True ONLY when real Firebase server credentials exist in environment variables."""
    project_id = os.getenv("FCM_PROJECT_ID", "").strip()
    sa_json = os.getenv("FCM_SERVICE_ACCOUNT_JSON", "").strip()
    legacy_key = os.getenv("FCM_SERVER_KEY", "").strip()
    return bool((project_id and sa_json) or legacy_key)


def revoke_user_devices(user, device_id: str = "") -> int:
    """Revoke all active Push device tokens for a user (on logout or account deletion)."""
    qs = DeviceToken.objects.filter(user=user, is_active=True)
    if device_id:
        qs = qs.filter(device_id=device_id)
    return qs.update(is_active=False, revoked_at=timezone.now())


def send_role_push(
    *,
    user,
    role: str,
    event_type: str,
    title_ar: str,
    body_ar: str,
    order_id: str = "",
    dedup_key: str = "",
    priority: str = "HIGH",
) -> Notification:
    """Record an auditable in-app Notification and dispatch FCM Push if configured.

    - Deep link: `jeebli://orders/<order_id>` when `order_id` is provided.
    - Role sound/vibration: `new_order_alert` for MERCHANT/RIDER, `default` otherwise.
    - Always keeps in-app Notification as a reliable fallback.
    """
    action_url = f"jeebli://orders/{order_id}" if order_id else ""
    sound = "new_order_alert" if role in {DeviceToken.Role.MERCHANT, DeviceToken.Role.RIDER} else "default"
    final_dedup = (dedup_key or f"push:{event_type}:{user.id}:{order_id or uuid.uuid4().hex[:10]}")[:140]

    existing = Notification.objects.filter(dedup_key=final_dedup).first()
    if existing is not None:
        return existing

    active_tokens = list(
        DeviceToken.objects.filter(user=user, role=role, is_active=True).values_list("token", flat=True)[:20]
    )

    if not is_fcm_configured():
        provider_meta = {
            "provider": "fcm",
            "configured": False,
            "delivery_status": "skipped_not_configured",
            "active_devices": len(active_tokens),
            "sound": sound,
            "deep_link": action_url,
            "in_app_fallback": True,
        }
        status_val = Notification.Status.SENT
    elif not active_tokens:
        provider_meta = {
            "provider": "fcm",
            "configured": True,
            "delivery_status": "no_registered_devices",
            "active_devices": 0,
            "sound": sound,
            "deep_link": action_url,
            "in_app_fallback": True,
        }
        status_val = Notification.Status.SENT
    else:
        # Dispatch via FCM HTTP when server key is configured
        legacy_key = os.getenv("FCM_SERVER_KEY", "").strip()
        delivered = 0
        failed = 0
        if legacy_key:
            payload = json.dumps(
                {
                    "registration_ids": active_tokens,
                    "priority": "high",
                    "notification": {
                        "title": title_ar,
                        "body": body_ar,
                        "sound": sound,
                        "android_channel_id": "jeebli_orders_high" if sound == "new_order_alert" else "jeebli_default",
                    },
                    "data": {
                        "event_type": event_type,
                        "order_id": str(order_id),
                        "role": role,
                        "deep_link": action_url,
                        "sound": sound,
                    },
                }
            ).encode("utf-8")
            try:
                req = urlreq.Request(
                    "https://fcm.googleapis.com/fcm/send",
                    data=payload,
                    headers={"Authorization": f"key={legacy_key}", "Content-Type": "application/json"},
                    method="POST",
                )
                with urlreq.urlopen(req, timeout=6) as resp:
                    if 200 <= resp.status < 300:
                        delivered = len(active_tokens)
                    else:
                        failed = len(active_tokens)
            except Exception:
                failed = len(active_tokens)
        provider_meta = {
            "provider": "fcm",
            "configured": True,
            "delivery_status": "sent" if delivered else "failed",
            "delivered_devices": delivered,
            "failed_devices": failed,
            "sound": sound,
            "deep_link": action_url,
            "in_app_fallback": True,
        }
        status_val = Notification.Status.SENT if delivered else Notification.Status.FAILED

    return Notification.objects.create(
        user=user,
        channel=NotificationTemplate.Channel.PUSH,
        event_type=event_type,
        dedup_key=final_dedup,
        title_ar=title_ar[:160],
        body_ar=body_ar,
        priority=priority,
        action_url=action_url,
        status=status_val,
        provider_response=provider_meta,
    )
