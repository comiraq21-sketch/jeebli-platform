"""Serializers for Geography and Merchants/Stores."""

from rest_framework import serializers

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


class CitySerializer(serializers.ModelSerializer):
    class Meta:
        model = City
        fields = ["id", "name_ar", "name_en", "governorate_ar", "is_active"]


class DistrictSerializer(serializers.ModelSerializer):
    city_name_ar = serializers.CharField(source="city.name_ar", read_only=True)

    class Meta:
        model = District
        fields = ["id", "city", "city_name_ar", "name_ar", "name_en", "is_active"]


class GeofenceSerializer(serializers.ModelSerializer):
    city_name_ar = serializers.CharField(source="city.name_ar", read_only=True)
    district_name_ar = serializers.CharField(source="district.name_ar", read_only=True, default="")

    class Meta:
        model = Geofence
        fields = ["id", "city", "city_name_ar", "district", "district_name_ar", "name", "polygon_geojson", "is_active"]


class AddressSerializer(serializers.ModelSerializer):
    city = serializers.PrimaryKeyRelatedField(queryset=City.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Address
        fields = [
            "id",
            "city",
            "district",
            "label",
            "street",
            "building",
            "floor",
            "notes",
            "lat",
            "lng",
            "is_default",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class SavedLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = SavedLocation
        fields = ["id", "title", "lat", "lng", "formatted_address", "place_ref", "created_at"]
        read_only_fields = ["id", "created_at"]


class StoreHourSerializer(serializers.ModelSerializer):
    class Meta:
        model = StoreHour
        fields = ["id", "branch", "day_of_week", "open_time", "close_time", "is_closed"]


class ServiceAreaSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceArea
        fields = ["id", "branch", "geofence", "delivery_fee_override_iqd", "is_active"]


class StoreBranchSerializer(serializers.ModelSerializer):
    city_name_ar = serializers.CharField(source="city.name_ar", read_only=True)
    district_name_ar = serializers.CharField(source="district.name_ar", read_only=True, default=None)
    store_name_ar = serializers.CharField(source="store.name_ar", read_only=True)
    store_name_en = serializers.CharField(source="store.name_en", read_only=True)
    store_type = serializers.CharField(source="store.store_type", read_only=True)
    store_is_active = serializers.BooleanField(source="store.is_active", read_only=True)

    class Meta:
        model = StoreBranch
        fields = [
            "id",
            "store",
            "store_name_ar",
            "store_name_en",
            "store_type",
            "store_is_active",
            "city",
            "city_name_ar",
            "district",
            "district_name_ar",
            "name",
            "address_text",
            "lat",
            "lng",
            "prep_time_minutes",
            "min_order_iqd",
            "delivery_fee_iqd",
            "is_paused",
            "is_open_override",
        ]


class MerchantStoreSerializer(serializers.ModelSerializer):
    branches = StoreBranchSerializer(many=True, read_only=True)

    class Meta:
        model = MerchantStore
        fields = [
            "id",
            "merchant",
            "store_type",
            "name_ar",
            "name_en",
            "description_ar",
            "logo_url",
            "cover_url",
            "is_active",
            "is_featured",
            "rating_avg",
            "branches",
            "created_at",
        ]
        read_only_fields = ["id", "merchant", "rating_avg", "created_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        from apps.support.customer_app_views import _to_absolute_media_url

        req = self.context.get("request")
        for key in ("logo_url", "cover_url"):
            if data.get(key):
                data[key] = _to_absolute_media_url(req, data[key])
        return data


class MerchantStaffSerializer(serializers.ModelSerializer):
    user_phone = serializers.SerializerMethodField()
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = MerchantStaff
        fields = ["id", "store", "branch", "user", "user_phone", "user_name", "staff_role", "is_active"]

    def get_user_phone(self, obj: MerchantStaff) -> str:
        from apps.accounts.rbac import mask_phone_number

        return mask_phone_number(obj.user.phone) if obj.user else ""
