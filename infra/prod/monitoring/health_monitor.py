"""Lightweight production health & SLA alert probe (zero secrets printed)."""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request


def check_health(base_url: str) -> tuple[bool, dict]:
    url = base_url.rstrip("/") + "/health/ready/"
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            code = resp.status
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return False, {"alert": "HTTP_ERROR", "status_code": exc.code}
    except Exception as exc:
        return False, {"alert": "UNREACHABLE", "error": type(exc).__name__}

    data = body.get("data", {})
    alerts = []
    if code >= 500:
        alerts.append("SERVER_5XX")
    if data.get("database") != "connected":
        alerts.append("DATABASE_DOWN")
    if data.get("queue_cache") != "connected":
        alerts.append("QUEUE_CACHE_DOWN")
    if data.get("scheduler_stale") is True:
        alerts.append("SCHEDULER_STALE")
    if int(data.get("stuck_orders_count") or 0) > 0:
        alerts.append(f"STUCK_ORDERS:{data.get('stuck_orders_count')}")

    return len(alerts) == 0, {
        "http_status": code,
        "status": data.get("status"),
        "database": data.get("database"),
        "queue_cache": data.get("queue_cache"),
        "scheduler_stale": data.get("scheduler_stale"),
        "stuck_orders_count": data.get("stuck_orders_count"),
        "alerts": alerts,
    }


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
    ok, report = check_health(target)
    print(json.dumps(report, ensure_ascii=False))
    sys.exit(0 if ok else 2)
