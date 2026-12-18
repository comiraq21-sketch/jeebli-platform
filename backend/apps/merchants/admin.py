from django.contrib import admin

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

admin.site.register([City, District, Geofence, Address, SavedLocation, MerchantStore, StoreBranch, StoreHour, ServiceArea, MerchantStaff])
