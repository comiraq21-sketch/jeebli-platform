import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'rider_api_service.dart';
import 'rider_routing_service.dart';

/// Immutable snapshot of the single unified NavigationState shared across:
/// - Home Active Order Mini-Map
/// - Order Detail Sheet/Page
/// - Full-Screen Live Navigation Page
class NavigationState {
  final LatLng? riderPos;
  final DateTime? gpsMeasuredAt;
  final double? gpsAccuracyMeters;
  final double headingDegrees;
  final double speedKmh;
  final bool isLocatingGps;
  final String? gpsErrorMessage;

  final String? orderId;
  final String? orderNumber;
  final String orderStatus;
  final bool isPickupStage;
  final LatLng? destinationPoint;
  final String destinationTitle;
  final String destinationAddress;
  final String pickupText;
  final String dropoffText;

  final RoadRouteResult? route;
  final List<LatLng> completedPolyline;
  final List<LatLng> remainingPolyline;
  final double? remainingDistanceKm;
  final int? remainingEtaMinutes;
  final String? nextTurnInstructionAr;
  final double? nextTurnDistanceMeters;
  final bool isInitialRouting;
  final bool isRerouting;
  final String? routingErrorMessage;

  // Performance telemetry (measured in milliseconds)
  final int? firstGpsFixMs;
  final int? firstRouteFetchMs;
  final int? lastRerouteMs;
  final int gpsDistanceFilterMeters;

  const NavigationState({
    this.riderPos,
    this.gpsMeasuredAt,
    this.gpsAccuracyMeters,
    this.headingDegrees = 0,
    this.speedKmh = 0,
    this.isLocatingGps = false,
    this.gpsErrorMessage,
    this.orderId,
    this.orderNumber,
    this.orderStatus = '',
    this.isPickupStage = true,
    this.destinationPoint,
    this.destinationTitle = '',
    this.destinationAddress = '',
    this.pickupText = '',
    this.dropoffText = '',
    this.route,
    this.completedPolyline = const [],
    this.remainingPolyline = const [],
    this.remainingDistanceKm,
    this.remainingEtaMinutes,
    this.nextTurnInstructionAr,
    this.nextTurnDistanceMeters,
    this.isInitialRouting = false,
    this.isRerouting = false,
    this.routingErrorMessage,
    this.firstGpsFixMs,
    this.firstRouteFetchMs,
    this.lastRerouteMs,
    this.gpsDistanceFilterMeters = 10,
  });

  bool get hasLiveGps => riderPos != null && gpsMeasuredAt != null;
  bool get isGpsStale => gpsMeasuredAt != null && DateTime.now().toUtc().difference(gpsMeasuredAt!.toUtc()).inSeconds > 45;
  bool get hasValidRoadRoute => route != null && route!.isRoadRoute && remainingPolyline.length >= 2;
  bool get isApproximateFallback => route != null && !route!.isRoadRoute;
  bool get hasValidNextTurn =>
      hasValidRoadRoute &&
      nextTurnInstructionAr != null &&
      nextTurnInstructionAr!.trim().isNotEmpty &&
      nextTurnDistanceMeters != null &&
      nextTurnDistanceMeters! >= 0;

  /// Converts a device-recorded UTC timestamp to Asia/Baghdad (UTC+3, no DST) strictly for display.
  static String formatBaghdadTime(DateTime? dt) {
    if (dt == null) return '--:--:--';
    final baghdad = dt.toUtc().add(const Duration(hours: 3));
    final h = baghdad.hour.toString().padLeft(2, '0');
    final m = baghdad.minute.toString().padLeft(2, '0');
    final s = baghdad.second.toString().padLeft(2, '0');
    return '$h:$m:$s';
  }

  String get staleAgeLabelAr {
    final ts = gpsMeasuredAt ?? route?.fetchedAt;
    if (ts == null) return '';
    final secs = math.max(0, DateTime.now().toUtc().difference(ts.toUtc()).inSeconds);
    if (secs < 60) return 'قبل $secs ث';
    return 'قبل ${secs ~/ 60} د';
  }

  NavigationState copyWith({
    LatLng? riderPos,
    DateTime? gpsMeasuredAt,
    double? gpsAccuracyMeters,
    double? headingDegrees,
    double? speedKmh,
    bool? isLocatingGps,
    String? gpsErrorMessage,
    bool clearGpsError = false,
    String? orderId,
    String? orderNumber,
    String? orderStatus,
    bool? isPickupStage,
    LatLng? destinationPoint,
    String? destinationTitle,
    String? destinationAddress,
    String? pickupText,
    String? dropoffText,
    RoadRouteResult? route,
    bool clearRoute = false,
    List<LatLng>? completedPolyline,
    List<LatLng>? remainingPolyline,
    double? remainingDistanceKm,
    bool clearMetrics = false,
    int? remainingEtaMinutes,
    String? nextTurnInstructionAr,
    double? nextTurnDistanceMeters,
    bool? isInitialRouting,
    bool? isRerouting,
    String? routingErrorMessage,
    bool clearRoutingError = false,
    int? firstGpsFixMs,
    int? firstRouteFetchMs,
    int? lastRerouteMs,
  }) {
    return NavigationState(
      riderPos: riderPos ?? this.riderPos,
      gpsMeasuredAt: gpsMeasuredAt ?? this.gpsMeasuredAt,
      gpsAccuracyMeters: gpsAccuracyMeters ?? this.gpsAccuracyMeters,
      headingDegrees: headingDegrees ?? this.headingDegrees,
      speedKmh: speedKmh ?? this.speedKmh,
      isLocatingGps: isLocatingGps ?? this.isLocatingGps,
      gpsErrorMessage: clearGpsError ? null : (gpsErrorMessage ?? this.gpsErrorMessage),
      orderId: orderId ?? this.orderId,
      orderNumber: orderNumber ?? this.orderNumber,
      orderStatus: orderStatus ?? this.orderStatus,
      isPickupStage: isPickupStage ?? this.isPickupStage,
      destinationPoint: destinationPoint ?? this.destinationPoint,
      destinationTitle: destinationTitle ?? this.destinationTitle,
      destinationAddress: destinationAddress ?? this.destinationAddress,
      pickupText: pickupText ?? this.pickupText,
      dropoffText: dropoffText ?? this.dropoffText,
      route: clearRoute ? null : (route ?? this.route),
      completedPolyline: clearRoute ? const [] : (completedPolyline ?? this.completedPolyline),
      remainingPolyline: clearRoute ? const [] : (remainingPolyline ?? this.remainingPolyline),
      remainingDistanceKm: clearMetrics ? null : (remainingDistanceKm ?? this.remainingDistanceKm),
      remainingEtaMinutes: clearMetrics ? null : (remainingEtaMinutes ?? this.remainingEtaMinutes),
      nextTurnInstructionAr: clearMetrics ? null : (nextTurnInstructionAr ?? this.nextTurnInstructionAr),
      nextTurnDistanceMeters: clearMetrics ? null : (nextTurnDistanceMeters ?? this.nextTurnDistanceMeters),
      isInitialRouting: isInitialRouting ?? this.isInitialRouting,
      isRerouting: isRerouting ?? this.isRerouting,
      routingErrorMessage: clearRoutingError ? null : (routingErrorMessage ?? this.routingErrorMessage),
      firstGpsFixMs: firstGpsFixMs ?? this.firstGpsFixMs,
      firstRouteFetchMs: firstRouteFetchMs ?? this.firstRouteFetchMs,
      lastRerouteMs: lastRerouteMs ?? this.lastRerouteMs,
      gpsDistanceFilterMeters: gpsDistanceFilterMeters,
    );
  }
}

/// Single real-time navigation controller shared by the Home card, Order Detail, and Full-Screen Nav.
/// Handles GPS stream with 12s timeout, heading smoothing, live remaining distance/ETA calculation,
/// automatic stage destination switch with old-route invalidation, and debounced off-route re-routing.
class RiderNavigationController extends ChangeNotifier {
  static final RiderNavigationController instance = RiderNavigationController._(RiderRoutingService.instance);

  final RiderRoutingService _routing;
  NavigationState _state = const NavigationState();
  StreamSubscription<Position>? _gpsSub;
  Timer? _gpsTimeoutTimer;
  Timer? _rerouteDebounce;
  DateTime? _gpsStartedAt;
  DateTime? _lastServerPingAt;
  DateTime? _lastRerouteTriggeredAt;
  bool _routeInFlight = false;

  RiderNavigationController._(this._routing);

  factory RiderNavigationController.forTesting(RiderRoutingService routing) => RiderNavigationController._(routing);

  NavigationState get state => _state;

  /// Compute total polyline length in km (so remaining distance updates dynamically with movement).
  static double polylineDistanceKm(List<LatLng> pts) {
    if (pts.length < 2) return 0;
    double meters = 0;
    for (int i = 0; i < pts.length - 1; i++) {
      meters += RiderRoutingService.distanceMeters(pts[i], pts[i + 1]);
    }
    return meters / 1000.0;
  }

  static double smoothHeading(double current, double target, {double alpha = 0.35}) {
    final diff = ((target - current + 540) % 360) - 180;
    return (current + diff * alpha + 360) % 360;
  }

  static double bearingBetween(LatLng a, LatLng b) {
    final p1 = a.latitude * math.pi / 180;
    final p2 = b.latitude * math.pi / 180;
    final dl = (b.longitude - a.longitude) * math.pi / 180;
    final y = math.sin(dl) * math.cos(p2);
    final x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl);
    return (math.atan2(y, x) * 180 / math.pi + 360) % 360;
  }

  /// Sync active order & stage destination from RiderApiService; automatically invalidates
  /// old route, distance, ETA & turn when stage switches (Pickup -> Customer) or order changes!
  void syncActiveOrder(Map<String, dynamic>? active, {double? fallbackLat, double? fallbackLng}) {
    if (active == null) {
      stopNavigation();
      return;
    }

    final oid = (active['id'] ?? '').toString();
    final onum = (active['order_number'] ?? '').toString();
    final status = (active['status'] ?? '').toString().toUpperCase();
    final isPickup = RiderApiService.isPickupStage(status);

    final dropoff = active['dropoff_address_snapshot'] is Map ? active['dropoff_address_snapshot'] as Map : const {};
    final pickup = active['pickup_address_snapshot'] is Map ? active['pickup_address_snapshot'] as Map : const {};
    final pickupText = (active['store_name'] ?? active['pickup_address_text'] ?? pickup['address_text'] ?? 'المطعم').toString();
    final pickupAddr = (active['pickup_address_text'] ?? pickup['address_text'] ?? pickupText).toString();
    final dropoffText = (dropoff['address_text'] ?? 'عنوان العميل').toString();

    final pLat = (active['pickup_lat'] as num?)?.toDouble() ?? (pickup['lat'] as num?)?.toDouble() ?? 33.3152;
    final pLng = (active['pickup_lng'] as num?)?.toDouble() ?? (pickup['lng'] as num?)?.toDouble() ?? 44.3661;
    final dLat = (active['dropoff_lat'] as num?)?.toDouble() ?? (dropoff['lat'] as num?)?.toDouble() ?? 33.3050;
    final dLng = (active['dropoff_lng'] as num?)?.toDouble() ?? (dropoff['lng'] as num?)?.toDouble() ?? 44.3550;

    final nextDest = isPickup ? LatLng(pLat, pLng) : LatLng(dLat, dLng);
    final stageChanged = _state.orderId != oid || _state.isPickupStage != isPickup;

    _state = _state.copyWith(
      orderId: oid,
      orderNumber: onum,
      orderStatus: status,
      isPickupStage: isPickup,
      destinationPoint: nextDest,
      destinationTitle: isPickup ? 'الوجهة الحالية: الاستلام من $pickupText' : 'الوجهة الحالية: التسليم للعميل',
      destinationAddress: isPickup ? pickupAddr : dropoffText,
      pickupText: pickupText,
      dropoffText: dropoffText,
      // Immediately invalidate old route & metrics on stage switch so stale Pickup data never shows for Customer!
      clearRoute: stageChanged,
      clearMetrics: stageChanged,
      clearRoutingError: stageChanged,
      isInitialRouting: stageChanged && _state.riderPos != null,
    );
    notifyListeners();

    if (stageChanged && _state.riderPos != null) {
      _requestRoute(force: true, isReroute: false);
    } else if (_state.riderPos != null && _state.route == null && !_routeInFlight) {
      _requestRoute(force: true, isReroute: false);
    }
  }

  /// Start real-time GPS subscription with explicit 12-second first-fix timeout.
  Future<void> startGpsTracking({bool consentGranted = true}) async {
    if (!consentGranted) {
      _gpsSub?.cancel();
      _gpsSub = null;
      _gpsTimeoutTimer?.cancel();
      _state = _state.copyWith(
        isLocatingGps: false,
        gpsErrorMessage: 'تتبع الموقع متوقف — يرجى تفعيل إذن الموقع أثناء الطلب النشط.',
      );
      notifyListeners();
      return;
    }

    if (_gpsSub != null) return; // Already streaming

    _gpsStartedAt = DateTime.now();
    _state = _state.copyWith(
      isLocatingGps: _state.riderPos == null,
      clearGpsError: true,
    );
    notifyListeners();

    // 12-second timeout if first GPS fix does not arrive
    _gpsTimeoutTimer?.cancel();
    _gpsTimeoutTimer = Timer(const Duration(seconds: 12), () {
      if (_state.riderPos == null && _state.isLocatingGps) {
        _state = _state.copyWith(
          isLocatingGps: false,
          gpsErrorMessage: 'تأخر تحديد موقع GPS (مهلة 12 ثانية) — تحقق من إشارة الموقع أو أعد المحاولة.',
        );
        notifyListeners();
      }
    });

    if (kIsWeb) {
      // On web preview, use server-stored last position as labeled fallback
      final sum = RiderApiService.instance.summary;
      if (sum != null) {
        onGpsFix(
          lat: sum.riderLastLat,
          lng: sum.riderLastLng,
          accuracyMeters: 25,
          heading: 0,
          speedMps: 0,
        );
      }
      return;
    }

    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        _gpsTimeoutTimer?.cancel();
        _state = _state.copyWith(
          isLocatingGps: false,
          gpsErrorMessage: 'خدمة الموقع (GPS) مغلقة في الجهاز — يرجى تفعيلها من الإعدادات.',
        );
        notifyListeners();
        return;
      }
      LocationPermission perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        _gpsTimeoutTimer?.cancel();
        _state = _state.copyWith(
          isLocatingGps: false,
          gpsErrorMessage: 'إذن الموقع مرفوض — يرجى منحه من إعدادات التطبيق.',
        );
        notifyListeners();
        return;
      }

      // Immediately attempt last known position for fast initial lock without pretending it's live if stale
      final lastKnown = await Geolocator.getLastKnownPosition();
      if (lastKnown != null && _state.riderPos == null) {
        onGpsFix(
          lat: lastKnown.latitude,
          lng: lastKnown.longitude,
          accuracyMeters: lastKnown.accuracy,
          heading: lastKnown.heading,
          speedMps: lastKnown.speed,
          measuredAt: lastKnown.timestamp,
        );
      }

      _gpsSub = Geolocator.getPositionStream(
        locationSettings: LocationSettings(
          accuracy: LocationAccuracy.high,
          distanceFilter: _state.gpsDistanceFilterMeters,
        ),
      ).listen(
        (pos) => onGpsFix(
          lat: pos.latitude,
          lng: pos.longitude,
          accuracyMeters: pos.accuracy,
          heading: pos.heading,
          speedMps: pos.speed,
          measuredAt: pos.timestamp,
        ),
        onError: (_) {
          _state = _state.copyWith(
            isLocatingGps: false,
            gpsErrorMessage: 'انقطعت إشارة GPS مؤقتاً — عرض آخر موقع معروف.',
          );
          notifyListeners();
        },
      );
    } catch (_) {
      _gpsTimeoutTimer?.cancel();
      _state = _state.copyWith(
        isLocatingGps: false,
        gpsErrorMessage: 'تعذر تشغيل حساس GPS — اضغط إعادة المحاولة.',
      );
      notifyListeners();
    }
  }

  /// Process a real GPS measurement: store UTC timestamp, validate speed against actual displacement
  /// (rejecting stale/unrealistic speed & decaying to 0 when stopped), smooth heading, trim route
  /// progress, update live remaining distance & ETA, and trigger debounced off-route re-route (>80m).
  void onGpsFix({
    required double lat,
    required double lng,
    double? accuracyMeters,
    double? heading,
    double? speedMps,
    DateTime? measuredAt,
  }) {
    _gpsTimeoutTimer?.cancel();
    final nowUtc = (measuredAt ?? DateTime.now()).toUtc();
    final nextPos = LatLng(lat, lng);
    final firstFixMs = (_state.firstGpsFixMs == null && _gpsStartedAt != null)
        ? DateTime.now().difference(_gpsStartedAt!).inMilliseconds
        : _state.firstGpsFixMs;

    // Speed sanity check against actual displacement between consecutive GPS fixes
    double rawSensorKmh = (speedMps != null && speedMps.isFinite && speedMps > 0) ? speedMps * 3.6 : 0.0;
    double speedKmh = 0.0;
    if (_state.riderPos != null && _state.gpsMeasuredAt != null) {
      final dispMeters = RiderRoutingService.distanceMeters(_state.riderPos!, nextPos);
      final dtSecs = nowUtc.difference(_state.gpsMeasuredAt!.toUtc()).inMilliseconds / 1000.0;
      if (dispMeters < 4.0 || dtSecs <= 0) {
        // Stationary or GPS jitter -> decay cleanly to 0 km/h (never show stale speed!)
        speedKmh = 0.0;
      } else {
        final measuredKmh = (dispMeters / dtSecs) * 3.6;
        if (rawSensorKmh > 0 && rawSensorKmh <= math.max(15.0, measuredKmh * 2.5)) {
          speedKmh = (rawSensorKmh * 0.65 + measuredKmh * 0.35).clamp(0.0, 140.0);
        } else {
          // Sensor speed contradicts real displacement -> trust smoothed displacement speed
          speedKmh = measuredKmh.clamp(0.0, 140.0);
        }
      }
    } else {
      // First fix with no prior displacement: accept only modest realistic speed, else 0 until movement confirmed
      speedKmh = (rawSensorKmh > 2.0 && rawSensorKmh < 120.0) ? rawSensorKmh : 0.0;
    }

    double nextHeading = _state.headingDegrees;
    if (heading != null && heading.isFinite && heading > 0 && speedKmh >= 5.0) {
      nextHeading = _state.headingDegrees == 0 ? heading : smoothHeading(_state.headingDegrees, heading);
    } else if (_state.remainingPolyline.length >= 2) {
      nextHeading = bearingBetween(nextPos, _state.remainingPolyline[1]);
    } else if (_state.destinationPoint != null && _state.headingDegrees == 0) {
      nextHeading = bearingBetween(nextPos, _state.destinationPoint!);
    }

    final accWarning = (accuracyMeters != null && accuracyMeters.isFinite && accuracyMeters > 45)
        ? 'دقة GPS ضعيفة (${accuracyMeters.round()} م) — قد يتأخر تحديث الموقع.'
        : null;

    // Live progress trimming & live remaining distance/ETA calculation
    List<LatLng> completed = _state.completedPolyline;
    List<LatLng> remaining = _state.remainingPolyline;
    double? remKm = _state.remainingDistanceKm;
    int? remEta = _state.remainingEtaMinutes;
    double? nextTurnDist = _state.nextTurnDistanceMeters;
    bool needsReroute = false;

    final curRoute = _state.route;
    if (curRoute != null && curRoute.isRoadRoute && curRoute.polylinePoints.length >= 2) {
      final offRoute = RiderRoutingService.isOffRoute(nextPos, curRoute.polylinePoints, thresholdMeters: 80.0);
      if (offRoute) {
        needsReroute = true;
      } else {
        final split = RiderRoutingService.splitRouteProgress(nextPos, curRoute.polylinePoints);
        completed = split.completed;
        remaining = split.remaining;
        remKm = polylineDistanceKm(remaining);
        final avgKmh = curRoute.distanceKm > 0 && curRoute.etaMinutes > 0
            ? (curRoute.distanceKm / (curRoute.etaMinutes / 60.0)).clamp(15.0, 55.0)
            : 26.0;
        remEta = math.max(1, (remKm / avgKmh * 60.0).ceil());
        if (remaining.length >= 2) {
          nextTurnDist = RiderRoutingService.distanceMeters(nextPos, remaining[1]);
        }
      }
    } else if (_state.destinationPoint != null) {
      needsReroute = true;
    }

    _state = _state.copyWith(
      riderPos: nextPos,
      gpsMeasuredAt: nowUtc,
      gpsAccuracyMeters: accuracyMeters,
      headingDegrees: nextHeading,
      speedKmh: speedKmh,
      isLocatingGps: false,
      gpsErrorMessage: accWarning,
      clearGpsError: accWarning == null,
      completedPolyline: completed,
      remainingPolyline: remaining,
      remainingDistanceKm: remKm,
      remainingEtaMinutes: remEta,
      nextTurnDistanceMeters: nextTurnDist,
      firstGpsFixMs: firstFixMs,
    );
    notifyListeners();

    if (needsReroute && _state.destinationPoint != null) {
      _scheduleReroute(isInitial: curRoute == null);
    }

    // Battery-friendly server GPS ping (at most every 15 seconds while active order exists)
    if (_state.orderId != null && RiderApiService.instance.locationConsentGranted) {
      final pingNow = DateTime.now();
      if (_lastServerPingAt == null || pingNow.difference(_lastServerPingAt!).inSeconds >= 15) {
        _lastServerPingAt = pingNow;
        RiderApiService.instance.reportLocation(lat: lat, lng: lng, recordedAt: pingNow);
      }
    }
  }

  void _scheduleReroute({required bool isInitial}) {
    final now = DateTime.now();
    if (!isInitial && _lastRerouteTriggeredAt != null && now.difference(_lastRerouteTriggeredAt!).inSeconds < 6) {
      return; // Throttle rapid re-routes
    }
    _rerouteDebounce?.cancel();
    _rerouteDebounce = Timer(Duration(milliseconds: isInitial ? 50 : 600), () {
      _requestRoute(force: true, isReroute: !isInitial);
    });
  }

  Future<void> retryRouteNow() => _requestRoute(force: true, isReroute: _state.route != null);

  Future<void> _requestRoute({required bool force, required bool isReroute}) async {
    final origin = _state.riderPos;
    final dest = _state.destinationPoint;
    if (origin == null || dest == null || _routeInFlight) return;

    _routeInFlight = true;
    _lastRerouteTriggeredAt = DateTime.now();
    final started = DateTime.now();
    _state = _state.copyWith(
      isInitialRouting: !isReroute && _state.route == null,
      isRerouting: isReroute && _state.route != null,
      clearRoutingError: true,
    );
    notifyListeners();

    final res = await _routing.fetchRoadRoute(origin: origin, destination: dest, forceRefresh: force);
    final elapsedMs = DateTime.now().difference(started).inMilliseconds;
    _routeInFlight = false;

    // Discard stale response if destination switched while in flight
    if (_state.destinationPoint == null || RiderRoutingService.distanceMeters(_state.destinationPoint!, dest) > 30) {
      return;
    }

    if (res.isRoadRoute) {
      final split = RiderRoutingService.splitRouteProgress(origin, res.polylinePoints);
      final liveKm = polylineDistanceKm(split.remaining);
      final heading = split.remaining.length >= 2 ? bearingBetween(split.remaining[0], split.remaining[1]) : _state.headingDegrees;
      _state = _state.copyWith(
        route: res,
        completedPolyline: split.completed,
        remainingPolyline: split.remaining,
        remainingDistanceKm: liveKm > 0 ? liveKm : res.distanceKm,
        remainingEtaMinutes: res.etaMinutes,
        nextTurnInstructionAr: res.nextTurnInstructionAr,
        nextTurnDistanceMeters: res.nextTurnDistanceMeters,
        headingDegrees: _state.speedKmh >= 5 ? _state.headingDegrees : heading,
        isInitialRouting: false,
        isRerouting: false,
        clearRoutingError: true,
        firstRouteFetchMs: _state.firstRouteFetchMs ?? elapsedMs,
        lastRerouteMs: isReroute ? elapsedMs : _state.lastRerouteMs,
      );
    } else {
      // Routing failed -> show explicit approximate dashed line WITHOUT stale old turn/distance!
      final approxKm = RiderRoutingService.distanceMeters(origin, dest) / 1000.0;
      _state = _state.copyWith(
        route: res,
        completedPolyline: const [],
        remainingPolyline: [origin, dest],
        remainingDistanceKm: approxKm,
        remainingEtaMinutes: math.max(2, (approxKm / 26.0 * 60.0).ceil()),
        nextTurnInstructionAr: 'مسار تقريبي — تعذر حساب مسار الطرق حالياً',
        nextTurnDistanceMeters: approxKm * 1000.0,
        isInitialRouting: false,
        isRerouting: false,
        routingErrorMessage: 'تعذر حساب مسار الطرق — عرض خط تقريبي وجارٍ إمكانية إعادة المحاولة.',
      );
    }
    notifyListeners();
  }

  void stopNavigation() {
    _gpsSub?.cancel();
    _gpsSub = null;
    _gpsTimeoutTimer?.cancel();
    _rerouteDebounce?.cancel();
    _routeInFlight = false;
    _state = const NavigationState();
    notifyListeners();
  }
}
