"""DRF API Views for SEO & Indexing Management, Public Pages CMS, Redirects, and 404 Crawl Logs."""

from __future__ import annotations

import json

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import AdminAuditLog
from apps.accounts.permissions import require_admin_permission, require_any_admin_permission
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.support.models import (
    PublicSitePage,
    PublicSitePageVersion,
    SeoConfigVersion,
    SeoNotFoundLog,
    SeoRedirect,
    SystemSetting,
)
from apps.support.seo_service import (
    SEO_DRAFT_KEY,
    SEO_PUBLISHED_KEY,
    build_robots_txt,
    build_sitemap_entries,
    build_sitemap_xml,
    check_redirect_loop,
    ensure_system_legal_pages,
    invalidate_seo_and_site_caches,
    is_dangerous_robots,
    load_draft_seo_config,
    load_published_seo_config,
    normalize_path,
    page_to_snapshot,
    run_internal_seo_audit,
    sanitize_rich_html,
    sanitize_url,
    serialize_public_page,
    validate_and_sanitize_seo_config,
    validate_page_slug,
)

SEO_AUDIT_ACTIONS = [
    "SEO_DRAFT_SAVED",
    "SEO_PUBLISHED",
    "SEO_ROLLBACK",
    "SEO_SITEMAP_REGENERATED",
    "SEO_REDIRECT_CREATED",
    "SEO_REDIRECT_UPDATED",
    "SEO_REDIRECT_DELETED",
    "SEO_404_RESOLVED",
    "PUBLIC_PAGE_CREATED",
    "PUBLIC_PAGE_UPDATED",
    "PUBLIC_PAGE_PUBLISHED",
    "PUBLIC_PAGE_ROLLBACK",
    "PUBLIC_PAGE_DELETED",
]


def _validate_page_payload(data: dict, *, existing: PublicSitePage | None = None) -> dict:
    """Validate and sanitize PublicSitePage fields cleanly."""
    if not isinstance(data, dict):
        raise ValidationError({"page": "بيانات الصفحة غير صالحة."})

    name = str(data.get("name") if "name" in data else (existing.name if existing else "")).strip()
    if len(name) < 2 or len(name) > 160:
        raise ValidationError({"name": "اسم الصفحة مطلوب (بين 2 و160 حرفاً)."})

    raw_slug = data.get("slug") if "slug" in data else (existing.slug if existing else "")
    slug = validate_page_slug(str(raw_slug or ""), exclude_id=existing.id if existing else None)

    h1_title = str(data.get("h1_title") if "h1_title" in data else (existing.h1_title if existing else name)).strip()
    if len(h1_title) < 2 or len(h1_title) > 200:
        raise ValidationError({"h1_title": "العنوان الرئيسي (H1) مطلوب (بين 2 و200 حرف)."})

    subtitle = str(data.get("subtitle") if "subtitle" in data else (existing.subtitle if existing else "")).strip()[:320]
    body_html = sanitize_rich_html(
        data.get("body_html") if "body_html" in data else (existing.body_html if existing else "")
    )
    cover_image_url = sanitize_url(
        data.get("cover_image_url") if "cover_image_url" in data else (existing.cover_image_url if existing else ""),
        "cover_image_url",
    )
    cover_image_alt = str(
        data.get("cover_image_alt") if "cover_image_alt" in data else (existing.cover_image_alt if existing else "")
    ).strip()[:200]
    last_updated_label = str(
        data.get("last_updated_label")
        if "last_updated_label" in data
        else (existing.last_updated_label if existing else "")
    ).strip()[:80]

    page_status = str(
        data.get("status") if "status" in data else (existing.status if existing else PublicSitePage.Status.DRAFT)
    ).strip().upper()
    if page_status not in (PublicSitePage.Status.DRAFT, PublicSitePage.Status.PUBLISHED):
        page_status = PublicSitePage.Status.DRAFT

    is_visible = bool(data.get("is_visible") if "is_visible" in data else (existing.is_visible if existing else True))
    try:
        sort_order = max(0, min(9999, int(data.get("sort_order") if "sort_order" in data else (existing.sort_order if existing else 100))))
    except (TypeError, ValueError):
        sort_order = 100

    seo_in = data.get("seo") if isinstance(data.get("seo"), dict) else {}
    seo_title = str(
        seo_in.get("title")
        if "title" in seo_in
        else (data.get("seo_title") if "seo_title" in data else (existing.seo_title if existing else ""))
    ).strip()[:180]
    seo_description = str(
        seo_in.get("description")
        if "description" in seo_in
        else (data.get("seo_description") if "seo_description" in data else (existing.seo_description if existing else ""))
    ).strip()[:360]
    seo_canonical = sanitize_url(
        seo_in.get("canonical")
        if "canonical" in seo_in
        else (data.get("seo_canonical") if "seo_canonical" in data else (existing.seo_canonical if existing else "")),
        "seo_canonical",
    )
    seo_og_image_url = sanitize_url(
        seo_in.get("og_image_url")
        if "og_image_url" in seo_in
        else (data.get("seo_og_image_url") if "seo_og_image_url" in data else (existing.seo_og_image_url if existing else "")),
        "seo_og_image_url",
    )
    seo_og_image_alt = str(
        seo_in.get("og_image_alt")
        if "og_image_alt" in seo_in
        else (data.get("seo_og_image_alt") if "seo_og_image_alt" in data else (existing.seo_og_image_alt if existing else ""))
    ).strip()[:200]
    seo_index = bool(
        seo_in.get("index")
        if "index" in seo_in
        else (data.get("seo_index") if "seo_index" in data else (existing.seo_index if existing else True))
    )
    seo_follow = bool(
        seo_in.get("follow")
        if "follow" in seo_in
        else (data.get("seo_follow") if "seo_follow" in data else (existing.seo_follow if existing else True))
    )

    raw_schema = str(
        seo_in.get("schema_json")
        if "schema_json" in seo_in
        else (data.get("seo_schema_json") if "seo_schema_json" in data else (existing.seo_schema_json if existing else ""))
    ).strip()
    if raw_schema:
        try:
            parsed_schema = json.loads(raw_schema)
            if not isinstance(parsed_schema, (dict, list)):
                raise ValidationError({"seo_schema_json": "البيانات المنظمة JSON-LD يجب أن تكون كائن JSON صالح."})
            raw_schema = json.dumps(parsed_schema, ensure_ascii=False, indent=2)
        except json.JSONDecodeError as exc:
            raise ValidationError({"seo_schema_json": "صيغة JSON-LD غير صالحة."}) from exc

    return {
        "name": name,
        "slug": slug,
        "h1_title": h1_title,
        "subtitle": subtitle,
        "body_html": body_html,
        "cover_image_url": cover_image_url,
        "cover_image_alt": cover_image_alt,
        "last_updated_label": last_updated_label,
        "status": page_status,
        "is_visible": is_visible,
        "sort_order": sort_order,
        "seo_title": seo_title,
        "seo_description": seo_description,
        "seo_canonical": seo_canonical,
        "seo_og_image_url": seo_og_image_url,
        "seo_og_image_alt": seo_og_image_alt,
        "seo_index": seo_index,
        "seo_follow": seo_follow,
        "seo_schema_json": raw_schema,
    }


def _apply_snapshot_to_page(page: PublicSitePage, snap: dict, *, user=None) -> str | None:
    """Apply validated snapshot to live page fields; auto-create 301 redirect if published slug changed."""
    old_slug = page.slug
    was_published = page.status == PublicSitePage.Status.PUBLISHED
    for field in (
        "name",
        "slug",
        "h1_title",
        "subtitle",
        "body_html",
        "cover_image_url",
        "cover_image_alt",
        "last_updated_label",
        "status",
        "is_visible",
        "sort_order",
        "seo_title",
        "seo_description",
        "seo_canonical",
        "seo_og_image_url",
        "seo_og_image_alt",
        "seo_index",
        "seo_follow",
        "seo_schema_json",
    ):
        if field in snap:
            setattr(page, field, snap[field])
    page.updated_by = user
    if page.status == PublicSitePage.Status.PUBLISHED:
        page.published_at = timezone.now()
    page.draft_json = page_to_snapshot(page)

    created_redirect_path = None
    if was_published and old_slug and old_slug != page.slug and page.status == PublicSitePage.Status.PUBLISHED:
        src = normalize_path(f"/{old_slug}")
        tgt = normalize_path(f"/{page.slug}")
        if src != tgt:
            SeoRedirect.objects.update_or_create(
                source_path=src,
                defaults={
                    "target_url": tgt,
                    "status_code": SeoRedirect.StatusCode.PERMANENT_301,
                    "is_active": True,
                    "note": f"تحويل تلقائي بعد تغيير رابط الصفحة ({page.name})",
                    "created_by": user,
                },
            )
            created_redirect_path = src
    return created_redirect_path


# ==================== PUBLIC API ENDPOINTS ====================


class PublicPagesListView(APIView):
    """Public list of published visible pages (for navigation and dynamic rendering)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        ensure_system_legal_pages()
        pages = PublicSitePage.objects.filter(
            status=PublicSitePage.Status.PUBLISHED,
            is_visible=True,
        ).order_by("sort_order", "created_at")
        items = [
            {
                "id": str(p.id),
                "page_kind": p.page_kind,
                "name": p.name,
                "slug": p.slug,
                "url_path": f"/{p.slug}",
                "h1_title": p.h1_title,
                "subtitle": p.subtitle,
                "last_updated_label": p.last_updated_label,
                "seo_index": p.seo_index,
            }
            for p in pages
        ]
        return api_success({"items": items})


class PublicPageDetailView(APIView):
    """Public detail endpoint for any published visible page by slug."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, slug: str):
        ensure_system_legal_pages()
        clean_slug = str(slug or "").strip().lower().strip("/")
        page = PublicSitePage.objects.filter(
            slug=clean_slug,
            status=PublicSitePage.Status.PUBLISHED,
            is_visible=True,
        ).first()
        if page is None:
            return api_success(
                {"found": False, "message": "الصفحة غير موجودة."},
                status_code=status.HTTP_404_NOT_FOUND,
            )
        seo_cfg, _ = load_published_seo_config()
        payload = serialize_public_page(page, include_admin_fields=False)
        payload["site_url"] = seo_cfg["site_url"]
        return api_success({"found": True, "page": payload})


class PublicSeoMetaView(APIView):
    """Public SEO metadata (safe non-secret verification/tracking/organization info)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        seo_cfg, ver = load_published_seo_config()
        return api_success(
            {
                "version": ver,
                "site_url": seo_cfg["site_url"],
                "site_name_ar": seo_cfg["site_name_ar"],
                "site_name_en": seo_cfg["site_name_en"],
                "default_og_image_url": seo_cfg["default_og_image_url"],
                "home_seo": seo_cfg["home_seo"],
                "contact_seo": seo_cfg["contact_seo"],
                "tracking": seo_cfg["tracking"],
            }
        )


# ==================== ADMIN SEO & INDEXING MANAGER (STRICT seo.manage) ====================


class AdminSeoConfigView(APIView):
    """Read and save draft of global SEO, robots.txt, verification & tracking settings."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]
    parser_classes = [JSONParser]

    def get(self, request):
        ensure_system_legal_pages()
        draft = load_draft_seo_config()
        published, pub_ver = load_published_seo_config()
        sitemap_entries = build_sitemap_entries()
        audit = run_internal_seo_audit()

        pages = [
            serialize_public_page(p, include_admin_fields=False)
            for p in PublicSitePage.objects.all().order_by("sort_order", "created_at")
        ]

        versions = [
            {
                "id": str(v.id),
                "version_number": v.version_number,
                "status": v.status,
                "note": v.note,
                "created_by_name": (v.created_by.full_name or "مدير") if v.created_by else "النظام",
                "published_at": v.published_at.isoformat() if v.published_at else None,
                "created_at": v.created_at.isoformat(),
            }
            for v in SeoConfigVersion.objects.select_related("created_by")[:15]
        ]

        audit_logs = [
            {
                "id": str(a.id),
                "action": a.action,
                "actor_name": (a.actor.full_name or "مدير") if a.actor else "النظام",
                "created_at": a.created_at.isoformat(),
                "summary": a.after_json if isinstance(a.after_json, dict) else {},
            }
            for a in AdminAuditLog.objects.select_related("actor").filter(action__in=SEO_AUDIT_ACTIONS)[:25]
        ]

        return api_success(
            {
                "draft": draft,
                "published": published,
                "published_version": pub_ver,
                "pages": pages,
                "sitemap": {
                    "url": f"{published['site_url'].rstrip('/')}/sitemap.xml",
                    "robots_url": f"{published['site_url'].rstrip('/')}/robots.txt",
                    "count": len(sitemap_entries),
                    "entries": sitemap_entries,
                    "robots_preview": build_robots_txt(),
                },
                "audit": audit,
                "redirects_count": SeoRedirect.objects.filter(is_active=True).count(),
                "unresolved_404_count": SeoNotFoundLog.objects.filter(
                    resolved_redirect__isnull=True, is_ignored=False
                ).count(),
                "versions": versions,
                "audit_logs": audit_logs,
            }
        )

    def put(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        raw_cfg = body.get("config") if "config" in body else body
        sanitized = validate_and_sanitize_seo_config(
            raw_cfg,
            confirm_home_noindex=bool(body.get("confirm_home_noindex", False)),
            confirm_dangerous_robots=bool(body.get("confirm_dangerous_robots", False)),
        )
        SystemSetting.objects.update_or_create(
            key=SEO_DRAFT_KEY,
            defaults={
                "value_json": sanitized,
                "description": "Draft global SEO configuration for JEEBLI",
                "is_public": False,
            },
        )
        record_audit_log(
            actor=request.user,
            action="SEO_DRAFT_SAVED",
            entity_type="SeoConfig",
            entity_id=SEO_DRAFT_KEY,
            after={
                "site_url": sanitized["site_url"],
                "home_index": sanitized["home_seo"]["index"],
                "dangerous_robots": is_dangerous_robots(sanitized["robots_txt"]),
            },
            request=request,
        )
        return api_success({"saved": True, "draft": sanitized})


class AdminSeoPublishView(APIView):
    """Publish SEO draft live, create snapshot version, and invalidate caches immediately."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]
    parser_classes = [JSONParser]

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        note = str(body.get("note") or "").strip()[:255]
        raw_cfg = body.get("config")
        if raw_cfg is not None:
            sanitized = validate_and_sanitize_seo_config(
                raw_cfg,
                confirm_home_noindex=bool(body.get("confirm_home_noindex", False)),
                confirm_dangerous_robots=bool(body.get("confirm_dangerous_robots", False)),
            )
            SystemSetting.objects.update_or_create(
                key=SEO_DRAFT_KEY,
                defaults={"value_json": sanitized, "is_public": False},
            )
        else:
            sanitized = validate_and_sanitize_seo_config(
                load_draft_seo_config(),
                confirm_home_noindex=bool(body.get("confirm_home_noindex", False)),
                confirm_dangerous_robots=bool(body.get("confirm_dangerous_robots", False)),
            )

        last = SeoConfigVersion.objects.order_by("-version_number").first()
        next_ver = (last.version_number + 1) if last else 1
        SeoConfigVersion.objects.filter(status=SeoConfigVersion.Status.PUBLISHED).update(
            status=SeoConfigVersion.Status.ARCHIVED
        )
        ver_obj = SeoConfigVersion.objects.create(
            version_number=next_ver,
            status=SeoConfigVersion.Status.PUBLISHED,
            config_json=sanitized,
            note=note or f"نشر إعدادات السيو رقم {next_ver}",
            created_by=request.user,
            published_at=timezone.now(),
        )
        SystemSetting.objects.update_or_create(
            key=SEO_PUBLISHED_KEY,
            defaults={
                "value_json": sanitized,
                "description": "Published global SEO configuration for JEEBLI",
                "is_public": False,
            },
        )
        invalidate_seo_and_site_caches()

        record_audit_log(
            actor=request.user,
            action="SEO_PUBLISHED",
            entity_type="SeoConfigVersion",
            entity_id=str(ver_obj.id),
            after={"version_number": next_ver, "site_url": sanitized["site_url"], "note": ver_obj.note},
            request=request,
        )
        return api_success(
            {
                "published": True,
                "version_number": next_ver,
                "version_id": str(ver_obj.id),
                "config": sanitized,
            }
        )


class AdminSeoRollbackView(APIView):
    """Roll back global SEO settings to a previous published snapshot."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]
    parser_classes = [JSONParser]

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        version_id = str(body.get("version_id") or "").strip()
        if version_id:
            target = get_object_or_404(SeoConfigVersion, id=version_id)
        else:
            target = SeoConfigVersion.objects.filter(status=SeoConfigVersion.Status.ARCHIVED).first()
            if target is None:
                raise ValidationError({"version_id": "لا توجد نسخة سيو منشورة سابقة للرجوع إليها."})

        sanitized = validate_and_sanitize_seo_config(
            target.config_json,
            confirm_home_noindex=True,
            confirm_dangerous_robots=True,
        )
        last = SeoConfigVersion.objects.order_by("-version_number").first()
        next_ver = (last.version_number + 1) if last else 1
        SeoConfigVersion.objects.filter(status=SeoConfigVersion.Status.PUBLISHED).update(
            status=SeoConfigVersion.Status.ARCHIVED
        )
        new_ver = SeoConfigVersion.objects.create(
            version_number=next_ver,
            status=SeoConfigVersion.Status.PUBLISHED,
            config_json=sanitized,
            note=f"استرجاع إعدادات السيو من الإصدار #{target.version_number}",
            created_by=request.user,
            published_at=timezone.now(),
        )
        SystemSetting.objects.update_or_create(key=SEO_PUBLISHED_KEY, defaults={"value_json": sanitized, "is_public": False})
        SystemSetting.objects.update_or_create(key=SEO_DRAFT_KEY, defaults={"value_json": sanitized, "is_public": False})
        invalidate_seo_and_site_caches()

        record_audit_log(
            actor=request.user,
            action="SEO_ROLLBACK",
            entity_type="SeoConfigVersion",
            entity_id=str(new_ver.id),
            after={"restored_from_version": target.version_number, "new_version_number": next_ver},
            request=request,
        )
        return api_success(
            {
                "rolled_back": True,
                "restored_from_version": target.version_number,
                "version_number": next_ver,
                "config": sanitized,
            }
        )


class AdminSeoAuditView(APIView):
    """Run live internal SEO audit and return score + actionable findings."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]

    def get(self, request):
        return api_success(run_internal_seo_audit())


class AdminSeoSitemapView(APIView):
    """Inspect or force-regenerate Sitemap XML immediately."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]

    def get(self, request):
        seo_cfg, _ = load_published_seo_config()
        entries = build_sitemap_entries()
        return api_success(
            {
                "url": f"{seo_cfg['site_url'].rstrip('/')}/sitemap.xml",
                "count": len(entries),
                "entries": entries,
                "xml_preview": build_sitemap_xml(),
                "generated_at": timezone.now().isoformat(),
            }
        )

    def post(self, request):
        invalidate_seo_and_site_caches()
        seo_cfg, _ = load_published_seo_config()
        entries = build_sitemap_entries()
        xml_text = build_sitemap_xml()
        record_audit_log(
            actor=request.user,
            action="SEO_SITEMAP_REGENERATED",
            entity_type="Sitemap",
            entity_id="sitemap.xml",
            after={"count": len(entries)},
            request=request,
        )
        return api_success(
            {
                "regenerated": True,
                "url": f"{seo_cfg['site_url'].rstrip('/')}/sitemap.xml",
                "count": len(entries),
                "entries": entries,
                "xml_preview": xml_text,
                "generated_at": timezone.now().isoformat(),
            }
        )


class AdminSeoRedirectsView(APIView):
    """List and create 301/302 URL redirects with strict loop protection."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]
    parser_classes = [JSONParser]

    def get(self, request):
        items = [
            {
                "id": str(r.id),
                "source_path": r.source_path,
                "target_url": r.target_url,
                "status_code": r.status_code,
                "is_active": r.is_active,
                "hit_count": r.hit_count,
                "last_used_at": r.last_used_at.isoformat() if r.last_used_at else None,
                "note": r.note,
                "created_at": r.created_at.isoformat(),
            }
            for r in SeoRedirect.objects.all()[:200]
        ]
        return api_success({"items": items})

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        src = normalize_path(body.get("source_path") or "")
        if src == "/":
            raise ValidationError({"source_path": "لا يمكن تحويل الصفحة الرئيسية (/) من هنا."})
        tgt = str(body.get("target_url") or "").strip()
        check_redirect_loop(src, tgt)

        if SeoRedirect.objects.filter(source_path=src).exists():
            raise ValidationError({"source_path": f"يوجد تحويل مسجل مسبقاً للمسار {src}."})

        try:
            code = int(body.get("status_code") or 301)
        except (TypeError, ValueError):
            code = 301
        if code not in (301, 302):
            raise ValidationError({"status_code": "نوع التحويل يجب أن يكون 301 أو 302."})

        obj = SeoRedirect.objects.create(
            source_path=src,
            target_url=tgt,
            status_code=code,
            is_active=bool(body.get("is_active", True)),
            note=str(body.get("note") or "").strip()[:200],
            created_by=request.user,
        )
        # Auto-mark matching 404 log resolved if any
        SeoNotFoundLog.objects.filter(path=src).update(resolved_redirect=obj)
        record_audit_log(
            actor=request.user,
            action="SEO_REDIRECT_CREATED",
            entity_type="SeoRedirect",
            entity_id=str(obj.id),
            after={"source_path": src, "target_url": tgt, "status_code": code},
            request=request,
        )
        return api_success(
            {
                "id": str(obj.id),
                "source_path": obj.source_path,
                "target_url": obj.target_url,
                "status_code": obj.status_code,
                "is_active": obj.is_active,
            },
            status_code=status.HTTP_201_CREATED,
        )


class AdminSeoRedirectDetailView(APIView):
    """Update or delete a redirect rule."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]
    parser_classes = [JSONParser]

    def patch(self, request, pk):
        obj = get_object_or_404(SeoRedirect, id=pk)
        body = request.data if isinstance(request.data, dict) else {}
        src = normalize_path(body.get("source_path") or obj.source_path)
        tgt = str(body.get("target_url") if "target_url" in body else obj.target_url).strip()
        if src == "/":
            raise ValidationError({"source_path": "لا يمكن تحويل الصفحة الرئيسية (/)."})
        check_redirect_loop(src, tgt, exclude_id=obj.id)
        if SeoRedirect.objects.exclude(id=obj.id).filter(source_path=src).exists():
            raise ValidationError({"source_path": f"المسار {src} مستخدم بالفعل في تحويل آخر."})

        if "status_code" in body:
            code = int(body["status_code"])
            if code not in (301, 302):
                raise ValidationError({"status_code": "نوع التحويل يجب أن يكون 301 أو 302."})
            obj.status_code = code
        obj.source_path = src
        obj.target_url = tgt
        if "is_active" in body:
            obj.is_active = bool(body["is_active"])
        if "note" in body:
            obj.note = str(body.get("note") or "").strip()[:200]
        obj.save()

        record_audit_log(
            actor=request.user,
            action="SEO_REDIRECT_UPDATED",
            entity_type="SeoRedirect",
            entity_id=str(obj.id),
            after={"source_path": obj.source_path, "target_url": obj.target_url, "is_active": obj.is_active},
            request=request,
        )
        return api_success({"updated": True, "id": str(obj.id)})

    def delete(self, request, pk):
        obj = get_object_or_404(SeoRedirect, id=pk)
        src = obj.source_path
        obj.delete()
        record_audit_log(
            actor=request.user,
            action="SEO_REDIRECT_DELETED",
            entity_type="SeoRedirect",
            entity_id=str(pk),
            after={"source_path": src},
            request=request,
        )
        return api_success({"deleted": True})


class AdminSeoNotFoundLogsView(APIView):
    """List captured 404 broken URLs for SEO review."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]

    def get(self, request):
        show_all = str(request.query_params.get("all") or "").lower() == "true"
        qs = SeoNotFoundLog.objects.select_related("resolved_redirect").all()
        if not show_all:
            qs = qs.filter(is_ignored=False)
        items = [
            {
                "id": str(log.id),
                "path": log.path,
                "hits": log.hits,
                "last_seen_at": log.last_seen_at.isoformat(),
                "last_referer": log.last_referer,
                "is_ignored": log.is_ignored,
                "resolved_redirect_id": str(log.resolved_redirect_id) if log.resolved_redirect_id else None,
                "resolved_target_url": log.resolved_redirect.target_url if log.resolved_redirect else None,
            }
            for log in qs[:150]
        ]
        return api_success({"items": items})


class AdminSeoNotFoundLogActionView(APIView):
    """Convert a 404 log into a 301 redirect, ignore it, or delete it."""

    permission_classes = [IsAuthenticated, require_admin_permission("seo.manage")]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        log = get_object_or_404(SeoNotFoundLog, id=pk)
        body = request.data if isinstance(request.data, dict) else {}
        action = str(body.get("action") or "redirect").strip().lower()

        if action == "ignore":
            log.is_ignored = True
            log.save(update_fields=["is_ignored", "updated_at"])
            return api_success({"ignored": True})

        target_url = str(body.get("target_url") or "/").strip()
        check_redirect_loop(log.path, target_url)
        redir, _ = SeoRedirect.objects.update_or_create(
            source_path=log.path,
            defaults={
                "target_url": target_url,
                "status_code": SeoRedirect.StatusCode.PERMANENT_301,
                "is_active": True,
                "note": "تم إنشاؤه من سجل أخطاء 404",
                "created_by": request.user,
            },
        )
        log.resolved_redirect = redir
        log.is_ignored = False
        log.save(update_fields=["resolved_redirect", "is_ignored", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="SEO_404_RESOLVED",
            entity_type="SeoNotFoundLog",
            entity_id=str(log.id),
            after={"path": log.path, "target_url": target_url},
            request=request,
        )
        return api_success({"resolved": True, "redirect_id": str(redir.id), "target_url": target_url})

    def delete(self, request, pk):
        log = get_object_or_404(SeoNotFoundLog, id=pk)
        log.delete()
        return api_success({"deleted": True})


# ==================== ADMIN PUBLIC PAGES MANAGER (pages.manage OR cms.manage) ====================


class AdminPublicPagesView(APIView):
    """List all pages (Privacy, Terms, Custom) and create new custom pages."""

    permission_classes = [
        IsAuthenticated,
        require_any_admin_permission(
            ["pages.manage", "cms.manage", "cms.view", "seo.manage"],
            ["pages.manage", "cms.manage"],
        ),
    ]
    parser_classes = [JSONParser]

    def get(self, request):
        ensure_system_legal_pages()
        q = str(request.query_params.get("q") or "").strip()
        kind = str(request.query_params.get("kind") or "").strip().upper()
        qs = PublicSitePage.objects.all().order_by("sort_order", "created_at")
        if kind in (PublicSitePage.PageKind.PRIVACY, PublicSitePage.PageKind.TERMS, PublicSitePage.PageKind.CUSTOM):
            qs = qs.filter(page_kind=kind)
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(slug__icontains=q) | Q(h1_title__icontains=q))
        items = [serialize_public_page(p, include_admin_fields=True) for p in qs]
        return api_success({"items": items})

    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        validated = _validate_page_payload(body, existing=None)
        publish_now = bool(body.get("publish_now", False)) or validated["status"] == PublicSitePage.Status.PUBLISHED
        note = str(body.get("note") or "إنشاء صفحة جديدة").strip()[:255]

        page = PublicSitePage.objects.create(
            page_kind=PublicSitePage.PageKind.CUSTOM,
            name=validated["name"],
            slug=validated["slug"],
            h1_title=validated["h1_title"],
            subtitle=validated["subtitle"],
            body_html=validated["body_html"],
            cover_image_url=validated["cover_image_url"],
            cover_image_alt=validated["cover_image_alt"],
            last_updated_label=validated["last_updated_label"],
            status=PublicSitePage.Status.PUBLISHED if publish_now else PublicSitePage.Status.DRAFT,
            is_visible=validated["is_visible"],
            sort_order=validated["sort_order"],
            seo_title=validated["seo_title"],
            seo_description=validated["seo_description"],
            seo_canonical=validated["seo_canonical"],
            seo_og_image_url=validated["seo_og_image_url"],
            seo_og_image_alt=validated["seo_og_image_alt"],
            seo_index=validated["seo_index"],
            seo_follow=validated["seo_follow"],
            seo_schema_json=validated["seo_schema_json"],
            version_number=1,
            published_at=timezone.now() if publish_now else None,
            updated_by=request.user,
        )
        page.draft_json = page_to_snapshot(page)
        page.save(update_fields=["draft_json"])

        if publish_now:
            PublicSitePageVersion.objects.create(
                page=page,
                version_number=1,
                snapshot_json=page_to_snapshot(page),
                note=note,
                created_by=request.user,
            )
        invalidate_seo_and_site_caches()

        record_audit_log(
            actor=request.user,
            action="PUBLIC_PAGE_CREATED",
            entity_type="PublicSitePage",
            entity_id=str(page.id),
            after={"slug": page.slug, "status": page.status, "name": page.name},
            request=request,
        )
        return api_success(
            {"page": serialize_public_page(page, include_admin_fields=True)},
            status_code=status.HTTP_201_CREATED,
        )


class AdminPublicPageDetailView(APIView):
    """Read, save draft / update SEO, or delete a PublicSitePage."""

    permission_classes = [
        IsAuthenticated,
        require_any_admin_permission(
            ["pages.manage", "cms.manage", "cms.view", "seo.manage"],
            ["pages.manage", "cms.manage", "seo.manage"],
        ),
    ]
    parser_classes = [JSONParser]

    def get(self, request, pk):
        page = get_object_or_404(PublicSitePage, id=pk)
        return api_success({"page": serialize_public_page(page, include_admin_fields=True)})

    def put(self, request, pk):
        page = get_object_or_404(PublicSitePage, id=pk)
        body = request.data if isinstance(request.data, dict) else {}

        # Check granular permission: pure SEO-only edit allowed for seo.manage; content edit requires pages.manage/cms.manage
        from apps.accounts.rbac import user_has_permission

        can_edit_content = user_has_permission(request.user, "pages.manage") or user_has_permission(request.user, "cms.manage")
        seo_only = bool(body.get("seo_only", False))
        if not can_edit_content and not seo_only:
            return api_success(
                {"detail": "تحتاج صلاحية «إدارة الصفحات والمحتوى» لتعديل محتوى الصفحة."},
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if seo_only:
            # Update live SEO fields directly from SEO Manager
            merged = page_to_snapshot(page)
            for k in ("slug", "seo_title", "seo_description", "seo_canonical", "seo_og_image_url", "seo_og_image_alt", "seo_index", "seo_follow", "seo_schema_json"):
                if k in body:
                    merged[k] = body[k]
            if isinstance(body.get("seo"), dict):
                merged["seo"] = body["seo"]
            validated = _validate_page_payload(merged, existing=page)
            redir_created = _apply_snapshot_to_page(page, validated, user=request.user)
            page.save()
            invalidate_seo_and_site_caches()
            record_audit_log(
                actor=request.user,
                action="PUBLIC_PAGE_UPDATED",
                entity_type="PublicSitePage",
                entity_id=str(page.id),
                after={"slug": page.slug, "seo_only": True, "auto_redirect": redir_created},
                request=request,
            )
            return api_success(
                {
                    "saved": True,
                    "auto_redirect_created": redir_created,
                    "page": serialize_public_page(page, include_admin_fields=True),
                }
            )

        validated = _validate_page_payload(body, existing=page)
        save_mode = str(body.get("mode") or "draft").strip().lower()
        note = str(body.get("note") or "").strip()[:255]

        if save_mode == "publish":
            redir_created = _apply_snapshot_to_page(page, validated, user=request.user)
            page.version_number = (page.version_number or 0) + 1
            page.save()
            PublicSitePageVersion.objects.create(
                page=page,
                version_number=page.version_number,
                snapshot_json=page_to_snapshot(page),
                note=note or f"نشر التحديث رقم {page.version_number}",
                created_by=request.user,
            )
            invalidate_seo_and_site_caches()
            record_audit_log(
                actor=request.user,
                action="PUBLIC_PAGE_PUBLISHED",
                entity_type="PublicSitePage",
                entity_id=str(page.id),
                after={"slug": page.slug, "version_number": page.version_number, "auto_redirect": redir_created},
                request=request,
            )
            return api_success(
                {
                    "published": True,
                    "auto_redirect_created": redir_created,
                    "page": serialize_public_page(page, include_admin_fields=True),
                }
            )

        # Save draft without overwriting live published content (unless page itself is still DRAFT)
        page.draft_json = validated
        if page.status == PublicSitePage.Status.DRAFT:
            _apply_snapshot_to_page(page, validated, user=request.user)
        page.updated_by = request.user
        page.save()
        invalidate_seo_and_site_caches()

        record_audit_log(
            actor=request.user,
            action="PUBLIC_PAGE_UPDATED",
            entity_type="PublicSitePage",
            entity_id=str(page.id),
            after={"slug": validated["slug"], "mode": "draft"},
            request=request,
        )
        return api_success({"saved": True, "page": serialize_public_page(page, include_admin_fields=True)})

    def delete(self, request, pk):
        from apps.accounts.rbac import user_has_permission

        if not (user_has_permission(request.user, "pages.manage") or user_has_permission(request.user, "cms.manage")):
            return api_success(
                {"detail": "ليس لديك الصلاحية الكافية لحذف الصفحات."},
                status_code=status.HTTP_403_FORBIDDEN,
            )
        page = get_object_or_404(PublicSitePage, id=pk)
        if page.page_kind in (PublicSitePage.PageKind.PRIVACY, PublicSitePage.PageKind.TERMS):
            raise ValidationError({"page": "لا يمكن حذف صفحات سياسة الخصوصية أو الشروط والأحكام الأساسية؛ يمكنك إخفاؤها فقط."})
        slug = page.slug
        name = page.name
        page.delete()
        invalidate_seo_and_site_caches()
        record_audit_log(
            actor=request.user,
            action="PUBLIC_PAGE_DELETED",
            entity_type="PublicSitePage",
            entity_id=str(pk),
            after={"slug": slug, "name": name},
            request=request,
        )
        return api_success({"deleted": True})


class AdminPublicPagePublishView(APIView):
    """Publish current saved draft of a PublicSitePage."""

    permission_classes = [IsAuthenticated, require_any_admin_permission(["pages.manage", "cms.manage"])]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        page = get_object_or_404(PublicSitePage, id=pk)
        body = request.data if isinstance(request.data, dict) else {}
        note = str(body.get("note") or "").strip()[:255]
        raw_payload = body.get("page") if isinstance(body.get("page"), dict) else (page.draft_json or page_to_snapshot(page))
        merged = dict(raw_payload)
        if "status" not in body or body.get("force_publish", True):
            merged["status"] = PublicSitePage.Status.PUBLISHED
        validated = _validate_page_payload(merged, existing=page)
        redir_created = _apply_snapshot_to_page(page, validated, user=request.user)
        page.version_number = (page.version_number or 0) + 1
        page.save()

        PublicSitePageVersion.objects.create(
            page=page,
            version_number=page.version_number,
            snapshot_json=page_to_snapshot(page),
            note=note or f"نشر الإصدار #{page.version_number}",
            created_by=request.user,
        )
        invalidate_seo_and_site_caches()
        record_audit_log(
            actor=request.user,
            action="PUBLIC_PAGE_PUBLISHED",
            entity_type="PublicSitePage",
            entity_id=str(page.id),
            after={"slug": page.slug, "version_number": page.version_number, "auto_redirect": redir_created},
            request=request,
        )
        return api_success(
            {
                "published": True,
                "auto_redirect_created": redir_created,
                "page": serialize_public_page(page, include_admin_fields=True),
            }
        )


class AdminPublicPageRollbackView(APIView):
    """Roll back a PublicSitePage to a prior published snapshot."""

    permission_classes = [IsAuthenticated, require_any_admin_permission(["pages.manage", "cms.manage"])]
    parser_classes = [JSONParser]

    def post(self, request, pk):
        page = get_object_or_404(PublicSitePage, id=pk)
        body = request.data if isinstance(request.data, dict) else {}
        version_id = str(body.get("version_id") or "").strip()
        if version_id:
            target = get_object_or_404(PublicSitePageVersion, id=version_id, page=page)
        else:
            versions = list(page.versions.all()[:2])
            if len(versions) < 2:
                raise ValidationError({"version_id": "لا توجد نسخة سابقة منشورة لهذه الصفحة للرجوع إليها."})
            target = versions[1]

        validated = _validate_page_payload(target.snapshot_json, existing=page)
        _apply_snapshot_to_page(page, validated, user=request.user)
        page.version_number = (page.version_number or 0) + 1
        page.save()
        PublicSitePageVersion.objects.create(
            page=page,
            version_number=page.version_number,
            snapshot_json=page_to_snapshot(page),
            note=f"استرجاع من الإصدار #{target.version_number}",
            created_by=request.user,
        )
        invalidate_seo_and_site_caches()
        record_audit_log(
            actor=request.user,
            action="PUBLIC_PAGE_ROLLBACK",
            entity_type="PublicSitePage",
            entity_id=str(page.id),
            after={"restored_from_version": target.version_number, "new_version_number": page.version_number},
            request=request,
        )
        return api_success(
            {
                "rolled_back": True,
                "restored_from_version": target.version_number,
                "page": serialize_public_page(page, include_admin_fields=True),
            }
        )
