"""Enforce JEEBLI closed-pilot production feature scope (COD + partner restaurants only)."""

from __future__ import annotations

import json

from django.core.management.base import BaseCommand

from apps.support.models import SystemSetting


PILOT_SCOPE_FLAGS = {
    "cod_enabled": True,
    "partner_restaurants_only": True,
    "wallet_checkout_enabled": False,
    "manual_wallet_topup_enabled": False,
    "non_partner_purchase_enabled": False,
    "private_rider_enabled": False,
    "online_payment_enabled": False,
    "push_enabled": False,
}


class Command(BaseCommand):
    help = "Enforce narrow closed-pilot scope: COD and partner restaurants only; disable wallet, manual top-up, non-partner, private rider, online payment, and push."

    def handle(self, *args, **options):
        obj, created = SystemSetting.objects.update_or_create(
            key="pilot_scope_flags",
            defaults={"value_json": PILOT_SCOPE_FLAGS},
        )

        # Also synchronize platform_system_settings.mobile_app toggles if present or initialize minimal override
        platform_obj = SystemSetting.objects.filter(key="platform_system_settings").first()
        platform_cfg = (
            dict(platform_obj.value_json)
            if (platform_obj and isinstance(platform_obj.value_json, dict))
            else {}
        )
        mobile_app = dict(platform_cfg.get("mobile_app") or {})
        mobile_app.update(
            {
                "allow_cod_payment": True,
                "allow_wallet_payment": False,
                "allow_online_payment": False,
                "enable_private_rider_orders": False,
                "enable_non_partner_purchase": False,
            }
        )
        platform_cfg["mobile_app"] = mobile_app
        SystemSetting.objects.update_or_create(
            key="platform_system_settings",
            defaults={"value_json": platform_cfg},
        )

        self.stdout.write(
            json.dumps(
                {
                    "status": "enforced",
                    "created": created,
                    "pilot_scope_flags": obj.value_json,
                },
                ensure_ascii=False,
            )
        )
