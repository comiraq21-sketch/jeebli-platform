"""Server-side Electronic Payment Gateway Verification & HMAC Webhook Security.

NEVER trust mobile/web client payment notifications alone. Every electronic payment
must be verified server-to-server with the gateway or via a cryptographically signed
(HMAC-SHA256) server-to-server webhook before any wallet balance is credited.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any

from django.conf import settings


class PaymentGatewayError(Exception):
    """Base error raised when server-to-server payment verification fails."""


class PaymentGatewayTimeoutError(PaymentGatewayError):
    """Raised when the payment gateway times out or is unreachable."""


@dataclass(frozen=True)
class GatewayVerificationResult:
    verified: bool
    gateway_status: str
    external_payment_id: str
    amount_iqd: int
    currency: str = "IQD"
    failure_reason: str = ""
    raw_payload: dict[str, Any] = field(default_factory=dict)


def compute_webhook_signature(raw_body: bytes, secret: str) -> str:
    """Compute hex-encoded HMAC-SHA256 signature for webhook payload verification."""
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


def verify_webhook_signature(*, raw_body: bytes, signature_header: str, secret: str | None = None) -> bool:
    """Constant-time HMAC-SHA256 verification for payment gateway webhooks."""
    signing_secret = secret if secret is not None else getattr(settings, "PAYMENT_WEBHOOK_SECRET", "")
    if not signing_secret or not signature_header:
        return False
    provided = signature_header.strip()
    if provided.lower().startswith("sha256="):
        provided = provided[7:].strip()
    expected = compute_webhook_signature(raw_body, signing_secret)
    return hmac.compare_digest(expected, provided)


class BasePaymentGatewayVerifier:
    """Interface for server-side payment gateway verifiers."""

    def verify_payment(
        self,
        *,
        external_payment_id: str,
        expected_amount_iqd: int,
        expected_currency: str = "IQD",
    ) -> GatewayVerificationResult:
        raise NotImplementedError


class MockPaymentGatewayVerifier(BasePaymentGatewayVerifier):
    """Deterministic server-side verifier for local dev and automated tests.

    Tests can register expected gateway states via `register_payment(...)` or
    simulate network timeouts via `register_timeout(...)`.
    """

    _registry: dict[str, dict[str, Any]] = {}
    _timeouts: set[str] = set()

    @classmethod
    def reset(cls) -> None:
        cls._registry.clear()
        cls._timeouts.clear()

    @classmethod
    def register_payment(
        cls,
        *,
        external_payment_id: str,
        status: str,
        amount_iqd: int,
        currency: str = "IQD",
        failure_reason: str = "",
    ) -> None:
        cls._timeouts.discard(external_payment_id)
        cls._registry[external_payment_id] = {
            "status": status,
            "amount_iqd": amount_iqd,
            "currency": currency,
            "failure_reason": failure_reason,
        }

    @classmethod
    def register_timeout(cls, external_payment_id: str) -> None:
        cls._timeouts.add(external_payment_id)

    def verify_payment(
        self,
        *,
        external_payment_id: str,
        expected_amount_iqd: int,
        expected_currency: str = "IQD",
    ) -> GatewayVerificationResult:
        if external_payment_id in self._timeouts:
            raise PaymentGatewayTimeoutError("انتهت مهلة الاتصال ببوابة الدفع الإلكتروني.")

        record = self._registry.get(external_payment_id)
        if record is None:
            return GatewayVerificationResult(
                verified=False,
                gateway_status="NOT_FOUND",
                external_payment_id=external_payment_id,
                amount_iqd=0,
                currency=expected_currency,
                failure_reason="المعاملة غير موجودة لدى بوابة الدفع.",
                raw_payload={"external_payment_id": external_payment_id, "status": "NOT_FOUND"},
            )

        gw_status = str(record["status"]).upper()
        gw_amount = int(record["amount_iqd"])
        gw_currency = str(record["currency"]).upper()

        if gw_status != "PAID":
            return GatewayVerificationResult(
                verified=False,
                gateway_status=gw_status,
                external_payment_id=external_payment_id,
                amount_iqd=gw_amount,
                currency=gw_currency,
                failure_reason=record.get("failure_reason") or f"حالة الدفع لدى البوابة: {gw_status}",
                raw_payload=dict(record),
            )

        if gw_amount != expected_amount_iqd or gw_currency != expected_currency.upper():
            return GatewayVerificationResult(
                verified=False,
                gateway_status="AMOUNT_OR_CURRENCY_MISMATCH",
                external_payment_id=external_payment_id,
                amount_iqd=gw_amount,
                currency=gw_currency,
                failure_reason=(
                    f"عدم تطابق المبلغ أو العملة مع بوابة الدفع "
                    f"(المتوقع {expected_amount_iqd} {expected_currency}، الفعلي {gw_amount} {gw_currency})."
                ),
                raw_payload=dict(record),
            )

        return GatewayVerificationResult(
            verified=True,
            gateway_status="PAID",
            external_payment_id=external_payment_id,
            amount_iqd=gw_amount,
            currency=gw_currency,
            raw_payload=dict(record),
        )


class HttpPaymentGatewayVerifier(BasePaymentGatewayVerifier):
    """Production server-to-server HTTP verifier for electronic payment gateways."""

    def __init__(self, *, verify_url: str, api_key: str, timeout_seconds: float = 10.0):
        self.verify_url = verify_url.rstrip("/")
        self.api_key = api_key
        self.timeout_seconds = timeout_seconds

    def verify_payment(
        self,
        *,
        external_payment_id: str,
        expected_amount_iqd: int,
        expected_currency: str = "IQD",
    ) -> GatewayVerificationResult:
        url = f"{self.verify_url}/{external_payment_id}"
        req = urllib.request.Request(
            url,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Accept": "application/json",
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_seconds) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError) as exc:
            raise PaymentGatewayTimeoutError(f"تعذر الاتصال ببوابة الدفع: {exc}") from exc
        except (ValueError, KeyError) as exc:
            raise PaymentGatewayError(f"استجابة غير صالحة من بوابة الدفع: {exc}") from exc

        gw_status = str(payload.get("status", "UNKNOWN")).upper()
        gw_amount = int(payload.get("amount_iqd", payload.get("amount", 0)))
        gw_currency = str(payload.get("currency", expected_currency)).upper()

        if gw_status != "PAID":
            return GatewayVerificationResult(
                verified=False,
                gateway_status=gw_status,
                external_payment_id=external_payment_id,
                amount_iqd=gw_amount,
                currency=gw_currency,
                failure_reason=str(payload.get("failure_reason", f"حالة البوابة: {gw_status}")),
                raw_payload=payload,
            )

        if gw_amount != expected_amount_iqd or gw_currency != expected_currency.upper():
            return GatewayVerificationResult(
                verified=False,
                gateway_status="AMOUNT_OR_CURRENCY_MISMATCH",
                external_payment_id=external_payment_id,
                amount_iqd=gw_amount,
                currency=gw_currency,
                failure_reason="عدم تطابق المبلغ أو العملة مع بوابة الدفع.",
                raw_payload=payload,
            )

        return GatewayVerificationResult(
            verified=True,
            gateway_status="PAID",
            external_payment_id=external_payment_id,
            amount_iqd=gw_amount,
            currency=gw_currency,
            raw_payload=payload,
        )


def get_payment_gateway_verifier(provider: str) -> BasePaymentGatewayVerifier:
    """Return the configured server-side verifier for the requested provider."""
    verify_url = getattr(settings, "PAYMENT_GATEWAY_VERIFY_URL", "")
    api_key = getattr(settings, "PAYMENT_GATEWAY_API_KEY", "")
    if provider != "MOCK_GATEWAY" and verify_url and api_key:
        return HttpPaymentGatewayVerifier(verify_url=verify_url, api_key=api_key)
    return MockPaymentGatewayVerifier()
