"""Safely bootstrap the initial production ADMIN_SUPER account without printing secrets.

MFA is NOT pre-activated before owner confirmation: the account starts with
mfa_enabled=False and mfa_secret="", and the owner completes interactive TOTP QR
enrollment and 6-digit verification on first login (while ADMIN_MFA_REQUIRED=True).
"""

from __future__ import annotations

import getpass
import os

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, RoleCode, User, UserRole


class Command(BaseCommand):
    help = "Create or verify the initial production ADMIN_SUPER account without printing passwords or pre-activating MFA."

    def add_arguments(self, parser):
        parser.add_argument(
            "--phone",
            default=os.getenv("INIT_ADMIN_PHONE", "").strip(),
            help="Admin phone number (e.g. +9647700000001). Defaults to INIT_ADMIN_PHONE env var.",
        )
        parser.add_argument(
            "--full-name",
            default=os.getenv("INIT_ADMIN_NAME", "JEEBLI Platform Admin").strip(),
            help="Full name for the admin user.",
        )
        parser.add_argument(
            "--email",
            default=os.getenv("INIT_ADMIN_EMAIL", "").strip(),
            help="Optional admin email address.",
        )
        parser.add_argument(
            "--reset-unconfirmed-mfa",
            action="store_true",
            default=False,
            help="Reset MFA to pending (mfa_enabled=False, mfa_secret='') for an existing admin who has not confirmed MFA yet.",
        )

    def handle(self, *args, **options):
        phone = (options["phone"] or "").strip()
        if not phone:
            raise CommandError("Admin phone is required via --phone or INIT_ADMIN_PHONE.")

        existing = User.objects.filter(phone=phone).first()
        if existing:
            super_role, _ = Role.objects.get_or_create(
                code=RoleCode.ADMIN_SUPER,
                defaults={"name_ar": "مدير عام", "name_en": "Super Admin"},
            )
            UserRole.objects.get_or_create(user=existing, role=super_role)
            if options["reset_unconfirmed_mfa"]:
                existing.mfa_enabled = False
                existing.mfa_secret = ""
                existing.save(update_fields=["mfa_enabled", "mfa_secret", "updated_at"])
                self.stdout.write(
                    f"Reset MFA to pending enrollment for admin id={existing.id}. Owner must scan QR and confirm TOTP on next login."
                )
            else:
                self.stdout.write(
                    f"Admin account already exists (id={existing.id}, mfa_enabled={existing.mfa_enabled}). No password changed."
                )
            return

        password = os.getenv("INIT_ADMIN_PASSWORD", "").strip()
        if not password:
            password = getpass.getpass("Enter strong password for initial ADMIN_SUPER (hidden): ").strip()
            confirm = getpass.getpass("Confirm password (hidden): ").strip()
            if password != confirm:
                raise CommandError("Passwords do not match.")
        if len(password) < 12:
            raise CommandError("Production admin password must be at least 12 characters long.")

        email = (options["email"] or "").strip() or None
        user = User.objects.create_superuser(
            phone=phone,
            password=password,
            full_name=options["full_name"],
            email=email,
            mfa_enabled=False,
            mfa_secret="",
        )

        # Ensure all base roles exist in the database (metadata only, zero fake users/orders)
        for code, label in RoleCode.choices:
            ar_name, _, en_name = label.partition(" / ")
            Role.objects.get_or_create(
                code=code,
                defaults={"name_ar": ar_name.strip(), "name_en": (en_name or ar_name).strip()},
            )

        self.stdout.write(
            f"Initial ADMIN_SUPER created successfully (id={user.id}, mfa_enabled=False). "
            "Owner will complete TOTP MFA QR setup and confirmation on first login. Password was NOT printed."
        )
