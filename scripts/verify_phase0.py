"""Automated verification for JEEBLI Phase 0 deliverables."""

from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    ".gitignore",
    ".env.example",
    "README.md",
    "PROJECT_STATUS.md",
    "docs/source/JEEBLI_Master_Prompt_AR.txt",
    "docs/01_requirements_analysis.md",
    "docs/02_assumptions_and_decisions.md",
    "docs/03_system_architecture.md",
    "docs/04_database_erd.md",
    "docs/05_user_flows.md",
    "docs/06_screens_and_wireframes.md",
    "docs/07_api_conventions.md",
    "design-system/tokens.json",
    "design-system/DESIGN_SYSTEM.md",
    "design-system/brand/jeebli-logo-horizontal-light.svg",
    "design-system/brand/jeebli-logo-horizontal-dark.svg",
    "design-system/brand/jeebli-logo-vertical.svg",
    "design-system/brand/jeebli-icon.svg",
    "design-system/brand/jeebli-logo-monochrome.svg",
    "backend/README.md",
    "backend/requirements.txt",
    "admin-web/README.md",
    "apps/customer_app/README.md",
    "apps/rider_app/README.md",
    "apps/merchant_app/README.md",
    "packages/jeebli_design_system/README.md",
    "infra/docker/docker-compose.yml",
    "infra/ci/.gitkeep",
]

DJANGO_APPS = [
    "accounts",
    "merchants",
    "catalog",
    "orders",
    "dispatch",
    "wallets",
    "billing",
    "messaging",
    "notifications",
    "support",
    "analytics",
]

SECTION_12_ENTITIES = [
    "Users", "Roles", "Permissions", "UserSessions", "OTPRequests",
    "CustomerProfiles", "RiderProfiles", "MerchantProfiles",
    "MerchantStores", "StoreBranches", "StoreHours", "ServiceAreas",
    "Addresses", "SavedLocations",
    "Categories", "Products", "ProductImages", "ProductVariants",
    "ProductOptions", "Inventory", "StockMovements",
    "Orders", "OrderItems", "OrderStatusHistory", "OrderAssignments",
    "DeliveryTasks", "DeliveryProofs", "Cancellations",
    "Chats", "Messages", "MessageAttachments", "Calls",
    "Subscriptions", "SubscriptionPlans", "SubscriptionPayments",
    "Wallets", "WalletLedger", "CommissionRules", "CommissionEntries",
    "Payments", "Refunds", "Settlements", "MerchantPayouts",
    "Receipts", "FinancialReconciliation",
    "Coupons", "Promotions", "LoyaltyAccounts", "LoyaltyTransactions",
    "Ratings", "Reviews",
    "Notifications", "SupportTickets", "Complaints", "Disputes",
    "AdminAuditLogs", "FeatureFlags", "SystemSettings",
    "Cities", "Districts", "Geofences", "LocationUpdates",
]


def check_required_files(errors: list[str]) -> None:
    for rel in REQUIRED_FILES:
        path = ROOT / rel
        if not path.is_file():
            errors.append(f"Missing required file: {rel}")
        elif rel != "infra/ci/.gitkeep" and path.stat().st_size == 0:
            errors.append(f"Empty required file: {rel}")

    for app in DJANGO_APPS:
        init_file = ROOT / "backend" / "apps" / app / "__init__.py"
        if not init_file.is_file():
            errors.append(f"Missing Django app folder/init: backend/apps/{app}/__init__.py")


def check_tokens(errors: list[str]) -> None:
    tokens_path = ROOT / "design-system" / "tokens.json"
    if not tokens_path.is_file():
        return
    try:
        data = json.loads(tokens_path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"Invalid JSON in tokens.json: {exc}")
        return

    brand = data.get("brand", {})
    if brand.get("nameAr") != "جيبلي" or brand.get("nameEn") != "JEEBLI":
        errors.append("tokens.json brand names must match 'جيبلي' and 'JEEBLI'")
    if brand.get("defaultCurrency") != "IQD" or brand.get("defaultDirection") != "rtl":
        errors.append("tokens.json must default to IQD and rtl")

    yellow = data.get("color", {}).get("brand", {}).get("yellow", {}).get("primary")
    navy = data.get("color", {}).get("brand", {}).get("navy", {}).get("primary")
    if yellow != "#FFC700" or navy != "#0D1B3E":
        errors.append("tokens.json brand colors mismatch (#FFC700 / #0D1B3E)")

    fonts = data.get("typography", {}).get("fontFamily", {})
    if fonts.get("arabicPrimary") != "Cairo" or fonts.get("arabicFallback") != "Tajawal":
        errors.append("tokens.json Arabic fonts mismatch")


def check_svgs(errors: list[str]) -> None:
    svg_dir = ROOT / "design-system" / "brand"
    logo_text_svgs = {
        "jeebli-logo-horizontal-light.svg",
        "jeebli-logo-horizontal-dark.svg",
        "jeebli-logo-vertical.svg",
        "jeebli-logo-monochrome.svg",
    }
    for svg_file in sorted(svg_dir.glob("*.svg")):
        content = svg_file.read_text(encoding="utf-8")
        try:
            tree = ET.fromstring(content)
        except ET.ParseError as exc:
            errors.append(f"Invalid XML in {svg_file.name}: {exc}")
            continue
        if not tree.tag.endswith("svg"):
            errors.append(f"Root tag is not <svg> in {svg_file.name}")
        if svg_file.name in logo_text_svgs:
            if "جيبلي" not in content or "JEEBLI" not in content:
                errors.append(f"{svg_file.name} missing exact 'جيبلي' or 'JEEBLI' text")


def check_erd_entities(errors: list[str]) -> None:
    erd_path = ROOT / "docs" / "04_database_erd.md"
    if not erd_path.is_file():
        return
    erd_text = erd_path.read_text(encoding="utf-8")
    missing = [entity for entity in SECTION_12_ENTITIES if entity not in erd_text]
    if missing:
        errors.append(f"ERD missing Section 12 entities: {', '.join(missing)}")


def check_env_and_docker(errors: list[str]) -> None:
    env_path = ROOT / ".env.example"
    if env_path.is_file():
        env_text = env_path.read_text(encoding="utf-8")
        for expected in ("DEFAULT_CURRENCY=IQD", "DEFAULT_TIMEZONE=Asia/Baghdad", "DJANGO_SECRET_KEY=change-me"):
            if expected not in env_text:
                errors.append(f".env.example missing {expected}")

    compose_path = ROOT / "infra" / "docker" / "docker-compose.yml"
    if compose_path.is_file():
        compose_text = compose_path.read_text(encoding="utf-8")
        for svc in ("postgres:", "redis:", "backend:", "celery_worker:", "admin_web:"):
            if svc not in compose_text:
                errors.append(f"docker-compose.yml missing service {svc}")


def main() -> int:
    errors: list[str] = []
    check_required_files(errors)
    check_tokens(errors)
    check_svgs(errors)
    check_erd_entities(errors)
    check_env_and_docker(errors)

    if errors:
        print("Phase 0 verification FAILED:")
        for err in errors:
            print(f" - {err}")
        return 1

    print(
        "Phase 0 verification PASSED: "
        f"{len(REQUIRED_FILES)} core files, {len(DJANGO_APPS)} Django app packages, "
        f"5 SVGs, tokens.json, .env.example, docker-compose.yml, and "
        f"{len(SECTION_12_ENTITIES)} Section-12 entities verified."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
