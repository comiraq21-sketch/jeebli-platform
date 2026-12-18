"""Swappable SMS OTP provider interface."""

from __future__ import annotations

import logging
from abc import ABC, abstractmethod

from django.conf import settings

logger = logging.getLogger(__name__)


class ProviderNotConfiguredError(RuntimeError):
    """Raised when a non-development provider is selected without credentials."""


class BaseSMSProvider(ABC):
    """Abstract interface for sending OTP and transactional SMS messages."""

    @abstractmethod
    def send_otp(self, phone: str, code: str, language: str = "ar") -> dict[str, str]:
        """Deliver an OTP code to the target phone number."""


class ConsoleSMSProvider(BaseSMSProvider):
    """Development/testing SMS provider that logs delivery without external calls."""

    def send_otp(self, phone: str, code: str, language: str = "ar") -> dict[str, str]:
        logger.info("[SMS-OTP:%s] phone=%s (dev/console provider)", language, phone)
        return {"provider": "console", "status": "queued"}


class UnconfiguredSMSProvider(BaseSMSProvider):
    """Fail-loudly adapter when an external provider lacks API credentials."""

    def __init__(self, provider_name: str) -> None:
        self.provider_name = provider_name

    def send_otp(self, phone: str, code: str, language: str = "ar") -> dict[str, str]:
        raise ProviderNotConfiguredError(
            f"SMS provider '{self.provider_name}' requires SMS_OTP_API_KEY credentials."
        )


def get_sms_provider() -> BaseSMSProvider:
    """Resolve the configured SMS OTP provider."""
    provider = getattr(settings, "SMS_OTP_PROVIDER", "console").lower()
    api_key = getattr(settings, "SMS_OTP_API_KEY", "")
    if provider == "console":
        return ConsoleSMSProvider()
    if not api_key:
        return UnconfiguredSMSProvider(provider)
    return UnconfiguredSMSProvider(provider)
