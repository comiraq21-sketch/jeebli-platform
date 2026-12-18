"""Object-level permissions for merchants, branches, and store staff."""

from __future__ import annotations

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import PLATFORM_ADMIN_ROLES
from apps.merchants.models import MerchantStaff, MerchantStore


def is_platform_admin(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (user.is_superuser or bool(user.role_codes.intersection(PLATFORM_ADMIN_ROLES)))
    )


def is_store_member(user, store: MerchantStore, allowed_staff_roles: set[str] | None = None) -> bool:
    """Verify user is a platform admin, store owner, or active staff of that specific store."""
    if not user or not user.is_authenticated:
        return False
    if is_platform_admin(user):
        return True
    if store.merchant.user_id == user.id:
        return True
    qs = MerchantStaff.objects.filter(store=store, user=user, is_active=True)
    if allowed_staff_roles:
        qs = qs.filter(staff_role__in=allowed_staff_roles)
    return qs.exists()


def user_managed_store_ids(user) -> list:
    """Return list of MerchantStore UUIDs owned or staffed by user."""
    owned = list(MerchantStore.objects.filter(merchant__user=user).values_list("id", flat=True))
    staffed = list(
        MerchantStaff.objects.filter(user=user, is_active=True).values_list("store_id", flat=True)
    )
    return list({*owned, *staffed})


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view) -> bool:
        if request.method in SAFE_METHODS:
            return True
        return is_platform_admin(request.user)
