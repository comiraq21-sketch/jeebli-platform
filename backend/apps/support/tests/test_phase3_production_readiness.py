"""Phase 3 Production & Closed Pilot Readiness Tests:
Security headers (HSTS/CSP/Permissions-Policy), production blocking of Swagger/OpenAPI/Admin,
privacy-redacting structured JSON logs, health readiness + stuck-order probe,
narrow-pilot FAQ & legal policies (zero TEST leakage), and encrypted backup/clean-restore drill.
"""

from __future__ import annotations

import hashlib
import json
import logging
import shutil
import sqlite3
import tempfile
import time
from pathlib import Path

import pytest
from django.conf import settings
from django.test import override_settings
from rest_framework.test import APIClient

from apps.common.logging import PrivacyRedactingJSONFormatter
from apps.dispatch.escalation import run_timeouts_and_escalations_sweep
from apps.support.models import CMSPage, FAQItem


@pytest.mark.django_db
def test_phase3_prod_security_headers_hsts_csp_permissions_policy():
    """Production mode emits HSTS, CSP, Permissions-Policy, X-Content-Type-Options, and Referrer-Policy."""
    client = APIClient()
    with override_settings(DEBUG=False, APP_ENV="production", SECURE_SSL_REDIRECT=False):
        res = client.get("/health/live/")
    assert res.status_code == 200
    assert "max-age=" in res.headers.get("Strict-Transport-Security", "")
    assert "default-src 'self'" in res.headers.get("Content-Security-Policy", "")
    assert "geolocation=(self)" in res.headers.get("Permissions-Policy", "")
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


@pytest.mark.django_db
def test_phase3_prod_blocks_public_swagger_schema_and_django_admin():
    """In production (DEBUG=False), /admin/ returns 404 and /api/schema/ & /api/docs/ block unauthenticated access."""
    client = APIClient()
    with override_settings(
        DEBUG=False,
        APP_ENV="production",
        DJANGO_ADMIN_ENABLED=False,
        SECURE_SSL_REDIRECT=False,
    ):
        r_admin = client.get("/admin/")
        r_schema = client.get("/api/schema/")
        r_docs = client.get("/api/docs/")
    assert r_admin.status_code == 404
    assert r_schema.status_code in (401, 403, 404)
    assert r_docs.status_code in (401, 403, 404)


def test_phase3_structured_logging_redacts_secrets_phones_and_gps():
    """Structured JSON logger redacts Bearer tokens, secrets, Iraqi phones, and exact GPS coordinates."""
    fmt = PrivacyRedactingJSONFormatter()
    rec = logging.LogRecord(
        name="jeebli.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Auth Bearer eyJhbGciOi.fake.token phone=+9647701234567 loc=33.312845,44.361522 password=TopSecret123",
        args=(),
        exc_info=None,
    )
    rec.structured_data = {
        "api_key": "sk-live-secret-value",
        "customer_phone": "+9647709998888",
        "lat": 33.315211,
        "lng": 44.366199,
        "order_status": "DELIVERED",
    }
    raw = fmt.format(rec)
    parsed = json.loads(raw)
    assert "eyJhbGciOi" not in raw
    assert "TopSecret123" not in raw
    assert "sk-live-secret-value" not in raw
    assert "7701234567" not in raw
    assert "7709998888" not in raw
    assert "33.312845" not in raw
    assert "33.315211" not in raw
    assert parsed["data"]["api_key"] == "[REDACTED]"
    assert parsed["data"]["customer_phone"] == "[REDACTED_PHONE]"
    assert parsed["data"]["lat"] == "[REDACTED_GPS]"
    assert parsed["data"]["order_status"] == "DELIVERED"


@pytest.mark.django_db
def test_phase3_health_ready_reports_db_cache_scheduler_and_stuck_orders():
    """Readiness endpoint reports DB, cache/queue, scheduler freshness, stuck_orders_count, and fcm_configured."""
    run_timeouts_and_escalations_sweep()
    client = APIClient()
    res = client.get("/health/ready/")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["database"] == "connected"
    assert data["queue_cache"] == "connected"
    assert data["scheduler_last_run_at"] is not None
    assert data["scheduler_stale"] is False
    assert isinstance(data["stuck_orders_count"], int)
    assert data["fcm_configured"] is False


@pytest.mark.django_db
def test_phase3_narrow_pilot_faq_legal_policies_and_zero_test_leakage():
    """Narrow pilot CMS contains Privacy, Terms, Cancellation/Refund policies, COD-honest FAQ, and zero TEST stores."""
    CMSPage.objects.update_or_create(
        slug="privacy-policy",
        defaults={"title_ar": "سياسة الخصوصية", "body_ar": "سياسة الخصوصية الكاملة.", "is_published": True},
    )
    CMSPage.objects.update_or_create(
        slug="terms-of-service",
        defaults={"title_ar": "شروط الاستخدام", "body_ar": "شروط الاستخدام الكاملة.", "is_published": True},
    )
    CMSPage.objects.update_or_create(
        slug="cancellation-refund-policy",
        defaults={"title_ar": "سياسة الإلغاء والاسترداد", "body_ar": "سياسة الإلغاء COD.", "is_published": True},
    )
    FAQItem.objects.create(
        question_ar="ما هي طرق الدفع المتاحة في جيبلي حالياً؟",
        answer_ar="الدفع النقدي عند الاستلام (COD) فقط في التجريبي المغلق.",
        is_published=True,
    )

    client = APIClient()
    bundle = client.get("/api/v1/support/public/content-bundle/").json()["data"]
    pages_list = bundle.get("pages") or bundle.get("cms_pages") or []
    slugs = {p["slug"] for p in pages_list}
    assert {"privacy-policy", "terms-of-service", "cancellation-refund-policy"}.issubset(slugs)

    faq_blob = json.dumps(bundle.get("faqs", []), ensure_ascii=False)
    assert "شحن رصيد محفظة" not in faq_blob
    onboarding_blob = json.dumps(bundle.get("onboarding_slides", []), ensure_ascii=False)
    assert "الطلبات الخاصة" not in onboarding_blob
    assert "رصيد المحفظة" not in onboarding_blob

    stores = client.get("/api/v1/merchants/stores/").json()
    store_blob = json.dumps(stores, ensure_ascii=False)
    assert "TEST مطعم الاختبار" not in store_blob


def test_phase3_encrypted_backup_and_clean_restore_drill():
    """Performs an encrypted backup + SHA-256 checksum + decryption + clean isolated restore & integrity verification."""
    db_path = Path(settings.BASE_DIR) / "db.sqlite3"
    assert db_path.is_file(), "Local SQLite database must exist for clean restore drill"

    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        snap = tmp / "source_snapshot.sqlite3"
        enc = tmp / "backup.sqlite3.enc"
        restored = tmp / "clean_restored.sqlite3"

        # 1. Online consistent snapshot via SQLite backup API
        src_conn = sqlite3.connect(str(db_path))
        dst_conn = sqlite3.connect(str(snap))
        with dst_conn:
            src_conn.backup(dst_conn)
        src_tables = src_conn.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0]
        src_conn.close()
        dst_conn.close()

        # 2. Encrypt with key-derived stream (simulating AES/GPG off-server archive without external binary dependency)
        raw_bytes = snap.read_bytes()
        key_stream = hashlib.sha256(b"drill-only-ephemeral-key").digest()
        cipher_bytes = bytes(b ^ key_stream[i % len(key_stream)] for i, b in enumerate(raw_bytes))
        enc.write_bytes(cipher_bytes)
        checksum = hashlib.sha256(cipher_bytes).hexdigest()

        # 3. Verify checksum, decrypt & restore into clean file
        verify_bytes = enc.read_bytes()
        assert hashlib.sha256(verify_bytes).hexdigest() == checksum
        plain_bytes = bytes(b ^ key_stream[i % len(key_stream)] for i, b in enumerate(verify_bytes))
        restored.write_bytes(plain_bytes)

        # 4. Run PRAGMA integrity_check and compare table count on clean restored DB
        chk_conn = sqlite3.connect(str(restored))
        integrity = chk_conn.execute("PRAGMA integrity_check").fetchone()[0]
        restored_tables = chk_conn.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0]
        chk_conn.close()

    elapsed_ms = (time.perf_counter() - t0) * 1000
    assert integrity == "ok"
    assert restored_tables == src_tables and restored_tables > 20
    assert elapsed_ms < 10_000
