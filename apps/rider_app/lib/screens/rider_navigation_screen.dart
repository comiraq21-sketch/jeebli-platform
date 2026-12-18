import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../services/rider_api_service.dart';
import '../services/rider_navigation_controller.dart';
import '../widgets/jeebli_bike_marker.dart';
import '../widgets/rider_route_map.dart';

const Color _kNavNavy = Color(0xFF0A2351);
const Color _kNavYellow = Color(0xFFFFC700);

/// Full-screen real-time navigation page driven strictly by the single shared
/// `RiderNavigationController.instance` (NavigationState).
class RiderNavigationScreen extends StatefulWidget {
  final Future<void> Function(Map<String, dynamic> active) onPromptDeliveryProof;
  final Future<void> Function(String orderId, String pickupText, String dropoffText, bool isPickupStage) onOpenMaskedContact;
  final Future<void> Function(String orderId) onPromptUnableToDeliver;
  final Future<void> Function(dynamic lat, dynamic lng, String label) onOpenExternalMaps;

  const RiderNavigationScreen({
    super.key,
    required this.onPromptDeliveryProof,
    required this.onOpenMaskedContact,
    required this.onPromptUnableToDeliver,
    required this.onOpenExternalMaps,
  });

  @override
  State<RiderNavigationScreen> createState() => _RiderNavigationScreenState();
}

class _RiderNavigationScreenState extends State<RiderNavigationScreen> with TickerProviderStateMixin {
  final MapController _mapController = MapController();
  late final AnimationController _moveAnimCtrl;

  LatLng? _displayPos;
  LatLng? _animFromPos;
  LatLng? _animToPos;
  double _displayHeading = 0;
  double _animFromHeading = 0;
  double _animToHeading = 0;

  bool _autoFollow = true;
  bool _voiceAlertsMuted = false;
  bool _busyAction = false;
  bool _didFitInitialRoute = false;
  double _currentZoom = 15.5;
  String? _lastAlertedTurn;
  int _tilesLoaded = 0;
  int _tileErrors = 0;
  int _tileGeneration = 0;
  Timer? _testSimTimer;
  bool _testSimRunning = false;

  @override
  void initState() {
    super.initState();
    final ctrl = RiderNavigationController.instance;
    final st = ctrl.state;
    _displayPos = st.riderPos;
    _displayHeading = st.headingDegrees;

    _moveAnimCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 550))
      ..addListener(() {
        if (!mounted || _animFromPos == null || _animToPos == null) return;
        final t = Curves.easeOutCubic.transform(_moveAnimCtrl.value);
        setState(() {
          _displayPos = LatLng(
            _animFromPos!.latitude + (_animToPos!.latitude - _animFromPos!.latitude) * t,
            _animFromPos!.longitude + (_animToPos!.longitude - _animFromPos!.longitude) * t,
          );
          _displayHeading = _lerpAngle(_animFromHeading, _animToHeading, t);
        });
      });

    ctrl.addListener(_onNavStateChanged);
    RiderApiService.instance.addListener(_onApiChanged);
    ctrl.syncActiveOrder(RiderApiService.instance.summary?.activeOrder);
    ctrl.startGpsTracking(consentGranted: RiderApiService.instance.locationConsentGranted);
  }

  @override
  void dispose() {
    _testSimTimer?.cancel();
    RiderNavigationController.instance.removeListener(_onNavStateChanged);
    RiderApiService.instance.removeListener(_onApiChanged);
    _moveAnimCtrl.dispose();
    super.dispose();
  }

  double _lerpAngle(double a, double b, double t) {
    final diff = ((b - a + 540) % 360) - 180;
    return (a + diff * t + 360) % 360;
  }

  void _onApiChanged() {
    if (!mounted) return;
    final active = RiderApiService.instance.summary?.activeOrder;
    if (active == null) {
      if (Navigator.of(context).canPop()) Navigator.of(context).pop();
      return;
    }
    RiderNavigationController.instance.syncActiveOrder(active);
  }

  void _onNavStateChanged() {
    if (!mounted) return;
    final st = RiderNavigationController.instance.state;

    if (st.riderPos != null) {
      if (_displayPos == null) {
        _displayPos = st.riderPos;
        _displayHeading = st.headingDegrees;
      } else if (_displayPos != st.riderPos || (_displayHeading - st.headingDegrees).abs() > 2) {
        _animFromPos = _displayPos;
        _animToPos = st.riderPos;
        _animFromHeading = _displayHeading;
        _animToHeading = st.headingDegrees;
        _moveAnimCtrl.forward(from: 0);
      }

      if (_autoFollow && _didFitInitialRoute) {
        final aheadLat = st.riderPos!.latitude + 0.0010 * math.cos(st.headingDegrees * math.pi / 180);
        final aheadLng = st.riderPos!.longitude + 0.0010 * math.sin(st.headingDegrees * math.pi / 180);
        try {
          _mapController.move(LatLng(aheadLat, aheadLng), _currentZoom);
        } catch (_) {}
      }
    }

    if (!_didFitInitialRoute && st.remainingPolyline.length >= 2) {
      _didFitInitialRoute = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => _fitOverview(st));
    }

    if (!_voiceAlertsMuted && st.nextTurnInstructionAr != null && st.nextTurnInstructionAr != _lastAlertedTurn) {
      _lastAlertedTurn = st.nextTurnInstructionAr;
      HapticFeedback.lightImpact();
    }

    setState(() {});
  }

  void _fitOverview(NavigationState st) {
    final pts = <LatLng>[
      ...st.remainingPolyline,
      if (st.riderPos != null) st.riderPos!,
      if (st.destinationPoint != null) st.destinationPoint!,
    ];
    if (pts.length < 2) return;
    setState(() => _autoFollow = false);
    try {
      final bounds = LatLngBounds.fromPoints(pts);
      _mapController.fitCamera(
        CameraFit.bounds(
          bounds: bounds,
          padding: const EdgeInsets.fromLTRB(48, 175, 48, 225),
          maxZoom: 16.0,
        ),
      );
    } catch (_) {}
  }

  void _toggleTestGpsSimulation() {
    if (kReleaseMode) return;
    if (_testSimRunning) {
      _testSimTimer?.cancel();
      setState(() => _testSimRunning = false);
      return;
    }
    final ctrl = RiderNavigationController.instance;
    // Labeled TEST-only GPS movement sequence (Baghdad Mansour -> along road -> >120m off-route deviation -> stop)
    final waypoints = <({double lat, double lng, double hdg, double spd})>[
      (lat: 33.3128, lng: 44.3615, hdg: 135, spd: 8.5),
      (lat: 33.3118, lng: 44.3605, hdg: 150, spd: 9.2),
      (lat: 33.3106, lng: 44.3596, hdg: 165, spd: 9.8),
      (lat: 33.3092, lng: 44.3585, hdg: 205, spd: 8.8),
      // Deliberate >120m off-route deviation to prove live re-routing without flicker
      (lat: 33.3095, lng: 44.3618, hdg: 85, spd: 7.5),
      (lat: 33.3078, lng: 44.3578, hdg: 215, spd: 8.0),
      (lat: 33.3064, lng: 44.3562, hdg: 225, spd: 5.5),
      // Final stop -> proves speed decays cleanly to 0 km/h
      (lat: 33.3064, lng: 44.3562, hdg: 225, spd: 0.0),
    ];
    int idx = 0;
    setState(() {
      _testSimRunning = true;
      _autoFollow = true;
    });
    void emitNext() {
      if (!mounted || idx >= waypoints.length) {
        _testSimTimer?.cancel();
        if (mounted) setState(() => _testSimRunning = false);
        return;
      }
      final w = waypoints[idx++];
      ctrl.onGpsFix(
        lat: w.lat,
        lng: w.lng,
        accuracyMeters: 8.0,
        heading: w.hdg,
        speedMps: w.spd,
        measuredAt: DateTime.now().toUtc(),
      );
    }

    emitNext();
    _testSimTimer = Timer.periodic(const Duration(milliseconds: 1800), (_) => emitNext());
  }

  void _recenterAndFollow() {
    final pos = _displayPos ?? RiderNavigationController.instance.state.riderPos;
    setState(() => _autoFollow = true);
    if (pos != null) {
      try {
        _mapController.move(pos, _currentZoom);
      } catch (_) {}
    }
  }

  void _zoomBy(double delta) {
    _currentZoom = (_currentZoom + delta).clamp(10.5, 18.5);
    try {
      _mapController.move(_mapController.camera.center, _currentZoom);
    } catch (_) {}
  }

  Future<void> _runNavTransition(String orderId, String nextStatus, {String note = ''}) async {
    if (_busyAction) return;
    setState(() => _busyAction = true);
    final res = await RiderApiService.instance.transitionOrder(orderId, nextStatus, note: note);
    if (!mounted) return;
    setState(() => _busyAction = false);
    if (!res.ok) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(res.error ?? 'تعذر تحديث المرحلة.', style: const TextStyle(fontFamily: 'Cairo'))),
      );
    }
  }

  String _fmtTime(DateTime? dt) {
    if (dt == null) return '--:--';
    return '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}:${dt.second.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final svc = RiderApiService.instance;
    final ctrl = RiderNavigationController.instance;
    final st = ctrl.state;
    final active = svc.summary?.activeOrder;

    if (active == null || st.destinationPoint == null) {
      return const Directionality(
        textDirection: TextDirection.rtl,
        child: Scaffold(body: Center(child: CircularProgressIndicator(color: _kNavNavy))),
      );
    }

    final destPt = st.destinationPoint!;
    final bikePt = _displayPos ?? st.riderPos;
    final initialCenter = bikePt ?? destPt;
    final status = st.orderStatus;
    final nextStatus = RiderApiService.nextAllowedStatus(status);
    final destColor = st.isPickupStage ? const Color(0xFFD97706) : const Color(0xFFDC2626);

    final nextTurnText = st.isLocatingGps
        ? 'جارٍ تحديد موقعك…'
        : (st.isInitialRouting
            ? 'جارٍ حساب أفضل مسار…'
            : (st.hasValidNextTurn
                ? st.nextTurnInstructionAr!
                : (st.isApproximateFallback ? 'مسار تقريبي — تعذر حساب مسار الطرق' : st.destinationTitle)));
    final nextTurnDist = (st.hasValidNextTurn && !st.isLocatingGps && !st.isInitialRouting)
        ? (st.nextTurnDistanceMeters! >= 1000
            ? '${(st.nextTurnDistanceMeters! / 1000).toStringAsFixed(1)} كم'
            : '${st.nextTurnDistanceMeters!.round()} م')
        : '';

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        body: Stack(
          children: [
            // 1. Full-Screen Interactive Map driven by NavigationState
            FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: initialCenter,
                initialZoom: _currentZoom,
                onMapEvent: (evt) {
                  if (evt is MapEventMoveStart && evt.source == MapEventSource.onDrag && _autoFollow) {
                    setState(() => _autoFollow = false);
                  }
                },
              ),
              children: [
                TileLayer(
                  key: ValueKey<int>(_tileGeneration),
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.jeebli.rider_app',
                  tileDisplay: const TileDisplay.fadeIn(),
                  errorTileCallback: (tile, error, stackTrace) {
                    if (mounted) {
                      WidgetsBinding.instance.addPostFrameCallback((_) {
                        if (mounted) setState(() => _tileErrors++);
                      });
                    }
                  },
                  tileBuilder: (context, tileWidget, tile) {
                    if (_tilesLoaded == 0) {
                      WidgetsBinding.instance.addPostFrameCallback((_) {
                        if (mounted && _tilesLoaded == 0) setState(() => _tilesLoaded = 1);
                      });
                    }
                    return tileWidget;
                  },
                ),
                PolylineLayer(
                  polylines: [
                    if (st.hasValidRoadRoute) ...[
                      if (st.completedPolyline.length >= 2)
                        Polyline(
                          points: st.completedPolyline,
                          strokeWidth: 6.0,
                          color: _kNavNavy.withValues(alpha: 0.30),
                        ),
                      Polyline(points: st.remainingPolyline, strokeWidth: 10.0, color: _kNavNavy),
                      Polyline(points: st.remainingPolyline, strokeWidth: 5.0, color: _kNavYellow),
                    ] else if (st.isApproximateFallback && st.remainingPolyline.length >= 2)
                      Polyline(
                        points: st.remainingPolyline,
                        strokeWidth: 5.0,
                        color: const Color(0xFFD97706),
                        pattern: StrokePattern.dashed(segments: const [12, 8]),
                      ),
                  ],
                ),
                MarkerLayer(
                  markers: [
                    if (bikePt != null)
                      Marker(
                        point: bikePt,
                        width: 56,
                        height: 56,
                        child: JeebliBikeMarker(headingDegrees: _displayHeading, size: 54),
                      ),
                    Marker(
                      point: destPt,
                      width: 50,
                      height: 50,
                      child: Container(
                        decoration: BoxDecoration(
                          color: destColor,
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 3),
                          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.3), blurRadius: 8)],
                        ),
                        child: Icon(
                          st.isPickupStage ? Icons.store_mall_directory_rounded : Icons.person_pin_circle_rounded,
                          color: Colors.white,
                          size: 26,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),

            // 2. Top Compact Navigation Header + Non-Blocking Loading / Error / Stale Pills
            SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      decoration: BoxDecoration(
                        color: _kNavNavy.withValues(alpha: 0.96),
                        borderRadius: BorderRadius.circular(18),
                        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 12)],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              InkWell(
                                onTap: () => Navigator.of(context).pop(),
                                borderRadius: BorderRadius.circular(12),
                                child: Container(
                                  padding: const EdgeInsets.all(8),
                                  decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
                                  child: const Icon(Icons.arrow_forward_rounded, color: Colors.white, size: 20),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        if (st.isLocatingGps || st.isInitialRouting)
                                          const Padding(
                                            padding: EdgeInsets.only(left: 6),
                                            child: SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: _kNavYellow)),
                                          ),
                                        Expanded(
                                          child: Text(
                                            nextTurnDist.isNotEmpty ? '$nextTurnText • بعد $nextTurnDist' : nextTurnText,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(fontFamily: 'Cairo', fontSize: 13.5, fontWeight: FontWeight.w900, color: _kNavYellow),
                                          ),
                                        ),
                                      ],
                                    ),
                                    Text(
                                      '${st.destinationTitle} — ${st.destinationAddress}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Colors.white),
                                    ),
                                  ],
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                decoration: BoxDecoration(color: _kNavYellow, borderRadius: BorderRadius.circular(10)),
                                child: Column(
                                  children: [
                                    Text(
                                      st.remainingEtaMinutes != null ? '~${st.remainingEtaMinutes} د' : '...',
                                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, fontWeight: FontWeight.w900, color: _kNavNavy),
                                    ),
                                    Text(
                                      st.remainingDistanceKm != null ? '${st.remainingDistanceKm!.toStringAsFixed(1)} كم' : '...',
                                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 10, fontWeight: FontWeight.w800, color: _kNavNavy),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Row(
                            children: [
                              Text(
                                'طلب #${st.orderNumber} • ${st.isPickupStage ? "المرحلة: الاستلام من المطعم" : "المرحلة: التسليم للعميل"}',
                                style: const TextStyle(fontFamily: 'Cairo', fontSize: 10.5, color: Color(0xFFCBD5E1), fontWeight: FontWeight.w700),
                              ),
                              const Spacer(),
                              Text(
                                '${st.speedKmh.round()} كم/س • ${RiderRouteMap.headingLabelAr(_displayHeading)}',
                                style: const TextStyle(fontFamily: 'Cairo', fontSize: 10.5, color: _kNavYellow, fontWeight: FontWeight.w700),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    // Labeled TEST-only GPS Simulation badge (strictly !kReleaseMode)
                    if (!kReleaseMode && _testSimRunning) ...[
                      const SizedBox(height: 6),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(99), border: Border.all(color: const Color(0xFFD97706))),
                          child: const Text('🧪 محاكاة GPS اختبارية (TEST ONLY — غير موجودة في Release)', style: TextStyle(fontFamily: 'Cairo', fontSize: 10.5, fontWeight: FontWeight.w900, color: Color(0xFF92400E))),
                        ),
                      ),
                    ],
                    // Non-blocking status pills: Re-routing / GPS Error / Routing Error / Stale / Live GPS
                    if (st.isRerouting) ...[
                      const SizedBox(height: 6),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(color: _kNavNavy, borderRadius: BorderRadius.circular(99)),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              SizedBox(width: 12, height: 12, child: CircularProgressIndicator(strokeWidth: 2, color: _kNavYellow)),
                              SizedBox(width: 6),
                              Text('جارٍ إعادة حساب المسار…', style: TextStyle(fontFamily: 'Cairo', fontSize: 11, fontWeight: FontWeight.w800, color: _kNavYellow)),
                            ],
                          ),
                        ),
                      ),
                    ],
                    if (st.gpsErrorMessage != null || st.routingErrorMessage != null) ...[
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: st.gpsErrorMessage != null ? const Color(0xFFFEF2F2) : const Color(0xFFFEF3C7),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: st.gpsErrorMessage != null ? const Color(0xFFDC2626) : const Color(0xFFF59E0B)),
                        ),
                        child: Row(
                          children: [
                            Icon(st.gpsErrorMessage != null ? Icons.gps_off_rounded : Icons.alt_route_rounded, size: 16, color: st.gpsErrorMessage != null ? const Color(0xFFDC2626) : const Color(0xFFB45309)),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                st.gpsErrorMessage ?? st.routingErrorMessage!,
                                style: TextStyle(fontFamily: 'Cairo', fontSize: 11, fontWeight: FontWeight.w800, color: st.gpsErrorMessage != null ? const Color(0xFF991B1B) : const Color(0xFF92400E)),
                              ),
                            ),
                            TextButton(
                              style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), minimumSize: Size.zero),
                              onPressed: () {
                                if (st.gpsErrorMessage != null) {
                                  svc.setLocationConsent(true);
                                  ctrl.startGpsTracking(consentGranted: true);
                                } else {
                                  ctrl.retryRouteNow();
                                }
                              },
                              child: const Text('إعادة المحاولة', style: TextStyle(fontFamily: 'Cairo', fontSize: 11, fontWeight: FontWeight.w900, color: _kNavNavy)),
                            ),
                          ],
                        ),
                      ),
                    ] else if (st.hasLiveGps) ...[
                      const SizedBox(height: 4),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                          decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.92), borderRadius: BorderRadius.circular(99)),
                          child: Text(
                            st.isGpsStale
                                ? '🟡 بغداد ${NavigationState.formatBaghdadTime(st.gpsMeasuredAt)} • ${st.staleAgeLabelAr} (دقة ${st.gpsAccuracyMeters?.round() ?? "--"}م)'
                                : '🟢 GPS حي (دقة ${st.gpsAccuracyMeters?.round() ?? "--"}م • بغداد ${NavigationState.formatBaghdadTime(st.gpsMeasuredAt)} • ${st.staleAgeLabelAr})',
                            style: TextStyle(fontFamily: 'Cairo', fontSize: 10, fontWeight: FontWeight.w800, color: st.isGpsStale ? const Color(0xFFB45309) : const Color(0xFF15803D)),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),

            // 3. Branded Non-Empty Loading Overlay: GPS locating OR Map Tiles loading/retry (never blank grid!)
            if (st.isLocatingGps && bikePt == null)
              Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 16),
                  decoration: BoxDecoration(
                    color: _kNavNavy.withValues(alpha: 0.94),
                    borderRadius: BorderRadius.circular(20),
                    boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 16)],
                  ),
                  child: const Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(color: _kNavYellow),
                      SizedBox(height: 10),
                      Text('جارٍ تحديد موقعك…', style: TextStyle(fontFamily: 'Cairo', fontSize: 14, fontWeight: FontWeight.w900, color: _kNavYellow)),
                    ],
                  ),
                ),
              )
            else if (_tilesLoaded == 0)
              Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
                  decoration: BoxDecoration(
                    color: _kNavNavy.withValues(alpha: 0.92),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (_tileErrors >= 3) ...[
                        const Icon(Icons.map_outlined, color: _kNavYellow, size: 28),
                        const SizedBox(height: 6),
                        const Text('تعذر تحميل بلاطات الخريطة', style: TextStyle(fontFamily: 'Cairo', fontSize: 13, fontWeight: FontWeight.w900, color: Colors.white)),
                        const SizedBox(height: 8),
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(backgroundColor: _kNavYellow, foregroundColor: _kNavNavy),
                          onPressed: () => setState(() {
                            _tileErrors = 0;
                            _tileGeneration++;
                          }),
                          child: const Text('إعادة تحميل الخريطة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900)),
                        ),
                      ] else ...[
                        const CircularProgressIndicator(color: _kNavYellow, strokeWidth: 2.5),
                        const SizedBox(height: 8),
                        const Text('جارٍ تحميل الخريطة…', style: TextStyle(fontFamily: 'Cairo', fontSize: 13, fontWeight: FontWeight.w900, color: _kNavYellow)),
                      ],
                    ],
                  ),
                ),
              ),

            // 4. Floating Map Controls: Zoom +/-, Overview (Full Route), Mute, Re-center
            Positioned(
              left: 12,
              bottom: 185,
              child: Column(
                children: [
                  _floatingMapBtn(Icons.add_rounded, 'تكبير', () => _zoomBy(1.0)),
                  const SizedBox(height: 8),
                  _floatingMapBtn(Icons.remove_rounded, 'تصغير', () => _zoomBy(-1.0)),
                  const SizedBox(height: 8),
                  _floatingMapBtn(Icons.fit_screen_rounded, 'نظرة عامة على المسار والوجهة', () => _fitOverview(st)),
                  const SizedBox(height: 8),
                  _floatingMapBtn(
                    _voiceAlertsMuted ? Icons.volume_off_rounded : Icons.volume_up_rounded,
                    _voiceAlertsMuted ? 'تشغيل التنبيه' : 'كتم التنبيه',
                    () => setState(() => _voiceAlertsMuted = !_voiceAlertsMuted),
                    active: !_voiceAlertsMuted,
                  ),
                  const SizedBox(height: 8),
                  _floatingMapBtn(
                    Icons.my_location_rounded,
                    'إعادة تمركز وتتبع',
                    _recenterAndFollow,
                    highlight: !_autoFollow,
                  ),
                  if (!kReleaseMode) ...[
                    const SizedBox(height: 8),
                    _floatingMapBtn(
                      _testSimRunning ? Icons.stop_circle_rounded : Icons.play_circle_fill_rounded,
                      'محاكاة TEST GPS (اختبار فقط)',
                      _toggleTestGpsSimulation,
                      highlight: _testSimRunning,
                    ),
                  ],
                ],
              ),
            ),

            // Floating "Open in Navigation App" pill (Google Maps / Waze)
            Positioned(
              right: 12,
              bottom: 185,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.white,
                  foregroundColor: _kNavNavy,
                  elevation: 4,
                  side: const BorderSide(color: _kNavNavy, width: 1.2),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                ),
                icon: const Icon(Icons.navigation_rounded, size: 17, color: _kNavNavy),
                label: const Text('فتح في تطبيق ملاحة', style: TextStyle(fontFamily: 'Cairo', fontSize: 11.5, fontWeight: FontWeight.w900)),
                onPressed: () => widget.onOpenExternalMaps(destPt.latitude, destPt.longitude, st.destinationAddress),
              ),
            ),

            // 5. Bottom Compact Action Card
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Container(
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
                  boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.16), blurRadius: 16, offset: const Offset(0, -4))],
                ),
                child: SafeArea(
                  top: false,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: const Color(0xFF15803D),
                                side: const BorderSide(color: Color(0xFF86EFAC)),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                padding: const EdgeInsets.symmetric(vertical: 9),
                              ),
                              icon: const Icon(Icons.flag_rounded, size: 16),
                              label: Text(st.isPickupStage ? 'وصلت للمطعم' : 'وصلت للعميل', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 11.5)),
                              onPressed: _busyAction
                                  ? null
                                  : () async {
                                      if (st.isPickupStage && status == 'EN_ROUTE_TO_PICKUP') {
                                        await _runNavTransition(st.orderId!, 'ARRIVED_AT_PICKUP', note: 'وصل المندوب للمطعم');
                                      }
                                      await svc.sendMaskedContact(
                                        st.orderId!,
                                        target: st.isPickupStage ? 'MERCHANT' : 'CUSTOMER',
                                        messageType: st.isPickupStage ? 'ARRIVED_PICKUP' : 'ARRIVED_DROPOFF',
                                      );
                                      if (mounted) {
                                        ScaffoldMessenger.of(context).showSnackBar(
                                          SnackBar(content: Text(st.isPickupStage ? 'تم إرسال إشعار الوصول للمطعم ✅' : 'تم إرسال إشعار الوصول للعميل ✅', style: const TextStyle(fontFamily: 'Cairo'))),
                                        );
                                      }
                                    },
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: _kNavNavy,
                                side: const BorderSide(color: _kNavNavy),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                padding: const EdgeInsets.symmetric(vertical: 9),
                              ),
                              icon: const Icon(Icons.shield_outlined, size: 16),
                              label: const Text('تواصل محمي', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 11.5)),
                              onPressed: () => widget.onOpenMaskedContact(st.orderId!, st.pickupText, st.dropoffText, st.isPickupStage),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                foregroundColor: const Color(0xFFDC2626),
                                side: const BorderSide(color: Color(0xFFFCA5A5)),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                padding: const EdgeInsets.symmetric(vertical: 9),
                              ),
                              icon: const Icon(Icons.report_problem_outlined, size: 16),
                              label: const Text('تعذر/تصعيد', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 11.5)),
                              onPressed: _busyAction ? null : () => widget.onPromptUnableToDeliver(st.orderId!),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      if (nextStatus != null)
                        SizedBox(
                          height: 48,
                          child: ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: _kNavNavy,
                              foregroundColor: _kNavYellow,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                            ),
                            icon: _busyAction
                                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: _kNavYellow))
                                : Icon(nextStatus == 'DELIVERED' ? Icons.verified_rounded : Icons.arrow_circle_left_rounded),
                            label: Text(
                              nextStatus == 'EN_ROUTE_TO_PICKUP'
                                  ? 'ابدأ التوجه للمطعم'
                                  : (nextStatus == 'PICKED_UP'
                                      ? 'تأكيد استلام الطلب (التحويل للعميل)'
                                      : (nextStatus == 'EN_ROUTE_TO_CUSTOMER'
                                          ? 'في الطريق إلى العميل'
                                          : 'تسليم الطلب مع التوقيع')),
                              style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 14),
                            ),
                            onPressed: _busyAction
                                ? null
                                : () async {
                                    if (nextStatus == 'DELIVERED') {
                                      await widget.onPromptDeliveryProof(active);
                                    } else {
                                      await _runNavTransition(st.orderId!, nextStatus);
                                    }
                                  },
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _floatingMapBtn(IconData icon, String tooltip, VoidCallback onTap, {bool highlight = false, bool active = false}) {
    return Material(
      color: highlight ? _kNavYellow : (active ? _kNavNavy : Colors.white),
      shape: const CircleBorder(),
      elevation: 4,
      child: IconButton(
        tooltip: tooltip,
        icon: Icon(icon, color: highlight ? _kNavNavy : (active ? _kNavYellow : _kNavNavy), size: 22),
        onPressed: onTap,
      ),
    );
  }
}
