"""Read-only Supabase Realtime Event Broadcaster for Wallet Balances & Transaction Statuses.

SECURITY CONTRACT (Requirement 8):
- Supabase Realtime is strictly used for DISPLAY-ONLY UI synchronization (wallet balance
  updates and transaction/top-up status notifications).
- It NEVER executes, approves, or authorizes financial mutations.
- All broadcasts are scheduled via `transaction.on_commit(...)` so rolled-back or failed
  transactions NEVER emit stale or false balance updates to clients.
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

logger = logging.getLogger(__name__)

# In-memory event log used for observability in tests (empty in production unless enabled)
_PUBLISHED_EVENTS: list[dict[str, Any]] = []


def clear_published_events() -> None:
    _PUBLISHED_EVENTS.clear()


def get_published_events() -> list[dict[str, Any]]:
    return list(_PUBLISHED_EVENTS)


def _dispatch_broadcast(topic: str, event: str, payload: dict[str, Any]) -> None:
    """Send a display-only broadcast to Supabase Realtime if enabled, never raising on UI failure."""
    envelope = {
        "topic": topic,
        "event": event,
        "payload": {
            **payload,
            "read_only": True,
            "emitted_at": timezone.now().isoformat(),
        },
    }
    _PUBLISHED_EVENTS.append(envelope)

    if not getattr(settings, "SUPABASE_REALTIME_ENABLED", False):
        return

    supabase_url = getattr(settings, "SUPABASE_URL", "").rstrip("/")
    service_key = getattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    if not supabase_url or not service_key:
        return

    body = json.dumps({"messages": [envelope]}).encode("utf-8")
    req = urllib.request.Request(
        f"{supabase_url}/realtime/v1/api/broadcast",
        data=body,
        headers={
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3.0):
            pass
    except (urllib.error.URLError, TimeoutError) as exc:
        # Realtime UI broadcast must never break a committed financial transaction.
        logger.warning("Supabase Realtime display broadcast failed for %s: %s", topic, exc)


def schedule_wallet_balance_broadcast(*, wallet_id, available_balance_iqd: int, held_balance_iqd: int, currency: str, entry_type: str, financial_reference: str) -> None:
    """Schedule a post-commit display-only balance update event."""
    topic = f"wallet:{wallet_id}"
    payload = {
        "wallet_id": str(wallet_id),
        "available_balance_iqd": available_balance_iqd,
        "held_balance_iqd": held_balance_iqd,
        "currency": currency,
        "last_entry_type": entry_type,
        "financial_reference": financial_reference,
    }
    transaction.on_commit(lambda: _dispatch_broadcast(topic, "wallet_balance_updated", payload))


def schedule_transaction_status_broadcast(*, wallet_id, transaction_id, transaction_type: str, status: str, amount_iqd: int) -> None:
    """Schedule a post-commit display-only transaction status update event."""
    topic = f"wallet:{wallet_id}"
    payload = {
        "wallet_id": str(wallet_id),
        "transaction_id": str(transaction_id),
        "transaction_type": transaction_type,
        "status": status,
        "amount_iqd": amount_iqd,
    }
    transaction.on_commit(lambda: _dispatch_broadcast(topic, "transaction_status_updated", payload))
