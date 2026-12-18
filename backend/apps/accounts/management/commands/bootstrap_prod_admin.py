"""Safely bootstrap the initial production ADMIN_SUPER account without printing secrets."""

from __future__ import annotations

import getpass
import os
import secrets
from pathlib import Path

import pyotp
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import Role, RoleCode, User, UserRole


class Command(BaseCommand):
    help = "Create or verify the initial production ADMIN_SUPER account without printing passwords."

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
            "--enable-mfa",
            action="store_true",
            default=True,
            help="Initialize TOTP MFA secret for the admin account (default: True).",
        )
        parser.add_argument(
            "--mfa-out-file",
            default="",
            help="Optional root-only (0600) file path to store the TOTP provisioning URI safely.",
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
            self.stdout.write(
                f"Admin account already exists for phone={phone} (id={existing.id}). No password changed."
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
        )

        # Ensure all base roles exist in the database (metadata only, zero fake users/orders)
        for code, label in RoleCode.choices:
            ar_name, _, en_name = label.partition(" / ")
            Role.objects.get_or_create(
                code=code,
                defaults={"name_ar": ar_name.strip(), "name_en": (en_name or ar_name).strip()},
            )

        if options["enable_mfa"]:
            secret = pyotp.random_base32()
            user.mfa_secret = secret
            user.mfa_enabled = True
            user.save(update_fields=["mfa_secret", "mfa_enabled", "updated_at"])
            mfa_out = (options["mfa_out_file"] or "").strip()
            if mfa_out:
                uri = pyotp.TOTP(secret).provisioning_uri(name=phone, issuer_name="JEEBLI Admin")
                out_path = Path(mfa_out)
                out_path.parent.mkdir(parents=True, exist_ok=True)
                fd = os.open(str(out_path), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as fh:
                    fh.write(f"phone={phone}\ntotp_uri={uri}\n")
                self.stdout.write(f"MFA provisioning URI written securely (0600) to {out_path}")

        self.stdout.write(
            f"Initial ADMIN_SUPER created successfully (id={user.id}, mfa_enabled={user.mfa_enabled}). Password was NOT printed."
        )
