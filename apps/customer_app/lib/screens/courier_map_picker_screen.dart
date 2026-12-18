import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
class SavedCourierAddress {
  final String id;
  final String label;
  final String addressType;
  final String address;
  final double lat;
  final double lng;
  final String buildingName;
  final String floorNumber;
  final String countryCode;
  final String phoneNumber;
  final String landmarkNotes;
  final String? photoPath;

  const SavedCourierAddress({
    required this.id,
    required this.label,
    this.addressType = 'منزل',
    required this.address,
    required this.lat,
    required this.lng,
    this.buildingName = '',
    this.floorNumber = '',
    this.countryCode = '+964',
    this.phoneNumber = '',
    this.landmarkNotes = '',
    this.photoPath,
  });

  SavedCourierAddress copyWith({
    String? label,
    String? addressType,
    String? address,
    double? lat,
    double? lng,
    String? buildingName,
    String? floorNumber,
    String? countryCode,
    String? phoneNumber,
    String? landmarkNotes,
    String? photoPath,
    bool clearPhoto = false,
  }) {
    return SavedCourierAddress(
      id: id,
      label: label ?? this.label,
      addressType: addressType ?? this.addressType,
      address: address ?? this.address,
      lat: lat ?? this.lat,
      lng: lng ?? this.lng,
      buildingName: buildingName ?? this.buildingName,
      floorNumber: floorNumber ?? this.floorNumber,
      countryCode: countryCode ?? this.countryCode,
      phoneNumber: phoneNumber ?? this.phoneNumber,
      landmarkNotes: landmarkNotes ?? this.landmarkNotes,
      photoPath: clearPhoto ? null : (photoPath ?? this.photoPath),
    );
  }
}

class MapSearchResult {
  final String title;
  final String subtitle;
  final double lat;
  final double lng;

  const MapSearchResult({
    required this.title,
    required this.subtitle,
    required this.lat,
    required this.lng,
  });
}

class IraqMapSearchService {
  static const List<MapSearchResult> localIraqPlaces = [
    MapSearchResult(
      title: 'الكرادة داخل • ساحة كهرمانة',
      subtitle: 'بغداد، الكرادة، قرب ساحة كهرمانة',
      lat: 33.3095,
      lng: 44.4272,
    ),
    MapSearchResult(
      title: 'الكرادة • شارع 14 (عرصات الهندية)',
      subtitle: 'بغداد، الكرادة، شارع 14',
      lat: 33.2974,
      lng: 44.4328,
    ),
    MapSearchResult(
      title: 'المنصور • شارع 14 رمضان',
      subtitle: 'بغداد، المنصور، شارع 14 رمضان',
      lat: 33.3142,
      lng: 44.3426,
    ),
    MapSearchResult(
      title: 'مول المنصور',
      subtitle: 'بغداد، المنصور، تقاطع الرواد',
      lat: 33.3167,
      lng: 44.3489,
    ),
    MapSearchResult(
      title: 'الجادرية • شارع الجامعة',
      subtitle: 'بغداد، الجادرية، قرب جامعة بغداد',
      lat: 33.2794,
      lng: 44.3821,
    ),
    MapSearchResult(
      title: 'زيونة • شارع الربيعي',
      subtitle: 'بغداد، زيونة، شارع الربيعي الرئيسي',
      lat: 33.3292,
      lng: 44.4550,
    ),
    MapSearchResult(
      title: 'شارع فلسطين • ساحة بيروت',
      subtitle: 'بغداد، شارع فلسطين، ساحة بيروت',
      lat: 33.3569,
      lng: 44.4152,
    ),
    MapSearchResult(
      title: 'اليرموك • شارع الأربع شوارع',
      subtitle: 'بغداد، اليرموك، شارع الأربع شوارع',
      lat: 33.3016,
      lng: 44.3414,
    ),
    MapSearchResult(
      title: 'الأعظمية • ساحة عنتر',
      subtitle: 'بغداد، الأعظمية، شارع الضباط',
      lat: 33.3724,
      lng: 44.3647,
    ),
    MapSearchResult(
      title: 'ساحة التحرير • وسط بغداد',
      subtitle: 'بغداد، الباب الشرقي، ساحة التحرير',
      lat: 33.3283,
      lng: 44.4092,
    ),
    MapSearchResult(
      title: 'مول بغداد • الحارثية',
      subtitle: 'بغداد، الحارثية، شارع الكندي',
      lat: 33.3106,
      lng: 44.3652,
    ),
    MapSearchResult(
      title: 'بغداد الجديدة • الشارع العام',
      subtitle: 'بغداد، بغداد الجديدة، قرب المسبح',
      lat: 33.3127,
      lng: 44.4774,
    ),
    MapSearchResult(
      title: 'الدورة • شارع المصافي',
      subtitle: 'بغداد، الدورة، قرب تقاطع المصافي',
      lat: 33.2494,
      lng: 44.3958,
    ),
    MapSearchResult(
      title: 'الكاظمية • ساحة عدن',
      subtitle: 'بغداد، الكاظمية المقدسة',
      lat: 33.3788,
      lng: 44.3372,
    ),
    MapSearchResult(
      title: 'الفلوجة • المركز والشارع القديم',
      subtitle: 'الأنبار، الفلوجة، الشارع القديم',
      lat: 33.3491,
      lng: 43.7860,
    ),
    MapSearchResult(
      title: 'الرمادي • مركز المدينة',
      subtitle: 'الأنبار، الرمادي',
      lat: 33.4258,
      lng: 43.2992,
    ),
    MapSearchResult(
      title: 'أربيل • مركز المدينة',
      subtitle: 'أربيل، قلعة أربيل',
      lat: 36.1911,
      lng: 44.0092,
    ),
    MapSearchResult(
      title: 'البصرة • العشار',
      subtitle: 'البصرة، منطقة العشار',
      lat: 30.5085,
      lng: 47.8261,
    ),
    MapSearchResult(
      title: 'النجف الأشرف • مركز المدينة',
      subtitle: 'النجف الأشرف، شارع الكوفة',
      lat: 32.0003,
      lng: 44.3358,
    ),
    MapSearchResult(
      title: 'كربلاء المقدسة • مركز المدينة',
      subtitle: 'كربلاء المقدسة، حي الحسين',
      lat: 32.6160,
      lng: 44.0249,
    ),
    MapSearchResult(
      title: 'الموصل • الساحل الأيسر',
      subtitle: 'نينوى، الموصل، المجموعة الثقافية',
      lat: 36.3566,
      lng: 43.1589,
    ),
    MapSearchResult(
      title: 'السليمانية • شارع سالم',
      subtitle: 'السليمانية، مركز المدينة',
      lat: 35.5613,
      lng: 45.4309,
    ),
    MapSearchResult(
      title: 'الحلة • مركز بابل',
      subtitle: 'بابل، الحلة، شارع 60',
      lat: 32.4637,
      lng: 44.4196,
    ),
    MapSearchResult(
      title: 'كركوك • مركز المدينة',
      subtitle: 'كركوك، شارع الجمهورية',
      lat: 35.4681,
      lng: 44.3922,
    ),
  ];

  /// Real-time Arabic reverse geocoding for ANY coordinate across Iraq & the world.
  static Future<String> reverseGeocode(double lat, double lng) async {
    try {
      final uri = Uri.https(
        'nominatim.openstreetmap.org',
        '/reverse',
        {
          'format': 'jsonv2',
          'lat': lat.toStringAsFixed(6),
          'lon': lng.toStringAsFixed(6),
          'accept-language': 'ar',
          'zoom': '18',
          'addressdetails': '1',
        },
      );
      final resp = await http
          .get(uri, headers: {'User-Agent': 'JeebliCustomerApp/1.0'})
          .timeout(const Duration(seconds: 5));

      if (resp.statusCode == 200) {
        final decoded = jsonDecode(resp.body);
        if (decoded is Map<String, dynamic>) {
          final addr = decoded['address'];
          if (addr is Map<String, dynamic>) {
            final city = (addr['city'] ??
                    addr['town'] ??
                    addr['village'] ??
                    addr['municipality'] ??
                    addr['county'] ??
                    addr['state'] ??
                    '')
                .toString()
                .trim();
            final district = (addr['suburb'] ??
                    addr['neighbourhood'] ??
                    addr['quarter'] ??
                    addr['city_district'] ??
                    '')
                .toString()
                .trim();
            final road = (addr['road'] ??
                    addr['pedestrian'] ??
                    addr['amenity'] ??
                    addr['building'] ??
                    addr['shop'] ??
                    '')
                .toString()
                .trim();

            final parts = <String>[];
            if (city.isNotEmpty) parts.add(city);
            if (district.isNotEmpty && district != city) parts.add(district);
            if (road.isNotEmpty && road != district && road != city) {
              parts.add(road);
            }
            if (parts.isNotEmpty) {
              return parts.join('، ');
            }
          }

          final displayName = (decoded['display_name'] ?? '').toString().trim();
          if (displayName.isNotEmpty) {
            final segments = displayName
                .split(RegExp(r'[,،]'))
                .map((s) => s.trim())
                .where((s) => s.isNotEmpty && s != 'العراق')
                .take(3)
                .toList();
            if (segments.isNotEmpty) {
              return segments.join('، ');
            }
          }
        }
      }
    } catch (_) {
      // Fall back smoothly to local distance check if offline or in tests
    }

    return nearestAddressName(lat, lng);
  }

  static Future<List<MapSearchResult>> search(String rawQuery) async {
    final q = rawQuery.trim();
    if (q.isEmpty) return localIraqPlaces;

    final localMatches = localIraqPlaces
        .where((p) => p.title.contains(q) || p.subtitle.contains(q))
        .toList();

    try {
      final uri = Uri.https(
        'nominatim.openstreetmap.org',
        '/search',
        {
          'q': q,
          'format': 'json',
          'limit': '8',
          'accept-language': 'ar',
          'countrycodes': 'iq',
        },
      );
      final resp = await http
          .get(uri, headers: {'User-Agent': 'JeebliCustomerApp/1.0'})
          .timeout(const Duration(seconds: 4));

      if (resp.statusCode == 200) {
        final decoded = jsonDecode(resp.body);
        if (decoded is List) {
          final remote = <MapSearchResult>[];
          for (final item in decoded) {
            if (item is Map<String, dynamic>) {
              final display = (item['display_name'] ?? '').toString();
              final lat = double.tryParse((item['lat'] ?? '').toString());
              final lng = double.tryParse((item['lon'] ?? '').toString());
              if (display.isNotEmpty && lat != null && lng != null) {
                final parts = display.split('،');
                final title = parts.first.trim();
                remote.add(
                  MapSearchResult(
                    title: title.isNotEmpty ? title : display,
                    subtitle: display,
                    lat: lat,
                    lng: lng,
                  ),
                );
              }
            }
          }
          if (remote.isNotEmpty) {
            return [...localMatches, ...remote];
          }
        }
      }
    } catch (_) {
      // Fall back smoothly to local matches when offline or in widget tests
    }

    if (localMatches.isNotEmpty) return localMatches;
    return [
      MapSearchResult(
        title: q,
        subtitle: 'بغداد، $q',
        lat: 33.3152,
        lng: 44.3661,
      ),
    ];
  }

  static String nearestAddressName(double lat, double lng) {
    MapSearchResult best = localIraqPlaces.first;
    double bestDist = double.infinity;
    for (final p in localIraqPlaces) {
      final d = (p.lat - lat) * (p.lat - lat) + (p.lng - lng) * (p.lng - lng);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    // ~5 km radius -> exact local place subtitle
    if (bestDist < 0.0025) {
      return best.subtitle;
    }
    // ~20 km radius -> near that city/area (never falsely claim Baghdad from Fallujah!)
    if (bestDist < 0.04) {
      return 'قرب ${best.title}';
    }
    return 'موقع محدد (${lat.toStringAsFixed(4)}, ${lng.toStringAsFixed(4)})';
  }
}

class CourierMapPickerScreen extends StatefulWidget {
  final bool isPickup;
  final SavedCourierAddress? initialAddress;

  const CourierMapPickerScreen({
    super.key,
    required this.isPickup,
    this.initialAddress,
  });

  @override
  State<CourierMapPickerScreen> createState() => _CourierMapPickerScreenState();
}

class _CourierMapPickerScreenState extends State<CourierMapPickerScreen> {
  static const double _requiredPrecisionZoom = 16.0;

  final MapController _mapController = MapController();
  late LatLng _center;
  double _currentZoom = 14.5;
  bool _locatingMe = false;
  bool _resolvingAddress = false;
  Timer? _reverseGeoDebounce;
  String _resolvedAddress = 'بغداد، الكرادة، قرب ساحة كهرمانة';
  String _selectedLabel = 'المنزل';
  final TextEditingController _customLabelCtrl = TextEditingController();

  final List<String> _quickLabels = const ['المنزل', 'العمل', 'المحل', 'أخرى'];

  @override
  void initState() {
    super.initState();
    if (widget.initialAddress != null) {
      _center = LatLng(widget.initialAddress!.lat, widget.initialAddress!.lng);
      _resolvedAddress = widget.initialAddress!.address;
      _selectedLabel = _quickLabels.contains(widget.initialAddress!.label)
          ? widget.initialAddress!.label
          : 'أخرى';
      if (_selectedLabel == 'أخرى') {
        _customLabelCtrl.text = widget.initialAddress!.label;
      }
    } else {
      _center = const LatLng(33.3095, 44.4272);
      _resolvedAddress = IraqMapSearchService.nearestAddressName(
        _center.latitude,
        _center.longitude,
      );
    }
  }

  @override
  void dispose() {
    _reverseGeoDebounce?.cancel();
    _mapController.dispose();
    _customLabelCtrl.dispose();
    super.dispose();
  }

  void _scheduleReverseGeocode(LatLng point) {
    _reverseGeoDebounce?.cancel();
    _reverseGeoDebounce = Timer(const Duration(milliseconds: 450), () {
      _resolveAddressLive(point);
    });
  }

  Future<void> _resolveAddressLive(LatLng point) async {
    if (!mounted) return;
    setState(() => _resolvingAddress = true);
    final resolved = await IraqMapSearchService.reverseGeocode(
      point.latitude,
      point.longitude,
    );
    if (!mounted) return;
    setState(() {
      _resolvedAddress = resolved;
      _resolvingAddress = false;
    });
  }

  bool get _isZoomSufficient => _currentZoom >= _requiredPrecisionZoom;

  void _zoomIn() {
    final nextZoom = (_currentZoom + 1.5).clamp(10.0, 19.0);
    _mapController.move(_center, nextZoom);
    setState(() => _currentZoom = nextZoom);
  }

  void _zoomOut() {
    final nextZoom = (_currentZoom - 1.5).clamp(10.0, 19.0);
    _mapController.move(_center, nextZoom);
    setState(() => _currentZoom = nextZoom);
  }

  void _zoomToPrecision() {
    const targetZoom = 17.0;
    _mapController.move(_center, targetZoom);
    setState(() => _currentZoom = targetZoom);
  }

  Future<void> _useCurrentLocation() async {
    if (_locatingMe) return;
    setState(() => _locatingMe = true);

    LatLng target = const LatLng(33.3095, 44.4272);
    String message = 'تم تحديد موقعك الحالي على الخريطة بدقة';

    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (serviceEnabled) {
        LocationPermission permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
        }
        if (permission == LocationPermission.whileInUse ||
            permission == LocationPermission.always) {
          final pos = await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.high,
              timeLimit: Duration(seconds: 6),
            ),
          );
          target = LatLng(pos.latitude, pos.longitude);
        } else {
          message = 'يرجى تفعيل صلاحية الموقع — تم التركيز على موقعك الافتراضي في بغداد';
        }
      } else {
        message = 'خدمة الموقع (GPS) غير مفعلة — تم التركيز على بغداد';
      }
    } catch (_) {
      // Smooth fallback if GPS unavailable or in widget tests
    }

    if (!mounted) return;
    const precisionZoom = 17.2;
    _mapController.move(target, precisionZoom);
    setState(() {
      _locatingMe = false;
      _center = target;
      _currentZoom = precisionZoom;
      _resolvedAddress = IraqMapSearchService.nearestAddressName(
        target.latitude,
        target.longitude,
      );
    });
    // Fetch exact Arabic city/neighborhood/street via live reverse geocoding
    _resolveAddressLive(target);
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: JeebliColors.navyDark,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text(
          JeebliLocale.instance.t(message),
          style: const TextStyle(
            fontFamily: 'Cairo',
            fontWeight: FontWeight.w700,
            color: Colors.white,
          ),
        ),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  void _openAdvancedMapSearch() {
    final searchCtrl = TextEditingController();
    List<MapSearchResult> results = IraqMapSearchService.localIraqPlaces;
    bool loading = false;
    Timer? debounce;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModal) => DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.78,
          minChildSize: 0.5,
          maxChildSize: 0.92,
          builder: (_, scrollCtrl) => Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 44,
                    height: 4,
                    decoration: BoxDecoration(
                      color: const Color(0xFFDDE3EE),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Icon(Icons.travel_explore_rounded, color: JeebliColors.navyPrimary),
                    SizedBox(width: 8),
                    Text(
                      JeebliLocale.instance.t('البحث المتقدم في الخريطة'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 16.5,
                        fontWeight: FontWeight.w900,
                        color: JeebliColors.navyText,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: searchCtrl,
                  autofocus: true,
                  style: const TextStyle(fontFamily: 'Cairo', fontSize: 13),
                  onChanged: (val) {
                    debounce?.cancel();
                    debounce = Timer(const Duration(milliseconds: 280), () async {
                      setModal(() => loading = true);
                      final found = await IraqMapSearchService.search(val);
                      if (ctx.mounted) {
                        setModal(() {
                          results = found;
                          loading = false;
                        });
                      }
                    });
                  },
                  decoration: InputDecoration(
                    hintText: JeebliLocale.instance.tn('ابحث عن منطقة، شارع، أو معلم في بغداد والعراق...'),
                    hintStyle: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12,
                      color: JeebliColors.subText,
                    ),
                    prefixIcon: const Icon(
                      Icons.search_rounded,
                      color: JeebliColors.navyPrimary,
                    ),
                    suffixIcon: loading
                        ? const Padding(
                            padding: EdgeInsets.all(12),
                            child: SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                          )
                        : (searchCtrl.text.isNotEmpty
                            ? IconButton(
                                icon: const Icon(Icons.close_rounded, size: 18),
                                onPressed: () {
                                  searchCtrl.clear();
                                  setModal(
                                    () => results = IraqMapSearchService.localIraqPlaces,
                                  );
                                },
                              )
                            : null),
                    filled: true,
                    fillColor: JeebliColors.searchFieldBg,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(16),
                      borderSide: BorderSide.none,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                Expanded(
                  child: ListView.separated(
                    controller: scrollCtrl,
                    itemCount: results.length,
                    separatorBuilder: (_, _) =>
                        const Divider(height: 1, color: Color(0xFFF1F5F9)),
                    itemBuilder: (_, i) {
                      final r = results[i];
                      return ListTile(
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        leading: Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            Icons.location_on_rounded,
                            color: JeebliColors.navyPrimary,
                            size: 21,
                          ),
                        ),
                        title: Text(
                          JeebliLocale.instance.t(r.title),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        subtitle: Text(
                          JeebliLocale.instance.t(r.subtitle),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            color: JeebliColors.subText,
                          ),
                        ),
                        onTap: () {
                          debounce?.cancel();
                          Navigator.pop(ctx);
                          final target = LatLng(r.lat, r.lng);
                          _mapController.move(target, 17.0);
                          setState(() {
                            _center = target;
                            _currentZoom = 17.0;
                            _resolvedAddress = r.subtitle;
                          });
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _confirmPoint() {
    if (!_isZoomSufficient) {
      _zoomToPrecision();
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          backgroundColor: JeebliColors.navyDark,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          content: Text(
            JeebliLocale.instance.t('تم تكبير الخريطة تلقائياً — حرّك الدبوس بدقة ثم اضغط تأكيد'),
            style: TextStyle(
              fontFamily: 'Cairo',
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
        ),
      );
      return;
    }

    final finalLabel = _selectedLabel == 'أخرى' && _customLabelCtrl.text.trim().isNotEmpty
        ? _customLabelCtrl.text.trim()
        : _selectedLabel;

    final result = (widget.initialAddress ??
            SavedCourierAddress(
              id: 'addr_${DateTime.now().microsecondsSinceEpoch}',
              label: finalLabel,
              address: _resolvedAddress,
              lat: _center.latitude,
              lng: _center.longitude,
            ))
        .copyWith(
      label: finalLabel,
      address: _resolvedAddress,
      lat: _center.latitude,
      lng: _center.longitude,
    );
    Navigator.of(context).pop(result);
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;
    final title = widget.isPickup ? 'تحديد نقطة استلام' : 'تحديد نقطة تسليم';
    final confirmText = widget.isPickup ? 'تأكيد نقطة استلام' : 'تأكيد نقطة تسليم';
    final pinColor = widget.isPickup ? JeebliColors.yellowBright : const Color(0xFF10B981);
    final pinIconColor = widget.isPickup ? JeebliColors.navyDark : Colors.white;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Stack(
        children: [
          // ==================== 1. Full-Screen Interactive Google-Style Arabic Map ====================
          Positioned.fill(
            child: FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: _center,
                initialZoom: _currentZoom,
                minZoom: 6.0,
                maxZoom: 19.0,
                onPositionChanged: (camera, hasGesture) {
                  setState(() {
                    _center = camera.center;
                    _currentZoom = camera.zoom;
                    if (hasGesture) {
                      _resolvedAddress = IraqMapSearchService.nearestAddressName(
                        camera.center.latitude,
                        camera.center.longitude,
                      );
                    }
                  });
                  if (hasGesture) {
                    _scheduleReverseGeocode(camera.center);
                  }
                },
              ),
              children: [
                TileLayer(
                  urlTemplate:
                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.jeebli.customer_app',
                ),
              ],
            ),
          ),

          // ==================== 2. Center Professional Pin Indicator ====================
          Center(
            child: IgnorePointer(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 52),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: JeebliColors.navyDark,
                        borderRadius: BorderRadius.circular(10),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.25),
                            blurRadius: 8,
                            offset: const Offset(0, 3),
                          ),
                        ],
                      ),
                      child: Text(
                        JeebliLocale.instance.t(widget.isPickup ? 'نقطة الاستلام' : 'نقطة التسليم'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: JeebliColors.yellowBright,
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Container(
                      width: 46,
                      height: 46,
                      decoration: BoxDecoration(
                        color: pinColor,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 3.5),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.navyDark.withValues(alpha: 0.35),
                            blurRadius: 12,
                            offset: const Offset(0, 5),
                          ),
                        ],
                      ),
                      child: Icon(
                        widget.isPickup
                            ? Icons.my_location_rounded
                            : Icons.location_on_rounded,
                        color: pinIconColor,
                        size: 24,
                      ),
                    ),
                    Container(
                      width: 4,
                      height: 14,
                      decoration: BoxDecoration(
                        color: JeebliColors.navyDark,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                    Container(
                      width: 14,
                      height: 6,
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.25),
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // ==================== 3. Top Header + Advanced Search Button ====================
          Positioned(
            top: topPad + 10,
            left: 14,
            right: 14,
            child: Column(
              children: [
                Row(
                  children: [
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      child: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: JeebliColors.navyDark,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.2),
                              blurRadius: 10,
                              offset: const Offset(0, 3),
                            ),
                          ],
                        ),
                        child: const Icon(
                          Icons.arrow_back_rounded,
                          color: Colors.white,
                          size: 21,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Container(
                        height: 44,
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        alignment: Alignment.centerRight,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(22),
                          boxShadow: [
                            BoxShadow(
                              color: JeebliColors.navyDark.withValues(alpha: 0.14),
                              blurRadius: 12,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Text(
                          JeebliLocale.instance.t(title),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    // Advanced Search Button on Map
                    GestureDetector(
                      onTap: _openAdvancedMapSearch,
                      child: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: JeebliColors.yellowBright,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: JeebliColors.navyDark.withValues(alpha: 0.2),
                              blurRadius: 10,
                              offset: const Offset(0, 3),
                            ),
                          ],
                        ),
                        child: const Icon(
                          Icons.search_rounded,
                          color: JeebliColors.navyDark,
                          size: 23,
                        ),
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: 10),

                // Precision Zoom Warning / Ready Pill
                AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: _isZoomSufficient
                        ? const Color(0xFFECFDF5)
                        : const Color(0xFFFFFBEB),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: _isZoomSufficient
                          ? const Color(0xFF10B981)
                          : const Color(0xFFF59E0B),
                      width: 1.2,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.08),
                        blurRadius: 8,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _isZoomSufficient
                            ? Icons.verified_rounded
                            : Icons.zoom_in_rounded,
                        size: 18,
                        color: _isZoomSufficient
                            ? const Color(0xFF15803D)
                            : const Color(0xFFD97706),
                      ),
                      const SizedBox(width: 7),
                      Expanded(
                        child: Text(
                          JeebliLocale.instance.t(_isZoomSufficient
                              ? 'تم التكبير بدقة — يمكنك تأكيد النقطة الآن'
                              : 'يجب تكبير الخريطة لتحديد موقع التوصيل بدقة'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: _isZoomSufficient
                                ? const Color(0xFF15803D)
                                : const Color(0xFF92400E),
                          ),
                        ),
                      ),
                      if (!_isZoomSufficient)
                        GestureDetector(
                          onTap: _zoomToPrecision,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: JeebliColors.navyDark,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              JeebliLocale.instance.t('تكبير الآن'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.yellowBright,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // ==================== 4. Floating Map Zoom + Use Current Location Controls ====================
          Positioned(
            left: 14,
            bottom: bottomPad + 235,
            child: Column(
              children: [
                _MapZoomBtn(icon: Icons.add_rounded, onTap: _zoomIn),
                const SizedBox(height: 8),
                _MapZoomBtn(icon: Icons.remove_rounded, onTap: _zoomOut),
              ],
            ),
          ),

          // Prominent «استخدام الموقع الحالي» floating pill button
          Positioned(
            right: 14,
            bottom: bottomPad + 235,
            child: GestureDetector(
              onTap: _useCurrentLocation,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
                decoration: BoxDecoration(
                  color: JeebliColors.navyDark,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: JeebliColors.yellowBright,
                    width: 1.4,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: JeebliColors.navyDark.withValues(alpha: 0.25),
                      blurRadius: 12,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _locatingMe
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: JeebliColors.yellowBright,
                            ),
                          )
                        : const Icon(
                            Icons.my_location_rounded,
                            color: JeebliColors.yellowBright,
                            size: 18,
                          ),
                    const SizedBox(width: 7),
                    Text(
                      JeebliLocale.instance.t('استخدام الموقع الحالي'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // ==================== 5. Bottom Address Card + Confirm Button ====================
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              padding: EdgeInsets.fromLTRB(16, 14, 16, bottomPad + 14),
              decoration: const BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
                boxShadow: [
                  BoxShadow(
                    color: Color(0x220A244D),
                    blurRadius: 18,
                    offset: Offset(0, -4),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: JeebliColors.searchFieldBg,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(
                          Icons.location_on_rounded,
                          color: widget.isPickup
                              ? JeebliColors.yellowDeep
                              : const Color(0xFF10B981),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    JeebliLocale.instance.t(_resolvedAddress),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                                if (_resolvingAddress) ...[
                                  const SizedBox(width: 6),
                                  const SizedBox(
                                    width: 14,
                                    height: 14,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: JeebliColors.navyPrimary,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            Text(
                              JeebliLocale.instance.t('التكبير الحالي: ${_currentZoom.toStringAsFixed(1)}x'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10.5,
                                color: JeebliColors.subText,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  // Quick Address Label Chips
                  SizedBox(
                    height: 32,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: _quickLabels.length,
                      separatorBuilder: (_, _) => const SizedBox(width: 7),
                      itemBuilder: (_, i) {
                        final lbl = _quickLabels[i];
                        final active = lbl == _selectedLabel;
                        return GestureDetector(
                          onTap: () => setState(() => _selectedLabel = lbl),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: active
                                  ? JeebliColors.navyDark
                                  : JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: Text(
                              JeebliLocale.instance.t(lbl),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: active
                                    ? JeebliColors.yellowBright
                                    : JeebliColors.navyText,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    height: 50,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _isZoomSufficient
                            ? JeebliColors.yellowBright
                            : const Color(0xFFE2E8F0),
                        foregroundColor: JeebliColors.navyDark,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(15),
                        ),
                      ),
                      onPressed: _confirmPoint,
                      icon: Icon(
                        _isZoomSufficient
                            ? Icons.check_circle_rounded
                            : Icons.zoom_in_rounded,
                        size: 20,
                      ),
                      label: Text(
                        JeebliLocale.instance.t(confirmText),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 15,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MapZoomBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;

  const _MapZoomBtn({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 42,
        height: 42,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
          boxShadow: [
            BoxShadow(
              color: JeebliColors.navyDark.withValues(alpha: 0.15),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Icon(icon, color: JeebliColors.navyDark, size: 22),
      ),
    );
  }
}
