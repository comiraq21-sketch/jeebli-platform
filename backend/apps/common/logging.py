"""Structured JSON logging with strict redaction of secrets, phones, and exact GPS coordinates."""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timezone
from typing import Any

_SECRET_KEYS = {
    "password",
    "passwd",
    "secret",
    "token",
    "access",
    "refresh",
    "access_token",
    "refresh_token",
    "authorization",
    "api_key",
    "apikey",
    "server_key",
    "serverkey",
    "otp",
    "pin",
    "private_key",
    "webhook_secret",
    "totp_secret",
    "totp_uri",
    "mfa_secret",
    "qr_svg_data_uri",
}

_GPS_KEYS = {
    "lat",
    "lng",
    "lon",
    "latitude",
    "longitude",
    "origin_lat",
    "origin_lng",
    "dest_lat",
    "dest_lng",
}

_PHONE_RE = re.compile(r"(?:\+?964|00964|0)7\d{9}\b")
_BEARER_RE = re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9._\-]+")
_KV_SECRET_RE = re.compile(
    r"(?i)(password|secret|token|api_key|apikey|otp|authorization|totp_uri|mfa_secret)\s*[:=]\s*['\"]?[^\s,'\"\}]+['\"]?"
)
_OTPAUTH_RE = re.compile(r"otpauth://[^\s'\"\}]+")
_COORD_PAIR_RE = re.compile(r"\b(3[0-7]\.\d{4,})\s*,\s*(3[8-9]\.\d{4,}|4[0-9]\.\d{4,})\b")


def redact_text(value: str) -> str:
    """Redact bearer tokens, secret key-values, Iraqi phone numbers, and precise GPS pairs."""
    if not value:
        return value
    out = _BEARER_RE.sub(r"\1[REDACTED]", value)
    out = _OTPAUTH_RE.sub("[REDACTED_OTPAUTH]", out)
    out = _KV_SECRET_RE.sub(r"\1=[REDACTED]", out)
    out = _PHONE_RE.sub("[REDACTED_PHONE]", out)
    out = _COORD_PAIR_RE.sub("[REDACTED_GPS]", out)
    return out


def redact_payload(obj: Any) -> Any:
    """Recursively redact secrets, phones, and exact GPS coordinates from dict/list structures."""
    if isinstance(obj, dict):
        cleaned = {}
        for k, v in obj.items():
            kl = str(k).lower()
            if kl in _SECRET_KEYS or any(tok in kl for tok in ("secret", "password", "token", "api_key", "apikey")):
                cleaned[k] = "[REDACTED]"
            elif kl in _GPS_KEYS:
                cleaned[k] = "[REDACTED_GPS]"
            elif "phone" in kl or "mobile" in kl:
                cleaned[k] = "[REDACTED_PHONE]"
            else:
                cleaned[k] = redact_payload(v)
        return cleaned
    if isinstance(obj, list):
        return [redact_payload(item) for item in obj]
    if isinstance(obj, str):
        return redact_text(obj)
    return obj


class PrivacyRedactingJSONFormatter(logging.Formatter):
    """Structured JSON log formatter that strips secrets, phones, and exact GPS coordinates."""

    def format(self, record: logging.LogRecord) -> str:
        msg = redact_text(record.getMessage())
        entry: dict[str, Any] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": msg,
        }
        extra_data = getattr(record, "structured_data", None)
        if isinstance(extra_data, dict):
            entry["data"] = redact_payload(extra_data)
        if record.exc_info:
            entry["exception"] = redact_text(self.formatException(record.exc_info))
        return json.dumps(entry, ensure_ascii=False)
