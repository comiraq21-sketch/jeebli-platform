"""Tests for General Settings, Server Diagnostics, Real DB Backups, Invoice Logo Upload & Public Mobile Config."""

import gzip
import json

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.support.models import SystemSetting


def _client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_system_config_server_status_connection_test_and_public_mobile_bundle():
    admin = User.objects.create_user(phone="+9647704110001", full_name="مدير النظام", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    customer = User.objects.create_user(phone="+9647704110002", full_name="عميل")
    ensure_role_profile(customer, RoleCode.CUSTOMER)

    a_client = _client(admin)
    c_client = _client(customer)

    # RBAC check
    assert c_client.get("/api/v1/support/system/config/").status_code == 403
    assert c_client.get("/api/v1/support/system/server-status/").status_code == 403
    assert c_client.post("/api/v1/support/system/connection-test/", {}, format="json").status_code == 403

    # Initial GET config returns all 6 sections
    res_get = a_client.get("/api/v1/support/system/config/")
    assert res_get.status_code == 200
    cfg = res_get.json()["data"]
    for key in ("general", "server", "mobile_app", "invoice", "operations", "backup", "live_chat"):
        assert key in cfg

    # Google Maps validation: missing key rejected
    bad_maps = a_client.put(
        "/api/v1/support/system/config/",
        {"server": {"maps_provider": "google", "google_maps_api_key": ""}},
        format="json",
    )
    assert bad_maps.status_code == 400

    # Valid multi-section update + sync with google_maps_config + audit log
    upd = a_client.put(
        "/api/v1/support/system/config/",
        {
            "general": {"platform_name_ar": "جيبلي العراق", "tax_number": "TAX-7788"},
            "server": {"maps_provider": "google", "google_maps_api_key": "AIza-test-key-123"},
            "mobile_app": {"customer_android_version": "2.4.0", "force_update_customer": True},
            "invoice": {
                "company_title_ar": "فواتير جيبلي",
                "paper_size": "A4",
                "accent_color": "#0D1B3E",
                "tax_rate_percent": 5,
            },
            "operations": {"default_delivery_fee_iqd": 4000, "default_commission_percent": 12},
            "backup": {"retention_count": 5, "default_format": "json"},
            "live_chat": {
                "page_title_ar": "مركز مساعدة جيبلي",
                "chat_accent_color": "#1E3A8A",
                "polling_interval_sec": 6,
                "max_attachment_mb": 5,
                "canned_replies": ["أهلاً بك!", "تم الاستلام."],
            },
        },
        format="json",
    )
    assert upd.status_code == 200
    u_data = upd.json()["data"]
    assert u_data["general"]["platform_name_ar"] == "جيبلي العراق"
    assert u_data["invoice"]["paper_size"] == "A4"
    assert u_data["invoice"]["tax_rate_percent"] == 5.0
    assert u_data["operations"]["default_delivery_fee_iqd"] == 4000

    # google_maps_config synced cleanly
    maps_obj = SystemSetting.objects.get(key="google_maps_config")
    assert maps_obj.value_json["provider"] == "google"
    assert maps_obj.value_json["google_api_key"] == "AIza-test-key-123"
    assert AdminAuditLog.objects.filter(action="PLATFORM_SYSTEM_CONFIG_UPDATED").exists()

    # Server status & connection test
    srv_res = a_client.get("/api/v1/support/system/server-status/")
    assert srv_res.status_code == 200
    srv_data = srv_res.json()["data"]
    assert srv_data["database"]["status"] == "healthy"
    assert "disk_used_percent" in srv_data["storage"]
    assert srv_data["counts"]["users"] >= 2

    conn_res = a_client.post("/api/v1/support/system/connection-test/", {}, format="json")
    assert conn_res.status_code == 200
    conn_data = conn_res.json()["data"]
    assert conn_data["overall_status"] in {"ok", "warn"}
    assert len(conn_data["checks"]) >= 5

    # Public mobile-config accessible anonymously, does not leak google_maps_api_key
    anon = APIClient()
    pub_res = anon.get("/api/v1/support/public/mobile-config/")
    assert pub_res.status_code == 200
    pub_data = pub_res.json()["data"]
    assert pub_data["platform"]["platform_name_ar"] == "جيبلي العراق"
    assert pub_data["mobile_app"]["customer_android_version"] == "2.4.0"
    assert pub_data["invoice_public"]["accent_color"] == "#0D1B3E"
    assert pub_data["live_chat_public"]["max_attachment_mb"] == 5
    assert u_data["live_chat"]["page_title_ar"] == "مركز مساعدة جيبلي"
    assert u_data["live_chat"]["chat_accent_color"] == "#1E3A8A"
    assert len(u_data["live_chat"]["canned_replies"]) == 2
    assert "google_maps_api_key" not in json.dumps(pub_data)


@pytest.mark.django_db
def test_backups_create_download_delete_retention_and_invoice_logo(settings, tmp_path):
    settings.BACKUPS_DIR = str(tmp_path / "backups")
    settings.MEDIA_ROOT = str(tmp_path / "media")

    admin = User.objects.create_user(phone="+9647704110009", full_name="مدير النسخ", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    a_client = _client(admin)

    # 1. Retention = 2
    a_client.put(
        "/api/v1/support/system/config/",
        {"backup": {"retention_count": 2, "default_format": "json"}},
        format="json",
    )

    # 2. Create JSON compressed backup
    c1 = a_client.post(
        "/api/v1/support/system/backups/",
        {"format": "json", "note": "نسخة اختبار أولى"},
        format="json",
    )
    assert c1.status_code == 201
    b1 = c1.json()["data"]["backup"]
    assert b1["filename"].endswith(".json.gz")
    assert b1["size_bytes"] > 0

    # 3. List & Download & Verify gzipped JSON is parseable
    lst = a_client.get("/api/v1/support/system/backups/")
    assert lst.status_code == 200
    assert len(lst.json()["data"]["backups"]) == 1

    dl = a_client.get(f"/api/v1/support/system/backups/{b1['filename']}/download/")
    assert dl.status_code == 200
    raw_bytes = b"".join(dl.streaming_content)
    parsed_dump = json.loads(gzip.decompress(raw_bytes).decode("utf-8"))
    assert isinstance(parsed_dump, list)
    assert len(parsed_dump) >= 1

    # 4. Path traversal / dotfile rejection
    assert a_client.get("/api/v1/support/system/backups/..%2Fdb.sqlite3/download/").status_code in {400, 404}
    assert a_client.get("/api/v1/support/system/backups/.backups_meta.json/download/").status_code == 400
    assert a_client.delete("/api/v1/support/system/backups/.backups_meta.json/").status_code == 400

    # 5. Create 2 more backups to trigger retention_count=2 pruning
    a_client.post("/api/v1/support/system/backups/", {"format": "json", "note": "2"}, format="json")
    c3 = a_client.post("/api/v1/support/system/backups/", {"format": "json", "note": "3"}, format="json")
    assert c3.status_code == 201
    lst_after = a_client.get("/api/v1/support/system/backups/").json()["data"]["backups"]
    assert len(lst_after) == 2

    # 6. Delete remaining backup cleanly
    target_del = lst_after[0]["filename"]
    del_res = a_client.delete(f"/api/v1/support/system/backups/{target_del}/")
    assert del_res.status_code == 200
    assert len(a_client.get("/api/v1/support/system/backups/").json()["data"]["backups"]) == 1

    # 7. Invoice logo upload validation + success
    bad_file = SimpleUploadedFile("virus.exe", b"MZ...", content_type="application/octet-stream")
    assert a_client.post("/api/v1/support/system/invoice-logo/", {"file": bad_file}, format="multipart").status_code == 400

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    good_logo = SimpleUploadedFile("logo.png", png_bytes, content_type="image/png")
    up_res = a_client.post("/api/v1/support/system/invoice-logo/", {"file": good_logo}, format="multipart")
    assert up_res.status_code == 200
    assert "branding/invoice-logo-" in up_res.json()["data"]["logo_url"]


@pytest.mark.django_db
def test_aws_server_status_and_scheduled_backups_daily_weekly_monthly(settings, tmp_path):
    from datetime import datetime
    from zoneinfo import ZoneInfo

    from apps.support.system_settings_views import execute_scheduled_backup_if_due

    settings.BACKUPS_DIR = str(tmp_path / "auto_backups")
    settings.APP_ENV = "production"
    settings.ALLOWED_HOSTS = [
        "testserver",
        "jeebli.duckdns.org",
        "api.jeebli.duckdns.org",
        "admin.jeebli.duckdns.org",
        "portal.jeebli.duckdns.org",
    ]
    settings.CORS_ALLOWED_ORIGINS = [
        "https://jeebli.duckdns.org",
        "https://admin.jeebli.duckdns.org",
        "https://portal.jeebli.duckdns.org",
    ]

    admin = User.objects.create_user(phone="+9647704110099", full_name="مدير AWS", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    a_client = _client(admin)

    # 1. Server status exposes real AWS cloud metadata, Redis/Cache, and Celery scheduler
    srv_res = a_client.get("/api/v1/support/system/server-status/")
    assert srv_res.status_code == 200
    srv = srv_res.json()["data"]
    assert srv["cloud"]["provider"] == "AWS EC2"
    assert srv["cloud"]["active_urls"]["api"] == "https://api.jeebli.duckdns.org"
    assert srv["cloud"]["active_urls"]["public_site"] == "https://jeebli.duckdns.org"
    assert srv["cache"]["status"] == "ok"
    assert "scheduler" in srv

    # 2. Connection test includes redis_cache and celery_scheduler
    conn_res = a_client.post("/api/v1/support/system/connection-test/", {}, format="json")
    assert conn_res.status_code == 200
    check_keys = {c["key"] for c in conn_res.json()["data"]["checks"]}
    assert {"database", "redis_cache", "celery_scheduler", "media_storage", "backup_storage"}.issubset(check_keys)

    # 3. Save DAILY, WEEKLY, and MONTHLY automatic backup policies cleanly
    for payload in (
        {"auto_backup_enabled": True, "frequency": "DAILY", "backup_time": "03:00", "retention_count": 7},
        {"auto_backup_enabled": True, "frequency": "WEEKLY", "day_of_week": 4, "backup_time": "04:30", "retention_count": 8},
        {"auto_backup_enabled": True, "frequency": "MONTHLY", "day_of_month": 15, "backup_time": "02:00", "retention_count": 12},
    ):
        res = a_client.put("/api/v1/support/system/config/", {"backup": payload}, format="json")
        assert res.status_code == 200
        bkp_cfg = res.json()["data"]["backup"]
        assert bkp_cfg["frequency"] == payload["frequency"]
        assert bkp_cfg["next_scheduled_run_at"] is not None

    # 4. Verify MONTHLY scheduled execution runs on day 15 at 02:10 Asia/Baghdad, and is idempotent on second check
    tz = ZoneInfo("Asia/Baghdad")
    not_due_dt = datetime(2026, 6, 14, 2, 10, tzinfo=tz)
    r0 = execute_scheduled_backup_if_due(now_dt=not_due_dt)
    assert r0["ran"] is False
    assert r0["reason"] == "not_due_yet"

    due_dt = datetime(2026, 6, 15, 2, 10, tzinfo=tz)
    r1 = execute_scheduled_backup_if_due(now_dt=due_dt)
    assert r1["ran"] is True
    assert r1["status"] == "ok"
    assert r1["filename"].startswith("jeebli-auto-")

    # Second run in the same window must skip (idempotent)
    r2 = execute_scheduled_backup_if_due(now_dt=datetime(2026, 6, 15, 2, 25, tzinfo=tz))
    assert r2["ran"] is False
    assert r2["reason"] == "already_completed_for_slot"

    # Backup list marks the scheduled backup with source == "scheduled"
    lst = a_client.get("/api/v1/support/system/backups/").json()["data"]["backups"]
    assert any(item["filename"] == r1["filename"] and item["source"] == "scheduled" for item in lst)
