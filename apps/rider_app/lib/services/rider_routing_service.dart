import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

class RoadRouteResult {
  final List<LatLng> polylinePoints;
  final double distanceKm;
  final int etaMinutes;
  final String nextTurnInstructionAr;
  final double nextTurnDistanceMeters;
  final bool isRoadRoute;
  final bool isCachedFallback;
  final DateTime fetchedAt;

  const RoadRouteResult({
    required this.polylinePoints,
    required this.distanceKm,
    required this.etaMinutes,
    required this.nextTurnInstructionAr,
    required this.nextTurnDistanceMeters,
    required this.isRoadRoute,
    required this.isCachedFallback,
    required this.fetchedAt,
  });
}

/// Shared single-source-of-truth road-routing engine (OSRM) for BOTH the mini-map
/// and full-screen navigation page. Supports:
/// - Real road-following polylines & Arabic turn-by-turn instructions
/// - Progress trimming (completed trail vs remaining active road)
/// - Off-route deviation detection (>80m) & queued re-routing (never drops GPS updates)
/// - Offline/weak-network cache retention & honest approximate dashed fallback
class RiderRoutingService extends ChangeNotifier {
  static final RiderRoutingService instance = RiderRoutingService._(http.Client());

  final http.Client _client;
  RoadRouteResult? _lastCachedRoute;
  LatLng? _lastOrigin;
  LatLng? _lastDest;
  bool _inFlight = false;
  ({LatLng origin, LatLng dest})? _queuedRequest;

  RiderRoutingService._(this._client);

  factory RiderRoutingService.forTesting(http.Client client) => RiderRoutingService._(client);

  RoadRouteResult? get lastCachedRoute => _lastCachedRoute;

  static double distanceMeters(LatLng a, LatLng b) {
    const d = Distance();
    return d.as(LengthUnit.Meter, a, b);
  }

  /// Splits the road polyline at the rider's closest point into [completed] (behind rider)
  /// and [remaining] (from rider forward to destination) so progress trims smoothly.
  static ({List<LatLng> completed, List<LatLng> remaining}) splitRouteProgress(
    LatLng riderPos,
    List<LatLng> polyline,
  ) {
    if (polyline.length < 2) {
      return (completed: const [], remaining: polyline);
    }
    int bestIdx = 0;
    double bestDist = double.infinity;
    for (int i = 0; i < polyline.length; i++) {
      final d = distanceMeters(riderPos, polyline[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    final completed = bestIdx > 0 ? [...polyline.sublist(0, bestIdx + 1)] : <LatLng>[];
    final remaining = <LatLng>[riderPos, ...polyline.sublist(math.min(bestIdx + 1, polyline.length - 1))];
    if (remaining.length < 2) {
      remaining.add(polyline.last);
    }
    return (completed: completed, remaining: remaining);
  }

  /// Returns true if the rider has deviated more than [thresholdMeters] from the active road polyline.
  static bool isOffRoute(LatLng riderPos, List<LatLng> polyline, {double thresholdMeters = 80.0}) {
    if (polyline.length < 2) return false;
    double minDist = double.infinity;
    for (final pt in polyline) {
      final dm = distanceMeters(riderPos, pt);
      if (dm < minDist) minDist = dm;
      if (minDist <= thresholdMeters) return false;
    }
    return minDist > thresholdMeters;
  }

  static String translateManeuverAr(String type, String modifier, String roadName) {
    final street = roadName.trim().isNotEmpty ? ' إلى $roadName' : '';
    switch (type) {
      case 'depart':
        return 'انطلق على الطريق$street';
      case 'arrive':
        return 'ستصل إلى الوجهة قريباً';
      case 'roundabout':
      case 'rotary':
        return 'ادخل الدوار ثم اخرج$street';
      case 'turn':
      case 'end of road':
      case 'fork':
      case 'on ramp':
      case 'off ramp':
        if (modifier.contains('right')) return 'انعطف يميناً$street';
        if (modifier.contains('left')) return 'انعطف يساراً$street';
        if (modifier.contains('uturn')) return 'استدر للخلف (U-Turn)$street';
        return 'تابع للأمام$street';
      default:
        return 'تابع السير للأمام$street';
    }
  }

  /// Fetch real road-following route from OSRM; notifies all listeners (mini-map & full-screen)
  /// so both always show identical geometry, distance, ETA, and turn instruction.
  Future<RoadRouteResult> fetchRoadRoute({
    required LatLng origin,
    required LatLng destination,
    bool forceRefresh = false,
  }) async {
    final now = DateTime.now();
    if (!forceRefresh && _lastCachedRoute != null && _lastDest != null && _lastOrigin != null) {
      final sameDest = distanceMeters(_lastDest!, destination) < 25;
      final movedLittle = distanceMeters(_lastOrigin!, origin) < 35;
      final fresh = now.difference(_lastCachedRoute!.fetchedAt).inSeconds < 25;
      final onRoute = !isOffRoute(origin, _lastCachedRoute!.polylinePoints);
      if (sameDest && movedLittle && fresh && onRoute && _lastCachedRoute!.isRoadRoute) {
        return _lastCachedRoute!;
      }
    }

    if (_inFlight) {
      _queuedRequest = (origin: origin, dest: destination);
      if (_lastCachedRoute != null) return _lastCachedRoute!;
    }

    _inFlight = true;
    RoadRouteResult result;
    try {
      final url = Uri.parse(
        'https://router.project-osrm.org/route/v1/driving/'
        '${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}'
        '?overview=full&geometries=geojson&steps=true',
      );
      final res = await _client
          .get(url, headers: const {'User-Agent': 'JeebliRiderApp/1.0 (+https://jeebli.iq)'})
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
        final routes = decoded['routes'] as List?;
        if (routes != null && routes.isNotEmpty) {
          final r0 = routes.first as Map<String, dynamic>;
          final geom = r0['geometry'] as Map<String, dynamic>?;
          final coords = (geom?['coordinates'] as List?) ?? const [];
          final pts = coords
              .whereType<List>()
              .where((c) => c.length >= 2)
              .map((c) => LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()))
              .toList();

          final distKm = ((r0['distance'] as num?)?.toDouble() ?? 0) / 1000.0;
          final etaMin = math.max(1, (((r0['duration'] as num?)?.toDouble() ?? 60) / 60.0).ceil());

          String nextTurnAr = 'تابع السير نحو الوجهة';
          double nextTurnDist = distKm * 1000.0;
          final legs = r0['legs'] as List?;
          if (legs != null && legs.isNotEmpty) {
            final steps = (legs.first as Map<String, dynamic>)['steps'] as List?;
            if (steps != null && steps.isNotEmpty) {
              final step = (steps.length > 1 ? steps[1] : steps[0]) as Map<String, dynamic>;
              final man = (step['maneuver'] as Map<String, dynamic>?) ?? const {};
              nextTurnAr = translateManeuverAr(
                (man['type'] ?? '').toString(),
                (man['modifier'] ?? '').toString(),
                (step['name'] ?? '').toString(),
              );
              nextTurnDist = ((steps[0] as Map<String, dynamic>)['distance'] as num?)?.toDouble() ?? nextTurnDist;
            }
          }

          if (pts.length >= 2) {
            result = RoadRouteResult(
              polylinePoints: pts,
              distanceKm: distKm,
              etaMinutes: etaMin,
              nextTurnInstructionAr: nextTurnAr,
              nextTurnDistanceMeters: nextTurnDist,
              isRoadRoute: true,
              isCachedFallback: false,
              fetchedAt: now,
            );
            _lastCachedRoute = result;
            _lastOrigin = origin;
            _lastDest = destination;
            notifyListeners();
            return result;
          }
        }
      }
    } catch (_) {
      // Fall through to cached or approximate dashed fallback
    } finally {
      _inFlight = false;
      final queued = _queuedRequest;
      _queuedRequest = null;
      if (queued != null) {
        Future.microtask(() => fetchRoadRoute(origin: queued.origin, destination: queued.dest, forceRefresh: true));
      }
    }

    if (_lastCachedRoute != null && _lastDest != null && distanceMeters(_lastDest!, destination) < 60) {
      result = RoadRouteResult(
        polylinePoints: _lastCachedRoute!.polylinePoints,
        distanceKm: _lastCachedRoute!.distanceKm,
        etaMinutes: _lastCachedRoute!.etaMinutes,
        nextTurnInstructionAr: _lastCachedRoute!.nextTurnInstructionAr,
        nextTurnDistanceMeters: _lastCachedRoute!.nextTurnDistanceMeters,
        isRoadRoute: _lastCachedRoute!.isRoadRoute,
        isCachedFallback: true,
        fetchedAt: _lastCachedRoute!.fetchedAt,
      );
      _lastCachedRoute = result;
      notifyListeners();
      return result;
    }

    final directKm = distanceMeters(origin, destination) / 1000.0;
    result = RoadRouteResult(
      polylinePoints: [origin, destination],
      distanceKm: directKm,
      etaMinutes: math.max(2, (directKm / 26.0 * 60.0).ceil()),
      nextTurnInstructionAr: 'مسار تقريبي — جارٍ إعادة حساب مسار الطرق',
      nextTurnDistanceMeters: directKm * 1000.0,
      isRoadRoute: false,
      isCachedFallback: true,
      fetchedAt: now,
    );
    _lastCachedRoute = result;
    notifyListeners();
    return result;
  }
}
