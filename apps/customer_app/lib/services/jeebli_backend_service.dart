import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import '../widgets/jeebli_promo_popup.dart';

/// Abstraction over secure token storage so tests can inject an in-memory store.
abstract class JeebliSessionStorage {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
  Future<void> deleteAll();
}

class FlutterSecureSessionStorage implements JeebliSessionStorage {
  const FlutterSecureSessionStorage([
    this._storage = const FlutterSecureStorage(
      aOptions: AndroidOptions(encryptedSharedPreferences: true),
    ),
  ]);

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read(String key) async {
    try {
      return await _storage.read(key: key);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> write(String key, String value) async {
    try {
      await _storage.write(key: key, value: value);
    } catch (_) {}
  }

  @override
  Future<void> delete(String key) async {
    try {
      await _storage.delete(key: key);
    } catch (_) {}
  }

  @override
  Future<void> deleteAll() async {
    try {
      await _storage.deleteAll();
    } catch (_) {}
  }
}

class LiveAddressRecord {
  const LiveAddressRecord({
    required this.id,
    required this.label,
    required this.street,
    this.building = '',
    this.floor = '',
    this.notes = '',
    this.lat = 33.3152,
    this.lng = 44.3661,
    this.isDefault = false,
  });

  final String id;
  final String label;
  final String street;
  final String building;
  final String floor;
  final String notes;
  final double lat;
  final double lng;
  final bool isDefault;
}

class LiveCmsCouponItem {
  const LiveCmsCouponItem({
    required this.id,
    required this.code,
    required this.discountType,
    required this.discountValue,
    required this.minOrderIqd,
    required this.isActive,
  });

  final String id;
  final String code;
  final String discountType;
  final int discountValue;
  final int minOrderIqd;
  final bool isActive;
}

class LiveHomeCategoryButton {
  final String id;
  final String labelAr;
  final String labelEn;
  final String iconKey;
  final String actionType;
  final int order;

  const LiveHomeCategoryButton({
    required this.id,
    required this.labelAr,
    required this.labelEn,
    required this.iconKey,
    required this.actionType,
    required this.order,
  });
}

class LiveHomeHighlightButton {
  final String id;
  final String labelAr;
  final String iconKey;
  final String ringColorHex;
  final String actionType;
  final int order;

  const LiveHomeHighlightButton({
    required this.id,
    required this.labelAr,
    required this.iconKey,
    required this.ringColorHex,
    required this.actionType,
    required this.order,
  });
}

class LiveMiscServiceItem {
  final String id;
  final String titleAr;
  final String iconKey;
  final String colorHex;
  final String presetPlaceAr;
  final int order;

  const LiveMiscServiceItem({
    required this.id,
    required this.titleAr,
    required this.iconKey,
    required this.colorHex,
    required this.presetPlaceAr,
    required this.order,
  });
}

IconData resolveJeebliIconData(String key) {
  switch (key.trim()) {
    case 'all':
      return Icons.grid_view_rounded;
    case 'courier':
    case 'delivery_dining':
      return Icons.delivery_dining_rounded;
    case 'restaurants':
      return Icons.restaurant_rounded;
    case 'markets':
      return Icons.shopping_cart_rounded;
    case 'misc':
      return Icons.inventory_2_rounded;
    case 'local_florist':
      return Icons.local_florist_rounded;
    case 'medication':
      return Icons.medication_rounded;
    case 'print':
      return Icons.print_rounded;
    case 'dry_cleaning':
      return Icons.dry_cleaning_rounded;
    case 'key':
      return Icons.key_rounded;
    case 'fiber_new':
      return Icons.fiber_new_rounded;
    case 'emoji_events':
      return Icons.emoji_events_rounded;
    case 'badge':
      return Icons.badge_rounded;
    case 'confirmation_number':
      return Icons.confirmation_number_rounded;
    case 'percent':
      return Icons.percent_rounded;
    case 'shopping_bag':
      return Icons.shopping_bag_rounded;
    case 'local_cafe':
      return Icons.local_cafe_rounded;
    case 'bakery_dining':
      return Icons.bakery_dining_rounded;
    case 'devices':
      return Icons.devices_rounded;
    case 'pets':
      return Icons.pets_rounded;
    case 'build':
      return Icons.build_rounded;
    case 'auto_awesome':
    default:
      return Icons.auto_awesome_rounded;
  }
}

Color parseJeebliHexColor(String hex, Color fallback) {
  final clean = hex.replaceAll('#', '').trim();
  if (clean.length == 6) {
    final v = int.tryParse('FF$clean', radix: 16);
    if (v != null) return Color(v);
  }
  return fallback;
}

/// Universal image widget: loads network URLs (http/https or /media/...) via Image.network
/// and local Flutter assets via Image.asset, with graceful fallback.
Widget buildJeebliSmartImage(
  String src, {
  BoxFit fit = BoxFit.cover,
  Widget? fallback,
}) {
  final trimmed = src.trim();
  final fb = fallback ??
      Container(
        color: const Color(0xFFF1F5F9),
        child: const Center(
          child: Icon(Icons.storefront_rounded, color: Color(0xFF0A2351), size: 32),
        ),
      );
  if (trimmed.isEmpty) return fb;
  if (trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('/media/')) {
    final resolved = JeebliBackendService.instance.resolveMediaUrl(trimmed);
    return Image.network(
      resolved,
      fit: fit,
      errorBuilder: (_, __, ___) => fb,
    );
  }
  if (trimmed.startsWith('assets/')) {
    return Image.asset(
      trimmed,
      fit: fit,
      errorBuilder: (_, __, ___) => fb,
    );
  }
  return fb;
}

class LivePromoSlide {
  const LivePromoSlide({
    required this.id,
    required this.titleAr,
    required this.subtitleAr,
    required this.badgeAr,
    required this.imageUrl,
    required this.actionType,
    required this.accentColorHex,
  });

  final String id;
  final String titleAr;
  final String subtitleAr;
  final String badgeAr;
  final String imageUrl;
  final String actionType;
  final String accentColorHex;
}

class LiveProductSummary {
  const LiveProductSummary({
    required this.id,
    required this.nameAr,
    required this.nameEn,
    required this.descriptionAr,
    required this.priceIqd,
    required this.imageUrl,
    required this.categoryAr,
  });

  final String id;
  final String nameAr;
  final String nameEn;
  final String descriptionAr;
  final int priceIqd;
  final String imageUrl;
  final String categoryAr;
}

class LiveStoreSummary {
  const LiveStoreSummary({
    required this.id,
    this.defaultBranchId = '',
    required this.nameAr,
    required this.nameEn,
    required this.descriptionAr,
    required this.storeType,
    required this.sectionKey,
    required this.logoUrl,
    required this.coverUrl,
    required this.ratingAvg,
    required this.isFeatured,
    required this.isAcceptingOrders,
    required this.city,
    required this.phone,
    this.products = const [],
    this.slides = const [],
  });

  final String id;
  final String defaultBranchId;
  final String nameAr;
  final String nameEn;
  final String descriptionAr;
  final String storeType;
  final String sectionKey;
  final String logoUrl;
  final String coverUrl;
  final double ratingAvg;
  final bool isFeatured;
  final bool isAcceptingOrders;
  final String city;
  final String phone;
  final List<LiveProductSummary> products;
  final List<LivePromoSlide> slides;

  String get bestImageUrl => coverUrl.isNotEmpty ? coverUrl : logoUrl;
}

class LiveFaqItem {
  const LiveFaqItem({
    required this.categoryAr,
    required this.questionAr,
    required this.answerAr,
  });

  final String categoryAr;
  final String questionAr;
  final String answerAr;
}

class LiveJobItem {
  const LiveJobItem({
    required this.id,
    required this.titleAr,
    required this.cityAr,
    required this.employmentType,
    required this.salaryRangeAr,
    required this.descriptionAr,
  });

  final String id;
  final String titleAr;
  final String cityAr;
  final String employmentType;
  final String salaryRangeAr;
  final String descriptionAr;
}

class LiveCouponItem {
  const LiveCouponItem({
    required this.code,
    required this.titleAr,
    required this.discountType,
    required this.discountValue,
    required this.minOrderIqd,
    required this.maxDiscountIqd,
  });

  final String code;
  final String titleAr;
  final String discountType;
  final int discountValue;
  final int minOrderIqd;
  final int maxDiscountIqd;
}

class LiveNotificationItem {
  const LiveNotificationItem({
    required this.id,
    required this.titleAr,
    required this.bodyAr,
    required this.channel,
    required this.eventType,
    required this.priority,
    required this.actionUrl,
    required this.imageUrl,
    required this.zoneName,
    required this.isRead,
    required this.createdAt,
  });

  final String id;
  final String titleAr;
  final String bodyAr;
  final String channel;
  final String eventType;
  final String priority;
  final String actionUrl;
  final String imageUrl;
  final String zoneName;
  final bool isRead;
  final String createdAt;
}

class LiveCustomerUser {
  const LiveCustomerUser({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.walletBalanceIqd,
    required this.loyaltyPoints,
  });

  final String id;
  final String fullName;
  final String phone;
  final String email;
  final int walletBalanceIqd;
  final int loyaltyPoints;
}

class LiveOrderSummary {
  const LiveOrderSummary({
    required this.id,
    required this.orderNumber,
    required this.storeName,
    required this.status,
    required this.totalIqd,
    required this.createdAt,
  });

  final String id;
  final String orderNumber;
  final String storeName;
  final String status;
  final int totalIqd;
  final String createdAt;
}

/// Real-time bridge between the Jeebli Django Backend / Admin Dashboard and the Customer App.
class JeebliBackendService extends ChangeNotifier {
  JeebliBackendService._({
    http.Client? httpClient,
    JeebliSessionStorage? storage,
    String? baseUrlOverride,
    bool? releaseModeOverride,
  })  : _client = httpClient ?? http.Client(),
        _storage = storage ?? const FlutterSecureSessionStorage(),
        _isReleaseOverride = releaseModeOverride {
    _activeBaseUrl = _resolveInitialBaseUrl(baseUrlOverride);
  }

  static final JeebliBackendService instance = JeebliBackendService._();

  /// Testable constructor for isolated unit/integration tests.
  @visibleForTesting
  factory JeebliBackendService.forTesting({
    required http.Client httpClient,
    required JeebliSessionStorage storage,
    required String baseUrl,
    bool releaseMode = false,
  }) {
    return JeebliBackendService._(
      httpClient: httpClient,
      storage: storage,
      baseUrlOverride: baseUrl,
      releaseModeOverride: releaseMode,
    );
  }

  final http.Client _client;
  final JeebliSessionStorage _storage;
  final bool? _isReleaseOverride;

  static const String appEnv = String.fromEnvironment(
    'APP_ENV',
    defaultValue: kReleaseMode ? 'prod' : 'dev',
  );

  /// Base URL configured via `--dart-define=API_BASE_URL=...`.
  /// Production/Release builds default to HTTPS and reject non-HTTPS or local hosts.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: kReleaseMode ? 'https://api.jeebli.iq' : 'http://127.0.0.1:8000',
  );

  bool get isReleaseOrProd => _isReleaseOverride ?? (kReleaseMode || appEnv == 'prod');

  static bool isValidProductionUrl(String url) {
    final clean = url.trim().toLowerCase();
    if (!clean.startsWith('https://')) return false;
    final uri = Uri.tryParse(clean);
    if (uri == null || uri.host.isEmpty) return false;
    const forbiddenHosts = {'localhost', '127.0.0.1', '10.0.2.2', '0.0.0.0'};
    if (forbiddenHosts.contains(uri.host)) return false;
    if (uri.host.startsWith('192.168.') || uri.host.startsWith('10.') || uri.host.startsWith('100.')) {
      return false;
    }
    return true;
  }

  String _resolveInitialBaseUrl(String? override) {
    final candidate = (override ?? apiBaseUrl).trim().replaceAll(RegExp(r'/$'), '');
    if (isReleaseOrProd) {
      if (!isValidProductionUrl(candidate)) {
        throw StateError('Production builds require a public HTTPS API_BASE_URL.');
      }
      return candidate;
    }
    return candidate.isEmpty ? 'https://api.jeebli.iq' : candidate;
  }

  late String _activeBaseUrl;
  String get activeBaseUrl => _activeBaseUrl;

  Future<http.Response?> _getDirect(
    String path, {
    Map<String, String>? headers,
    Duration timeout = const Duration(seconds: 8),
  }) async {
    try {
      return await _client.get(Uri.parse('$_activeBaseUrl$path'), headers: headers).timeout(timeout);
    } catch (_) {
      return null;
    }
  }

  /// Safe mutating request: NEVER retries POST/PUT/PATCH/DELETE across fallback hosts after a timeout.
  Future<http.Response?> _mutateDirect(
    String method,
    String path, {
    Map<String, String>? headers,
    Object? body,
    Duration timeout = const Duration(seconds: 12),
  }) async {
    final uri = Uri.parse('$_activeBaseUrl$path');
    try {
      switch (method.toUpperCase()) {
        case 'POST':
          return await _client.post(uri, headers: headers, body: body).timeout(timeout);
        case 'PATCH':
          return await _client.patch(uri, headers: headers, body: body).timeout(timeout);
        case 'PUT':
          return await _client.put(uri, headers: headers, body: body).timeout(timeout);
        case 'DELETE':
          return await _client.delete(uri, headers: headers, body: body).timeout(timeout);
        default:
          return await _client.get(uri, headers: headers).timeout(timeout);
      }
    } catch (_) {
      return null;
    }
  }

  /// Authenticated request with automatic 401 silent refresh via refresh_token (retries once).
  Future<http.Response?> _authorizedRequest(
    String method,
    String path, {
    Map<String, String>? extraHeaders,
    Object? body,
    Duration timeout = const Duration(seconds: 12),
  }) async {
    if (_accessToken == null || _accessToken!.isEmpty) return null;
    final headers = <String, String>{
      'Authorization': 'Bearer $_accessToken',
      ...?extraHeaders,
    };
    http.Response? res = method.toUpperCase() == 'GET'
        ? await _getDirect(path, headers: headers, timeout: timeout)
        : await _mutateDirect(method, path, headers: headers, body: body, timeout: timeout);

    if (res != null && res.statusCode == 401 && _refreshToken != null && _refreshToken!.isNotEmpty) {
      final refreshed = await refreshAccessToken();
      if (refreshed && _accessToken != null) {
        final retryHeaders = <String, String>{
          'Authorization': 'Bearer $_accessToken',
          ...?extraHeaders,
        };
        res = method.toUpperCase() == 'GET'
            ? await _getDirect(path, headers: retryHeaders, timeout: timeout)
            : await _mutateDirect(method, path, headers: retryHeaders, body: body, timeout: timeout);
      }
    }
    return res;
  }

  Future<http.Response?> _getWithFallback(
    String path, {
    Map<String, String>? headers,
  }) =>
      _getDirect(path, headers: headers);

  Future<http.Response?> _postWithFallback(
    String path, {
    Map<String, String>? headers,
    Object? body,
  }) =>
      _mutateDirect('POST', path, headers: headers, body: body);

  bool _connected = false;
  bool _loading = false;
  DateTime? _lastSyncedAt;
  Timer? _configSyncTimer;
  Timer? _userSyncTimer;
  bool _syncPaused = false;
  int _configBackoffStep = 0;
  int _userBackoffStep = 0;
  Map<String, dynamic> _rawConfig = const {};

  /// Starts separated background sync with exponential backoff and lifecycle pause support.
  void startLiveAutoSync() {
    _syncPaused = false;
    _scheduleConfigSync();
    _scheduleUserSync();
  }

  void pauseLiveAutoSync() {
    _syncPaused = true;
    _configSyncTimer?.cancel();
    _userSyncTimer?.cancel();
  }

  void resumeLiveAutoSync() {
    if (!_syncPaused) return;
    _syncPaused = false;
    unawaited(syncFromBackend());
    if (isLoggedIn) {
      unawaited(syncOrdersAndNotifications());
    }
    _scheduleConfigSync();
    _scheduleUserSync();
  }

  void _scheduleConfigSync() {
    _configSyncTimer?.cancel();
    if (_syncPaused) return;
    final delaySec = (60 * (1 << _configBackoffStep)).clamp(60, 300);
    _configSyncTimer = Timer(Duration(seconds: delaySec), () async {
      if (_syncPaused) return;
      final ok = await syncFromBackend();
      _configBackoffStep = ok ? 0 : (_configBackoffStep + 1).clamp(0, 3);
      _scheduleConfigSync();
    });
  }

  void _scheduleUserSync() {
    _userSyncTimer?.cancel();
    if (_syncPaused) return;
    final delaySec = (30 * (1 << _userBackoffStep)).clamp(30, 180);
    _userSyncTimer = Timer(Duration(seconds: delaySec), () async {
      if (_syncPaused) return;
      if (isLoggedIn) {
        final ok = await syncOrdersAndNotifications();
        _userBackoffStep = ok ? 0 : (_userBackoffStep + 1).clamp(0, 3);
      }
      _scheduleUserSync();
    });
  }

  Future<bool> syncOrdersAndNotifications() async {
    if (!isLoggedIn) return false;
    try {
      await Future.wait([fetchMyOrders(), syncMyNotifications()]);
      return true;
    } catch (_) {
      return false;
    }
  }
  List<LiveStoreSummary> _liveStores = const [];
  List<String> _dbCities = const [];

  // Live GPS Detected Location (updated when user enables Location Accuracy)
  final ValueNotifier<String?> detectedLocationLabel = ValueNotifier<String?>(null);
  double? detectedLat;
  double? detectedLng;

  /// Reverse-geocode real GPS coordinates into Arabic city/neighborhood name.
  Future<String?> updateLocationFromGps(double lat, double lng) async {
    detectedLat = lat;
    detectedLng = lng;
    try {
      final uri = Uri.parse(
        'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=$lat&lon=$lng&accept-language=ar',
      );
      final res = await http.get(
        uri,
        headers: {'User-Agent': 'JeebliCustomerApp/1.0 (https://jeebli.iq)'},
      ).timeout(const Duration(seconds: 7));
      if (res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        if (decoded is Map<String, dynamic>) {
          final addr = decoded['address'];
          if (addr is Map<String, dynamic>) {
            final district = (addr['suburb'] ??
                    addr['neighbourhood'] ??
                    addr['quarter'] ??
                    addr['city_district'] ??
                    addr['town'] ??
                    '')
                .toString()
                .trim();
            final city = (addr['city'] ??
                    addr['state'] ??
                    addr['county'] ??
                    addr['town'] ??
                    addr['village'] ??
                    '')
                .toString()
                .trim();
            String label = '';
            if (district.isNotEmpty && city.isNotEmpty && district != city) {
              label = '$city، $district';
            } else if (city.isNotEmpty) {
              label = city;
            } else if (district.isNotEmpty) {
              label = district;
            }
            if (label.isNotEmpty) {
              detectedLocationLabel.value = label;
              notifyListeners();
              return label;
            }
          }
        }
      }
    } catch (e) {
      debugPrint('Reverse geocode failed: $e');
    }
    return null;
  }

  // Authenticated Customer Session (persisted in FlutterSecureStorage)
  static const String _kAccessKey = 'jeebli_access_token';
  static const String _kRefreshKey = 'jeebli_refresh_token';
  static const String _kUserKey = 'jeebli_current_user';

  String? _accessToken;
  String? _refreshToken;
  LiveCustomerUser? _currentUser;
  List<LiveOrderSummary> _liveOrders = const [];
  List<LiveNotificationItem> _liveNotifications = const [];
  List<LiveAddressRecord> _liveAddresses = const [];
  List<LiveFaqItem> _cmsFaqs = const [];
  List<LiveCmsCouponItem> _cmsCoupons = const [];
  int _unreadNotificationsCount = 0;

  bool get isConnected => _connected;
  bool get isLoading => _loading;
  DateTime? get lastSyncedAt => _lastSyncedAt;
  Map<String, dynamic> get rawConfig => _rawConfig;
  List<LiveStoreSummary> get liveStores => _liveStores;
  LiveCustomerUser? get currentUser => _currentUser;
  bool get isLoggedIn => _accessToken != null && _currentUser != null;
  List<LiveOrderSummary> get liveOrders => _liveOrders;
  List<LiveNotificationItem> get liveNotifications => _liveNotifications;
  List<LiveAddressRecord> get liveAddresses => _liveAddresses;
  List<LiveFaqItem> get cmsFaqs => _cmsFaqs;
  List<LiveCmsCouponItem> get cmsCoupons => _cmsCoupons;
  int get unreadNotificationsCount => _unreadNotificationsCount;

  Map<String, dynamic> _sec(String name) {
    final s = _rawConfig[name];
    return s is Map<String, dynamic> ? s : const {};
  }

  // Branding & Unified Global Maintenance (Single Source of Truth)
  Map<String, dynamic> get maintenancePayload {
    final av = _sec('app_versions');
    if (av['maintenance'] is Map<String, dynamic>) {
      return av['maintenance'] as Map<String, dynamic>;
    }
    return const {};
  }

  bool get maintenanceMode =>
      maintenancePayload['active'] == true ||
      _sec('app_versions')['maintenance_mode'] == true ||
      _sec('branding')['maintenanceMode'] == true;
  String get maintenanceTitleAr =>
      (maintenancePayload['title'] as String?)?.trim().isNotEmpty == true
          ? (maintenancePayload['title'] as String).trim()
          : 'نطوّر تجربتكم الآن';
  String get maintenanceMessageAr =>
      (maintenancePayload['message'] as String?)?.trim().isNotEmpty == true
          ? (maintenancePayload['message'] as String).trim()
          : (_sec('branding')['maintenanceMessageAr'] as String?) ??
              'نظام جيبلي قيد الصيانة مؤقتاً لإجراء تحسينات تليق بكم. نعود إليكم قريباً بتجربة أسرع وأجمل. شكراً لصبركم وثقتكم بنا.';
  String get maintenanceEtaIso => (maintenancePayload['eta_iso'] as String?) ?? '';
  bool get maintenanceShowCountdown => maintenancePayload['show_countdown'] == true;
  bool get maintenanceShowEta => maintenancePayload['show_eta'] == true;
  bool get forceUpdateEnabled => _sec('branding')['forceUpdateEnabled'] == true;
  String get forceUpdateMessageAr =>
      (_sec('branding')['forceUpdateMessageAr'] as String?) ??
      'يتوفر إصدار جديد من تطبيق جيبلي. يرجى التحديث الآن للاستمرار.';
  int get splashDurationSec =>
      ((_sec('branding')['splashDurationSec'] as num?)?.toInt() ?? 10)
          .clamp(2, 20);
  String get copyrightTextAr =>
      (_sec('branding')['copyrightTextAr'] as String?) ??
      'جميع الحقوق محفوظة لدى منصة جيبلي للتوصيل السريع © 2026';

  // Delivery & Cities
  List<String> get supportedCities {
    final cfgCities = _sec('delivery')['supportedCities'];
    if (cfgCities is List && cfgCities.isNotEmpty) {
      return cfgCities.map((e) => e.toString()).toList();
    }
    if (_dbCities.isNotEmpty) return _dbCities;
    return const [
      'بغداد',
      'الفلوجة',
      'الأنبار',
      'أربيل',
      'البصرة',
      'النجف الأشرف',
      'كربلاء المقدسة',
      'الموصل',
      'السليمانية',
    ];
  }

  int get defaultDeliveryFeeIqd =>
      (_sec('delivery')['defaultDeliveryFeeIqd'] as num?)?.toInt() ?? 2500;
  int get serviceFeeIqd =>
      (_sec('delivery')['serviceFeeIqd'] as num?)?.toInt() ?? 500;
  int get freeDeliveryThresholdIqd =>
      (_sec('delivery')['freeDeliveryThresholdIqd'] as num?)?.toInt() ?? 25000;
  bool get scheduledDeliveryEnabled =>
      _sec('delivery')['scheduledDeliveryEnabled'] != false;

  // Legal URLs
  String get privacyPolicyUrl =>
      (_sec('legal')['privacyPolicyUrl'] as String?) ??
      'https://jeebli.iq/privacy-policy';
  String get generalTermsUrl =>
      (_sec('legal')['generalTermsUrl'] as String?) ??
      'https://jeebli.iq/terms-of-use';
  String get creditServiceTermsUrl =>
      (_sec('legal')['creditServiceTermsUrl'] as String?) ??
      'https://jeebli.iq/credit-terms';

  // Pilot Scope Feature Flags (canonical source of truth from server feature_flags)
  bool get walletCheckoutEnabled =>
      _sec('feature_flags')['wallet_checkout_enabled'] != false;
  bool get nonPartnerPurchaseEnabled =>
      _sec('feature_flags')['non_partner_purchase_enabled'] != false;
  bool get privateRiderEnabled =>
      _sec('feature_flags')['private_rider_enabled'] != false;
  bool get pushNotificationsEnabled =>
      _sec('feature_flags')['push_enabled'] == true;

  // Support (reads only real server-configured values; never uses dummy numbers)
  String get hotlineNumber =>
      ((_sec('support')['hotlineNumber'] as String?) ??
              (_sec('platform')['support_phone'] as String?) ??
              '')
          .trim();
  String get whatsappNumber =>
      ((_sec('support')['whatsappNumber'] as String?) ??
              (_sec('platform')['support_whatsapp'] as String?) ??
              '')
          .trim();
  String get supportWorkingHours =>
      ((_sec('support')['workingHoursAr'] as String?) ??
              (_sec('platform')['working_hours_ar'] as String?) ??
              '')
          .trim();
  String get supportEmail =>
      ((_sec('support')['supportEmail'] as String?) ??
              (_sec('platform')['support_email'] as String?) ??
              'support@jeebli.iq')
          .trim();

  // Search Hints
  List<String> get animatedSearchHints {
    final raw =
        (_sec('storeChatDiscovery')['animatedSearchHintsAr'] as String?) ?? '';
    if (raw.trim().isEmpty) return const [];
    return raw
        .split(RegExp(r'[,،]'))
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .map((e) => '"$e"')
        .toList();
  }

  // Live Slideshow
  int get slideshowAutoPlaySeconds =>
      ((_sec('ads')['slideshowAutoPlaySeconds'] as num?)?.toInt() ?? 4)
          .clamp(2, 20);

  List<LivePromoSlide> get promoSlides {
    final ads = _sec('ads');
    if (ads['slideshowEnabled'] == false) return const [];
    final slides = ads['slides'];
    if (slides is! List) return const [];
    return slides
        .whereType<Map<String, dynamic>>()
        .where((m) => m['active'] != false)
        .map(
          (m) => LivePromoSlide(
            id: (m['id'] ?? '').toString(),
            titleAr: (m['titleAr'] ?? '').toString(),
            subtitleAr: (m['subtitleAr'] ?? '').toString(),
            badgeAr: (m['badgeAr'] ?? '').toString(),
            imageUrl: _resolveMediaUrl((m['imageUrl'] ?? '').toString()),
            actionType: (m['actionType'] ?? 'restaurants').toString(),
            accentColorHex: (m['accentColor'] ?? '#FFC700').toString(),
          ),
        )
        .toList();
  }

  // Live Promo Popup (Primary + Secondary on Skip + Skip Delay Timer)
  bool get isPromoPopupEnabled {
    final popup = _sec('ads')['popup'];
    if (popup is Map<String, dynamic>) {
      return popup['enabled'] == true;
    }
    return false;
  }

  double get promoPopupDelaySeconds {
    final popup = _sec('ads')['popup'];
    if (popup is Map<String, dynamic>) {
      return ((popup['delaySeconds'] as num?)?.toDouble() ?? 1.5).clamp(0, 10);
    }
    return 1.5;
  }

  JeebliPromoPopupData? get livePromoPopup {
    final popup = _sec('ads')['popup'];
    if (popup is! Map<String, dynamic> || popup['enabled'] != true) {
      return null;
    }
    JeebliPromoPopupData? secondary;
    final secRaw = popup['secondaryAd'];
    if (secRaw is Map<String, dynamic> && secRaw['enabled'] == true) {
      secondary = JeebliPromoPopupData(
        badgeAr: (secRaw['badgeAr'] ?? 'عرض إضافي خاص ✨').toString(),
        badgeEn: (secRaw['badgeAr'] ?? 'Bonus Offer ✨').toString(),
        titleAr: (secRaw['titleAr'] ?? '').toString(),
        titleEn: (secRaw['titleAr'] ?? '').toString(),
        subtitleAr: (secRaw['subtitleAr'] ?? '').toString(),
        subtitleEn: (secRaw['subtitleAr'] ?? '').toString(),
        ctaLabelAr: (secRaw['ctaLabelAr'] ?? 'استفد الآن').toString(),
        ctaLabelEn: (secRaw['ctaLabelAr'] ?? 'Claim Now').toString(),
        promoCode: (secRaw['promoCode'] ?? '').toString().trim().isEmpty
            ? null
            : secRaw['promoCode'].toString().trim(),
        imageUrl: _resolveMediaUrl((secRaw['imageUrl'] ?? '').toString()),
        dismissible: popup['dismissible'] != false,
        skipDelaySeconds:
            ((secRaw['skipDelaySeconds'] as num?)?.toInt() ?? 2).clamp(0, 30),
      );
    }
    return JeebliPromoPopupData(
      badgeAr: (popup['badgeAr'] ?? 'عرض حصري اليوم').toString(),
      badgeEn: (popup['badgeAr'] ?? 'Exclusive Offer').toString(),
      titleAr: (popup['titleAr'] ?? '').toString(),
      titleEn: (popup['titleAr'] ?? '').toString(),
      subtitleAr: (popup['subtitleAr'] ?? '').toString(),
      subtitleEn: (popup['subtitleAr'] ?? '').toString(),
      ctaLabelAr: (popup['ctaLabelAr'] ?? 'استفد من العرض الآن').toString(),
      ctaLabelEn: (popup['ctaLabelAr'] ?? 'Claim Offer Now').toString(),
      promoCode: (popup['promoCode'] ?? '').toString().trim().isEmpty
          ? null
          : popup['promoCode'].toString().trim(),
      imageUrl: _resolveMediaUrl((popup['imageUrl'] ?? '').toString()),
      dismissible: popup['dismissible'] != false,
      skipDelaySeconds:
          ((popup['skipDelaySeconds'] as num?)?.toInt() ?? 3).clamp(0, 30),
      secondaryAd: secondary,
    );
  }

  // Live Coupons
  List<LiveCouponItem> get activeCoupons {
    final raw = _sec('ads')['coupons'];
    if (raw is! List) return const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .where((c) => c['active'] != false)
        .map(
          (c) => LiveCouponItem(
            code: (c['code'] ?? '').toString().toUpperCase(),
            titleAr: (c['titleAr'] ?? '').toString(),
            discountType: (c['discountType'] ?? 'percent').toString(),
            discountValue: (c['discountValue'] as num?)?.toInt() ?? 0,
            minOrderIqd: (c['minOrderIqd'] as num?)?.toInt() ?? 0,
            maxDiscountIqd: (c['maxDiscountIqd'] as num?)?.toInt() ?? 0,
          ),
        )
        .toList();
  }

  // Live FAQs
  List<LiveFaqItem> get faqItems {
    final raw = _rawConfig['faqItems'];
    if (raw is! List) return const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .where((f) => f['active'] != false)
        .map(
          (f) => LiveFaqItem(
            categoryAr: (f['categoryAr'] ?? '').toString(),
            questionAr: (f['questionAr'] ?? '').toString(),
            answerAr: (f['answerAr'] ?? '').toString(),
          ),
        )
        .toList();
  }

  // Live Jobs
  List<LiveJobItem> get jobListings {
    final raw = _sec('jobs')['listings'];
    if (raw is! List) return const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .where((j) => j['active'] != false)
        .map(
          (j) => LiveJobItem(
            id: (j['id'] ?? '').toString(),
            titleAr: (j['titleAr'] ?? '').toString(),
            cityAr: (j['cityAr'] ?? 'بغداد').toString(),
            employmentType: (j['employmentType'] ?? 'full_time').toString(),
            salaryRangeAr: (j['salaryRangeAr'] ?? '').toString(),
            descriptionAr: (j['descriptionAr'] ?? '').toString(),
          ),
        )
        .toList();
  }

  // Live Home Category Buttons, Quick Highlights & Misc Services (synced from Admin -> الشاشة الرئيسية والمساعد الذكي AI)
  List<LiveHomeCategoryButton> get homeCategoryButtons {
    final home = _sec('home');
    final raw = home['categoryButtons'];
    if (raw is List) {
      final list = raw
          .whereType<Map<String, dynamic>>()
          .where((m) => m['active'] != false)
          .map(
            (m) => LiveHomeCategoryButton(
              id: (m['id'] ?? '').toString(),
              labelAr: (m['labelAr'] ?? '').toString(),
              labelEn: (m['labelEn'] ?? m['labelAr'] ?? '').toString(),
              iconKey: (m['iconKey'] ?? 'all').toString(),
              actionType: (m['actionType'] ?? 'all').toString(),
              order: (m['order'] as num?)?.toInt() ?? 0,
            ),
          )
          .where((b) => b.labelAr.trim().isNotEmpty)
          .toList()
        ..sort((a, b) => a.order.compareTo(b.order));
      return list;
    }
    return [
      if (home['tabAllEnabled'] != false)
        const LiveHomeCategoryButton(id: 'cat_all', labelAr: 'الكل', labelEn: 'All', iconKey: 'all', actionType: 'all', order: 1),
      if (home['tabRiderRequestEnabled'] != false)
        const LiveHomeCategoryButton(id: 'cat_courier', labelAr: 'طلب\nمندوب', labelEn: 'Order\nCourier', iconKey: 'courier', actionType: 'courier', order: 2),
      if (home['tabRestaurantsEnabled'] != false)
        const LiveHomeCategoryButton(id: 'cat_restaurants', labelAr: 'المطاعم', labelEn: 'Food', iconKey: 'restaurants', actionType: 'restaurants', order: 3),
      if (home['tabMarketsEnabled'] != false)
        const LiveHomeCategoryButton(id: 'cat_markets', labelAr: 'الأسواق\nوالمتاجر', labelEn: 'Markets\n& Stores', iconKey: 'markets', actionType: 'markets', order: 4),
      if (home['tabMiscOrdersEnabled'] != false)
        const LiveHomeCategoryButton(id: 'cat_misc', labelAr: 'طلبات\nمتنوعة', labelEn: 'Custom\nOrders', iconKey: 'misc', actionType: 'misc', order: 5),
    ];
  }

  List<LiveHomeHighlightButton> get homeQuickHighlights {
    final home = _sec('home');
    final raw = home['quickHighlights'];
    if (raw is List) {
      final list = raw
          .whereType<Map<String, dynamic>>()
          .where((m) => m['active'] != false)
          .map(
            (m) => LiveHomeHighlightButton(
              id: (m['id'] ?? '').toString(),
              labelAr: (m['labelAr'] ?? '').toString(),
              iconKey: (m['iconKey'] ?? 'auto_awesome').toString(),
              ringColorHex: (m['ringColor'] ?? '#10B981').toString(),
              actionType: (m['actionType'] ?? 'restaurants').toString(),
              order: (m['order'] as num?)?.toInt() ?? 0,
            ),
          )
          .where((h) => h.labelAr.trim().isNotEmpty)
          .toList()
        ..sort((a, b) => a.order.compareTo(b.order));
      return list;
    }
    return const [
      LiveHomeHighlightButton(id: 'hl_new', labelAr: 'جديدنا', iconKey: 'fiber_new', ringColorHex: '#10B981', actionType: 'new_today', order: 1),
      LiveHomeHighlightButton(id: 'hl_contests', labelAr: 'مسابقات', iconKey: 'emoji_events', ringColorHex: '#FFC700', actionType: 'contests', order: 2),
      LiveHomeHighlightButton(id: 'hl_jobs', labelAr: 'توظيف', iconKey: 'badge', ringColorHex: '#0A2351', actionType: 'jobs', order: 3),
      LiveHomeHighlightButton(id: 'hl_coupons', labelAr: 'كوبونات', iconKey: 'confirmation_number', ringColorHex: '#F59E0B', actionType: 'coupons', order: 4),
      LiveHomeHighlightButton(id: 'hl_discount', labelAr: 'خصم 50%', iconKey: 'percent', ringColorHex: '#EF4444', actionType: 'restaurants', order: 5),
      LiveHomeHighlightButton(id: 'hl_courier', labelAr: 'مندوب سريع', iconKey: 'delivery_dining', ringColorHex: '#0284C7', actionType: 'courier', order: 6),
    ];
  }

  List<LiveMiscServiceItem> get miscServices {
    final home = _sec('home');
    final raw = home['miscServices'];
    if (raw is List) {
      final list = raw
          .whereType<Map<String, dynamic>>()
          .where((m) => m['active'] != false)
          .map(
            (m) => LiveMiscServiceItem(
              id: (m['id'] ?? '').toString(),
              titleAr: (m['titleAr'] ?? '').toString(),
              iconKey: (m['iconKey'] ?? 'auto_awesome').toString(),
              colorHex: (m['colorHex'] ?? '#0A1F47').toString(),
              presetPlaceAr: (m['presetPlaceAr'] ?? '').toString(),
              order: (m['order'] as num?)?.toInt() ?? 0,
            ),
          )
          .where((s) => s.titleAr.trim().isNotEmpty)
          .toList()
        ..sort((a, b) => a.order.compareTo(b.order));
      return list;
    }
    return const [
      LiveMiscServiceItem(id: 'misc_flowers', titleAr: 'ورود وهدايا', iconKey: 'local_florist', colorHex: '#EC4899', presetPlaceAr: 'محل ورود وتنسيق هدايا قريب', order: 1),
      LiveMiscServiceItem(id: 'misc_pharmacy', titleAr: 'صيدلية ووصفات', iconKey: 'medication', colorHex: '#169249', presetPlaceAr: 'أقرب صيدلية مناوبة', order: 2),
      LiveMiscServiceItem(id: 'misc_print', titleAr: 'مكتبات وطباعة', iconKey: 'print', colorHex: '#0284C7', presetPlaceAr: 'مطبعة ومكتبة جامعية', order: 3),
      LiveMiscServiceItem(id: 'misc_laundry', titleAr: 'غسل وكي', iconKey: 'dry_cleaning', colorHex: '#6366F1', presetPlaceAr: 'مغسلة ملابس ومكواة بخار', order: 4),
      LiveMiscServiceItem(id: 'misc_keys', titleAr: 'مفاتيح وصيانة', iconKey: 'key', colorHex: '#F59E0B', presetPlaceAr: 'محل نسخ مفاتيح ومستلزمات', order: 5),
      LiveMiscServiceItem(id: 'misc_anything', titleAr: 'اطلب أي شيء', iconKey: 'auto_awesome', colorHex: '#0A1F47', presetPlaceAr: 'أي محل تحدده أنت', order: 6),
    ];
  }

  // Live Jeebli Plus VIP & Payment Methods (synced from Admin -> جيبلي بلس VIP ونقاط الولاء)
  bool get jeebliPlusEnabled => _sec('membership')['jeebliPlusEnabled'] != false;
  bool get vipWalletPaymentEnabled =>
      _sec('membership')['walletPaymentEnabled'] != false;
  bool get vipGooglePlayBillingEnabled =>
      _sec('membership')['googlePlayBillingEnabled'] != false;
  bool get vipGooglePlayTestMode =>
      _sec('membership')['googlePlayTestMode'] == true;
  int get vipMonthlyPriceIqd =>
      (_sec('membership')['monthlyPriceIqd'] as num?)?.toInt() ?? 9900;
  int get vipQuarterlyPriceIqd =>
      (_sec('membership')['quarterlyPriceIqd'] as num?)?.toInt() ?? 24900;
  int get vipAnnualPriceIqd =>
      (_sec('membership')['annualPriceIqd'] as num?)?.toInt() ?? 79000;
  String get vipPlayMonthlyProductId =>
      (_sec('membership')['playMonthlyProductId'] as String?)?.trim().isNotEmpty == true
          ? (_sec('membership')['playMonthlyProductId'] as String).trim()
          : 'jeebli_plus_monthly';
  String get vipPlayQuarterlyProductId =>
      (_sec('membership')['playQuarterlyProductId'] as String?)?.trim().isNotEmpty == true
          ? (_sec('membership')['playQuarterlyProductId'] as String).trim()
          : 'jeebli_plus_quarterly';
  String get vipPlayAnnualProductId =>
      (_sec('membership')['playAnnualProductId'] as String?)?.trim().isNotEmpty == true
          ? (_sec('membership')['playAnnualProductId'] as String).trim()
          : 'jeebli_plus_annual';

  /// Real Jeebli Plus VIP subscription via Jeebli Wallet or Google Play Billing.
  Future<({bool ok, String message, int? walletBalanceIqd})> subscribeJeebliPlus({
    required String planId,
    required String paymentMethod,
    String purchaseToken = '',
  }) async {
    if (_accessToken == null || _currentUser == null) {
      return (
        ok: false,
        message: 'يرجى تسجيل الدخول أولاً للاشتراك في عضوية جيبلي بلس VIP.',
        walletBalanceIqd: null,
      );
    }
    final res = await _postWithFallback(
      '/api/v1/support/customer-membership/subscribe/',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $_accessToken',
      },
      body: jsonEncode({
        'plan_id': planId,
        'payment_method': paymentMethod,
        if (purchaseToken.isNotEmpty) 'purchase_token': purchaseToken,
      }),
    );
    if (res == null) {
      return (
        ok: false,
        message: 'تعذر الاتصال بالخادم. يرجى التحقق من الاتصال والمحاولة مجدداً.',
        walletBalanceIqd: null,
      );
    }
    try {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (res.statusCode == 200 && decoded is Map<String, dynamic> && decoded['success'] == true) {
        final data = decoded['data'] as Map<String, dynamic>? ?? const {};
        final newBal = (data['wallet_balance_iqd'] as num?)?.toInt();
        if (newBal != null && _currentUser != null) {
          _currentUser = LiveCustomerUser(
            id: _currentUser!.id,
            fullName: _currentUser!.fullName,
            phone: _currentUser!.phone,
            email: _currentUser!.email,
            walletBalanceIqd: newBal,
            loyaltyPoints: _currentUser!.loyaltyPoints,
          );
          notifyListeners();
        }
        return (
          ok: true,
          message: 'تم تفعيل اشتراك جيبلي بلس VIP بنجاح!',
          walletBalanceIqd: newBal,
        );
      }
      String errMsg = 'تعذر إتمام الاشتراك، يرجى المحاولة مجدداً.';
      if (decoded is Map<String, dynamic>) {
        final err = decoded['error'] ?? decoded['detail'] ?? decoded;
        if (err is Map<String, dynamic>) {
          final d = err['detail'] ?? err['message'];
          if (d is String && d.trim().isNotEmpty) {
            errMsg = d;
          } else if (err.values.isNotEmpty) {
            final first = err.values.first;
            errMsg = first is List && first.isNotEmpty ? first.first.toString() : first.toString();
          }
        } else if (err is String && err.trim().isNotEmpty) {
          errMsg = err;
        }
      }
      return (ok: false, message: errMsg, walletBalanceIqd: null);
    } catch (_) {
      return (
        ok: false,
        message: 'حدث خطأ أثناء معالجة استجابة الخادم.',
        walletBalanceIqd: null,
      );
    }
  }

  String resolveMediaUrl(String url) => _resolveMediaUrl(url);

  String _resolveMediaUrl(String url) {
    final trimmed = url.trim();
    if (trimmed.isEmpty) return '';
    final baseClean = _activeBaseUrl.replaceAll(RegExp(r'/$'), '');
    if (!kReleaseMode) {
      final localPrefix = RegExp(r'^http://(127\.0\.0\.1|localhost):8000/');
      if (localPrefix.hasMatch(trimmed)) {
        return '$baseClean/${trimmed.replaceFirst(localPrefix, '')}';
      }
    }
    if (trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('data:')) {
      return trimmed;
    }
    return '$baseClean/${trimmed.replaceAll(RegExp(r'^/'), '')}';
  }

  /// Fetch real live config, stores, products, and cities from the Django Backend.
  Future<bool> syncFromBackend() async {
    if (_loading) return _connected;
    _loading = true;
    try {
      final res = await _getWithFallback('/api/v1/support/public/customer-app-config/');
      if (res != null && res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        final data = decoded is Map<String, dynamic>
            ? (decoded['data'] is Map<String, dynamic>
                ? decoded['data'] as Map<String, dynamic>
                : decoded)
            : <String, dynamic>{};

        if (data['config'] is Map<String, dynamic>) {
          _rawConfig = data['config'] as Map<String, dynamic>;
        }
        if (data['cities'] is List) {
          _dbCities = (data['cities'] as List).map((e) => e.toString()).toList();
        }
        if (data['stores'] is List) {
          _liveStores = (data['stores'] as List)
              .whereType<Map<String, dynamic>>()
              .map(
                (s) => LiveStoreSummary(
                  id: (s['id'] ?? '').toString(),
                  defaultBranchId: (s['default_branch_id'] ?? '').toString(),
                  nameAr: (s['name_ar'] ?? '').toString(),
                  nameEn: (s['name_en'] ?? s['name_ar'] ?? '').toString(),
                  descriptionAr: (s['description_ar'] ?? '').toString(),
                  storeType: (s['store_type'] ?? 'RESTAURANT').toString(),
                  sectionKey: (s['section_key'] ?? s['store_type'] ?? 'RESTAURANT').toString(),
                  logoUrl: _resolveMediaUrl((s['logo_url'] ?? '').toString()),
                  coverUrl: _resolveMediaUrl((s['cover_url'] ?? '').toString()),
                  ratingAvg: (s['rating_avg'] as num?)?.toDouble() ?? 0.0,
                  isFeatured: s['is_featured'] == true,
                  isAcceptingOrders: s['is_accepting_orders'] != false,
                  city: (s['city'] ?? 'بغداد').toString(),
                  phone: (s['phone'] ?? '').toString(),
                  products: (s['products'] is List)
                      ? (s['products'] as List)
                          .whereType<Map<String, dynamic>>()
                          .map(
                            (p) => LiveProductSummary(
                              id: (p['id'] ?? '').toString(),
                              nameAr: (p['name_ar'] ?? '').toString(),
                              nameEn: (p['name_en'] ?? p['name_ar'] ?? '').toString(),
                              descriptionAr: (p['description_ar'] ?? '').toString(),
                              priceIqd: (p['price_iqd'] as num?)?.toInt() ?? 0,
                              imageUrl: _resolveMediaUrl((p['image_url'] ?? '').toString()),
                              categoryAr: (p['category_ar'] ?? 'عام').toString(),
                            ),
                          )
                          .toList()
                      : const [],
                  slides: (s['slides'] is List)
                      ? (s['slides'] as List)
                          .whereType<Map<String, dynamic>>()
                          .where((sl) => sl['active'] != false)
                          .map(
                            (sl) => LivePromoSlide(
                              id: (sl['id'] ?? '').toString(),
                              titleAr: (sl['titleAr'] ?? '').toString(),
                              subtitleAr: (sl['subtitleAr'] ?? '').toString(),
                              badgeAr: (sl['badgeAr'] ?? '').toString(),
                              imageUrl: _resolveMediaUrl((sl['imageUrl'] ?? '').toString()),
                              actionType: 'restaurants',
                              accentColorHex: (sl['accentColor'] ?? '#FFC700').toString(),
                            ),
                          )
                          .toList()
                      : const [],
                ),
              )
              .toList();
        }
        _connected = true;
        _lastSyncedAt = DateTime.now();
        unawaited(fetchContentBundle());
        notifyListeners();
        return true;
      }
    } catch (e) {
      debugPrint('JeebliBackendService sync failed: $e');
    } finally {
      _loading = false;
    }
    return false;
  }

  /// Fetch real notifications for the logged-in customer (includes zone broadcasts, scheduled & auto-triggers).
  Future<void> syncMyNotifications() async {
    if (_accessToken == null) {
      _liveNotifications = const [];
      _unreadNotificationsCount = 0;
      return;
    }
    try {
      final res = await _authorizedRequest('GET', '/api/v1/notifications/my/');
      if (res != null && res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        final data = decoded is Map<String, dynamic>
            ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
            : const <String, dynamic>{};
        final rawItems = data['items'];
        if (rawItems is List) {
          _liveNotifications = rawItems
              .whereType<Map<String, dynamic>>()
              .map(
                (n) => LiveNotificationItem(
                  id: (n['id'] ?? '').toString(),
                  titleAr: (n['title_ar'] ?? '').toString(),
                  bodyAr: (n['body_ar'] ?? '').toString(),
                  channel: (n['channel'] ?? 'IN_APP').toString(),
                  eventType: (n['event_type'] ?? '').toString(),
                  priority: (n['priority'] ?? 'NORMAL').toString(),
                  actionUrl: (n['action_url'] ?? '').toString(),
                  imageUrl: _resolveMediaUrl((n['image_url'] ?? '').toString()),
                  zoneName: (n['zone_name'] ?? '').toString(),
                  isRead: n['is_read'] == true,
                  createdAt: (n['created_at'] ?? '').toString(),
                ),
              )
              .toList();
          _unreadNotificationsCount =
              (data['unread_count'] as num?)?.toInt() ??
                  _liveNotifications.where((e) => !e.isRead).length;
          notifyListeners();
        }
      }
    } catch (e) {
      debugPrint('syncMyNotifications failed: $e');
    }
  }

  Future<void> markNotificationRead(String id) async {
    if (_accessToken == null) return;
    _liveNotifications = _liveNotifications
        .map(
          (n) => n.id == id
              ? LiveNotificationItem(
                  id: n.id,
                  titleAr: n.titleAr,
                  bodyAr: n.bodyAr,
                  channel: n.channel,
                  eventType: n.eventType,
                  priority: n.priority,
                  actionUrl: n.actionUrl,
                  imageUrl: n.imageUrl,
                  zoneName: n.zoneName,
                  isRead: true,
                  createdAt: n.createdAt,
                )
              : n,
        )
        .toList();
    _unreadNotificationsCount = _liveNotifications.where((e) => !e.isRead).length;
    notifyListeners();
    await _authorizedRequest('POST', '/api/v1/notifications/my/$id/read/');
  }

  Future<void> markAllNotificationsRead() async {
    if (_accessToken == null) return;
    _liveNotifications = _liveNotifications
        .map(
          (n) => LiveNotificationItem(
            id: n.id,
            titleAr: n.titleAr,
            bodyAr: n.bodyAr,
            channel: n.channel,
            eventType: n.eventType,
            priority: n.priority,
            actionUrl: n.actionUrl,
            imageUrl: n.imageUrl,
            zoneName: n.zoneName,
            isRead: true,
            createdAt: n.createdAt,
          ),
        )
        .toList();
    _unreadNotificationsCount = 0;
    notifyListeners();
    await _authorizedRequest('POST', '/api/v1/notifications/my/mark-all-read/');
  }

  /// Real Customer Registration -> creates User + CustomerProfile + Wallet in Backend DB.
  Future<({bool ok, String? error})> registerCustomer({
    required String fullName,
    required String phone,
    String? email,
    required String password,
  }) async {
    try {
      final res = await _postWithFallback(
        '/api/v1/support/public/customer-register/',
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'full_name': fullName.trim(),
          'phone': phone.trim(),
          if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
          'password': password,
        }),
      );
      if (res == null) {
        return (
          ok: false,
          error: 'تعذر الاتصال بخادم جيبلي. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.',
        );
      }

      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final data = decoded['data'] as Map<String, dynamic>;
        await _applyAuthSession(data);
        await syncFromBackend();
        return (ok: true, error: null);
      }
      final msg = _extractError(decoded) ?? 'تعذر إنشاء الحساب. تحقق من البيانات.';
      return (ok: false, error: msg);
    } catch (e) {
      return (ok: false, error: 'تعذر الاتصال بخادم جيبلي. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.');
    }
  }

  /// Real Customer Login -> returns real JWT tokens & live Wallet balance from Backend DB.
  Future<({bool ok, String? error})> loginCustomer({
    required String identifier,
    required String password,
    String? fcmToken,
  }) async {
    try {
      final res = await _postWithFallback(
        '/api/v1/support/public/customer-login/',
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'identifier': identifier.trim(),
          'password': password,
        }),
      );
      if (res == null) {
        return (
          ok: false,
          error: 'تعذر الاتصال بخادم جيبلي. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.',
        );
      }

      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final data = decoded['data'] as Map<String, dynamic>;
        await _applyAuthSession(data);
        final tokenToReg = (fcmToken ?? const String.fromEnvironment('FCM_TOKEN', defaultValue: '')).trim();
        if (tokenToReg.isNotEmpty) {
          await registerPushDevice(
            token: tokenToReg,
            platform: kIsWeb ? 'WEB' : 'ANDROID',
          );
        }
        await syncFromBackend();
        await Future.wait([fetchMyOrders(), fetchMyAddresses(), syncMyNotifications()]);
        return (ok: true, error: null);
      }
      final msg = _extractError(decoded) ?? 'بيانات الدخول غير صحيحة.';
      return (ok: false, error: msg);
    } catch (e) {
      return (ok: false, error: 'تعذر الاتصال بخادم جيبلي. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.');
    }
  }

  /// Restore persisted session from FlutterSecureStorage on app startup.
  Future<bool> restoreSession() async {
    final access = await _storage.read(_kAccessKey);
    final refresh = await _storage.read(_kRefreshKey);
    final userRaw = await _storage.read(_kUserKey);
    if (access == null || access.isEmpty || userRaw == null || userRaw.isEmpty) {
      return false;
    }
    try {
      final userMap = jsonDecode(userRaw) as Map<String, dynamic>;
      _accessToken = access;
      _refreshToken = refresh;
      _currentUser = LiveCustomerUser(
        id: (userMap['id'] ?? '').toString(),
        fullName: (userMap['full_name'] ?? '').toString(),
        phone: (userMap['phone'] ?? '').toString(),
        email: (userMap['email'] ?? '').toString(),
        walletBalanceIqd: (userMap['wallet_balance_iqd'] as num?)?.toInt() ?? 0,
        loyaltyPoints: (userMap['loyalty_points'] as num?)?.toInt() ?? 0,
      );
      notifyListeners();
      // Validate session silently (triggers 401 refresh if access token expired)
      final meRes = await _authorizedRequest('GET', '/api/v1/accounts/me/');
      if (meRes != null && meRes.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(meRes.bodyBytes));
        final data = decoded is Map<String, dynamic>
            ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
            : null;
        if (data != null && data['id'] != null) {
          _currentUser = LiveCustomerUser(
            id: (data['id'] ?? _currentUser!.id).toString(),
            fullName: (data['full_name'] ?? _currentUser!.fullName).toString(),
            phone: (data['phone'] ?? _currentUser!.phone).toString(),
            email: (data['email'] ?? _currentUser!.email).toString(),
            walletBalanceIqd: _currentUser!.walletBalanceIqd,
            loyaltyPoints: _currentUser!.loyaltyPoints,
          );
          await _persistUser(_currentUser!);
          notifyListeners();
        }
      }
      return isLoggedIn;
    } catch (_) {
      return false;
    }
  }

  /// Silently refresh JWT access token using stored refresh token.
  Future<bool> refreshAccessToken() async {
    if (_refreshToken == null || _refreshToken!.isEmpty) return false;
    try {
      final res = await _mutateDirect(
        'POST',
        '/api/v1/auth/token/refresh/',
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'refresh': _refreshToken}),
      );
      if (res != null && res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        final data = decoded is Map<String, dynamic>
            ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
            : const <String, dynamic>{};
        final nextAccess = (data['access'] ?? (data['tokens'] is Map ? data['tokens']['access'] : null))?.toString();
        final nextRefresh = (data['refresh'] ?? (data['tokens'] is Map ? data['tokens']['refresh'] : null))?.toString();
        if (nextAccess != null && nextAccess.isNotEmpty) {
          _accessToken = nextAccess;
          await _storage.write(_kAccessKey, nextAccess);
          if (nextRefresh != null && nextRefresh.isNotEmpty) {
            _refreshToken = nextRefresh;
            await _storage.write(_kRefreshKey, nextRefresh);
          }
          notifyListeners();
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  Future<String> getOrCreateDeviceId() async {
    const key = 'jeebli_customer_device_id';
    final existing = await _storage.read(key);
    if (existing != null && existing.trim().isNotEmpty) return existing.trim();
    final generated = 'cust-${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}';
    await _storage.write(key, generated);
    return generated;
  }

  /// Register Push device token for CUSTOMER role (push_enabled stays false publicly until Firebase env is configured).
  Future<bool> registerPushDevice({
    required String token,
    String platform = 'ANDROID',
    String deviceId = '',
  }) async {
    final resolvedDeviceId = deviceId.trim().isNotEmpty ? deviceId.trim() : await getOrCreateDeviceId();
    final res = await _authorizedRequest(
      'POST',
      '/api/v1/notifications/devices/register/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'token': token,
        'role': 'CUSTOMER',
        'platform': platform,
        'device_id': resolvedDeviceId,
      }),
    );
    return res != null && res.statusCode >= 200 && res.statusCode < 300;
  }

  Future<void> unregisterPushDevice({String token = '', String deviceId = ''}) async {
    final resolvedDeviceId = deviceId.trim().isNotEmpty ? deviceId.trim() : (await _storage.read('jeebli_customer_device_id') ?? '');
    try {
      await _authorizedRequest(
        'POST',
        '/api/v1/notifications/devices/unregister/',
        extraHeaders: {'Content-Type': 'application/json'},
        body: jsonEncode({
          if (token.isNotEmpty) 'token': token,
          if (resolvedDeviceId.isNotEmpty) 'device_id': resolvedDeviceId,
        }),
      );
    } catch (_) {}
  }

  /// Revoke session on the backend and wipe all local sensitive tokens/state.
  Future<void> logout() async {
    final tokenToRevoke = _refreshToken;
    final accessSnapshot = _accessToken;
    if (accessSnapshot != null && accessSnapshot.isNotEmpty) {
      await unregisterPushDevice();
      try {
        await _mutateDirect(
          'POST',
          '/api/v1/auth/logout/',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer $accessSnapshot',
          },
          body: jsonEncode({
            if (tokenToRevoke != null && tokenToRevoke.isNotEmpty) 'refresh': tokenToRevoke,
          }),
        );
      } catch (_) {}
    }
    _accessToken = null;
    _refreshToken = null;
    _currentUser = null;
    _liveOrders = const [];
    _liveNotifications = const [];
    _liveAddresses = const [];
    _unreadNotificationsCount = 0;
    await _storage.deleteAll();
    notifyListeners();
  }

  /// Fetch real customer orders from `/api/v1/orders/`.
  Future<void> fetchMyOrders() async {
    if (_accessToken == null) return;
    try {
      final res = await _authorizedRequest('GET', '/api/v1/orders/');
      if (res != null && res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        final list = decoded is Map<String, dynamic>
            ? (decoded['data'] is List
                ? decoded['data'] as List
                : (decoded['results'] is List ? decoded['results'] as List : []))
            : (decoded is List ? decoded : []);
        _liveOrders = list
            .whereType<Map<String, dynamic>>()
            .map(_parseOrderSummary)
            .toList();
        notifyListeners();
      }
    } catch (e) {
      debugPrint('fetchMyOrders failed: $e');
    }
  }

  LiveOrderSummary _parseOrderSummary(Map<String, dynamic> o) {
    return LiveOrderSummary(
      id: (o['id'] ?? '').toString(),
      orderNumber: (o['order_number'] ?? o['id'] ?? '').toString(),
      storeName: (o['store_name'] ?? 'متجر جيبلي').toString(),
      status: (o['status'] ?? 'CREATED').toString(),
      totalIqd: (o['total_iqd'] as num?)?.toInt() ?? 0,
      createdAt: (o['created_at'] ?? '').toString(),
    );
  }

  /// Create a real order via `POST /api/v1/orders/` with stable `Idempotency-Key`.
  /// Never fakes success on network failure or error response.
  Future<({bool ok, LiveOrderSummary? order, String? error})> createOrder({
    required String orderType,
    String? branchId,
    required List<Map<String, dynamic>> items,
    required Map<String, dynamic> dropoffAddressSnapshot,
    Map<String, dynamic>? pickupAddressSnapshot,
    String taskDescription = '',
    String paymentMethod = 'COD',
    String? couponCode,
    DateTime? scheduledFor,
    required String idempotencyKey,
  }) async {
    if (_accessToken == null || _accessToken!.isEmpty) {
      return (ok: false, order: null, error: 'يرجى تسجيل الدخول أولاً لإتمام الطلب.');
    }
    final payload = <String, dynamic>{
      'order_type': orderType,
      if (branchId != null && branchId.trim().isNotEmpty) 'branch': branchId.trim(),
      'items': items,
      'dropoff_address_snapshot': dropoffAddressSnapshot,
      if (pickupAddressSnapshot != null && pickupAddressSnapshot.isNotEmpty)
        'pickup_address_snapshot': pickupAddressSnapshot,
      'task_description': [
        taskDescription.trim(),
        if (couponCode != null && couponCode.trim().isNotEmpty) 'COUPON:${couponCode.trim().toUpperCase()}',
      ].where((s) => s.isNotEmpty).join(' | '),
      'payment_method': paymentMethod,
      if (scheduledFor != null) 'scheduled_for': scheduledFor.toUtc().toIso8601String(),
    };

    final res = await _authorizedRequest(
      'POST',
      '/api/v1/orders/',
      extraHeaders: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: jsonEncode(payload),
    );
    if (res == null) {
      return (
        ok: false,
        order: null,
        error: 'تعذر الاتصال بالخادم. لم يتم تأكيد الطلب، يرجى إعادة المحاولة.',
      );
    }
    try {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final data = decoded is Map<String, dynamic>
            ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
            : <String, dynamic>{};
        final created = _parseOrderSummary(data);
        _liveOrders = [created, ..._liveOrders.where((o) => o.id != created.id)];
        notifyListeners();
        return (ok: true, order: created, error: null);
      }
      return (
        ok: false,
        order: null,
        error: _extractError(decoded) ?? 'تعذر إنشاء الطلب (${res.statusCode}).',
      );
    } catch (_) {
      return (ok: false, order: null, error: 'استجابة غير متوقعة من الخادم.');
    }
  }

  /// Fetch real order detail for live tracking.
  Future<Map<String, dynamic>?> fetchOrderDetail(String orderId) async {
    final res = await _authorizedRequest('GET', '/api/v1/orders/$orderId/');
    if (res != null && res.statusCode == 200) {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is Map<String, dynamic>) {
        return (decoded['data'] as Map<String, dynamic>?) ?? decoded;
      }
    }
    return null;
  }

  /// Cancel an order via real `POST /api/v1/orders/{id}/cancel/`.
  Future<({bool ok, String? error})> cancelOrder(
    String orderId, {
    String reasonCode = 'CUSTOMER_CHANGED_MIND',
    String reasonText = '',
  }) async {
    final res = await _authorizedRequest(
      'POST',
      '/api/v1/orders/$orderId/cancel/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode({'reason_code': reasonCode, 'reason_text': reasonText}),
    );
    if (res == null) return (ok: false, error: 'تعذر الاتصال بالخادم.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      await fetchMyOrders();
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر إلغاء الطلب.');
  }

  /// Fetch unified CMS content bundle (FAQs, Coupons, Banners, Pages).
  Future<bool> fetchContentBundle() async {
    try {
      final res = await _getDirect('/api/v1/support/public/content-bundle/?audience=CUSTOMER');
      if (res != null && res.statusCode == 200) {
        final decoded = jsonDecode(utf8.decode(res.bodyBytes));
        final data = decoded is Map<String, dynamic>
            ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
            : const <String, dynamic>{};
        if (data['faqs'] is List) {
          _cmsFaqs = (data['faqs'] as List)
              .whereType<Map<String, dynamic>>()
              .map(
                (f) => LiveFaqItem(
                  categoryAr: (f['category_ar'] ?? 'عام').toString(),
                  questionAr: (f['question_ar'] ?? '').toString(),
                  answerAr: (f['answer_ar'] ?? '').toString(),
                ),
              )
              .where((f) => f.questionAr.isNotEmpty)
              .toList();
        }
        if (data['active_coupons'] is List) {
          _cmsCoupons = (data['active_coupons'] as List)
              .whereType<Map<String, dynamic>>()
              .map(
                (c) => LiveCmsCouponItem(
                  id: (c['id'] ?? '').toString(),
                  code: (c['code'] ?? '').toString(),
                  discountType: (c['discount_type'] ?? 'FIXED').toString(),
                  discountValue: (c['discount_value'] as num?)?.toInt() ?? 0,
                  minOrderIqd: (c['min_order_iqd'] as num?)?.toInt() ?? 0,
                  isActive: c['is_active'] != false,
                ),
              )
              .toList();
        }
        notifyListeners();
        return true;
      }
    } catch (_) {}
    return false;
  }

  /// Real Addresses CRUD (`/api/v1/regions/addresses/`).
  Future<List<LiveAddressRecord>> fetchMyAddresses() async {
    final res = await _authorizedRequest('GET', '/api/v1/regions/addresses/');
    if (res != null && res.statusCode == 200) {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      final list = decoded is Map<String, dynamic>
          ? (decoded['data'] is List
              ? decoded['data'] as List
              : (decoded['results'] is List ? decoded['results'] as List : []))
          : (decoded is List ? decoded : []);
      _liveAddresses = list
          .whereType<Map<String, dynamic>>()
          .map(
            (a) => LiveAddressRecord(
              id: (a['id'] ?? '').toString(),
              label: (a['label'] ?? '').toString(),
              street: (a['street'] ?? '').toString(),
              building: (a['building'] ?? '').toString(),
              floor: (a['floor'] ?? '').toString(),
              notes: (a['notes'] ?? '').toString(),
              lat: double.tryParse((a['lat'] ?? '33.3152').toString()) ?? 33.3152,
              lng: double.tryParse((a['lng'] ?? '44.3661').toString()) ?? 44.3661,
              isDefault: a['is_default'] == true,
            ),
          )
          .toList();
      notifyListeners();
    }
    return _liveAddresses;
  }

  Future<({bool ok, LiveAddressRecord? address, String? error})> createAddress({
    required String label,
    required String street,
    String building = '',
    String floor = '',
    String notes = '',
    double lat = 33.3152,
    double lng = 44.3661,
    bool isDefault = false,
  }) async {
    final res = await _authorizedRequest(
      'POST',
      '/api/v1/regions/addresses/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'label': label,
        'street': street,
        'building': building,
        'floor': floor,
        'notes': notes,
        'lat': lat,
        'lng': lng,
        'is_default': isDefault,
      }),
    );
    if (res == null) return (ok: false, address: null, error: 'تعذر الاتصال بالخادم.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final a = decoded is Map<String, dynamic>
          ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
          : <String, dynamic>{};
      final created = LiveAddressRecord(
        id: (a['id'] ?? '').toString(),
        label: (a['label'] ?? label).toString(),
        street: (a['street'] ?? street).toString(),
        building: (a['building'] ?? building).toString(),
        floor: (a['floor'] ?? floor).toString(),
        notes: (a['notes'] ?? notes).toString(),
        lat: double.tryParse((a['lat'] ?? lat).toString()) ?? lat,
        lng: double.tryParse((a['lng'] ?? lng).toString()) ?? lng,
        isDefault: a['is_default'] == true,
      );
      _liveAddresses = [created, ..._liveAddresses];
      notifyListeners();
      return (ok: true, address: created, error: null);
    }
    return (ok: false, address: null, error: _extractError(decoded) ?? 'تعذر حفظ العنوان.');
  }

  Future<({bool ok, LiveAddressRecord? address, String? error})> updateAddress(
    String id, {
    String? label,
    String? street,
    String? building,
    String? floor,
    String? notes,
    double? lat,
    double? lng,
    bool? isDefault,
  }) async {
    final payload = <String, dynamic>{
      if (label != null) 'label': label,
      if (street != null) 'street': street,
      if (building != null) 'building': building,
      if (floor != null) 'floor': floor,
      if (notes != null) 'notes': notes,
      if (lat != null) 'lat': lat,
      if (lng != null) 'lng': lng,
      if (isDefault != null) 'is_default': isDefault,
    };
    final res = await _authorizedRequest(
      'PATCH',
      '/api/v1/regions/addresses/$id/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode(payload),
    );
    if (res == null) {
      return (ok: false, address: null, error: 'تعذر الاتصال بالخادم لتحديث العنوان.');
    }
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final a = decoded is Map<String, dynamic>
          ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
          : <String, dynamic>{};
      final updated = LiveAddressRecord(
        id: (a['id'] ?? id).toString(),
        label: (a['label'] ?? label ?? '').toString(),
        street: (a['street'] ?? street ?? '').toString(),
        building: (a['building'] ?? building ?? '').toString(),
        floor: (a['floor'] ?? floor ?? '').toString(),
        notes: (a['notes'] ?? notes ?? '').toString(),
        lat: double.tryParse((a['lat'] ?? lat ?? 33.3152).toString()) ?? 33.3152,
        lng: double.tryParse((a['lng'] ?? lng ?? 44.3661).toString()) ?? 44.3661,
        isDefault: a['is_default'] == true,
      );
      _liveAddresses = _liveAddresses.map((item) {
        if (item.id == id) return updated;
        if (updated.isDefault && item.isDefault) {
          return LiveAddressRecord(
            id: item.id,
            label: item.label,
            street: item.street,
            building: item.building,
            floor: item.floor,
            notes: item.notes,
            lat: item.lat,
            lng: item.lng,
            isDefault: false,
          );
        }
        return item;
      }).toList();
      notifyListeners();
      return (ok: true, address: updated, error: null);
    }
    return (ok: false, address: null, error: _extractError(decoded) ?? 'تعذر تحديث العنوان.');
  }

  Future<({bool ok, String? error})> setDefaultAddress(String id) async {
    final res = await updateAddress(id, isDefault: true);
    return (ok: res.ok, error: res.error);
  }

  Future<bool> deleteAddress(String id) async {
    final res = await _authorizedRequest('DELETE', '/api/v1/regions/addresses/$id/');
    if (res != null && res.statusCode >= 200 && res.statusCode < 300) {
      _liveAddresses = _liveAddresses.where((a) => a.id != id).toList();
      notifyListeners();
      return true;
    }
    return false;
  }

  /// Real self-service account deletion/deactivation via `POST /api/v1/accounts/me/delete/`.
  /// Disables account, revokes all server sessions, records AuditLog, and clears local session on 2xx.
  Future<({bool ok, String? error})> deleteMyAccount({String reason = ''}) async {
    await unregisterPushDevice();
    final res = await _authorizedRequest(
      'POST',
      '/api/v1/accounts/me/delete/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode({'confirm': true, 'reason': reason.trim()}),
    );
    if (res == null) {
      return (ok: false, error: 'تعذر الاتصال بالخادم لتنفيذ حذف الحساب.');
    }
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      _accessToken = null;
      _refreshToken = null;
      _currentUser = null;
      _liveOrders = [];
      _liveAddresses = [];
      _liveNotifications = [];
      _unreadNotificationsCount = 0;
      await _storage.deleteAll();
      notifyListeners();
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر تنفيذ حذف الحساب.');
  }

  /// Update customer profile via `PATCH /api/v1/accounts/me/`.
  Future<({bool ok, String? error})> updateProfile({
    String? fullName,
    String? email,
  }) async {
    final res = await _authorizedRequest(
      'PATCH',
      '/api/v1/accounts/me/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode({
        if (fullName != null) 'full_name': fullName.trim(),
        if (email != null) 'email': email.trim(),
      }),
    );
    if (res == null) return (ok: false, error: 'تعذر الاتصال بالخادم.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (_currentUser != null) {
        _currentUser = LiveCustomerUser(
          id: _currentUser!.id,
          fullName: fullName?.trim() ?? _currentUser!.fullName,
          phone: _currentUser!.phone,
          email: email?.trim() ?? _currentUser!.email,
          walletBalanceIqd: _currentUser!.walletBalanceIqd,
          loyaltyPoints: _currentUser!.loyaltyPoints,
        );
        await _persistUser(_currentUser!);
        notifyListeners();
      }
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر تحديث الملف الشخصي.');
  }

  /// Fetch real customer wallet balance from `/api/v1/wallets/`.
  Future<int?> fetchMyWalletBalance() async {
    final res = await _authorizedRequest('GET', '/api/v1/wallets/');
    if (res != null && res.statusCode == 200) {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      final list = decoded is Map<String, dynamic>
          ? (decoded['data'] is List
              ? decoded['data'] as List
              : (decoded['results'] is List ? decoded['results'] as List : []))
          : (decoded is List ? decoded : []);
      if (list.isNotEmpty && list.first is Map<String, dynamic>) {
        final bal = ((list.first as Map<String, dynamic>)['available_balance_iqd'] as num?)?.toInt();
        if (bal != null && _currentUser != null) {
          _currentUser = LiveCustomerUser(
            id: _currentUser!.id,
            fullName: _currentUser!.fullName,
            phone: _currentUser!.phone,
            email: _currentUser!.email,
            walletBalanceIqd: bal,
            loyaltyPoints: _currentUser!.loyaltyPoints,
          );
          await _persistUser(_currentUser!);
          notifyListeners();
        }
        return bal;
      }
    }
    return null;
  }

  /// Submit real wallet top-up request via `POST /api/v1/wallets/topups/`.
  Future<({bool ok, String? error})> submitWalletTopUp({
    required int amountIqd,
    required String method,
    required String transferReference,
    required String idempotencyKey,
  }) async {
    final res = await _authorizedRequest(
      'POST',
      '/api/v1/wallets/topups/',
      extraHeaders: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: jsonEncode({
        'amount_iqd': amountIqd,
        'method': method,
        'transfer_reference': transferReference,
      }),
    );
    if (res == null) return (ok: false, error: 'تعذر الاتصال بالخادم.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر إرسال طلب الشحن.');
  }

  /// Order chat messages via `/api/v1/messaging/orders/{orderId}/messages/`.
  Future<List<Map<String, dynamic>>> fetchOrderChatMessages(String orderId) async {
    final res = await _authorizedRequest('GET', '/api/v1/messaging/orders/$orderId/messages/');
    if (res != null && res.statusCode == 200) {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      final list = decoded is Map<String, dynamic>
          ? (decoded['data'] is List
              ? decoded['data'] as List
              : (decoded['results'] is List ? decoded['results'] as List : []))
          : (decoded is List ? decoded : []);
      return list.whereType<Map<String, dynamic>>().toList();
    }
    return const [];
  }

  Future<bool> sendOrderChatMessage(String orderId, String body) async {
    final res = await _authorizedRequest(
      'POST',
      '/api/v1/messaging/orders/$orderId/messages/',
      extraHeaders: {'Content-Type': 'application/json'},
      body: jsonEncode({'body': body.trim()}),
    );
    return res != null && res.statusCode >= 200 && res.statusCode < 300;
  }

  /// Server-side AI assistant proxy (`POST /api/v1/support/public/ai-assistant/`).
  Future<String?> askAiAssistantProxy(String message) async {
    final res = await _mutateDirect(
      'POST',
      '/api/v1/support/public/ai-assistant/',
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'message': message}),
      timeout: const Duration(seconds: 9),
    );
    if (res != null && res.statusCode == 200) {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      final data = decoded is Map<String, dynamic>
          ? (decoded['data'] as Map<String, dynamic>? ?? decoded)
          : const <String, dynamic>{};
      final reply = data['reply']?.toString().trim();
      return (reply != null && reply.isNotEmpty) ? reply : null;
    }
    return null;
  }

  Future<void> _persistUser(LiveCustomerUser u) async {
    await _storage.write(
      _kUserKey,
      jsonEncode({
        'id': u.id,
        'full_name': u.fullName,
        'phone': u.phone,
        'email': u.email,
        'wallet_balance_iqd': u.walletBalanceIqd,
        'loyalty_points': u.loyaltyPoints,
      }),
    );
  }

  Future<void> _applyAuthSession(Map<String, dynamic> data) async {
    final tokens = data['tokens'] as Map<String, dynamic>?;
    final user = data['user'] as Map<String, dynamic>?;
    _accessToken = tokens?['access']?.toString();
    _refreshToken = tokens?['refresh']?.toString();
    if (_accessToken != null && _accessToken!.isNotEmpty) {
      await _storage.write(_kAccessKey, _accessToken!);
    }
    if (_refreshToken != null && _refreshToken!.isNotEmpty) {
      await _storage.write(_kRefreshKey, _refreshToken!);
    }
    if (user != null) {
      _currentUser = LiveCustomerUser(
        id: (user['id'] ?? '').toString(),
        fullName: (user['full_name'] ?? '').toString(),
        phone: (user['phone'] ?? '').toString(),
        email: (user['email'] ?? '').toString(),
        walletBalanceIqd: (user['wallet_balance_iqd'] as num?)?.toInt() ?? 0,
        loyaltyPoints: (user['loyalty_points'] as num?)?.toInt() ?? 0,
      );
      await _persistUser(_currentUser!);
    }
    notifyListeners();
  }

  String? _extractError(dynamic decoded) {
    if (decoded is Map<String, dynamic>) {
      if (decoded['error'] is Map && decoded['error']['message'] != null) {
        return decoded['error']['message'].toString();
      }
      if (decoded['detail'] != null) return decoded['detail'].toString();
      for (final val in decoded.values) {
        if (val is List && val.isNotEmpty) return val.first.toString();
        if (val is String && val.isNotEmpty) return val;
      }
    }
    return null;
  }
}
