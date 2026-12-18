"""Comprehensive test suite for JEEBLI SEO & Indexing, SSR HTML, Sitemap, Robots, Redirects, 404, Public Pages & RBAC."""

from __future__ import annotations

import json
import re

import pytest
from django.core.cache import cache
from django.test import Client
from rest_framework.test import APIClient

from apps.accounts.models import AdminAuditLog, Permission, RoleCode, User, UserPermissionOverride
from apps.accounts.rbac import ensure_default_rbac
from apps.accounts.services import ensure_role, issue_session_tokens
from apps.support.models import PublicSitePage, SeoNotFoundLog, SeoRedirect


def _auth_client(user: User) -> APIClient:
    client = APIClient()
    tokens = issue_session_tokens(user, device_platform="test")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return client


@pytest.mark.django_db
def test_full_seo_ssr_sitemap_robots_pages_redirects_404_maintenance_and_rbac():
    cache.clear()
    ensure_default_rbac()

    # 1) Create Super Admin, Limited Admin (no seo.manage / pages.manage), and Granted SEO Staff
    super_admin = User.objects.create_superuser(
        phone="+9647709990001",
        password="SuperStrongPassword!2026",
        full_name="المدير العام",
    )
    limited_admin = User.objects.create_user(
        phone="+9647709990002",
        password="LimitedStrongPassword!2026",
        full_name="موظف مالي محدود",
    )
    limited_admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_FINANCE))

    seo_staff = User.objects.create_user(
        phone="+9647709990003",
        password="SeoStrongPassword!2026",
        full_name="مسؤول السيو",
    )
    seo_staff.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPPORT))
    UserPermissionOverride.objects.create(
        user=seo_staff,
        permission=Permission.objects.get(code="seo.manage"),
        is_granted=True,
    )

    super_api = _auth_client(super_admin)
    limited_api = _auth_client(limited_admin)
    seo_api = _auth_client(seo_staff)
    anon_api = APIClient()
    http_client = Client()

    # 2) Unauthorized admin strictly gets 403 on SEO & Pages write endpoints
    assert limited_api.get("/api/v1/support/seo/admin/config/").status_code == 403
    assert limited_api.put("/api/v1/support/seo/admin/config/", {}, format="json").status_code == 403
    assert limited_api.post("/api/v1/support/seo/admin/publish/", {}, format="json").status_code == 403
    assert limited_api.get("/api/v1/support/seo/admin/audit/").status_code == 403
    assert limited_api.post("/api/v1/support/seo/admin/redirects/", {}, format="json").status_code == 403
    assert limited_api.post("/api/v1/support/pages/admin/", {}, format="json").status_code == 403

    # Granted seo.manage staff can access SEO manager, Super Admin can access both
    assert seo_api.get("/api/v1/support/seo/admin/config/").status_code == 200
    assert super_api.get("/api/v1/support/seo/admin/config/").status_code == 200

    # 3) SSR HTML verification for Home (/), Contact (/contact), Privacy (/privacy-policy), Terms (/terms)
    ssr_home = http_client.get("/public-ssr/")
    ssr_contact = http_client.get("/public-ssr/contact")
    ssr_privacy = http_client.get("/public-ssr/privacy-policy")
    ssr_terms = http_client.get("/public-ssr/terms")

    for res in (ssr_home, ssr_contact, ssr_privacy, ssr_terms):
        assert res.status_code == 200
        html = res.content.decode("utf-8")
        assert 'lang="ar" dir="rtl"' in html
        assert 'property="og:locale" content="ar_IQ"' in html
        assert 'name="twitter:card" content="summary_large_image"' in html
        assert 'rel="canonical"' in html
        assert 'application/ld+json' in html
        # Exactly one H1 per page
        assert len(re.findall(r"<h1\b", html, flags=re.IGNORECASE)) == 1

    # Unique titles and descriptions across all 4 core pages
    titles = [
        re.search(r"<title>(.*?)</title>", r.content.decode("utf-8")).group(1)
        for r in (ssr_home, ssr_contact, ssr_privacy, ssr_terms)
    ]
    descs = [
        re.search(r'<meta name="description" content="(.*?)"', r.content.decode("utf-8")).group(1)
        for r in (ssr_home, ssr_contact, ssr_privacy, ssr_terms)
    ]
    assert len(set(titles)) == 4
    assert len(set(descs)) == 4

    # Validate JSON-LD on Home (Organization, WebSite, WebPage, FAQPage) and Privacy (BreadcrumbList)
    home_ld_raw = re.search(
        r'<script id="jeebli-jsonld-seo" type="application/ld\+json">(.*?)</script>',
        ssr_home.content.decode("utf-8"),
        flags=re.DOTALL,
    ).group(1)
    home_ld_types = {item["@type"] for item in json.loads(home_ld_raw)}
    assert {"Organization", "WebSite", "WebPage", "FAQPage"}.issubset(home_ld_types)
    assert "LocalBusiness" not in home_ld_types  # Never fabricated without real admin address!

    priv_ld_raw = re.search(
        r'<script id="jeebli-jsonld-seo" type="application/ld\+json">(.*?)</script>',
        ssr_privacy.content.decode("utf-8"),
        flags=re.DOTALL,
    ).group(1)
    assert "BreadcrumbList" in {item["@type"] for item in json.loads(priv_ld_raw)}

    # Footer default links point to /privacy-policy and /terms (NOT /contact!)
    pub_landing = anon_api.get("/api/v1/support/public/landing/").json()["data"]["config"]
    assert pub_landing["footer"]["privacy_url"] == "/privacy-policy"
    assert pub_landing["footer"]["terms_url"] == "/terms"

    # 4) robots.txt & sitemap.xml
    robots_res = http_client.get("/robots.txt")
    assert robots_res.status_code == 200
    robots_txt = robots_res.content.decode("utf-8")
    assert "Disallow: /admin/" in robots_txt
    assert "Disallow: /api/" in robots_txt
    assert "Sitemap: https://jeebli.duckdns.org/sitemap.xml" in robots_txt

    sm_res = http_client.get("/sitemap.xml")
    assert sm_res.status_code == 200
    sm_xml = sm_res.content.decode("utf-8")
    assert "<loc>https://jeebli.duckdns.org/</loc>" in sm_xml
    assert "<loc>https://jeebli.duckdns.org/contact</loc>" in sm_xml
    assert "<loc>https://jeebli.duckdns.org/privacy-policy</loc>" in sm_xml
    assert "<loc>https://jeebli.duckdns.org/terms</loc>" in sm_xml
    assert "/admin" not in sm_xml
    assert "/portal" not in sm_xml

    # 5) Create Custom Page -> reserved slug blocked -> XSS stripped -> draft excluded -> publish -> SSR 200 + in Sitemap
    bad_slug = super_api.post(
        "/api/v1/support/pages/admin/",
        {"name": "صفحة محجوزة", "slug": "admin", "h1_title": "محجوز"},
        format="json",
    )
    assert bad_slug.status_code == 400

    draft_res = super_api.post(
        "/api/v1/support/pages/admin/",
        {
            "name": "من نحن",
            "slug": "about-jeebli",
            "h1_title": "عن منصة جيبلي للتوصيل",
            "body_html": '<p>نحن منصة عراقية.</p><script>alert("xss")</script><a href="javascript:alert(1)">خبيث</a>',
            "seo_title": "من نحن | جيبلي JEEBLI",
            "seo_description": "تعرف على قصة منصة جيبلي العراقية للتوصيل وخدماتها الموثوقة.",
            "publish_now": False,
        },
        format="json",
    )
    assert draft_res.status_code == 201
    about_page = draft_res.json()["data"]["page"]
    about_id = about_page["id"]
    assert "<script>" not in about_page["body_html"]
    assert "javascript:" not in about_page["body_html"]
    # Draft is NOT live and NOT in sitemap
    assert http_client.get("/public-ssr/about-jeebli").status_code == 404
    assert "about-jeebli" not in http_client.get("/sitemap.xml").content.decode("utf-8")

    # Publish custom page
    pub_pg = super_api.post(f"/api/v1/support/pages/admin/{about_id}/publish/", {"note": "نشر من نحن"}, format="json")
    assert pub_pg.status_code == 200
    assert http_client.get("/public-ssr/about-jeebli").status_code == 200
    assert "<loc>https://jeebli.duckdns.org/about-jeebli</loc>" in http_client.get("/sitemap.xml").content.decode("utf-8")

    # Attach custom page to footer custom_links & verify live landing returns it
    landing_draft = super_api.get("/api/v1/support/landing/admin/config/").json()["data"]["draft"]
    landing_draft["footer"]["custom_links"] = [
        {"id": "fl-1", "label": "من نحن", "page_id": about_id, "page_slug": "about-jeebli", "href": "/about-jeebli", "enabled": True, "open_in_new_tab": False}
    ]
    assert super_api.post("/api/v1/support/landing/admin/publish/", {"config": landing_draft, "note": "إضافة رابط من نحن"}, format="json").status_code == 200
    live_cfg = anon_api.get("/api/v1/support/public/landing/").json()["data"]["config"]
    assert any(l["href"] == "/about-jeebli" for l in live_cfg["footer"]["custom_links"])

    # Change published page slug -> automatic 301 redirect created!
    slug_chg = super_api.post(
        f"/api/v1/support/pages/admin/{about_id}/publish/",
        {
            "page": {
                **pub_pg.json()["data"]["page"]["draft"],
                "slug": "who-we-are",
            },
            "note": "تحديث الرابط",
        },
        format="json",
    )
    assert slug_chg.status_code == 200
    assert slug_chg.json()["data"]["auto_redirect_created"] == "/about-jeebli"
    redir_resp = http_client.get("/public-ssr/about-jeebli")
    assert redir_resp.status_code == 301
    assert redir_resp["Location"] == "/who-we-are"
    assert http_client.get("/public-ssr/who-we-are").status_code == 200

    # Privacy policy edit -> publish -> rollback
    priv_page = PublicSitePage.objects.get(page_kind=PublicSitePage.PageKind.PRIVACY)
    priv_pub = super_api.post(
        f"/api/v1/support/pages/admin/{priv_page.id}/publish/",
        {
            "page": {
                **super_api.get(f"/api/v1/support/pages/admin/{priv_page.id}/").json()["data"]["page"]["draft"],
                "h1_title": "سياسة الخصوصية المحدثة v2",
            },
            "note": "تحديث الخصوصية",
        },
        format="json",
    )
    assert priv_pub.status_code == 200
    assert "سياسة الخصوصية المحدثة v2" in http_client.get("/public-ssr/privacy-policy").content.decode("utf-8")
    rb_priv = super_api.post(f"/api/v1/support/pages/admin/{priv_page.id}/rollback/", {}, format="json")
    assert rb_priv.status_code == 200
    assert "سياسة الخصوصية المحدثة v2" not in http_client.get("/public-ssr/privacy-policy").content.decode("utf-8")

    # 6) Dangerous SEO guards (home noindex & Disallow: /) require explicit confirmation
    seo_draft = super_api.get("/api/v1/support/seo/admin/config/").json()["data"]["draft"]
    bad_noindex = super_api.put(
        "/api/v1/support/seo/admin/config/",
        {"config": {**seo_draft, "home_seo": {**seo_draft["home_seo"], "index": False}}},
        format="json",
    )
    assert bad_noindex.status_code == 400

    bad_robots = super_api.put(
        "/api/v1/support/seo/admin/config/",
        {"config": {**seo_draft, "robots_txt": "User-agent: *\nDisallow: /\n"}},
        format="json",
    )
    assert bad_robots.status_code == 400

    # 7) Redirect loop prevention + True 404 tracking & 1-click 301 resolution
    loop_res = super_api.post(
        "/api/v1/support/seo/admin/redirects/",
        {"source_path": "/loop-a", "target_url": "/loop-a", "status_code": 301},
        format="json",
    )
    assert loop_res.status_code == 400

    nf_resp = http_client.get("/public-ssr/broken-missing-link")
    assert nf_resp.status_code == 404
    assert "noindex" in nf_resp["X-Robots-Tag"]
    nf_log = SeoNotFoundLog.objects.get(path="/broken-missing-link")
    assert nf_log.hits >= 1
    res_404 = super_api.post(
        f"/api/v1/support/seo/admin/not-found-logs/{nf_log.id}/",
        {"action": "redirect", "target_url": "/contact"},
        format="json",
    )
    assert res_404.status_code == 200
    fixed_resp = http_client.get("/public-ssr/broken-missing-link")
    assert fixed_resp.status_code == 301
    assert fixed_resp["Location"] == "/contact"

    # 8) Domain switch readiness to https://jeebli.iq updates Canonical, Sitemap & robots automatically
    seo_iq = {**seo_draft, "site_url": "https://jeebli.iq"}
    assert super_api.post("/api/v1/support/seo/admin/publish/", {"config": seo_iq, "note": "تجهيز jeebli.iq"}, format="json").status_code == 200
    assert "Sitemap: https://jeebli.iq/sitemap.xml" in http_client.get("/robots.txt").content.decode("utf-8")
    assert "<loc>https://jeebli.iq/</loc>" in http_client.get("/sitemap.xml").content.decode("utf-8")
    assert 'rel="canonical" href="https://jeebli.iq/"' in http_client.get("/public-ssr/").content.decode("utf-8")

    # Switch back to jeebli.duckdns.org
    seo_back = {**seo_draft, "site_url": "https://jeebli.duckdns.org"}
    assert super_api.post("/api/v1/support/seo/admin/publish/", {"config": seo_back, "note": "العودة لنطاق التجربة"}, format="json").status_code == 200

    # 9) Maintenance mode returns HTTP 503 + Retry-After + X-Robots-Tag: noindex on SSR routes!
    m_cfg = super_api.get("/api/v1/support/maintenance/admin/").json()["data"]["config"]
    assert super_api.put("/api/v1/support/maintenance/admin/", {"config": {**m_cfg, "enabled": True}, "confirm_active_orders": True}, format="json").status_code == 200
    maint_ssr = http_client.get("/public-ssr/")
    assert maint_ssr.status_code == 503
    assert "Retry-After" in maint_ssr
    assert "noindex" in maint_ssr["X-Robots-Tag"]
    # Disable maintenance cleanly
    assert super_api.put("/api/v1/support/maintenance/admin/", {"config": {**m_cfg, "enabled": False}}, format="json").status_code == 200
    assert http_client.get("/public-ssr/").status_code == 200

    # 10) Internal SEO Audit & Audit Logs verified
    audit_res = super_api.get("/api/v1/support/seo/admin/audit/")
    assert audit_res.status_code == 200
    audit_data = audit_res.json()["data"]
    assert 0 <= audit_data["score"] <= 100
    assert audit_data["pages_audited"] >= 5
    assert AdminAuditLog.objects.filter(action="SEO_PUBLISHED").exists()
    assert AdminAuditLog.objects.filter(action="PUBLIC_PAGE_PUBLISHED").exists()
    assert SeoRedirect.objects.filter(source_path="/broken-missing-link").exists()
