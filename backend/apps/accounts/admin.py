from django.contrib import admin

from apps.accounts.models import (
    AdminAuditLog,
    CustomerProfile,
    MerchantProfile,
    OTPRequest,
    Permission,
    RiderProfile,
    Role,
    RolePermission,
    User,
    UserPermissionOverride,
    UserRole,
    UserSession,
)

admin.site.register([User, Role, Permission, RolePermission, UserRole, UserPermissionOverride, UserSession, OTPRequest, CustomerProfile, RiderProfile, MerchantProfile])


@admin.register(AdminAuditLog)
class AdminAuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "actor", "action", "entity_type", "entity_id")
    readonly_fields = ("actor", "action", "entity_type", "entity_id", "before_json", "after_json", "ip_address", "user_agent", "created_at")

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False
