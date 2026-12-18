"""Tests for live rider map tracking, movement simulation, full-map search, and reverse geocoding."""

import io
import json
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import RiderProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile
from apps.dispatch.models import LocationUpdate
from apps.merchants.models import City, MerchantStore, StoreBranch
from apps.orders.models import Order


def _make_admin() -> User:
    u = User.objects.create_user(
        phone="+9647709990088",
        password="StrongPassword!123",
        full_name="مدير الخريطة",
        mfa_enabled=False,
    )
    u.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))
    return u


def _login(client: APIClient, phone: str) -> None:
    res = client.post(
        "/api/v1/auth/admin/login/",
        {"identifier": phone, "password": "StrongPassword!123"},
    )
    assert res.status_code == 200
    token = res.json()["data"]["tokens"]["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")


@pytest.mark.django_db
def test_live_riders_movement_and_map_search_and_reverse(monkeypatch):
    admin_user = _make_admin()
    admin_client = APIClient()
    _login(admin_client, admin_user.phone)

    # Non-admin user gets 403 on admin map endpoints
    cust = User.objects.create_user(phone="+9647703334444", full_name="عميل")
    ensure_role_profile(cust, RoleCode.CUSTOMER, full_name="عميل")
    cust_client = APIClient()
    cust_client.force_authenticate(user=cust)
    assert cust_client.get("/api/v1/dispatch/live-riders/").status_code == 403
    assert cust_client.post("/api/v1/dispatch/live-riders/simulate-step/").status_code == 403
    assert cust_client.get("/api/v1/support/maps-search/?q=بغداد").status_code == 403

    # Create rider + active order + branch
    rider_user = User.objects.create_user(phone="+9647705556666", full_name="أحمد علي المندوب")
    ensure_role_profile(rider_user, RoleCode.RIDER, full_name="أحمد علي المندوب")
    rider = rider_user.rider_profile
    rider.status = RiderProfile.Status.ACTIVE
    rider.is_online = True
    rider.city_name = "بغداد"
    rider.plate_number = "بغداد 1234"
    rider.save()

    city = City.objects.create(name_ar="بغداد", name_en="Baghdad", governorate_ar="بغداد")
    merchant_user = User.objects.create_user(phone="+9647707778888", full_name="تاجر")
    ensure_role_profile(merchant_user, RoleCode.MERCHANT_OWNER, full_name="تاجر")
    store = MerchantStore.objects.create(
        merchant=merchant_user.merchant_profile,
        store_type=MerchantStore.StoreType.RESTAURANT,
        name_ar="مطعم دجلة المشهور",
        name_en="Tigris Restaurant",
    )
    StoreBranch.objects.create(
        store=store,
        city=city,
        name="فرع الكرادة",
        address_text="الكرادة داخل",
        lat=Decimal("33.301900"),
        lng=Decimal("44.426700"),
    )
    Order.objects.create(
        order_number="ORD-LIVE-RIDER-1",
        order_type=Order.OrderType.PARTNER_STORE,
        customer=cust,
        rider=rider,
        status=Order.Status.EN_ROUTE_TO_CUSTOMER,
        total_iqd=22000,
    )

    # Initial live-riders list includes fallback coords & active busy order
    live1 = admin_client.get("/api/v1/dispatch/live-riders/")
    assert live1.status_code == 200
    riders_data = live1.json()["data"]
    assert len(riders_data) == 1
    assert riders_data[0]["is_busy"] is True
    assert riders_data[0]["active_order_number"] == "ORD-LIVE-RIDER-1"
    assert riders_data[0]["has_live_gps"] is False

    # Record two GPS points for rider (via rider endpoint)
    p1 = admin_client.post(
        f"/api/v1/dispatch/riders/{rider.id}/location/",
        {"lat": 33.3100, "lng": 44.3600, "is_online": True},
        format="json",
    )
    assert p1.status_code == 200
    # Make first point 30s older for clean speed/bearing check
    first_loc = LocationUpdate.objects.filter(rider=rider).first()
    first_loc.recorded_at = timezone.now() - timedelta(seconds=30)
    first_loc.save(update_fields=["recorded_at"])

    p2 = admin_client.post(
        f"/api/v1/dispatch/riders/{rider.id}/location/",
        {"lat": 33.3150, "lng": 44.3650},
        format="json",
    )
    assert p2.status_code == 200
    m = p2.json()["data"]
    assert m["has_live_gps"] is True
    assert len(m["trail"]) == 2
    assert m["heading"] > 0

    # Simulate rider movement step
    sim = admin_client.post("/api/v1/dispatch/live-riders/simulate-step/", {}, format="json")
    assert sim.status_code == 200
    assert LocationUpdate.objects.filter(rider=rider).count() == 3

    # Mock Nominatim, Photon & ArcGIS responses so tests are deterministic offline
    def fake_urlopen(req, timeout=4):
        url = req.full_url if hasattr(req, "full_url") else str(req)
        if "reverse" in url:
            payload = {
                "display_name": "شارع 14 رمضان، المنصور، بغداد، العراق",
                "address": {"road": "شارع 14 رمضان", "suburb": "المنصور", "city": "بغداد"},
            }
        elif "photon.komoot.io" in url:
            payload = {
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "properties": {
                            "osm_id": 192581952,
                            "countrycode": "IQ",
                            "osm_key": "place",
                            "osm_value": "city",
                            "name": "الفلوجة",
                            "county": "قضاء الفلوجة",
                            "state": "الأنبار",
                        },
                        "geometry": {"type": "Point", "coordinates": [43.787567, 33.353214]},
                    },
                    {
                        "type": "Feature",
                        "properties": {
                            "osm_id": 777000,
                            "countrycode": "FR",
                            "osm_key": "place",
                            "osm_value": "city",
                            "name": "Paris (Outside Iraq)",
                        },
                        "geometry": {"type": "Point", "coordinates": [2.3522, 48.8566]},
                    },
                ],
            }
        elif "geocode.arcgis.com" in url:
            payload = {
                "candidates": [
                    {
                        "address": "حي الضباط، الفلوجة، الأنبار",
                        "location": {"x": 43.7791, "y": 33.3472},
                        "attributes": {
                            "PlaceName": "حي الضباط",
                            "Place_addr": "حي الضباط، الفلوجة، الأنبار",
                            "City": "الفلوجة",
                            "Region": "الأنبار",
                            "Type": "Neighborhood",
                        },
                    }
                ]
            }
        else:
            payload = [
                {
                    "place_id": 999001,
                    "name": "ساحة عباس بن فرناس",
                    "display_name": "ساحة عباس بن فرناس، طريق المطار، بغداد، العراق",
                    "lat": "33.275100",
                    "lon": "44.274200",
                    "category": "place",
                    "type": "square",
                },
                {
                    "place_id": 999002,
                    "name": "Outside Iraq Mock",
                    "display_name": "London, UK",
                    "lat": "51.507400",
                    "lon": "-0.127800",
                    "category": "place",
                    "type": "city",
                },
            ]
        return io.BytesIO(json.dumps(payload).encode("utf-8"))

    monkeypatch.setattr("apps.support.views.urllib.request.urlopen", fake_urlopen)

    # Coordinate search (Iraq coords accepted, outside-Iraq coords rejected)
    coord_search = admin_client.get("/api/v1/support/maps-search/?q=33.3152,%2044.3661")
    assert coord_search.status_code == 200
    assert len(coord_search.json()["data"]["coordinates"]) == 1

    outside_coord_search = admin_client.get("/api/v1/support/maps-search/?q=48.8566,%202.3522")
    assert outside_coord_search.status_code == 200
    assert len(outside_coord_search.json()["data"]["coordinates"]) == 0

    # Unified text search hits local branch + local rider + Iraq places only
    branch_search = admin_client.get("/api/v1/support/maps-search/?q=دجلة")
    assert branch_search.status_code == 200
    assert len(branch_search.json()["data"]["branches"]) == 1

    rider_search = admin_client.get("/api/v1/support/maps-search/?q=أحمد%20علي")
    assert rider_search.status_code == 200
    assert len(rider_search.json()["data"]["riders"]) == 1

    # Fallujah search (both ة and normalized ه forms) returns Fallujah and excludes non-Iraq coordinates
    fallujah_search = admin_client.get("/api/v1/support/maps-search/?q=الفلوجة")
    assert fallujah_search.status_code == 200
    f_places = fallujah_search.json()["data"]["places"]
    assert len(f_places) >= 2
    assert any("الفلوجة" in p["title"] or "الضباط" in p["title"] for p in f_places)
    assert all(29.0 <= p["lat"] <= 37.45 and 38.75 <= p["lng"] <= 48.65 for p in f_places)

    fallujah_norm_search = admin_client.get("/api/v1/support/maps-search/?q=الفلوجه")
    assert fallujah_norm_search.status_code == 200
    assert any("الفلوجة" in p["title"] for p in fallujah_norm_search.json()["data"]["places"])

    place_search = admin_client.get("/api/v1/support/maps-search/?q=المنصور")
    assert place_search.status_code == 200
    places = place_search.json()["data"]["places"]
    assert len(places) >= 2
    assert all(29.0 <= p["lat"] <= 37.45 and 38.75 <= p["lng"] <= 48.65 for p in places)

    # Reverse geocoding
    rev = admin_client.get("/api/v1/support/maps-reverse/?lat=33.3145&lng=44.3428")
    assert rev.status_code == 200
    assert "المنصور" in rev.json()["data"]["address_short"]
