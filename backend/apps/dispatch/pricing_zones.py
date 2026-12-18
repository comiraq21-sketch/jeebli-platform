"""Dynamic distance-based delivery pricing & dispatch zones engine."""

from __future__ import annotations

import math
import uuid
from typing import Any

from apps.support.models import SystemSetting

PRICING_SETTING_KEY = "delivery_pricing_config"
ZONES_SETTING_KEY = "dispatch_zones_config"

DEFAULT_DELIVERY_PRICING: dict[str, Any] = {
    "enabled": True,
    "base_distance_km": 2.0,
    "base_fee_iqd": 2000,
    "per_km_fee_iqd": 500,
    "road_factor": 1.3,
    "round_step_iqd": 250,
    "min_fee_iqd": 2000,
    "max_fee_iqd": 8000,
    "max_delivery_distance_km": 12.0,
    "rider_payout_percent": 100.0,
    "surge_enabled": False,
    "surge_extra_iqd": 500,
}

DEFAULT_DISPATCH_ZONES: list[dict[str, Any]] = [
    {
        "id": "zone-mansour",
        "name_ar": "المنصور",
        "city_name": "بغداد",
        "center_lat": 33.3128,
        "center_lng": 44.3422,
        "radius_km": 1.8,
        "is_active": True,
    },
    {
        "id": "zone-jamia",
        "name_ar": "حي الجامعة",
        "city_name": "بغداد",
        "center_lat": 33.3219,
        "center_lng": 44.2981,
        "radius_km": 1.8,
        "is_active": True,
    },
    {
        "id": "zone-saidiya",
        "name_ar": "السيدية",
        "city_name": "بغداد",
        "center_lat": 33.2494,
        "center_lng": 44.3536,
        "radius_km": 2.0,
        "is_active": True,
    },
    {
        "id": "zone-karrada",
        "name_ar": "الكرادة",
        "city_name": "بغداد",
        "center_lat": 33.3026,
        "center_lng": 44.4265,
        "radius_km": 2.0,
        "is_active": True,
    },
    {
        "id": "zone-banook",
        "name_ar": "البنوك",
        "city_name": "بغداد",
        "center_lat": 33.3941,
        "center_lng": 44.4126,
        "radius_km": 2.0,
        "is_active": True,
    },
]


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometers between two WGS84 coordinates."""
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))
    return r * c


def get_delivery_pricing_config() -> dict[str, Any]:
    setting = SystemSetting.objects.filter(key=PRICING_SETTING_KEY).first()
    merged = dict(DEFAULT_DELIVERY_PRICING)
    if setting and isinstance(setting.value_json, dict):
        for key in DEFAULT_DELIVERY_PRICING:
            if key in setting.value_json:
                merged[key] = setting.value_json[key]
    return merged


def save_delivery_pricing_config(raw: dict[str, Any]) -> dict[str, Any]:
    cur = get_delivery_pricing_config()

    def _to_bool(v: Any, default: bool) -> bool:
        if isinstance(v, bool):
            return v
        if isinstance(v, (int, float)):
            return bool(v)
        if isinstance(v, str):
            return v.strip().lower() in {"1", "true", "yes", "on"}
        return default

    updated = {
        "enabled": _to_bool(raw.get("enabled", cur["enabled"]), bool(cur["enabled"])),
        "base_distance_km": max(0.0, min(50.0, float(raw.get("base_distance_km", cur["base_distance_km"])))),
        "base_fee_iqd": max(0, int(float(raw.get("base_fee_iqd", cur["base_fee_iqd"])))),
        "per_km_fee_iqd": max(0, int(float(raw.get("per_km_fee_iqd", cur["per_km_fee_iqd"])))),
        "road_factor": max(1.0, min(2.0, float(raw.get("road_factor", cur["road_factor"])))),
        "round_step_iqd": max(50, min(1000, int(float(raw.get("round_step_iqd", cur["round_step_iqd"]))))),
        "min_fee_iqd": max(0, int(float(raw.get("min_fee_iqd", cur["min_fee_iqd"])))),
        "max_fee_iqd": max(500, int(float(raw.get("max_fee_iqd", cur["max_fee_iqd"])))),
        "max_delivery_distance_km": max(1.0, min(100.0, float(raw.get("max_delivery_distance_km", cur["max_delivery_distance_km"])))),
        "rider_payout_percent": max(0.0, min(100.0, float(raw.get("rider_payout_percent", cur["rider_payout_percent"])))),
        "surge_enabled": _to_bool(raw.get("surge_enabled", cur["surge_enabled"]), bool(cur["surge_enabled"])),
        "surge_extra_iqd": max(0, int(float(raw.get("surge_extra_iqd", cur["surge_extra_iqd"])))),
    }
    if updated["max_fee_iqd"] < updated["min_fee_iqd"]:
        updated["max_fee_iqd"] = updated["min_fee_iqd"]

    setting, _ = SystemSetting.objects.get_or_create(
        key=PRICING_SETTING_KEY,
        defaults={
            "value_json": updated,
            "is_public": True,
            "description": "Distance-based delivery pricing configuration",
        },
    )
    setting.value_json = updated
    setting.is_public = True
    setting.save(update_fields=["value_json", "is_public", "updated_at"])
    return updated


def _clean_polygon(raw_poly: Any) -> list[list[float]]:
    """Validate and normalize a polygon list of [lat, lng] coordinates."""
    if not isinstance(raw_poly, list):
        return []
    pts: list[list[float]] = []
    for pt in raw_poly[:250]:
        lat_val: float | None = None
        lng_val: float | None = None
        if isinstance(pt, (list, tuple)) and len(pt) >= 2:
            try:
                lat_val = float(pt[0])
                lng_val = float(pt[1])
            except (TypeError, ValueError):
                continue
        elif isinstance(pt, dict) and "lat" in pt and "lng" in pt:
            try:
                lat_val = float(pt["lat"])
                lng_val = float(pt["lng"])
            except (TypeError, ValueError):
                continue
        if lat_val is None or lng_val is None:
            continue
        if -90.0 <= lat_val <= 90.0 and -180.0 <= lng_val <= 180.0:
            pts.append([round(lat_val, 6), round(lng_val, 6)])
    return pts


def _polygon_centroid_and_radius(polygon: list[list[float]]) -> tuple[float, float, float]:
    """Return (centroid_lat, centroid_lng, bounding_radius_km) for a polygon."""
    if not polygon:
        return 33.3152, 44.3661, 1.5
    c_lat = sum(p[0] for p in polygon) / len(polygon)
    c_lng = sum(p[1] for p in polygon) / len(polygon)
    max_dist = max((haversine_km(c_lat, c_lng, p[0], p[1]) for p in polygon), default=1.0)
    return round(c_lat, 6), round(c_lng, 6), round(max(0.2, min(500.0, max_dist)), 2)


def point_in_polygon(lat: float, lng: float, polygon: list[list[float]]) -> bool:
    """Exact ray-casting Point-in-Polygon test (with boundary inclusion)."""
    n = len(polygon)
    if n < 3:
        return False

    eps = 1e-9
    inside = False
    j = n - 1
    for i in range(n):
        yi, xi = polygon[i][0], polygon[i][1]
        yj, xj = polygon[j][0], polygon[j][1]

        # Check if point lies directly on the segment (i -> j)
        cross = (lat - yi) * (xj - xi) - (lng - xi) * (yj - yi)
        if abs(cross) <= eps:
            if (
                min(xi, xj) - eps <= lng <= max(xi, xj) + eps
                and min(yi, yj) - eps <= lat <= max(yi, yj) + eps
            ):
                return True

        intersects = ((yi > lat) != (yj > lat)) and (
            lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-15) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def _normalize_zone_item(item: dict[str, Any]) -> dict[str, Any]:
    poly = _clean_polygon(item.get("polygon"))
    shape = str(item.get("shape") or "").strip().lower()
    if shape not in {"circle", "polygon"}:
        shape = "polygon" if len(poly) >= 3 else "circle"
    if shape == "polygon" and len(poly) < 3:
        shape = "circle"
        poly = []

    if shape == "polygon":
        lat, lng, radius_km = _polygon_centroid_and_radius(poly)
    else:
        lat = round(float(item.get("center_lat", 33.3152)), 6)
        lng = round(float(item.get("center_lng", 44.3661)), 6)
        radius_km = round(max(0.2, min(500.0, float(item.get("radius_km", 2.0)))), 2)
        poly = []

    city_name = str(item.get("city_name") or "بغداد").strip()
    city_id = str(item.get("city_id") or "").strip() or None
    district_id = str(item.get("district_id") or "").strip() or None
    geofence_id = str(item.get("geofence_id") or "").strip() or None
    if not city_id and city_name:
        try:
            from apps.merchants.models import City

            city_obj = City.objects.filter(name_ar=city_name).first()
            if city_obj:
                city_id = str(city_obj.id)
        except Exception:
            pass

    return {
        "id": str(item.get("id") or f"zone-{uuid.uuid4().hex[:8]}"),
        "name_ar": str(item.get("name_ar") or "").strip(),
        "city_id": city_id,
        "district_id": district_id,
        "geofence_id": geofence_id,
        "city_name": city_name,
        "shape": shape,
        "polygon": poly,
        "center_lat": lat,
        "center_lng": lng,
        "radius_km": radius_km,
        "is_active": bool(item.get("is_active", True)),
    }


def get_dispatch_zones() -> list[dict[str, Any]]:
    setting = SystemSetting.objects.filter(key=ZONES_SETTING_KEY).first()
    raw_list = setting.value_json if (setting and isinstance(setting.value_json, list)) else DEFAULT_DISPATCH_ZONES
    result: list[dict[str, Any]] = []
    for item in raw_list:
        if not isinstance(item, dict):
            continue
        try:
            norm = _normalize_zone_item(item)
            if norm["name_ar"]:
                result.append(norm)
        except (TypeError, ValueError):
            continue
    return result


def save_dispatch_zones(raw_zones: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cleaned: list[dict[str, Any]] = []
    for item in raw_zones:
        if not isinstance(item, dict):
            continue
        if not str(item.get("name_ar") or "").strip():
            continue
        try:
            cleaned.append(_normalize_zone_item(item))
        except (TypeError, ValueError):
            continue

    setting, _ = SystemSetting.objects.get_or_create(
        key=ZONES_SETTING_KEY,
        defaults={
            "value_json": cleaned,
            "is_public": True,
            "description": "Operational dispatch zones for riders",
        },
    )
    setting.value_json = cleaned
    setting.is_public = True
    setting.save(update_fields=["value_json", "is_public", "updated_at"])
    return cleaned


def match_zone_for_point(lat: float, lng: float, zones: list[dict[str, Any]] | None = None) -> dict[str, Any] | None:
    """Return the active dispatch zone covering (lat, lng): exact Polygon match first, then closest Circle."""
    active_zones = [z for z in (zones if zones is not None else get_dispatch_zones()) if z.get("is_active", True)]

    best_poly: tuple[float, dict[str, Any]] | None = None
    best_circle: tuple[float, dict[str, Any]] | None = None

    for z in active_zones:
        try:
            poly = z.get("polygon") or []
            shape = z.get("shape") or ("polygon" if len(poly) >= 3 else "circle")
            c_lat = float(z["center_lat"])
            c_lng = float(z["center_lng"])
            dist = haversine_km(lat, lng, c_lat, c_lng)

            if shape == "polygon" and len(poly) >= 3:
                if point_in_polygon(lat, lng, poly):
                    if best_poly is None or dist < best_poly[0]:
                        best_poly = (dist, z)
            else:
                if dist <= float(z.get("radius_km", 2.0)):
                    if best_circle is None or dist < best_circle[0]:
                        best_circle = (dist, z)
        except (KeyError, TypeError, ValueError):
            continue

    if best_poly is not None:
        return best_poly[1]
    return best_circle[1] if best_circle is not None else None


def calculate_distance_delivery_fee(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    *,
    config: dict[str, Any] | None = None,
    fallback_fee_iqd: int = 2000,
) -> dict[str, Any]:
    """Compute exact road-adjusted distance, customer delivery fee, and rider payout."""
    cfg = config or get_delivery_pricing_config()
    straight_km = haversine_km(origin_lat, origin_lng, dest_lat, dest_lng)
    road_factor = float(cfg.get("road_factor", 1.3))
    road_km = round(straight_km * road_factor, 2)

    max_dist = float(cfg.get("max_delivery_distance_km", 12.0))
    within_range = road_km <= max_dist

    zones = get_dispatch_zones()
    origin_zone = match_zone_for_point(origin_lat, origin_lng, zones)
    dest_zone = match_zone_for_point(dest_lat, dest_lng, zones)

    if not cfg.get("enabled", True):
        fee = int(fallback_fee_iqd)
        rider_pct = float(cfg.get("rider_payout_percent", 100.0))
        rider_payout = int(round(fee * rider_pct / 100.0))
        return {
            "enabled": False,
            "straight_distance_km": round(straight_km, 2),
            "road_distance_km": road_km,
            "within_range": True,
            "max_delivery_distance_km": max_dist,
            "base_fee_iqd": fee,
            "extra_km": 0.0,
            "extra_km_fee_iqd": 0,
            "surge_iqd": 0,
            "delivery_fee_iqd": fee,
            "rider_payout_percent": rider_pct,
            "rider_payout_iqd": rider_payout,
            "platform_delivery_share_iqd": max(0, fee - rider_payout),
            "origin_zone": origin_zone["name_ar"] if origin_zone else "",
            "dest_zone": dest_zone["name_ar"] if dest_zone else "",
        }

    base_km = float(cfg.get("base_distance_km", 2.0))
    base_fee = int(cfg.get("base_fee_iqd", 2000))
    per_km_fee = int(cfg.get("per_km_fee_iqd", 500))
    round_step = max(50, int(cfg.get("round_step_iqd", 250)))
    min_fee = int(cfg.get("min_fee_iqd", 2000))
    max_fee = int(cfg.get("max_fee_iqd", 8000))
    surge_iqd = int(cfg.get("surge_extra_iqd", 500)) if cfg.get("surge_enabled") else 0

    extra_km = max(0.0, round(road_km - base_km, 2))
    extra_km_fee = int(round(extra_km * per_km_fee))
    raw_total = base_fee + extra_km_fee + surge_iqd
    rounded_fee = int(round(raw_total / round_step) * round_step)
    final_fee = max(min_fee, min(max_fee, rounded_fee))

    rider_pct = float(cfg.get("rider_payout_percent", 100.0))
    rider_payout = int(round(final_fee * rider_pct / 100.0))

    return {
        "enabled": True,
        "straight_distance_km": round(straight_km, 2),
        "road_distance_km": road_km,
        "within_range": within_range,
        "max_delivery_distance_km": max_dist,
        "base_distance_km": base_km,
        "base_fee_iqd": base_fee,
        "extra_km": extra_km,
        "extra_km_fee_iqd": extra_km_fee,
        "surge_iqd": surge_iqd,
        "delivery_fee_iqd": final_fee,
        "rider_payout_percent": rider_pct,
        "rider_payout_iqd": rider_payout,
        "platform_delivery_share_iqd": max(0, final_fee - rider_payout),
        "origin_zone": origin_zone["name_ar"] if origin_zone else "",
        "dest_zone": dest_zone["name_ar"] if dest_zone else "",
    }
