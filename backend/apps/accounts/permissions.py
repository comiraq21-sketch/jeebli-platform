"""Role-based DRF permission classes."""

from rest_framework.permissions import BasePermission

from apps.accounts.models import PLATFORM_ADMIN_ROLES, RoleCode


class IsPlatformAdmin(BasePermission):
    """Allows access only to active platform admin roles."""

    message = "يتطلب هذا الإجراء صلاحية إدارة المنصة."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (user.is_superuser or bool(user.role_codes.intersection(PLATFORM_ADMIN_ROLES)))
        )


def require_admin_permission(read_perm: str, write_perm: str | None = None):
    """Build a DRF permission class enforcing granular RBAC codes for read vs write methods."""

    class _GranularAdminPermission(BasePermission):
        message = "ليس لديك الصلاحية الكافية لتنفيذ هذا الإجراء."

        def has_permission(self, request, view) -> bool:
            user = request.user
            if not user or not user.is_authenticated:
                return False
            if user.is_superuser or user.has_role(RoleCode.ADMIN_SUPER):
                return True
            if not user.role_codes.intersection(PLATFORM_ADMIN_ROLES):
                return False
            from apps.accounts.rbac import user_has_permission

            is_safe = request.method in ("GET", "HEAD", "OPTIONS")
            needed = read_perm if is_safe else (write_perm or read_perm)
            return user_has_permission(user, needed)

    _GranularAdminPermission.__name__ = f"RequirePerm_{read_perm.replace('.', '_')}"
    return _GranularAdminPermission


def require_any_admin_permission(read_perms: list[str], write_perms: list[str] | None = None):
    """Build a DRF permission class enforcing ANY of the listed RBAC codes for read vs write methods."""

    class _GranularAnyAdminPermission(BasePermission):
        message = "ليس لديك الصلاحية الكافية لتنفيذ هذا الإجراء."

        def has_permission(self, request, view) -> bool:
            user = request.user
            if not user or not user.is_authenticated:
                return False
            if user.is_superuser or user.has_role(RoleCode.ADMIN_SUPER):
                return True
            if not user.role_codes.intersection(PLATFORM_ADMIN_ROLES):
                return False
            from apps.accounts.rbac import user_has_permission

            is_safe = request.method in ("GET", "HEAD", "OPTIONS")
            needed_list = read_perms if is_safe else (write_perms or read_perms)
            return any(user_has_permission(user, code) for code in needed_list)

    _GranularAnyAdminPermission.__name__ = f"RequireAnyPerm_{'_'.join(p.replace('.', '_') for p in read_perms)}"
    return _GranularAnyAdminPermission


class IsRider(BasePermission):
    """Allows access only to users with the RIDER role."""

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.has_role(RoleCode.RIDER))


class IsCustomer(BasePermission):
    """Allows access only to users with the CUSTOMER role."""

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.has_role(RoleCode.CUSTOMER))


class IsMerchantUser(BasePermission):
    """Allows access to merchant owners and staff."""

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return bool(
            user.role_codes.intersection({RoleCode.MERCHANT_OWNER, RoleCode.MERCHANT_STAFF})
        )
