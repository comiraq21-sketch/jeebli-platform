import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../services/rider_navigation_controller.dart';
import '../services/rider_routing_service.dart';
import 'jeebli_bike_marker.dart';

const Color _kMapNavy = Color(0xFF0A2351);
const Color _kMapYellow = Color(0xFFFFC700);

/// Embedded interactive mini-map sharing the exact same live road-routing source
/// (`RiderRoutingService.instance`) as the full-screen navigation page, so road geometry,
/// distance, ETA, and next-turn match 100%.
class RiderRouteMap extends StatefulWidget {
  final double riderLat;
  final double riderLng;
  final double destLat;
  final double destLng;
  final String destTitle;
  final bool isPickupDestination;
  final double? secondaryLat;
  final double? secondaryLng;
  final String? secondaryTitle;
  final bool isStaleOrOffline;
  final DateTime? lastUpdatedAt;
  final double height;
  final VoidCallback? onOpenExternalNavigation;
  final NavigationState? navState;

  const RiderRouteMap({
    super.key,
    required this.riderLat,
    required this.riderLng,
    required this.destLat,
    required this.destLng,
    required this.destTitle,
    required this.isPickupDestination,
    this.secondaryLat,
    this.secondaryLng,
    this.secondaryTitle,
    this.isStaleOrOffline = false,
    this.lastUpdatedAt,
    this.height = 215,
    this.onOpenExternalNavigation,
    this.navState,
  });

  static double distanceKm(double lat1, double lng1, double lat2, double lng2) {
    const dist = Distance();
    return dist.as(LengthUnit.Meter, LatLng(lat1, lat1 == lat2 && lng1 == lng2 ? lng1 : lng1), LatLng(lat2, lng2)) / 1000.0;
  }

  static int estimateEtaMinutes(double km) {
    if (km <= 0.1) return 2;
    return math.max(3, (km / 26.0 * 60.0).ceil());
  }

  static double bearingDegrees(double lat1, double lng1, double lat2, double lng2) {
    final p1 = lat1 * math.pi / 180;
    final p2 = lat2 * math.pi / 180;
    final dl = (lng2 - lng1) * math.pi / 180;
    final y = math.sin(dl) * math.cos(p2);
    final x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl);
    return (math.atan2(y, x) * 180 / math.pi + 360) % 360;
  }

  static String headingLabelAr(double deg) {
    const dirs = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'];
    return dirs[((deg + 22.5) ~/ 45) % 8];
  }

  @override
  State<RiderRouteMap> createState() => _RiderRouteMapState();
}

class _RiderRouteMapState extends State<RiderRouteMap> {
  final MapController _mapController = MapController();

  LatLng get _riderPt => LatLng(widget.riderLat, widget.riderLng);
  LatLng get _destPt => LatLng(widget.destLat, widget.destLng);
  LatLng get _midPt => LatLng((widget.riderLat + widget.destLat) / 2, (widget.riderLng + widget.destLng) / 2);

  @override
  void initState() {
    super.initState();
    RiderRoutingService.instance.addListener(_onRouteUpdated);
    RiderRoutingService.instance.fetchRoadRoute(origin: _riderPt, destination: _destPt);
  }

  @override
  void didUpdateWidget(covariant RiderRouteMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if ((oldWidget.destLat - widget.destLat).abs() > 0.0001 ||
        (oldWidget.destLng - widget.destLng).abs() > 0.0001 ||
        (oldWidget.riderLat - widget.riderLat).abs() > 0.0003 ||
        (oldWidget.riderLng - widget.riderLng).abs() > 0.0003) {
      RiderRoutingService.instance.fetchRoadRoute(origin: _riderPt, destination: _destPt);
    }
  }

  @override
  void dispose() {
    RiderRoutingService.instance.removeListener(_onRouteUpdated);
    super.dispose();
  }

  void _onRouteUpdated() {
    if (mounted) setState(() {});
  }

  void _recenter() {
    try {
      _mapController.move(_midPt, 13.6);
    } catch (_) {}
  }

  String _fmtTime(DateTime? dt) => NavigationState.formatBaghdadTime(dt);

  @override
  Widget build(BuildContext context) {
    final ns = widget.navState;
    final route = ns?.route ?? RiderRoutingService.instance.lastCachedRoute;
    final effectiveRiderPt = ns?.riderPos ?? _riderPt;
    final effectiveDestPt = ns?.destinationPoint ?? _destPt;
    final hasRealRoad = ns != null ? ns.hasValidRoadRoute : (route != null && route.isRoadRoute && route.polylinePoints.length >= 2);
    final pts = ns != null && ns.remainingPolyline.length >= 2
        ? ns.remainingPolyline
        : ((route != null && route.polylinePoints.length >= 2) ? route.polylinePoints : [effectiveRiderPt, effectiveDestPt]);
    final km = ns?.remainingDistanceKm ??
        (route != null ? route.distanceKm : RiderRouteMap.distanceKm(effectiveRiderPt.latitude, effectiveRiderPt.longitude, effectiveDestPt.latitude, effectiveDestPt.longitude));
    final eta = ns?.remainingEtaMinutes ?? (route != null ? route.etaMinutes : RiderRouteMap.estimateEtaMinutes(km));
    final bearing = ns != null && ns.headingDegrees != 0
        ? ns.headingDegrees
        : (pts.length >= 2
            ? RiderRouteMap.bearingDegrees(pts[0].latitude, pts[0].longitude, pts[1].latitude, pts[1].longitude)
            : RiderRouteMap.bearingDegrees(effectiveRiderPt.latitude, effectiveRiderPt.longitude, effectiveDestPt.latitude, effectiveDestPt.longitude));
    final headingAr = RiderRouteMap.headingLabelAr(bearing);
    final destColor = widget.isPickupDestination ? const Color(0xFFD97706) : const Color(0xFFDC2626);
    final hasSecondary = widget.secondaryLat != null && widget.secondaryLng != null;
    final statusBanner = ns != null && ns.isLocatingGps
        ? '⏳ جارٍ تحديد موقعك…'
        : (ns != null && ns.isInitialRouting
            ? '⏳ جارٍ حساب أفضل مسار…'
            : (ns != null && ns.isRerouting
                ? '⏳ جارٍ إعادة حساب المسار…'
                : (widget.isStaleOrOffline
                    ? '⚠️ اتصال ضعيف — عرض آخر مسار ووجهة محفوظة (آخر تحديث ${_fmtTime(widget.lastUpdatedAt)})'
                    : ((route != null && !route.isRoadRoute) ? '⚠️ مسار تقريبي مؤقت — جارٍ إعادة حساب مسار الطرق تلقائياً' : null))));

    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFCBD5E1)),
        color: const Color(0xFFE2E8F0),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (statusBanner != null)
            Container(
              color: const Color(0xFFFEF3C7),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              child: Text(
                statusBanner,
                style: const TextStyle(fontFamily: 'Cairo', fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF92400E)),
              ),
            ),
          SizedBox(
            height: widget.height,
            child: Stack(
              children: [
                FlutterMap(
                  mapController: _mapController,
                  options: MapOptions(
                    initialCenter: _midPt,
                    initialZoom: 13.5,
                    interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                  ),
                  children: [
                    TileLayer(
                      urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'com.jeebli.rider_app',
                    ),
                    PolylineLayer(
                      polylines: [
                        if (hasRealRoad) ...[
                          // Navy outer casing + Bright JEEBLI Yellow core for real road route
                          Polyline(points: pts, strokeWidth: 8.5, color: _kMapNavy),
                          Polyline(points: pts, strokeWidth: 4.0, color: _kMapYellow),
                        ] else
                          // Distinct dashed approximate line when road routing is temporarily unavailable
                          Polyline(
                            points: pts,
                            strokeWidth: 4.5,
                            color: const Color(0xFFD97706),
                            pattern: StrokePattern.dashed(segments: const [10, 8]),
                          ),
                        if (hasSecondary)
                          Polyline(
                            points: [_destPt, LatLng(widget.secondaryLat!, widget.secondaryLng!)],
                            strokeWidth: 3,
                            color: const Color(0xFF64748B),
                            pattern: StrokePattern.dashed(segments: const [8, 6]),
                          ),
                      ],
                    ),
                    MarkerLayer(
                      markers: [
                        // Top-down JEEBLI Delivery Bike Marker
                        Marker(
                          point: effectiveRiderPt,
                          width: 52,
                          height: 52,
                          child: JeebliBikeMarker(headingDegrees: bearing, size: 50),
                        ),
                        // Current Active Stage Destination Marker
                        Marker(
                          point: effectiveDestPt,
                          width: 46,
                          height: 46,
                          child: Container(
                            decoration: BoxDecoration(
                              color: destColor,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2.5),
                              boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 6)],
                            ),
                            child: Icon(
                              widget.isPickupDestination ? Icons.store_mall_directory_rounded : Icons.person_pin_circle_rounded,
                              color: Colors.white,
                              size: 24,
                            ),
                          ),
                        ),
                        if (hasSecondary)
                          Marker(
                            point: LatLng(widget.secondaryLat!, widget.secondaryLng!),
                            width: 34,
                            height: 34,
                            child: Container(
                              decoration: BoxDecoration(
                                color: const Color(0xFF475569),
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 2),
                              ),
                              child: const Icon(Icons.flag_rounded, color: Colors.white, size: 17),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
                Positioned(
                  top: 8,
                  right: 8,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: _kMapNavy.withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      widget.destTitle,
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5, fontWeight: FontWeight.w800, color: _kMapYellow),
                    ),
                  ),
                ),
                Positioned(
                  bottom: 8,
                  left: 8,
                  child: Material(
                    color: Colors.white,
                    shape: const CircleBorder(),
                    elevation: 3,
                    child: IconButton(
                      icon: const Icon(Icons.my_location_rounded, color: _kMapNavy, size: 20),
                      tooltip: 'إعادة تمركز',
                      onPressed: _recenter,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Container(
            color: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    const Icon(Icons.route_rounded, size: 16, color: _kMapNavy),
                    const SizedBox(width: 4),
                    Text('${km.toStringAsFixed(1)} كم', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 12.5, color: _kMapNavy)),
                  ],
                ),
                Row(
                  children: [
                    const Icon(Icons.schedule_rounded, size: 16, color: Color(0xFF15803D)),
                    const SizedBox(width: 4),
                    Text('~$eta دقيقة', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 12.5, color: Color(0xFF15803D))),
                  ],
                ),
                Row(
                  children: [
                    const Icon(Icons.explore_rounded, size: 16, color: Color(0xFF475569)),
                    const SizedBox(width: 4),
                    Text('اتجاه: $headingAr', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700, fontSize: 12, color: Color(0xFF475569))),
                  ],
                ),
              ],
            ),
          ),
          if (widget.onOpenExternalNavigation != null)
            Container(
              color: const Color(0xFFF8FAFC),
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 8),
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  backgroundColor: Colors.white,
                  foregroundColor: _kMapNavy,
                  side: const BorderSide(color: _kMapNavy, width: 1.2),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  minimumSize: const Size(double.infinity, 42),
                ),
                icon: const Icon(Icons.navigation_rounded, size: 18, color: _kMapNavy),
                label: Text(
                  widget.isPickupDestination
                      ? 'فتح في تطبيق ملاحة (موقع المطعم)'
                      : 'فتح في تطبيق ملاحة (موقع العميل)',
                  style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 12.5),
                ),
                onPressed: widget.onOpenExternalNavigation,
              ),
            ),
        ],
      ),
    );
  }
}
