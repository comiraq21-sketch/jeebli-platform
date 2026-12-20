"""Staff Users CRUD, Granular User Permissions, Role RBAC Matrix, Global Sessions & Audit Export."""

from __future__ import annotations

import csv
import io

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import (
    PLATFORM_ADMIN_ROLES,
    AdminAuditLog,
    Permission,
    Role,
    RoleCode,
    RolePermission,
    User,
    UserPermissionOverride,
    UserRole,
    UserSession,
)
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.rbac import (
    ALL_PERMISSION_CODES,
    ensure_default_rbac,
    get_grouped_permission_catalog,
    get_role_baseline_permissions,
    get_user_effective_permissions,
    mask_phone_for_viewer,
    user_has_permission,
)
from apps.accounts.serializers import AdminAuditLogSerializer, UserSessionSerializer
from apps.accounts.services import (
    ROLE_LABELS,
    build_phone_lookup_candidates,
    ensure_role,
    record_audit_log,
)
from apps.common.pagination import paginate_queryset_response
from apps.common.responses import api_success


_PASSWORD_ERROR_AR = {
    "password_too_short": "كلمة المرور قصيرة جداً؛ يجب أن تتكون من 8 أحرف على الأقل.",
    "password_too_common": "كلمة المرور شائعة جداً وسهلة التخمين؛ يرجى اختيار كلمة مرور أقوى.",
    "password_entirely_numeric": "لا يمكن أن تتكون كلمة المرور من أرقام فقط؛ أضف حروفاً إليها.",
    "password_too_similar": "كلمة المرور مشابهة جداً لبيانات المستخدم؛ اختر كلمة مرور مختلفة.",
}


def _validate_staff_password(password: str, field_name: str = "password", user: User | None = None) -> None:
    if len(password) < 8:
        raise ValidationError({field_name: "كلمة المرور قصيرة جداً؛ يجب أن تتكون من 8 أحرف على الأقل."})
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        translated = []
        for err in exc.error_list:
            code = getattr(err, "code", None)
            if code in _PASSWORD_ERROR_AR:
                translated.append(_PASSWORD_ERROR_AR[code])
            else:
                translated.append(str(err.message))
        raise ValidationError({field_name: translated or ["كلمة المرور لا تستوفي متطلبات الأمان."]})


def _assert_can_manage_staff(user: User) -> None:
    if user.is_superuser or user.has_role(RoleCode.ADMIN_SUPER):
        return
    if user_has_permission(user, "staff.manage"):
        return
    raise PermissionDenied("يتطلب هذا الإجراء صلاحية إدارة الموظفين وصلاحيات المستخدمين.")


def _is_platform_owner(user: User | None) -> bool:
    return bool(user and getattr(user, "is_platform_owner", False))


def _guard_platform_owner_target(request, target: User, attempted_action: str = "ACCESS") -> None:
    """Block any non-owner staff (even another ADMIN_SUPER) from reading or mutating the Platform Owner."""
    if getattr(target, "is_platform_owner", False) and request.user.id != target.id:
        record_audit_log(
            actor=request.user,
            action="OWNER_ACCESS_ATTEMPT_BLOCKED",
            entity_type="User",
            entity_id=str(target.id),
            after={"attempted_action": attempted_action, "blocked": True},
            request=request,
        )
        raise PermissionDenied("غير مصرح بالوصول إلى هذا الحساب أو تعديله.")


def _visible_audit_logs_queryset(viewer: User | None):
    """Non-owners never see Platform Owner activity or blocked owner-access security alerts."""
    qs = AdminAuditLog.objects.select_related("actor").all()
    if _is_platform_owner(viewer):
        return qs
    owner_ids = list(User.objects.filter(is_platform_owner=True).values_list("id", flat=True))
    owner_id_strs = [str(oid) for oid in owner_ids]
    qs = qs.exclude(action="OWNER_ACCESS_ATTEMPT_BLOCKED")
    if owner_ids:
        qs = qs.exclude(actor_id__in=owner_ids)
        qs = qs.exclude(entity_type="User", entity_id__in=owner_id_strs)
    return qs


def _staff_queryset(viewer: User | None = None):
    qs = (
        User.objects.filter(
            Q(is_superuser=True) | Q(user_roles__role__code__in=list(PLATFORM_ADMIN_ROLES))
        )
        .prefetch_related("user_roles__role", "permission_overrides__permission")
        .distinct()
        .order_by("-created_at")
    )
    if viewer is not None and not _is_platform_owner(viewer):
        qs = qs.exclude(is_platform_owner=True)
    return qs


def _serialize_staff_user(u: User, viewer: User | None = None) -> dict:
    admin_roles = sorted(
        rc for rc in u.role_codes if rc in PLATFORM_ADMIN_ROLES
    )
    if u.is_superuser and RoleCode.ADMIN_SUPER not in admin_roles:
        admin_roles = sorted(set(admin_roles + [RoleCode.ADMIN_SUPER]))
    roles_ar = [ROLE_LABELS.get(rc, (rc, rc))[0] for rc in admin_roles]
    effective_perms = get_user_effective_permissions(u)
    now = timezone.now()
    active_sessions_count = UserSession.objects.filter(
        user=u, revoked_at__isnull=True, expires_at__gt=now
    ).count()
    audit_actions_count = AdminAuditLog.objects.filter(actor=u).count()
    custom_overrides_count = u.permission_overrides.count()
    from apps.accounts.rbac import mask_email_address, mask_phone_number

    phone_display = mask_phone_number(u.phone)

    return {
        "id": str(u.id),
        "full_name": u.full_name,
        "phone": phone_display,
        "email": mask_email_address(u.email) if u.email else None,
        "preferred_language": u.preferred_language,
        "is_active": u.is_active,
        "is_staff": u.is_staff,
        "is_superuser": u.is_superuser,
        "mfa_enabled": u.mfa_enabled,
        "roles": admin_roles,
        "roles_ar": roles_ar,
        "permissions": effective_perms,
        "custom_overrides_count": custom_overrides_count,
        "active_sessions_count": active_sessions_count,
        "audit_actions_count": audit_actions_count,
        "last_login": u.last_login.isoformat() if u.last_login else None,
        "created_at": u.created_at.isoformat(),
    }


def _build_user_permissions_payload(target: User, viewer: User | None = None) -> dict:
    ensure_default_rbac()
    baseline = sorted(get_role_baseline_permissions(target))
    effective = get_user_effective_permissions(target)
    overrides = [
        {"code": ov.permission.code, "is_granted": ov.is_granted}
        for ov in UserPermissionOverride.objects.filter(user=target).select_related("permission")
    ]
    admin_roles = sorted(rc for rc in target.role_codes if rc in PLATFORM_ADMIN_ROLES)
    if target.is_superuser and RoleCode.ADMIN_SUPER not in admin_roles:
        admin_roles = sorted(set(admin_roles + [RoleCode.ADMIN_SUPER]))
    roles_ar = [ROLE_LABELS.get(rc, (rc, rc))[0] for rc in admin_roles]
    phone_display = target.phone if (viewer is None or viewer.id == target.id) else mask_phone_for_viewer(target.phone, viewer)
    return {
        "user_id": str(target.id),
        "full_name": target.full_name or phone_display,
        "phone": phone_display,
        "roles": admin_roles,
        "roles_ar": roles_ar,
        "is_superuser": target.is_superuser,
        "role_baseline_permissions": baseline,
        "overrides": overrides,
        "effective_permissions": effective,
        "catalog": get_grouped_permission_catalog(),
    }


class AdminStaffStatsView(APIView):
    """Live overview KPIs for Staff Users, Roles, Active Sessions & Audit Logs."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        ensure_default_rbac()
        staff_qs = _staff_queryset(request.user)
        total_staff = staff_qs.count()
        active_staff = staff_qs.filter(is_active=True).count()
        suspended_staff = staff_qs.filter(is_active=False).count()
        mfa_enabled_staff = staff_qs.filter(mfa_enabled=True).count()

        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        staff_ids = list(staff_qs.values_list("id", flat=True))
        active_sessions_count = UserSession.objects.filter(
            user_id__in=staff_ids, revoked_at__isnull=True, expires_at__gt=now
        ).count()
        visible_logs = _visible_audit_logs_queryset(request.user)
        audit_logs_today = visible_logs.filter(created_at__gte=today_start).count()
        audit_logs_total = visible_logs.count()

        by_role = {}
        for rc in PLATFORM_ADMIN_ROLES:
            if rc == RoleCode.ADMIN_SUPER:
                cnt = staff_qs.filter(
                    Q(is_superuser=True) | Q(user_roles__role__code=RoleCode.ADMIN_SUPER)
                ).distinct().count()
            else:
                cnt = staff_qs.filter(user_roles__role__code=rc).distinct().count()
            by_role[rc] = {
                "count": cnt,
                "label_ar": ROLE_LABELS.get(rc, (rc, rc))[0],
            }

        return api_success(
            {
                "total_staff": total_staff,
                "active_staff": active_staff,
                "suspended_staff": suspended_staff,
                "mfa_enabled_staff": mfa_enabled_staff,
                "active_sessions_count": active_sessions_count,
                "audit_logs_today": audit_logs_today,
                "audit_logs_total": audit_logs_total,
                "by_role": by_role,
            }
        )


class AdminStaffListCreateView(APIView):
    """List all platform staff users or create a new staff member with roles & optional permissions."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        ensure_default_rbac()
        qs = _staff_queryset(request.user)
        role = (request.query_params.get("role") or "").strip()
        is_active = request.query_params.get("is_active")
        search = (request.query_params.get("search") or "").strip()

        if role in PLATFORM_ADMIN_ROLES:
            if role == RoleCode.ADMIN_SUPER:
                qs = qs.filter(Q(is_superuser=True) | Q(user_roles__role__code=RoleCode.ADMIN_SUPER))
            else:
                qs = qs.filter(user_roles__role__code=role)
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(phone__icontains=search)
                | Q(email__icontains=search)
            )
        return paginate_queryset_response(
            qs.distinct(),
            request,
            lambda page: [_serialize_staff_user(u, viewer=request.user) for u in page],
        )

    def post(self, request):
        _assert_can_manage_staff(request.user)
        ensure_default_rbac()

        full_name = str(request.data.get("full_name") or "").strip()
        phone = "".join(str(request.data.get("phone") or "").split())
        email = str(request.data.get("email") or "").strip() or None
        password = str(request.data.get("password") or "")
        preferred_language = str(request.data.get("preferred_language") or "ar").strip()
        is_active = bool(request.data.get("is_active", True))
        raw_roles = request.data.get("roles") or []
        raw_perm_codes = request.data.get("permission_codes")

        if not full_name:
            raise ValidationError({"full_name": "الاسم الكامل للمستخدم مطلوب."})
        if not phone:
            raise ValidationError({"phone": "رقم الهاتف مطلوب."})
        phone_candidates = build_phone_lookup_candidates(phone) or [phone]
        if User.objects.filter(phone__in=phone_candidates).exists():
            raise ValidationError({"phone": "رقم الهاتف مستخدم مسبقاً في النظام."})
        if email and User.objects.filter(email__iexact=email).exists():
            raise ValidationError({"email": "البريد الإلكتروني مستخدم مسبقاً في النظام."})
        _validate_staff_password(password, field_name="password")

        valid_roles = [r for r in raw_roles if r in PLATFORM_ADMIN_ROLES]
        if not valid_roles:
            raise ValidationError({"roles": "يرجى تحديد دور إداري واحد على الأقل."})

        with transaction.atomic():
            new_user = User.objects.create_user(
                phone=phone,
                password=password,
                full_name=full_name,
                email=email,
                preferred_language=preferred_language if preferred_language in ("ar", "en") else "ar",
                is_active=is_active,
                is_staff=True,
            )
            for rc in valid_roles:
                role_obj = ensure_role(rc)
                UserRole.objects.get_or_create(user=new_user, role=role_obj)

            if isinstance(raw_perm_codes, list):
                desired = set(c for c in raw_perm_codes if c in ALL_PERMISSION_CODES)
                baseline = get_role_baseline_permissions(new_user)
                perm_map = {p.code: p for p in Permission.objects.filter(code__in=ALL_PERMISSION_CODES)}
                for code in desired - baseline:
                    if code in perm_map:
                        UserPermissionOverride.objects.create(
                            user=new_user, permission=perm_map[code], is_granted=True
                        )
                for code in baseline - desired:
                    if code in perm_map:
                        UserPermissionOverride.objects.create(
                            user=new_user, permission=perm_map[code], is_granted=False
                        )

            record_audit_log(
                actor=request.user,
                action="STAFF_USER_CREATED",
                entity_type="User",
                entity_id=str(new_user.id),
                after={"full_name": full_name, "phone": phone, "roles": valid_roles},
                request=request,
            )

        return api_success(_serialize_staff_user(new_user), status_code=status.HTTP_201_CREATED)


class AdminStaffDetailView(APIView):
    """Retrieve detail, update profile/roles/status, or revoke admin access for a staff user."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request, pk):
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "VIEW_DETAIL")
        sessions = UserSession.objects.filter(user=target).order_by("-created_at")[:15]
        logs = AdminAuditLog.objects.filter(actor=target).select_related("actor").order_by("-created_at")[:25]
        return api_success(
            {
                "staff": _serialize_staff_user(target, viewer=request.user),
                "sessions": UserSessionSerializer(sessions, many=True).data,
                "recent_audit_logs": AdminAuditLogSerializer(logs, many=True).data,
            }
        )

    def patch(self, request, pk):
        _assert_can_manage_staff(request.user)
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "UPDATE_STAFF")
        before = {
            "full_name": target.full_name,
            "is_active": target.is_active,
            "roles": sorted(target.role_codes),
        }

        if "full_name" in request.data:
            fn = str(request.data.get("full_name") or "").strip()
            if not fn:
                raise ValidationError({"full_name": "الاسم الكامل مطلوب."})
            target.full_name = fn
        if "phone" in request.data:
            ph = "".join(str(request.data.get("phone") or "").split())
            if not ph:
                raise ValidationError({"phone": "رقم الهاتف مطلوب."})
            ph_candidates = build_phone_lookup_candidates(ph) or [ph]
            if User.objects.filter(phone__in=ph_candidates).exclude(id=target.id).exists():
                raise ValidationError({"phone": "رقم الهاتف مستخدم لحساب آخر."})
            target.phone = ph
        if "email" in request.data:
            em = str(request.data.get("email") or "").strip() or None
            if em and User.objects.filter(email__iexact=em).exclude(id=target.id).exists():
                raise ValidationError({"email": "البريد الإلكتروني مستخدم لحساب آخر."})
            target.email = em
        if "preferred_language" in request.data:
            lang = str(request.data.get("preferred_language") or "ar").strip()
            if lang in ("ar", "en"):
                target.preferred_language = lang
        if "is_active" in request.data:
            new_active = bool(request.data.get("is_active"))
            if target.id == request.user.id and not new_active:
                raise ValidationError({"is_active": "لا يمكنك إيقاف حسابك الحالي."})
            target.is_active = new_active
            if not new_active:
                UserSession.objects.filter(user=target, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )

        if "roles" in request.data:
            raw_roles = request.data.get("roles") or []
            valid_roles = [r for r in raw_roles if r in PLATFORM_ADMIN_ROLES]
            if not valid_roles:
                raise ValidationError({"roles": "يجب اختيار دور إداري واحد على الأقل."})
            if target.id == request.user.id and target.has_role(RoleCode.ADMIN_SUPER) and RoleCode.ADMIN_SUPER not in valid_roles:
                raise ValidationError({"roles": "لا يمكنك سحب صلاحية المدير العام من حسابك الحالي."})
            UserRole.objects.filter(user=target, role__code__in=list(PLATFORM_ADMIN_ROLES)).delete()
            for rc in valid_roles:
                UserRole.objects.get_or_create(user=target, role=ensure_role(rc))

        target.save()
        record_audit_log(
            actor=request.user,
            action="STAFF_USER_UPDATED",
            entity_type="User",
            entity_id=str(target.id),
            before=before,
            after={
                "full_name": target.full_name,
                "is_active": target.is_active,
                "roles": sorted(target.role_codes),
            },
            request=request,
        )
        return api_success(_serialize_staff_user(target))

    def delete(self, request, pk):
        _assert_can_manage_staff(request.user)
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "DELETE_STAFF")
        if target.id == request.user.id:
            raise ValidationError({"user": "لا يمكنك حذف أو إزالة حسابك الشخصي."})
        if target.is_superuser or target.has_role(RoleCode.ADMIN_SUPER):
            other_supers = (
                User.objects.filter(is_active=True)
                .filter(Q(is_superuser=True) | Q(user_roles__role__code=RoleCode.ADMIN_SUPER))
                .exclude(id=target.id)
                .distinct()
                .count()
            )
            if other_supers == 0:
                raise ValidationError({"user": "لا يمكن إزالة آخر مدير عام فعال في المنصة."})

        with transaction.atomic():
            UserRole.objects.filter(user=target, role__code__in=list(PLATFORM_ADMIN_ROLES)).delete()
            UserPermissionOverride.objects.filter(user=target).delete()
            target.is_staff = False
            target.is_superuser = False
            target.is_active = False
            target.save(update_fields=["is_staff", "is_superuser", "is_active", "updated_at"])
            UserSession.objects.filter(user=target, revoked_at__isnull=True).update(
                revoked_at=timezone.now()
            )
            record_audit_log(
                actor=request.user,
                action="STAFF_USER_REMOVED",
                entity_type="User",
                entity_id=str(target.id),
                after={"phone": target.phone, "full_name": target.full_name},
                request=request,
            )
        return api_success({"removed": True, "id": str(pk)})


class AdminStaffResetPasswordView(APIView):
    """Reset staff password and optionally revoke active sessions."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        _assert_can_manage_staff(request.user)
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "RESET_PASSWORD")
        new_password = str(request.data.get("new_password") or "")
        _validate_staff_password(new_password, field_name="new_password", user=target)

        target.set_password(new_password)
        target.save(update_fields=["password", "updated_at"])

        revoked_count = 0
        if bool(request.data.get("revoke_sessions", True)) and target.id != request.user.id:
            revoked_count = UserSession.objects.filter(user=target, revoked_at__isnull=True).update(
                revoked_at=timezone.now()
            )

        record_audit_log(
            actor=request.user,
            action="STAFF_PASSWORD_RESET",
            entity_type="User",
            entity_id=str(target.id),
            after={"revoked_sessions": revoked_count},
            request=request,
        )
        return api_success({"updated": True, "revoked_sessions": revoked_count})


class AdminStaffRevokeSessionsView(APIView):
    """Revoke all active sessions for a specific staff user."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        _assert_can_manage_staff(request.user)
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "REVOKE_SESSIONS")
        revoked_count = UserSession.objects.filter(user=target, revoked_at__isnull=True).update(
            revoked_at=timezone.now()
        )
        record_audit_log(
            actor=request.user,
            action="STAFF_SESSIONS_REVOKED",
            entity_type="User",
            entity_id=str(target.id),
            after={"revoked_count": revoked_count},
            request=request,
        )
        return api_success({"revoked_count": revoked_count})


class AdminStaffPermissionsView(APIView):
    """Inspect and update per-user granular permission overrides."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request, pk):
        _assert_can_manage_staff(request.user)
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "VIEW_PERMISSIONS")
        return api_success(_build_user_permissions_payload(target, viewer=request.user))

    def put(self, request, pk):
        _assert_can_manage_staff(request.user)
        ensure_default_rbac()
        target = get_object_or_404(_staff_queryset(), id=pk)
        _guard_platform_owner_target(request, target, "UPDATE_PERMISSIONS")

        if target.is_superuser:
            raise ValidationError(
                {"permissions": "حساب Superuser يمتلك كافة الصلاحيات بشكل دائم ولا يمكن تقييده."}
            )

        reset_defaults = bool(request.data.get("reset_to_role_defaults", False))
        with transaction.atomic():
            UserPermissionOverride.objects.filter(user=target).delete()
            if not reset_defaults:
                raw_codes = request.data.get("permission_codes")
                if not isinstance(raw_codes, list):
                    raise ValidationError({"permission_codes": "صيغة قائمة الصلاحيات غير صالحة."})
                desired = set(c for c in raw_codes if c in ALL_PERMISSION_CODES)
                if target.id == request.user.id and "staff.manage" not in desired:
                    raise ValidationError(
                        {"permission_codes": "لا يمكنك سحب صلاحية إدارة الصلاحيات من حسابك الحالي."}
                    )

                baseline = get_role_baseline_permissions(target)
                perm_map = {
                    p.code: p for p in Permission.objects.filter(code__in=ALL_PERMISSION_CODES)
                }
                to_create = []
                for code in desired - baseline:
                    if code in perm_map:
                        to_create.append(
                            UserPermissionOverride(user=target, permission=perm_map[code], is_granted=True)
                        )
                for code in baseline - desired:
                    if code in perm_map:
                        to_create.append(
                            UserPermissionOverride(user=target, permission=perm_map[code], is_granted=False)
                        )
                if to_create:
                    UserPermissionOverride.objects.bulk_create(to_create)

            payload = _build_user_permissions_payload(target)
            record_audit_log(
                actor=request.user,
                action="STAFF_USER_PERMISSIONS_UPDATED",
                entity_type="User",
                entity_id=str(target.id),
                after={
                    "reset_to_role_defaults": reset_defaults,
                    "effective_count": len(payload["effective_permissions"]),
                    "effective_permissions": payload["effective_permissions"],
                },
                request=request,
            )
        return api_success(payload)


class AdminRolePermissionsView(APIView):
    """Read & customize baseline RBAC permission matrix across Admin Roles."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def _build_matrix(self) -> dict:
        ensure_default_rbac()
        roles_data = []
        for rc in [
            RoleCode.ADMIN_SUPER,
            RoleCode.ADMIN_OPS,
            RoleCode.ADMIN_FINANCE,
            RoleCode.ADMIN_SUPPORT,
        ]:
            role = Role.objects.filter(code=rc).first()
            codes = (
                list(
                    RolePermission.objects.filter(role=role).values_list(
                        "permission__code", flat=True
                    )
                )
                if role
                else []
            )
            users_cnt = (
                User.objects.filter(user_roles__role=role).distinct().count() if role else 0
            )
            roles_data.append(
                {
                    "code": rc,
                    "name_ar": role.name_ar if role else ROLE_LABELS[rc][0],
                    "name_en": role.name_en if role else ROLE_LABELS[rc][1],
                    "users_count": users_cnt,
                    "permission_codes": codes,
                }
            )
        return {
            "roles": roles_data,
            "catalog": get_grouped_permission_catalog(),
        }

    def get(self, request):
        _assert_can_manage_staff(request.user)
        return api_success(self._build_matrix())

    def put(self, request):
        _assert_can_manage_staff(request.user)
        ensure_default_rbac()
        role_code = str(request.data.get("role_code") or "").strip()
        if role_code not in PLATFORM_ADMIN_ROLES:
            raise ValidationError({"role_code": "رمز الدور الإداري غير صالح."})
        raw_codes = request.data.get("permission_codes")
        if not isinstance(raw_codes, list):
            raise ValidationError({"permission_codes": "صيغة قائمة الصلاحيات غير صالحة."})

        desired = set(c for c in raw_codes if c in ALL_PERMISSION_CODES)
        if role_code == RoleCode.ADMIN_SUPER:
            desired.update({"staff.view", "staff.manage"})

        role = ensure_role(role_code)
        perms = list(Permission.objects.filter(code__in=list(desired)))
        with transaction.atomic():
            RolePermission.objects.filter(role=role).delete()
            RolePermission.objects.bulk_create(
                [RolePermission(role=role, permission=p) for p in perms],
                ignore_conflicts=True,
            )
            record_audit_log(
                actor=request.user,
                action="ROLE_PERMISSIONS_UPDATED",
                entity_type="Role",
                entity_id=role_code,
                after={"permission_codes": sorted(desired)},
                request=request,
            )
        return api_success(self._build_matrix())


class AdminGlobalSessionsView(APIView):
    """List currently active sessions across all platform staff users."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        _assert_can_manage_staff(request.user)
        now = timezone.now()
        staff_ids = list(_staff_queryset(request.user).values_list("id", flat=True))
        sessions = (
            UserSession.objects.filter(
                user_id__in=staff_ids, revoked_at__isnull=True, expires_at__gt=now
            )
            .select_related("user")
            .order_by("-created_at")[:80]
        )
        from apps.accounts.serializers import _mask_device_id, _mask_ip_address

        data = [
            {
                "id": str(s.id),
                "user_id": str(s.user_id),
                "user_name": s.user.full_name or mask_phone_for_viewer(s.user.phone, request.user),
                "user_phone": mask_phone_for_viewer(s.user.phone, request.user),
                "device_id": _mask_device_id(s.device_id),
                "device_platform": s.device_platform or "web",
                "ip_address": _mask_ip_address(s.ip_address),
                "created_at": s.created_at.isoformat(),
                "expires_at": s.expires_at.isoformat(),
            }
            for s in sessions
        ]
        return api_success(data)


class AdminGlobalSessionRevokeView(APIView):
    """Terminate a specific active staff session immediately."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        _assert_can_manage_staff(request.user)
        session = get_object_or_404(UserSession.objects.select_related("user"), id=pk)
        _guard_platform_owner_target(request, session.user, "REVOKE_GLOBAL_SESSION")
        if session.revoked_at is None:
            session.revoked_at = timezone.now()
            session.save(update_fields=["revoked_at", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="ADMIN_SESSION_REVOKED",
            entity_type="UserSession",
            entity_id=str(session.id),
            after={"target_user_id": str(session.user_id)},
            request=request,
        )
        return api_success({"revoked": True, "id": str(pk)})


class AdminAuditLogExportView(APIView):
    """Export filtered AdminAuditLogs to UTF-8 BOM CSV."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = _visible_audit_logs_queryset(request.user)
        search = (request.query_params.get("search") or "").strip()
        entity_type = (request.query_params.get("entity_type") or "").strip()
        if entity_type:
            qs = qs.filter(entity_type=entity_type)
        if search:
            qs = qs.filter(
                Q(action__icontains=search)
                | Q(entity_type__icontains=search)
                | Q(entity_id__icontains=search)
                | Q(actor__phone__icontains=search)
                | Q(actor__full_name__icontains=search)
            )

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["الوقت", "المنفذ", "الهاتف", "الإجراء", "الكيان", "معرف الكيان", "IP", "التفاصيل"])
        for log in qs[:1000]:
            writer.writerow(
                [
                    log.created_at.isoformat(),
                    (log.actor.full_name if log.actor else "System") or "—",
                    log.actor.phone if log.actor else "—",
                    log.action,
                    log.entity_type,
                    log.entity_id,
                    log.ip_address or "—",
                    str(log.after_json),
                ]
            )
        resp = HttpResponse(buf.getvalue().encode("utf-8-sig"), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="jeebli-audit-logs.csv"'
        return resp
