"""ViewSets for Regions (Cities/Districts/Geofences/Addresses) and Merchants/Stores."""

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated

from apps.accounts.models import MerchantProfile, RoleCode
from apps.accounts.services import ensure_role, record_audit_log
from apps.common.responses import api_success
from apps.merchants.models import (
    Address,
    City,
    District,
    Geofence,
    MerchantStaff,
    MerchantStore,
    SavedLocation,
    ServiceArea,
    StoreBranch,
    StoreHour,
)
from apps.merchants.permissions import (
    IsAdminOrReadOnly,
    is_platform_admin,
    is_store_member,
    user_managed_store_ids,
)
from apps.merchants.serializers import (
    AddressSerializer,
    CitySerializer,
    DistrictSerializer,
    GeofenceSerializer,
    MerchantStaffSerializer,
    MerchantStoreSerializer,
    SavedLocationSerializer,
    ServiceAreaSerializer,
    StoreBranchSerializer,
    StoreHourSerializer,
)


class CityViewSet(viewsets.ModelViewSet):
    queryset = City.objects.filter(is_active=True)
    serializer_class = CitySerializer
    permission_classes = [IsAdminOrReadOnly]
    search_fields = ["name_ar", "name_en", "governorate_ar"]

    def get_queryset(self):
        from django.db.models import Q
        from apps.support.customer_app_views import is_test_caller

        if is_platform_admin(self.request.user):
            return City.objects.all()
        qs = City.objects.filter(is_active=True)
        if not is_test_caller(self.request):
            qs = (
                qs.exclude(name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                .exclude(name_en__iregex=r"(^|\b)TEST(\b|[-_])")
                .filter(
                    Q(store_branches__store__is_active=True)
                    | Q(geofences__is_active=True)
                )
                .distinct()
            )
        return qs


class DistrictViewSet(viewsets.ModelViewSet):
    serializer_class = DistrictSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["city", "is_active"]
    search_fields = ["name_ar", "name_en"]

    def get_queryset(self):
        from apps.support.customer_app_views import is_test_caller

        qs = District.objects.select_related("city").all()
        if not is_platform_admin(self.request.user):
            qs = qs.filter(is_active=True)
            if not is_test_caller(self.request):
                qs = (
                    qs.exclude(name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(name_en__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(city__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                )
        return qs


class GeofenceViewSet(viewsets.ModelViewSet):
    queryset = Geofence.objects.select_related("city", "district").all()
    serializer_class = GeofenceSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["city", "district", "is_active"]


class AddressViewSet(viewsets.ModelViewSet):
    serializer_class = AddressSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["city", "district", "is_default"]
    search_fields = ["label", "street", "building", "notes"]

    def get_queryset(self):
        if is_platform_admin(self.request.user):
            qs = Address.objects.select_related("city", "district", "user").order_by("-is_default", "-created_at")
            user_id = self.request.query_params.get("user")
            if user_id:
                qs = qs.filter(user_id=user_id)
            return qs
        return Address.objects.filter(user=self.request.user).order_by("-is_default", "-created_at")

    def perform_create(self, serializer):
        city = serializer.validated_data.get("city")
        if city is None:
            city = City.objects.filter(is_active=True).order_by("created_at").first() or City.objects.first()
        if serializer.validated_data.get("is_default"):
            Address.objects.filter(user=self.request.user, is_default=True).update(is_default=False)
        serializer.save(user=self.request.user, city=city)

    def perform_update(self, serializer):
        if serializer.validated_data.get("is_default"):
            Address.objects.filter(user=serializer.instance.user, is_default=True).exclude(
                id=serializer.instance.id
            ).update(is_default=False)
        serializer.save()


class SavedLocationViewSet(viewsets.ModelViewSet):
    serializer_class = SavedLocationSerializer
    permission_classes = [IsAuthenticated]
    search_fields = ["title", "formatted_address", "place_ref"]

    def get_queryset(self):
        if is_platform_admin(self.request.user):
            qs = SavedLocation.objects.select_related("user").order_by("-created_at")
            user_id = self.request.query_params.get("user")
            if user_id:
                qs = qs.filter(user_id=user_id)
            return qs
        return SavedLocation.objects.filter(user=self.request.user).order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class MerchantStoreViewSet(viewsets.ModelViewSet):
    serializer_class = MerchantStoreSerializer
    filterset_fields = ["store_type", "is_active", "is_featured"]
    search_fields = ["name_ar", "name_en", "description_ar"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = MerchantStore.objects.select_related("merchant").prefetch_related("branches__city").all()
        user = self.request.user
        if is_platform_admin(user):
            return qs
        if self.action in {"list", "retrieve"}:
            from apps.support.customer_app_views import is_test_caller

            if user.is_authenticated:
                managed_ids = user_managed_store_ids(user)
                if managed_ids:
                    return qs.filter(is_active=True) | qs.filter(id__in=managed_ids)
            public_qs = qs.filter(is_active=True)
            if not is_test_caller(self.request):
                public_qs = public_qs.exclude(name_ar__iregex=r"(^|\b)TEST(\b|[-_])").exclude(
                    name_en__iregex=r"(^|\b)TEST(\b|[-_])"
                )
            return public_qs
        return qs.filter(id__in=user_managed_store_ids(user))

    def perform_create(self, serializer):
        user = self.request.user
        if not (is_platform_admin(user) or user.has_role(RoleCode.MERCHANT_OWNER)):
            raise PermissionDenied("يجب أن تكون مالك متجر أو مشرفاً لإنشاء متجر.")
        profile, _ = MerchantProfile.objects.get_or_create(
            user=user,
            defaults={"business_name": serializer.validated_data.get("name_ar", user.phone)},
        )
        store = serializer.save(merchant=profile)
        record_audit_log(
            actor=user,
            action="STORE_CREATED",
            entity_type="MerchantStore",
            entity_id=str(store.id),
            after={"name_ar": store.name_ar, "store_type": store.store_type},
            request=self.request,
        )

    def perform_update(self, serializer):
        store = serializer.instance
        if not is_store_member(
            self.request.user, store, allowed_staff_roles={MerchantStaff.StaffRole.MANAGER}
        ):
            raise PermissionDenied("لا تملك صلاحية تعديل هذا المتجر.")
        before = {"name_ar": store.name_ar, "is_active": store.is_active}
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="STORE_UPDATED",
            entity_type="MerchantStore",
            entity_id=str(updated.id),
            before=before,
            after={"name_ar": updated.name_ar, "is_active": updated.is_active},
            request=self.request,
        )

    def perform_destroy(self, instance):
        if not (is_platform_admin(self.request.user) or instance.merchant.user_id == self.request.user.id):
            raise PermissionDenied("فقط مالك المتجر أو إدارة المنصة يمكنه حذف المتجر.")
        instance.delete()


class StoreBranchViewSet(viewsets.ModelViewSet):
    serializer_class = StoreBranchSerializer
    filterset_fields = ["store", "store__store_type", "city", "is_paused"]
    search_fields = ["name", "address_text", "store__name_ar", "store__name_en"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = StoreBranch.objects.select_related("store", "city", "district").all()
        user = self.request.user
        if is_platform_admin(user):
            return qs
        if self.action in {"list", "retrieve"}:
            from apps.support.customer_app_views import is_test_caller

            public_qs = qs.filter(store__is_active=True)
            if not is_test_caller(self.request):
                public_qs = (
                    public_qs.exclude(name__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(store__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(store__name_en__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(city__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                    .exclude(district__name_ar__iregex=r"(^|\b)TEST(\b|[-_])")
                )
            return public_qs
        return qs.filter(store_id__in=user_managed_store_ids(user))

    def perform_create(self, serializer):
        store = serializer.validated_data["store"]
        if not is_store_member(
            self.request.user, store, allowed_staff_roles={MerchantStaff.StaffRole.MANAGER}
        ):
            raise PermissionDenied("لا تملك صلاحية إضافة فرع لهذا المتجر.")
        branch = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="BRANCH_CREATED",
            entity_type="StoreBranch",
            entity_id=str(branch.id),
            after={
                "store": store.name_ar,
                "name": branch.name,
                "lat": str(branch.lat),
                "lng": str(branch.lng),
            },
            request=self.request,
        )

    def perform_update(self, serializer):
        branch = serializer.instance
        if not is_store_member(
            self.request.user,
            branch.store,
            allowed_staff_roles={MerchantStaff.StaffRole.MANAGER},
        ):
            raise PermissionDenied("لا تملك صلاحية تعديل هذا الفرع.")
        before = {
            "name": branch.name,
            "address_text": branch.address_text,
            "lat": str(branch.lat),
            "lng": str(branch.lng),
        }
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="BRANCH_UPDATED",
            entity_type="StoreBranch",
            entity_id=str(updated.id),
            before=before,
            after={
                "name": updated.name,
                "address_text": updated.address_text,
                "lat": str(updated.lat),
                "lng": str(updated.lng),
            },
            request=self.request,
        )

    def perform_destroy(self, instance):
        if not is_store_member(
            self.request.user,
            instance.store,
            allowed_staff_roles={MerchantStaff.StaffRole.MANAGER},
        ):
            raise PermissionDenied("لا تملك صلاحية حذف هذا الفرع.")
        branch_id = str(instance.id)
        before = {"store": instance.store.name_ar, "name": instance.name}
        instance.delete()
        record_audit_log(
            actor=self.request.user,
            action="BRANCH_DELETED",
            entity_type="StoreBranch",
            entity_id=branch_id,
            before=before,
            request=self.request,
        )

    @action(detail=True, methods=["post"], url_path="toggle-pause")
    def toggle_pause(self, request, pk=None):
        branch = self.get_object()
        if not is_store_member(
            request.user,
            branch.store,
            allowed_staff_roles={
                MerchantStaff.StaffRole.MANAGER,
                MerchantStaff.StaffRole.ORDER_OPERATOR,
            },
        ):
            raise PermissionDenied("لا تملك صلاحية إيقاف أو تشغيل هذا الفرع.")
        branch.is_paused = not branch.is_paused
        branch.save(update_fields=["is_paused", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="BRANCH_PAUSE_TOGGLED",
            entity_type="StoreBranch",
            entity_id=str(branch.id),
            after={"is_paused": branch.is_paused},
            request=request,
        )
        return api_success(StoreBranchSerializer(branch).data)


class StoreHourViewSet(viewsets.ModelViewSet):
    serializer_class = StoreHourSerializer
    filterset_fields = ["branch", "day_of_week"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = StoreHour.objects.select_related("branch__store").all()
        if self.action in {"list", "retrieve"} or is_platform_admin(self.request.user):
            return qs
        return qs.filter(branch__store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        branch = serializer.validated_data["branch"]
        if not is_store_member(
            self.request.user, branch.store, allowed_staff_roles={MerchantStaff.StaffRole.MANAGER}
        ):
            raise PermissionDenied("لا تملك صلاحية تعديل ساعات عمل هذا الفرع.")
        serializer.save()


class ServiceAreaViewSet(viewsets.ModelViewSet):
    serializer_class = ServiceAreaSerializer
    filterset_fields = ["branch", "geofence", "is_active"]

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = ServiceArea.objects.select_related("branch__store", "geofence").all()
        if self.action in {"list", "retrieve"} or is_platform_admin(self.request.user):
            return qs
        return qs.filter(branch__store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        branch = serializer.validated_data["branch"]
        if not is_store_member(
            self.request.user, branch.store, allowed_staff_roles={MerchantStaff.StaffRole.MANAGER}
        ):
            raise PermissionDenied("لا تملك صلاحية إدارة مناطق خدمة هذا الفرع.")
        serializer.save()


class MerchantStaffViewSet(viewsets.ModelViewSet):
    serializer_class = MerchantStaffSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["store", "branch", "staff_role", "is_active"]

    def get_queryset(self):
        qs = MerchantStaff.objects.select_related("store", "user").all()
        if is_platform_admin(self.request.user):
            return qs
        return qs.filter(store_id__in=user_managed_store_ids(self.request.user))

    def perform_create(self, serializer):
        store = serializer.validated_data["store"]
        if not (is_platform_admin(self.request.user) or store.merchant.user_id == self.request.user.id):
            raise PermissionDenied("فقط مالك المتجر أو الإدارة يمكنه إضافة موظفين.")
        staff = serializer.save()
        role = ensure_role(RoleCode.MERCHANT_STAFF)
        staff.user.user_roles.get_or_create(role=role)
        record_audit_log(
            actor=self.request.user,
            action="MERCHANT_STAFF_ADDED",
            entity_type="MerchantStaff",
            entity_id=str(staff.id),
            after={"store": str(store.id), "staff_user": staff.user.phone, "staff_role": staff.staff_role},
            request=self.request,
        )
