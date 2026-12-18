import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

enum RiderErrorKind {
  none,
  noInternet,
  timeout,
  serverError,
  sessionExpired,
  serverUnreachable,
  invalidCredentials,
  notRiderOrSuspended,
  unknown,
}

abstract class RiderSessionStorage {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> deleteAll();
}

class _SecureRiderStorage implements RiderSessionStorage {
  final FlutterSecureStorage _inner = const FlutterSecureStorage();
  @override
  Future<String?> read(String key) => _inner.read(key: key);
  @override
  Future<void> write(String key, String value) => _inner.write(key: key, value: value);
  @override
  Future<void> deleteAll() => _inner.deleteAll();
}

class RiderSummaryData {
  final String riderId;
  final String fullName;
  final String status;
  final bool isOnline;
  final List<String> workingAreas;
  final int heldCashIqd;
  final int cashLimitIqd;
  final int earningsIqd;
  final bool atCashLimit;
  final double riderLastLat;
  final double riderLastLng;
  final Map<String, dynamic>? activeOrder;

  const RiderSummaryData({
    required this.riderId,
    required this.fullName,
    required this.status,
    required this.isOnline,
    required this.workingAreas,
    required this.heldCashIqd,
    required this.cashLimitIqd,
    required this.earningsIqd,
    required this.atCashLimit,
    this.riderLastLat = 33.3128,
    this.riderLastLng = 44.3615,
    required this.activeOrder,
  });

  factory RiderSummaryData.fromJson(Map<String, dynamic> j) => RiderSummaryData(
        riderId: (j['rider_id'] ?? '').toString(),
        fullName: (j['full_name'] ?? '').toString(),
        status: (j['status'] ?? '').toString(),
        isOnline: j['is_online'] == true,
        workingAreas: (j['working_areas'] is List)
            ? (j['working_areas'] as List).map((e) => e.toString()).toList()
            : const [],
        heldCashIqd: (j['held_cash_iqd'] as num?)?.toInt() ?? 0,
        cashLimitIqd: (j['cash_limit_iqd'] as num?)?.toInt() ?? 150000,
        earningsIqd: (j['earnings_iqd'] as num?)?.toInt() ?? 0,
        atCashLimit: j['at_cash_limit'] == true,
        riderLastLat: (j['rider_last_lat'] as num?)?.toDouble() ?? 33.3128,
        riderLastLng: (j['rider_last_lng'] as num?)?.toDouble() ?? 44.3615,
        activeOrder: j['active_order'] is Map<String, dynamic>
            ? j['active_order'] as Map<String, dynamic>
            : null,
      );
}

class RiderApiService extends ChangeNotifier {
  static const String _kAccess = 'rider_access_token';
  static const String _kRefresh = 'rider_refresh_token';
  static const String _kDeviceId = 'jeebli_rider_device_id';
  static const String _kEnvBase = String.fromEnvironment('API_BASE_URL', defaultValue: '');

  Future<String> getOrCreateDeviceId() async {
    final existing = await _storage.read(_kDeviceId);
    if (existing != null && existing.trim().isNotEmpty) return existing.trim();
    final generated = 'rider-${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}';
    await _storage.write(_kDeviceId, generated);
    return generated;
  }

  final http.Client _client;
  final RiderSessionStorage _storage;
  final String baseUrl;
  final bool _releaseMode;

  String? _accessToken;
  String? _refreshToken;
  RiderSummaryData? _summary;
  List<Map<String, dynamic>> _availableOrders = [];
  List<Map<String, dynamic>> _orderHistory = [];
  List<Map<String, dynamic>> _notifications = [];
  bool _locationConsentGranted = false;
  bool _trackingActive = false;
  DateTime? _lastSuccessfulSyncAt;
  RiderErrorKind _lastSyncErrorKind = RiderErrorKind.none;
  int _consecutiveSyncFailures = 0;
  Map<String, dynamic>? _maintenanceData;

  Map<String, dynamic>? get maintenanceData => _maintenanceData;
  bool get isUnderMaintenance => _maintenanceData?['active'] == true;
  String get maintenanceTitle =>
      (_maintenanceData?['title'] as String?)?.trim().isNotEmpty == true
          ? (_maintenanceData!['title'] as String).trim()
          : 'نطوّر تجربتكم الآن';
  String get maintenanceMessage =>
      (_maintenanceData?['message'] as String?)?.trim().isNotEmpty == true
          ? (_maintenanceData!['message'] as String).trim()
          : 'نظام جيبلي قيد الصيانة مؤقتاً لإجراء تحسينات تليق بكم. نعود إليكم قريباً بتجربة أسرع وأجمل.';
  String get maintenanceEtaIso => (_maintenanceData?['eta_iso'] as String?) ?? '';
  bool get maintenanceShowCountdown => _maintenanceData?['show_countdown'] == true;

  List<Map<String, dynamic>> get orderHistory => _orderHistory;
  List<Map<String, dynamic>> get notifications => _notifications;
  int get unreadNotificationsCount => _notifications.where((n) => n['is_read'] != true).length;
  DateTime? get lastSuccessfulSyncAt => _lastSuccessfulSyncAt;
  RiderErrorKind get lastSyncErrorKind => _lastSyncErrorKind;
  bool get isConnectionHealthy => _lastSyncErrorKind == RiderErrorKind.none && _lastSuccessfulSyncAt != null;
  int get recommendedPollIntervalSeconds {
    if (_consecutiveSyncFailures >= 3) return 60;
    if (_consecutiveSyncFailures == 2) return 40;
    if (_consecutiveSyncFailures == 1) return 20;
    return (_summary?.isOnline == true) ? 10 : 30;
  }

  RiderApiService._({
    required http.Client client,
    required RiderSessionStorage storage,
    required this.baseUrl,
    required bool releaseMode,
  })  : _client = client,
        _storage = storage,
        _releaseMode = releaseMode {
    if (_releaseMode && !isValidProductionUrl(baseUrl)) {
      throw StateError('Release builds require a valid public HTTPS API_BASE_URL.');
    }
  }

  static final RiderApiService instance = RiderApiService._(
    client: http.Client(),
    storage: _SecureRiderStorage(),
    baseUrl: _resolveDefaultBaseUrl(),
    releaseMode: kReleaseMode,
  );

  factory RiderApiService.forTesting({
    required http.Client httpClient,
    required RiderSessionStorage storage,
    required String baseUrl,
    bool releaseMode = false,
  }) =>
      RiderApiService._(
        client: httpClient,
        storage: storage,
        baseUrl: baseUrl.replaceAll(RegExp(r'/$'), ''),
        releaseMode: releaseMode,
      );

  static String _resolveDefaultBaseUrl() {
    if (_kEnvBase.trim().isNotEmpty) {
      return _kEnvBase.trim().replaceAll(RegExp(r'/$'), '');
    }
    if (kReleaseMode) return 'https://api.jeebli.iq';
    return 'http://127.0.0.1:8000';
  }

  static bool isValidProductionUrl(String url) {
    final uri = Uri.tryParse(url);
    if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) return false;
    final h = uri.host.toLowerCase();
    if (h == 'localhost' ||
        h == '127.0.0.1' ||
        h.startsWith('192.168.') ||
        h.startsWith('10.') ||
        h.startsWith('100.') ||
        !h.contains('.')) {
      return false;
    }
    return true;
  }

  bool get isLoggedIn => _accessToken != null && _accessToken!.isNotEmpty;
  RiderSummaryData? get summary => _summary;
  List<Map<String, dynamic>> get availableOrders => List.unmodifiable(_availableOrders);
  bool get locationConsentGranted => _locationConsentGranted;
  bool get isLocationTrackingActive => _trackingActive;

  void setLocationConsent(bool granted) {
    _locationConsentGranted = granted;
    if (!granted) _trackingActive = false;
    notifyListeners();
  }

  Future<bool> restoreSession() async {
    final acc = await _storage.read(_kAccess);
    final ref = await _storage.read(_kRefresh);
    if (acc == null || acc.isEmpty) return false;
    _accessToken = acc;
    _refreshToken = ref;
    notifyListeners();
    final res = await fetchSummary();
    return res.ok;
  }

  /// Classify low-level network exceptions into distinct user-friendly error kinds.
  static ({RiderErrorKind kind, String message}) classifyNetworkError(Object err) {
    final s = err.toString().toLowerCase();
    if (err is TimeoutException || s.contains('timeout') || s.contains('connection refused') || s.contains('connection reset')) {
      return (
        kind: RiderErrorKind.serverUnreachable,
        message: 'الخادم غير متاح حالياً أو انتهت مهلة الاتصال. يرجى المحاولة بعد قليل.',
      );
    }
    if (s.contains('socketexception') ||
        s.contains('failed host lookup') ||
        s.contains('network is unreachable') ||
        s.contains('no address associated')) {
      return (
        kind: RiderErrorKind.noInternet,
        message: 'لا يوجد اتصال بالإنترنت. تحقق من اتصالك بالشبكة ثم أعد المحاولة.',
      );
    }
    return (
      kind: RiderErrorKind.serverUnreachable,
      message: 'تعذر الوصول إلى خادم جيبلي حالياً. تحقق من الاتصال وأعد المحاولة.',
    );
  }

  /// Query global single-source-of-truth maintenance endpoint (`GET /api/v1/support/public/maintenance/`).
  Future<bool> checkMaintenanceStatus() async {
    try {
      final res = await _client
          .get(Uri.parse('$baseUrl/api/v1/support/public/maintenance/'))
          .timeout(const Duration(seconds: 6));
      if (res.statusCode == 200 && res.bodyBytes.isNotEmpty) {
        final decoded = _tryDecodeJson(res.bodyBytes);
        final data = decoded is Map<String, dynamic>
            ? ((decoded['data'] as Map<String, dynamic>?) ?? decoded)
            : null;
        if (data != null) {
          final wasActive = isUnderMaintenance;
          _maintenanceData = data['active'] == true ? data : null;
          if (wasActive != isUnderMaintenance) notifyListeners();
          return isUnderMaintenance;
        }
      }
    } catch (_) {}
    return isUnderMaintenance;
  }

  /// Active server health check (`GET /health/ready/`) returning distinct connectivity state.
  Future<({bool ok, RiderErrorKind kind, String? message})> checkServerHealth() async {
    try {
      final res = await _client
          .get(Uri.parse('$baseUrl/health/ready/'))
          .timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        return (ok: true, kind: RiderErrorKind.none, message: null);
      }
      return (
        ok: false,
        kind: RiderErrorKind.serverUnreachable,
        message: 'الخادم غير متاح حالياً (HTTP ${res.statusCode}). يرجى المحاولة بعد قليل.',
      );
    } catch (e) {
      final c = classifyNetworkError(e);
      return (ok: false, kind: c.kind, message: c.message);
    }
  }

  Future<({bool ok, RiderErrorKind kind, String? error})> login({
    required String identifier,
    required String password,
    String pushDeviceToken = '',
    String deviceId = '',
  }) async {
    try {
      final normalizedIdentifier = identifier.trim().replaceAll(RegExp(r'[\s\-]+'), '');
      final res = await _client
          .post(
            Uri.parse('$baseUrl/api/v1/support/public/customer-login/'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'identifier': normalizedIdentifier, 'password': password}),
          )
          .timeout(const Duration(seconds: 12));
      final dynamic decoded = res.bodyBytes.isNotEmpty ? jsonDecode(utf8.decode(res.bodyBytes)) : {};
      if (res.statusCode >= 200 && res.statusCode < 300 && decoded is Map<String, dynamic>) {
        final data = (decoded['data'] as Map<String, dynamic>?) ?? decoded;
        final tokens = (data['tokens'] as Map<String, dynamic>?) ?? {};
        final acc = (tokens['access'] ?? '').toString();
        final ref = (tokens['refresh'] ?? '').toString();
        if (acc.isEmpty) {
          return (ok: false, kind: RiderErrorKind.serverUnreachable, error: 'تعذر استلام رمز الجلسة من الخادم.');
        }
        _accessToken = acc;
        _refreshToken = ref;
        await _storage.write(_kAccess, acc);
        if (ref.isNotEmpty) await _storage.write(_kRefresh, ref);
        final sum = await fetchSummary();
        if (!sum.ok) {
          await logout();
          return (
            ok: false,
            kind: RiderErrorKind.notRiderOrSuspended,
            error: 'هذا الحساب غير مسجل كمندوب فعال أو موقوف حالياً. تواصل مع إدارة جيبلي.',
          );
        }
        final resolvedToken = pushDeviceToken.trim().isNotEmpty
            ? pushDeviceToken.trim()
            : const String.fromEnvironment('FCM_TOKEN', defaultValue: '').trim();
        final resolvedDeviceId = deviceId.trim().isNotEmpty ? deviceId.trim() : await getOrCreateDeviceId();
        if (resolvedToken.length >= 12) {
          await registerPushDevice(
            token: resolvedToken,
            platform: kIsWeb ? 'WEB' : 'ANDROID',
            deviceId: resolvedDeviceId,
          );
        }
        notifyListeners();
        return (ok: true, kind: RiderErrorKind.none, error: null);
      }
      if (res.statusCode >= 500) {
        return (
          ok: false,
          kind: RiderErrorKind.serverUnreachable,
          error: 'الخادم غير متاح حالياً (${res.statusCode}). يرجى المحاولة بعد قليل.',
        );
      }
      final msg = _extractError(decoded) ?? '';
      if (msg.contains('موقوف') || msg.contains('suspended') || res.statusCode == 403) {
        return (
          ok: false,
          kind: RiderErrorKind.notRiderOrSuspended,
          error: msg.isNotEmpty ? msg : 'هذا الحساب موقوف حالياً أو لا يملك صلاحية مندوب.',
        );
      }
      return (
        ok: false,
        kind: RiderErrorKind.invalidCredentials,
        error: msg.isNotEmpty ? msg : 'بيانات الدخول غير صحيحة. تأكد من رقم الهاتف أو البريد وكلمة المرور.',
      );
    } catch (e) {
      final c = classifyNetworkError(e);
      return (ok: false, kind: c.kind, error: c.message);
    }
  }

  Future<bool> _refreshTokens() async {
    if (_refreshToken == null || _refreshToken!.isEmpty) return false;
    try {
      final res = await _client
          .post(
            Uri.parse('$baseUrl/api/v1/auth/token/refresh/'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'refresh': _refreshToken}),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final d = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
        final acc = (d['access'] ?? (d['data'] is Map ? d['data']['access'] : '') ?? '').toString();
        if (acc.isNotEmpty) {
          _accessToken = acc;
          await _storage.write(_kAccess, acc);
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  dynamic _tryDecodeJson(List<int> bytes) {
    if (bytes.isEmpty) return null;
    try {
      return jsonDecode(utf8.decode(bytes));
    } catch (_) {
      return null;
    }
  }

  ({RiderErrorKind kind, String message}) _classifyHttpFailure(http.Response res, dynamic decoded, String fallback) {
    if (res.statusCode == 401) {
      return (kind: RiderErrorKind.sessionExpired, message: 'انتهت صلاحية الجلسة — يرجى تسجيل الدخول مجدداً.');
    }
    if (res.statusCode >= 500) {
      return (kind: RiderErrorKind.serverError, message: 'خطأ في الخادم (HTTP ${res.statusCode}) — سيتم إعادة المحاولة تلقائياً.');
    }
    return (kind: RiderErrorKind.unknown, message: _extractError(decoded) ?? fallback);
  }

  Future<({http.Response? res, RiderErrorKind kind, String? error})> _authReqEx(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool retry = true,
  }) async {
    if (_accessToken == null || _accessToken!.isEmpty) {
      return (res: null, kind: RiderErrorKind.sessionExpired, error: 'انتهت صلاحية الجلسة — يرجى تسجيل الدخول مجدداً.');
    }
    final uri = Uri.parse('$baseUrl$path');
    final headers = <String, String>{
      'Authorization': 'Bearer $_accessToken',
      'Content-Type': 'application/json',
    };
    try {
      late http.Response res;
      if (method == 'GET') {
        res = await _client.get(uri, headers: headers).timeout(const Duration(seconds: 12));
      } else {
        res = await _client
            .post(uri, headers: headers, body: jsonEncode(body ?? {}))
            .timeout(const Duration(seconds: 12));
      }
      if (res.statusCode == 503) {
        final decoded503 = _tryDecodeJson(res.bodyBytes);
        if (decoded503 is Map<String, dynamic>) {
          final err = decoded503['error'];
          if (err is Map<String, dynamic> && err['code'] == 'SYSTEM_MAINTENANCE') {
            final details = err['details'];
            if (details is Map<String, dynamic> && details['maintenance'] is Map<String, dynamic>) {
              _maintenanceData = details['maintenance'] as Map<String, dynamic>;
              notifyListeners();
            }
          }
        }
      }
      if (res.statusCode == 401 && retry && await _refreshTokens()) {
        return _authReqEx(method, path, body: body, retry: false);
      }
      return (res: res, kind: RiderErrorKind.none, error: null);
    } on TimeoutException {
      return (res: null, kind: RiderErrorKind.timeout, error: 'انتهت مهلة الاتصال بالخادم (Timeout) — سيتم إعادة المحاولة تلقائياً.');
    } catch (e) {
      final s = e.toString().toLowerCase();
      if (s.contains('timeout')) {
        return (res: null, kind: RiderErrorKind.timeout, error: 'انتهت مهلة الاتصال بالخادم (Timeout) — سيتم إعادة المحاولة تلقائياً.');
      }
      return (res: null, kind: RiderErrorKind.noInternet, error: 'انقطاع في الاتصال بالخادم — تحقق من الإنترنت وأعد المحاولة.');
    }
  }

  Future<http.Response?> _authReq(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool retry = true,
  }) async {
    final r = await _authReqEx(method, path, body: body, retry: retry);
    return r.res;
  }

  Future<({bool ok, String? error})> fetchSummary() async {
    final r = await _authReqEx('GET', '/api/v1/dispatch/rider/summary/');
    if (r.res == null) {
      _lastSyncErrorKind = r.kind;
      _consecutiveSyncFailures++;
      notifyListeners();
      return (ok: false, error: r.error ?? 'انقطاع في الشبكة — تعذر تحديث حالة المندوب.');
    }
    final res = r.res!;
    final decoded = _tryDecodeJson(res.bodyBytes);
    if (res.statusCode == 200 && decoded is Map<String, dynamic>) {
      final data = (decoded['data'] as Map<String, dynamic>?) ?? decoded;
      _summary = RiderSummaryData.fromJson(data);
      _lastSuccessfulSyncAt = DateTime.now();
      _lastSyncErrorKind = RiderErrorKind.none;
      _consecutiveSyncFailures = 0;
      if (_summary?.activeOrder == null || _summary?.isOnline != true) {
        _trackingActive = false;
      } else if (_locationConsentGranted) {
        _trackingActive = true;
      }
      notifyListeners();
      return (ok: true, error: null);
    }
    final f = _classifyHttpFailure(res, decoded, 'تعذر تحميل بيانات المندوب.');
    _lastSyncErrorKind = f.kind;
    _consecutiveSyncFailures++;
    notifyListeners();
    return (ok: false, error: f.message);
  }

  Future<({bool ok, String? error})> setOnline(bool online) async {
    final r = await _authReqEx('POST', '/api/v1/dispatch/rider/availability/', body: {'is_online': online});
    if (r.res == null) return (ok: false, error: r.error ?? 'تعذر الاتصال بالخادم لتغيير حالة التوفر.');
    final res = r.res!;
    final decoded = _tryDecodeJson(res.bodyBytes);
    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (!online) {
        _trackingActive = false;
        _availableOrders = [];
      }
      await fetchSummary();
      return (ok: true, error: null);
    }
    return (ok: false, error: _classifyHttpFailure(res, decoded, 'تعذر تحديث حالة التوفر.').message);
  }

  Future<({bool ok, String? error})> fetchAvailableOrders() async {
    if (_summary?.atCashLimit == true) {
      _availableOrders = [];
      _lastSuccessfulSyncAt = DateTime.now();
      _lastSyncErrorKind = RiderErrorKind.none;
      notifyListeners();
      return (ok: true, error: null);
    }
    final r = await _authReqEx('GET', '/api/v1/dispatch/available-orders/');
    if (r.res == null) {
      _lastSyncErrorKind = r.kind;
      _consecutiveSyncFailures++;
      notifyListeners();
      return (ok: false, error: r.error ?? 'انقطاع في الشبكة — تعذر جلب العروض.');
    }
    final res = r.res!;
    final decoded = _tryDecodeJson(res.bodyBytes);
    if (res.statusCode == 200 && decoded is Map<String, dynamic>) {
      final list = decoded['data'] is List ? decoded['data'] as List : [];
      _availableOrders = list.whereType<Map<String, dynamic>>().toList();
      _lastSuccessfulSyncAt = DateTime.now();
      _lastSyncErrorKind = RiderErrorKind.none;
      _consecutiveSyncFailures = 0;
      notifyListeners();
      return (ok: true, error: null);
    }
    final f = _classifyHttpFailure(res, decoded, 'تعذر جلب العروض المتاحة.');
    _lastSyncErrorKind = f.kind;
    _consecutiveSyncFailures++;
    notifyListeners();
    return (ok: false, error: f.message);
  }

  Future<({bool ok, int? statusCode, String? error})> acceptOrder(String orderId) async {
    final res = await _authReq('POST', '/api/v1/dispatch/orders/$orderId/accept/');
    if (res == null) {
      return (ok: false, statusCode: null, error: 'انقطاع الشبكة — لم يتم قبول الطلب محلياً.');
    }
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      await fetchSummary();
      return (ok: true, statusCode: res.statusCode, error: null);
    }
    if (res.statusCode == 409) {
      return (
        ok: false,
        statusCode: 409,
        error: _extractError(decoded) ?? 'تم قبول هذا الطلب مسبقاً من قبل مندوب آخر.',
      );
    }
    return (
      ok: false,
      statusCode: res.statusCode,
      error: _extractError(decoded) ?? 'تعذر قبول الطلب.',
    );
  }

  Future<({bool ok, String? error})> rejectOrder(String orderId, {required String reason}) async {
    final res = await _authReq('POST', '/api/v1/dispatch/orders/$orderId/reject/', body: {'reason': reason.trim()});
    if (res == null) return (ok: false, error: 'تعذر الاتصال بالخادم لرفض الطلب.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      await fetchSummary();
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر رفض الطلب.');
  }

  /// True before the rider picks up the order (active map destination = Restaurant/Pickup).
  /// Automatically switches to false after PICKED_UP (active map destination = Customer/Dropoff).
  static bool isPickupStage(String status) {
    final s = status.toUpperCase();
    return s == 'RIDER_ASSIGNED' ||
        s == 'ASSIGNED' ||
        s == 'READY_FOR_PICKUP' ||
        s == 'EN_ROUTE_TO_PICKUP' ||
        s == 'ARRIVED_AT_PICKUP';
  }

  Future<({bool ok, List<Map<String, dynamic>> logs, String? error})> fetchMaskedContactLog(String orderId) async {
    final r = await _authReqEx('GET', '/api/v1/dispatch/orders/$orderId/contact/');
    if (r.res == null) return (ok: false, logs: const <Map<String, dynamic>>[], error: r.error);
    final decoded = _tryDecodeJson(r.res!.bodyBytes);
    if (r.res!.statusCode == 200 && decoded is Map<String, dynamic>) {
      final list = decoded['data'] is List ? decoded['data'] as List : const [];
      return (ok: true, logs: list.whereType<Map<String, dynamic>>().toList(), error: null);
    }
    return (ok: false, logs: const <Map<String, dynamic>>[], error: _extractError(decoded) ?? 'تعذر تحميل سجل التواصل.');
  }

  Future<({bool ok, String? error})> sendMaskedContact(
    String orderId, {
    required String target,
    required String messageType,
    String message = '',
  }) async {
    final r = await _authReqEx(
      'POST',
      '/api/v1/dispatch/orders/$orderId/contact/',
      body: {
        'target': target,
        'message_type': messageType,
        if (message.trim().isNotEmpty) 'message': message.trim(),
      },
    );
    if (r.res == null) return (ok: false, error: r.error ?? 'تعذر إرسال الإشعار بسبب انقطاع الشبكة.');
    final decoded = _tryDecodeJson(r.res!.bodyBytes);
    if (r.res!.statusCode >= 200 && r.res!.statusCode < 300) return (ok: true, error: null);
    return (ok: false, error: _classifyHttpFailure(r.res!, decoded, 'تعذر إرسال الرسالة المحمية.').message);
  }

  /// Strict forward-only transition guard matching backend ALLOWED_TRANSITIONS.
  static String? nextAllowedStatus(String currentStatus) {
    switch (currentStatus.toUpperCase()) {
      case 'RIDER_ASSIGNED':
      case 'ASSIGNED':
      case 'READY_FOR_PICKUP':
        return 'EN_ROUTE_TO_PICKUP';
      case 'EN_ROUTE_TO_PICKUP':
      case 'ARRIVED_AT_PICKUP':
        return 'PICKED_UP';
      case 'PICKED_UP':
        return 'EN_ROUTE_TO_CUSTOMER';
      case 'EN_ROUTE_TO_CUSTOMER':
      case 'OUT_FOR_DELIVERY':
        return 'DELIVERED';
      default:
        return null;
    }
  }

  Future<({bool ok, String? error})> transitionOrder(String orderId, String status, {String note = ''}) async {
    final r = await _authReqEx(
      'POST',
      '/api/v1/orders/$orderId/transition/',
      body: {'status': status, if (note.isNotEmpty) 'note': note},
    );
    if (r.res == null) return (ok: false, error: r.error ?? 'انقطاع الشبكة — لم يتم تغيير حالة الطلب محلياً.');
    final res = r.res!;
    final decoded = _tryDecodeJson(res.bodyBytes);
    if (res.statusCode >= 200 && res.statusCode < 300) {
      await fetchSummary();
      return (ok: true, error: null);
    }
    return (ok: false, error: _classifyHttpFailure(res, decoded, 'تعذر تحديث حالة الطلب.').message);
  }

  Future<({bool ok, String? error})> submitDeliveryProof(
    String orderId, {
    String proofType = 'SIGNATURE',
    bool otpVerified = false,
    String addressText = '',
  }) async {
    final res = await _authReq(
      'POST',
      '/api/v1/dispatch/orders/$orderId/proof/',
      body: {
        'task_type': 'DROPOFF',
        'proof_type': proofType,
        'otp_verified': otpVerified,
        'address_text': addressText,
      },
    );
    if (res == null) return (ok: false, error: 'تعذر إرسال إثبات التسليم.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) return (ok: true, error: null);
    return (ok: false, error: _extractError(decoded) ?? 'تعذر حفظ إثبات التسليم.');
  }

  /// Sends rider location ONLY when online + active order exists + explicit consent granted + fresh timestamp (<60s).
  Future<({bool ok, String? error})> reportLocation({
    required double lat,
    required double lng,
    DateTime? recordedAt,
  }) async {
    final active = _summary?.activeOrder;
    if (!_locationConsentGranted || active == null || _summary == null || !_summary!.isOnline) {
      _trackingActive = false;
      notifyListeners();
      return (ok: false, error: 'التتبع متوقف: يعمل الموقع فقط أثناء الاتصال ووجود طلب نشط وبإذن صريح.');
    }
    if (recordedAt != null && DateTime.now().difference(recordedAt).inSeconds > 60) {
      return (ok: false, error: 'تم تجاهل إحداثيات قديمة لضمان عدم إرسال موقع قديم كأنه حي.');
    }
    _trackingActive = true;
    notifyListeners();
    final res = await _authReq(
      'POST',
      '/api/v1/dispatch/riders/${_summary!.riderId}/location/',
      body: {'order': active['id'], 'lat': lat, 'lng': lng},
    );
    if (res == null) return (ok: false, error: 'تعذر إرسال الموقع مؤقتاً بسبب انقطاع الشبكة.');
    return (ok: res.statusCode >= 200 && res.statusCode < 300, error: null);
  }

  /// Register FCM/WebPush device token for RIDER role (push_enabled stays false until Firebase env is configured).
  Future<({bool ok, String? error})> registerPushDevice({
    required String token,
    String platform = 'ANDROID',
    String deviceId = '',
  }) async {
    final res = await _authReq(
      'POST',
      '/api/v1/notifications/devices/register/',
      body: {'token': token, 'role': 'RIDER', 'platform': platform, 'device_id': deviceId},
    );
    if (res == null) return (ok: false, error: 'تعذر تسجيل رمز الجهاز.');
    return (ok: res.statusCode >= 200 && res.statusCode < 300, error: null);
  }

  Future<({bool ok, String? error})> fetchOrderHistory() async {
    final res = await _authReq('GET', '/api/v1/orders/?page_size=30');
    if (res == null) return (ok: false, error: 'تعذر تحميل سجل الطلبات بسبب انقطاع الشبكة.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode == 200) {
      List raw = const [];
      if (decoded is Map<String, dynamic>) {
        if (decoded['results'] is List) {
          raw = decoded['results'] as List;
        } else if (decoded['data'] is List) {
          raw = decoded['data'] as List;
        } else if (decoded['data'] is Map && (decoded['data'] as Map)['results'] is List) {
          raw = (decoded['data'] as Map)['results'] as List;
        }
      } else if (decoded is List) {
        raw = decoded;
      }
      _orderHistory = raw.whereType<Map<String, dynamic>>().toList();
      notifyListeners();
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر تحميل سجل الطلبات.');
  }

  Future<({bool ok, String? error})> fetchNotifications() async {
    final res = await _authReq('GET', '/api/v1/notifications/my/');
    if (res == null) return (ok: false, error: 'تعذر تحميل الإشعارات بسبب انقطاع الشبكة.');
    final decoded = jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode == 200) {
      List raw = const [];
      if (decoded is Map<String, dynamic>) {
        if (decoded['results'] is List) {
          raw = decoded['results'] as List;
        } else if (decoded['data'] is List) {
          raw = decoded['data'] as List;
        } else if (decoded['data'] is Map && (decoded['data'] as Map)['results'] is List) {
          raw = (decoded['data'] as Map)['results'] as List;
        }
      } else if (decoded is List) {
        raw = decoded;
      }
      _notifications = raw.whereType<Map<String, dynamic>>().toList();
      notifyListeners();
      return (ok: true, error: null);
    }
    return (ok: false, error: _extractError(decoded) ?? 'تعذر تحميل الإشعارات.');
  }

  Future<({bool ok, String? error})> markNotificationRead(String notificationId) async {
    final res = await _authReq('POST', '/api/v1/notifications/my/$notificationId/read/');
    if (res == null) return (ok: false, error: 'تعذر تحديث حالة الإشعار.');
    if (res.statusCode >= 200 && res.statusCode < 300) {
      _notifications = _notifications
          .map((n) => n['id']?.toString() == notificationId ? {...n, 'is_read': true} : n)
          .toList();
      notifyListeners();
      return (ok: true, error: null);
    }
    return (ok: false, error: 'تعذر تعليم الإشعار كمقروء.');
  }

  Future<void> logout() async {
    final devId = await _storage.read(_kDeviceId) ?? '';
    try {
      await _authReq('POST', '/api/v1/notifications/devices/unregister/', body: {
        if (devId.isNotEmpty) 'device_id': devId,
      });
    } catch (_) {}
    try {
      await _authReq('POST', '/api/v1/auth/logout/', body: {'all_devices': false});
    } catch (_) {}
    _accessToken = null;
    _refreshToken = null;
    _summary = null;
    _availableOrders = [];
    _orderHistory = [];
    _notifications = [];
    _trackingActive = false;
    await _storage.deleteAll();
    notifyListeners();
  }

  String? _extractError(dynamic decoded) {
    if (decoded is Map<String, dynamic>) {
      final err = decoded['error'];
      if (err is Map<String, dynamic> && err['message'] != null) return err['message'].toString();
      if (decoded['detail'] != null) return decoded['detail'].toString();
    }
    return null;
  }
}
