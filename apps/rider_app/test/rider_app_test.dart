import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:rider_app/services/app_release_guard.dart';
import 'package:rider_app/services/rider_api_service.dart';
import 'package:rider_app/services/rider_navigation_controller.dart';
import 'package:rider_app/services/rider_routing_service.dart';

class _MemStorage implements RiderSessionStorage {
  final Map<String, String> data = {};
  @override
  Future<String?> read(String key) async => data[key];
  @override
  Future<void> write(String key, String value) async => data[key] = value;
  @override
  Future<void> deleteAll() async => data.clear();
}

http.Response _j(Object body, {int status = 200}) => http.Response.bytes(
      utf8.encode(jsonEncode(body)),
      status,
      headers: {'content-type': 'application/json; charset=utf-8'},
    );

void main() {
  group('Jeebli Rider App (com.jeebli.rider_app) Acceptance Tests', () {
    test('1. Release mode enforces HTTPS-only API URL and rejects local hosts', () {
      expect(RiderApiService.isValidProductionUrl('https://api.jeebli.iq'), isTrue);
      expect(RiderApiService.isValidProductionUrl('http://127.0.0.1:8000'), isFalse);
      expect(RiderApiService.isValidProductionUrl('http://desktop-clqti9o:8000'), isFalse);
      expect(
        () => RiderApiService.forTesting(
          httpClient: MockClient((_) async => _j({})),
          storage: _MemStorage(),
          baseUrl: 'http://127.0.0.1:8000',
          releaseMode: true,
        ),
        throwsStateError,
      );
    });

    test('2. Login registers Push device, 401 refreshes token silently, logout revokes device & wipes storage', () async {
      final storage = _MemStorage();
      bool registeredDevice = false;
      bool unregisteredDevice = false;
      bool refreshed = false;
      bool loggedOut = false;
      int summaryCalls = 0;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'old_acc', 'refresh': 'valid_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          summaryCalls++;
          if (summaryCalls == 2 && req.headers['Authorization'] == 'Bearer old_acc') {
            return _j({'detail': 'expired'}, status: 401);
          }
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 15000,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 32000,
              'at_cash_limit': false,
              'active_order': null,
            },
          });
        }
        if (req.url.path == '/api/v1/auth/token/refresh/') {
          refreshed = true;
          return _j({'access': 'fresh_acc'});
        }
        if (req.url.path == '/api/v1/notifications/devices/register/') {
          registeredDevice = true;
          return _j({'success': true, 'data': {'id': 'd1', 'fcm_configured': false}}, status: 201);
        }
        if (req.url.path == '/api/v1/notifications/devices/unregister/') {
          unregisteredDevice = true;
          return _j({'success': true, 'data': {'revoked': 1}});
        }
        if (req.url.path == '/api/v1/auth/logout/') {
          loggedOut = true;
          return _j({'success': true});
        }
        return _j({'success': true, 'data': {}});
      });

      final svc = RiderApiService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      final login = await svc.login(
        identifier: '+9647709990004',
        password: 'TestOnlyPassword99!',
        pushDeviceToken: 'fcm_rider_test_device_token_12345',
      );
      expect(login.ok, isTrue);
      expect(registeredDevice, isTrue);

      final sumRes = await svc.fetchSummary();
      expect(sumRes.ok, isTrue);
      expect(refreshed, isTrue);

      await svc.logout();
      expect(unregisteredDevice, isTrue);
      expect(loggedOut, isTrue);
      expect(svc.isLoggedIn, isFalse);
      expect(storage.data, isEmpty);
    });

    test('3. Atomic accept 409 conflict shows clear message without local mutation & reject sends reason', () async {
      final storage = _MemStorage();
      String? rejectReason;
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 0,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 0,
              'at_cash_limit': false,
              'active_order': null,
            },
          });
        }
        if (req.url.path == '/api/v1/dispatch/orders/ord-race/accept/') {
          return _j({'success': false, 'error': {'message': 'تم قبول هذا الطلب مسبقاً من قبل مندوب آخر.'}}, status: 409);
        }
        if (req.url.path == '/api/v1/dispatch/orders/ord-rej/reject/') {
          rejectReason = (jsonDecode(req.body) as Map)['reason']?.toString();
          return _j({'success': true, 'data': {'status': 'SEARCHING_RIDER'}});
        }
        return _j({'success': true, 'data': {}});
      });

      final svc = RiderApiService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');

      final acc = await svc.acceptOrder('ord-race');
      expect(acc.ok, isFalse);
      expect(acc.statusCode, 409);
      expect(acc.error, contains('مندوب آخر'));
      expect(svc.summary?.activeOrder, isNull);

      final rej = await svc.rejectOrder('ord-rej', reason: 'ازدحام شديد');
      expect(rej.ok, isTrue);
      expect(rejectReason, 'ازدحام شديد');
    });

    test('4. Active order location works only with consent + fresh timestamp & stops on finish/offline/logout', () async {
      final storage = _MemStorage();
      bool hasActive = true;
      bool online = true;
      int locPosts = 0;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': online,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 0,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 10000,
              'at_cash_limit': false,
              'active_order': hasActive ? {'id': 'ord-act', 'order_number': 'JB-ACT', 'status': 'EN_ROUTE_TO_CUSTOMER'} : null,
            },
          });
        }
        if (req.url.path == '/api/v1/dispatch/riders/rid-1/location/') {
          locPosts++;
          return _j({'success': true});
        }
        if (req.url.path == '/api/v1/dispatch/rider/availability/') {
          online = false;
          return _j({'success': true, 'data': {'is_online': false}});
        }
        return _j({'success': true, 'data': {}});
      });

      final svc = RiderApiService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');

      // Without consent -> refused
      expect((await svc.reportLocation(lat: 33.31, lng: 44.36)).ok, isFalse);

      // With consent + stale timestamp (>60s) -> refused
      svc.setLocationConsent(true);
      expect(
        (await svc.reportLocation(lat: 33.31, lng: 44.36, recordedAt: DateTime.now().subtract(const Duration(seconds: 90)))).ok,
        isFalse,
      );

      // With consent + fresh timestamp + active order -> succeeds
      expect((await svc.reportLocation(lat: 33.31, lng: 44.36, recordedAt: DateTime.now())).ok, isTrue);
      expect(svc.isLocationTrackingActive, isTrue);
      expect(locPosts, 1);

      // Order finishes -> tracking stops automatically
      hasActive = false;
      await svc.fetchSummary();
      expect(svc.isLocationTrackingActive, isFalse);
      expect((await svc.reportLocation(lat: 33.31, lng: 44.36, recordedAt: DateTime.now())).ok, isFalse);

      // Going offline also keeps tracking stopped
      hasActive = true;
      await svc.setOnline(false);
      expect(svc.isLocationTrackingActive, isFalse);
    });

    test('5. COD cash limit blocks new offers while allowing active order delivery & proof', () async {
      final storage = _MemStorage();
      bool availableCalled = false;
      bool proofCalled = false;
      bool deliveredCalled = false;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 160000,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 45000,
              'at_cash_limit': true,
              'active_order': {'id': 'ord-active-cap', 'order_number': 'JB-CAP', 'status': 'EN_ROUTE_TO_CUSTOMER'},
            },
          });
        }
        if (req.url.path == '/api/v1/dispatch/available-orders/') {
          availableCalled = true;
          return _j({'success': true, 'data': []});
        }
        if (req.url.path == '/api/v1/dispatch/orders/ord-active-cap/proof/') {
          proofCalled = true;
          return _j({'success': true}, status: 201);
        }
        if (req.url.path == '/api/v1/orders/ord-active-cap/transition/') {
          deliveredCalled = true;
          return _j({'success': true, 'data': {'status': 'DELIVERED'}});
        }
        return _j({'success': true, 'data': {}});
      });

      final svc = RiderApiService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');
      expect(svc.summary?.atCashLimit, isTrue);

      await svc.fetchAvailableOrders();
      expect(availableCalled, isFalse);

      // Completing active order with proof still works even at cash cap
      expect((await svc.submitDeliveryProof('ord-active-cap')).ok, isTrue);
      expect((await svc.transitionOrder('ord-active-cap', 'DELIVERED')).ok, isTrue);
      expect(proofCalled, isTrue);
      expect(deliveredCalled, isTrue);
    });

    test('6. Network failure during accept or deliver returns error without local fake success', () async {
      final storage = _MemStorage();
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 0,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 12000,
              'at_cash_limit': false,
              'active_order': null,
            },
          });
        }
        if (req.url.path.contains('/accept/') || req.url.path.contains('/transition/')) {
          throw Exception('Simulated network outage');
        }
        return _j({'success': true, 'data': {}});
      });

      final svc = RiderApiService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');

      final acc = await svc.acceptOrder('ord-net-1');
      expect(acc.ok, isFalse);
      expect(svc.summary?.activeOrder, isNull);

      final tr = await svc.transitionOrder('ord-net-1', 'DELIVERED');
      expect(tr.ok, isFalse);
    });

    test('7. Server health check & login distinguish noInternet, serverUnreachable, invalidCredentials & notRiderOrSuspended', () async {
      final storage = _MemStorage();

      // 1) No internet (SocketException)
      final noNetSvc = RiderApiService.forTesting(
        httpClient: MockClient((_) async => throw Exception('SocketException: Failed host lookup')),
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
      );
      final h1 = await noNetSvc.checkServerHealth();
      expect(h1.ok, isFalse);
      expect(h1.kind, RiderErrorKind.noInternet);

      // 2) Server unreachable (503)
      final downSvc = RiderApiService.forTesting(
        httpClient: MockClient((_) async => _j({'detail': 'unavailable'}, status: 503)),
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
      );
      final h2 = await downSvc.checkServerHealth();
      expect(h2.ok, isFalse);
      expect(h2.kind, RiderErrorKind.serverUnreachable);

      // 3) Wrong credentials (400)
      final badCredSvc = RiderApiService.forTesting(
        httpClient: MockClient((_) async => _j({'success': false, 'error': {'message': 'بيانات الدخول غير صحيحة.'}}, status: 400)),
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
      );
      final l3 = await badCredSvc.login(identifier: '+9647709990004', password: 'WrongPassword99!');
      expect(l3.ok, isFalse);
      expect(l3.kind, RiderErrorKind.invalidCredentials);

      // 4) Valid user but not an active rider (403 on summary)
      final nonRiderSvc = RiderApiService.forTesting(
        httpClient: MockClient((req) async {
          if (req.url.path == '/api/v1/support/public/customer-login/') {
            return _j({'success': true, 'data': {'tokens': {'access': 'acc', 'refresh': 'ref'}}});
          }
          if (req.url.path == '/api/v1/dispatch/rider/summary/') {
            return _j({'detail': 'Forbidden'}, status: 403);
          }
          return _j({'success': true});
        }),
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
      );
      final l4 = await nonRiderSvc.login(identifier: '+9647709990005', password: 'TestOnlyPassword99!');
      expect(l4.ok, isFalse);
      expect(l4.kind, RiderErrorKind.notRiderOrSuspended);
      expect(nonRiderSvc.isLoggedIn, isFalse);
    });

    test('8. Order history, notifications, mark-read, and push device register/unregister work cleanly', () async {
      final storage = _MemStorage();
      bool deviceRegistered = false;
      bool deviceUnregistered = false;
      bool markedRead = false;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 0,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 12000,
              'at_cash_limit': false,
              'active_order': null,
            },
          });
        }
        if (req.url.path == '/api/v1/orders/') {
          return _j({'results': [{'id': 'o1', 'order_number': 'JB-HIST-1', 'status': 'DELIVERED', 'total_iqd': 15000}]});
        }
        if (req.url.path == '/api/v1/notifications/my/') {
          return _j({'results': [{'id': 'n1', 'title': 'عرض جديد', 'body': 'طلب متاح', 'is_read': false}]});
        }
        if (req.url.path == '/api/v1/notifications/my/n1/read/') {
          markedRead = true;
          return _j({'success': true});
        }
        if (req.url.path == '/api/v1/notifications/devices/register/') {
          deviceRegistered = true;
          return _j({'success': true});
        }
        if (req.url.path == '/api/v1/notifications/devices/unregister/') {
          deviceUnregistered = true;
          return _j({'success': true});
        }
        return _j({'success': true});
      });

      final svc = RiderApiService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');
      expect((await svc.registerPushDevice(token: 'fcm-test-token-1', platform: 'ANDROID', deviceId: 'dev-1')).ok, isTrue);
      expect(deviceRegistered, isTrue);

      expect((await svc.fetchOrderHistory()).ok, isTrue);
      expect(svc.orderHistory.length, 1);
      expect(svc.orderHistory.first['order_number'], 'JB-HIST-1');

      expect((await svc.fetchNotifications()).ok, isTrue);
      expect(svc.unreadNotificationsCount, 1);
      expect((await svc.markNotificationRead('n1')).ok, isTrue);
      expect(markedRead, isTrue);
      expect(svc.unreadNotificationsCount, 0);

      await svc.logout();
      expect(deviceUnregistered, isTrue);
      expect(svc.orderHistory, isEmpty);
      expect(svc.notifications, isEmpty);
    });

    test('9. fetchAvailableOrders distinguishes timeout, HTTP 500 HTML server error, 401 session expired & updates backoff/sync', () async {
      final storage = _MemStorage();
      int mode = 0; // 0=500 HTML, 1=timeout, 2=401, 3=200 OK

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 0,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 0,
              'at_cash_limit': false,
              'active_order': null,
            },
          });
        }
        if (req.url.path == '/api/v1/dispatch/available-orders/') {
          if (mode == 0) return http.Response('<html><body>500 Server Error</body></html>', 500);
          if (mode == 1) throw TimeoutException('request timed out');
          if (mode == 2) return _j({'detail': 'Token expired'}, status: 401);
          return _j({'success': true, 'data': [{'id': 'o9', 'order_number': 'JB-LIVE-9', 'total_iqd': 9500}]});
        }
        if (req.url.path == '/api/v1/auth/token/refresh/') {
          return _j({'detail': 'Invalid refresh'}, status: 401);
        }
        return _j({'success': true});
      });

      final svc = RiderApiService.forTesting(httpClient: client, storage: storage, baseUrl: 'https://api.jeebli.iq', releaseMode: true);
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');

      // HTTP 500 HTML -> serverError (no FormatException crash!) & backoff increases
      mode = 0;
      final r500 = await svc.fetchAvailableOrders();
      expect(r500.ok, isFalse);
      expect(svc.lastSyncErrorKind, RiderErrorKind.serverError);
      expect(svc.recommendedPollIntervalSeconds, 20);

      // TimeoutException -> timeout & backoff increases
      mode = 1;
      final rTo = await svc.fetchAvailableOrders();
      expect(rTo.ok, isFalse);
      expect(svc.lastSyncErrorKind, RiderErrorKind.timeout);
      expect(svc.recommendedPollIntervalSeconds, 40);

      // 401 after refresh fail -> sessionExpired
      mode = 2;
      final r401 = await svc.fetchAvailableOrders();
      expect(r401.ok, isFalse);
      expect(svc.lastSyncErrorKind, RiderErrorKind.sessionExpired);

      // 200 OK -> healthy, backoff resets to 10s, lastSuccessfulSyncAt set
      mode = 3;
      final rOk = await svc.fetchAvailableOrders();
      expect(rOk.ok, isTrue);
      expect(svc.isConnectionHealthy, isTrue);
      expect(svc.recommendedPollIntervalSeconds, 10);
      expect(svc.lastSuccessfulSyncAt, isNotNull);
      expect(svc.availableOrders.length, 1);
    });

    test('10. Forward-only transition guard enforces strict sequence & blocks skipping stages', () {
      expect(RiderApiService.nextAllowedStatus('RIDER_ASSIGNED'), 'EN_ROUTE_TO_PICKUP');
      expect(RiderApiService.nextAllowedStatus('EN_ROUTE_TO_PICKUP'), 'PICKED_UP');
      expect(RiderApiService.nextAllowedStatus('ARRIVED_AT_PICKUP'), 'PICKED_UP');
      expect(RiderApiService.nextAllowedStatus('PICKED_UP'), 'EN_ROUTE_TO_CUSTOMER');
      expect(RiderApiService.nextAllowedStatus('EN_ROUTE_TO_CUSTOMER'), 'DELIVERED');
      expect(RiderApiService.nextAllowedStatus('DELIVERED'), isNull);
    });

    test('11. Stage destination switches automatically from Pickup to Customer after PICKED_UP & masked contact logs', () async {
      expect(RiderApiService.isPickupStage('RIDER_ASSIGNED'), isTrue);
      expect(RiderApiService.isPickupStage('EN_ROUTE_TO_PICKUP'), isTrue);
      expect(RiderApiService.isPickupStage('ARRIVED_AT_PICKUP'), isTrue);
      expect(RiderApiService.isPickupStage('PICKED_UP'), isFalse);
      expect(RiderApiService.isPickupStage('EN_ROUTE_TO_CUSTOMER'), isFalse);

      final storage = _MemStorage();
      final sentLogs = <Map<String, dynamic>>[];
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _j({'success': true, 'data': {'tokens': {'access': 'r_acc', 'refresh': 'r_ref'}}});
        }
        if (req.url.path == '/api/v1/dispatch/rider/summary/') {
          return _j({
            'success': true,
            'data': {
              'rider_id': 'rid-1',
              'full_name': 'TEST مندوب',
              'status': 'ACTIVE',
              'is_online': true,
              'working_areas': ['المنصور'],
              'held_cash_iqd': 11500,
              'cash_limit_iqd': 150000,
              'earnings_iqd': 2000,
              'at_cash_limit': false,
              'active_order': null,
            },
          });
        }
        if (req.url.path == '/api/v1/dispatch/orders/ord-1/contact/' && req.method == 'POST') {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          sentLogs.add({'id': 'c1', 'target': body['target'], 'message_type': body['message_type'], 'message': 'وصل المندوب'});
          return _j({'success': true, 'data': sentLogs.last});
        }
        if (req.url.path == '/api/v1/dispatch/orders/ord-1/contact/' && req.method == 'GET') {
          return _j({'success': true, 'data': sentLogs});
        }
        return _j({'success': true});
      });

      final svc = RiderApiService.forTesting(httpClient: client, storage: storage, baseUrl: 'https://api.jeebli.iq', releaseMode: true);
      await svc.login(identifier: '+9647709990004', password: 'TestOnlyPassword99!');
      final sendRes = await svc.sendMaskedContact('ord-1', target: 'CUSTOMER', messageType: 'ARRIVED_DROPOFF');
      expect(sendRes.ok, isTrue);
      final logRes = await svc.fetchMaskedContactLog('ord-1');
      expect(logRes.ok, isTrue);
      expect(logRes.logs.length, 1);
      expect(logRes.logs.first['target'], 'CUSTOMER');
    });

    test('12. Road routing parses OSRM polyline & Arabic turn-by-turn, detects >80m deviation & caches offline', () async {
      bool failNet = false;
      final client = MockClient((req) async {
        if (failNet) throw Exception('offline');
        return _j({
          'code': 'Ok',
          'routes': [
            {
              'distance': 1450.0,
              'duration': 210.0,
              'geometry': {
                'type': 'LineString',
                'coordinates': [
                  [44.3615, 33.3128],
                  [44.3640, 33.3140],
                  [44.3661, 33.3152],
                ],
              },
              'legs': [
                {
                  'steps': [
                    {'distance': 260.0, 'name': 'شارع 14 رمضان', 'maneuver': {'type': 'depart', 'modifier': 'straight'}},
                    {'distance': 400.0, 'name': 'شارع المنصور', 'maneuver': {'type': 'turn', 'modifier': 'right'}},
                  ],
                },
              ],
            },
          ],
        });
      });

      final router = RiderRoutingService.forTesting(client);
      const orig = LatLng(33.3128, 44.3615);
      const dest = LatLng(33.3152, 44.3661);
      final r1 = await router.fetchRoadRoute(origin: orig, destination: dest, forceRefresh: true);
      expect(r1.isRoadRoute, isTrue);
      expect(r1.isCachedFallback, isFalse);
      expect(r1.polylinePoints.length, 3);
      expect(r1.nextTurnInstructionAr, contains('انعطف يميناً'));
      expect(r1.nextTurnInstructionAr, contains('شارع المنصور'));

      // On-route check vs off-route (>80m) check
      expect(RiderRoutingService.isOffRoute(const LatLng(33.3140, 44.3640), r1.polylinePoints), isFalse);
      expect(RiderRoutingService.isOffRoute(const LatLng(33.3200, 44.3750), r1.polylinePoints), isTrue);

      // Network offline -> retains last cached road route cleanly
      failNet = true;
      final rOffline = await router.fetchRoadRoute(origin: orig, destination: dest, forceRefresh: true);
      expect(rOffline.isRoadRoute, isTrue);
      expect(rOffline.isCachedFallback, isTrue);
      expect(rOffline.polylinePoints.length, 3);
    });

    test('13. splitRouteProgress trims completed road behind rider & keeps active remaining road ahead', () {
      const pts = [
        LatLng(33.3128, 44.3615),
        LatLng(33.3135, 44.3630),
        LatLng(33.3145, 44.3645),
        LatLng(33.3152, 44.3661),
      ];
      final split = RiderRoutingService.splitRouteProgress(const LatLng(33.3136, 44.3631), pts);
      expect(split.completed.length, 2);
      expect(split.remaining.length, greaterThanOrEqualTo(3));
      expect(split.remaining.last, const LatLng(33.3152, 44.3661));
    });

    test('14. Unified NavigationState updates distance/ETA live on GPS move & invalidates route on PICKED_UP stage switch', () async {
      int routeCalls = 0;
      final client = MockClient((req) async {
        routeCalls++;
        return _j({
          'code': 'Ok',
          'routes': [
            {
              'distance': routeCalls == 1 ? 1200.0 : 2400.0,
              'duration': routeCalls == 1 ? 180.0 : 360.0,
              'geometry': {
                'type': 'LineString',
                'coordinates': routeCalls == 1
                    ? [
                        [44.3615, 33.3128],
                        [44.3635, 33.3138],
                        [44.3661, 33.3152],
                      ]
                    : [
                        [44.3661, 33.3152],
                        [44.3600, 33.3100],
                        [44.3550, 33.3050],
                      ],
              },
              'legs': [
                {
                  'steps': [
                    {'distance': 200.0, 'name': 'شارع 14 رمضان', 'maneuver': {'type': 'depart', 'modifier': 'straight'}},
                    {'distance': 300.0, 'name': routeCalls == 1 ? 'شارع المطعم' : 'شارع العميل', 'maneuver': {'type': 'turn', 'modifier': 'right'}},
                  ],
                },
              ],
            },
          ],
        });
      });

      final nav = RiderNavigationController.forTesting(RiderRoutingService.forTesting(client));
      // 1. Sync Pickup stage active order
      nav.syncActiveOrder({
        'id': 'ord-live-1',
        'order_number': 'JB-NAV-1',
        'status': 'EN_ROUTE_TO_PICKUP',
        'store_name': 'TEST مطعم',
        'pickup_lat': 33.3152,
        'pickup_lng': 44.3661,
        'dropoff_lat': 33.3050,
        'dropoff_lng': 44.3550,
        'dropoff_address_snapshot': {'address_text': 'TEST المنصور'},
      });
      expect(nav.state.isPickupStage, isTrue);

      // 2. First GPS fix -> triggers road route calculation
      nav.onGpsFix(lat: 33.3128, lng: 44.3615, accuracyMeters: 12, heading: 45, speedMps: 6);
      await Future<void>.delayed(const Duration(milliseconds: 120));
      expect(nav.state.hasValidRoadRoute, isTrue);
      expect(nav.state.nextTurnInstructionAr, contains('شارع المطعم'));
      final kmBeforeMove = nav.state.remainingDistanceKm!;

      // 3. Second GPS fix closer along road -> remaining distance decreases live & completed trail grows
      nav.onGpsFix(lat: 33.3139, lng: 44.3636, accuracyMeters: 10, heading: 48, speedMps: 7);
      expect(nav.state.remainingDistanceKm!, lessThan(kmBeforeMove));
      expect(nav.state.completedPolyline.length, greaterThanOrEqualTo(2));

      // 4. Stage switches to PICKED_UP -> immediately invalidates old Pickup route & recalculates to Customer
      nav.syncActiveOrder({
        'id': 'ord-live-1',
        'order_number': 'JB-NAV-1',
        'status': 'PICKED_UP',
        'store_name': 'TEST مطعم',
        'pickup_lat': 33.3152,
        'pickup_lng': 44.3661,
        'dropoff_lat': 33.3050,
        'dropoff_lng': 44.3550,
        'dropoff_address_snapshot': {'address_text': 'TEST المنصور'},
      });
      expect(nav.state.isPickupStage, isFalse);
      await Future<void>.delayed(const Duration(milliseconds: 120));
      expect(nav.state.hasValidRoadRoute, isTrue);
      expect(nav.state.nextTurnInstructionAr, contains('شارع العميل'));
      nav.stopNavigation();
    });

    test('15. Routing failure shows approximate dashed fallback with explicit error & clears stale turn/distance', () async {
      final client = MockClient((_) async => throw Exception('no internet'));
      final nav = RiderNavigationController.forTesting(RiderRoutingService.forTesting(client));
      nav.syncActiveOrder({
        'id': 'ord-off-1',
        'order_number': 'JB-OFF-1',
        'status': 'EN_ROUTE_TO_CUSTOMER',
        'pickup_lat': 33.3152,
        'pickup_lng': 44.3661,
        'dropoff_lat': 33.3050,
        'dropoff_lng': 44.3550,
        'dropoff_address_snapshot': {'address_text': 'TEST المنصور'},
      });
      nav.onGpsFix(lat: 33.3128, lng: 44.3615, accuracyMeters: 15, heading: 0, speedMps: 0);
      await Future<void>.delayed(const Duration(milliseconds: 120));
      expect(nav.state.hasValidRoadRoute, isFalse);
      expect(nav.state.isApproximateFallback, isTrue);
      expect(nav.state.routingErrorMessage, isNotNull);
      expect(nav.state.nextTurnInstructionAr, contains('مسار تقريبي'));
      nav.stopNavigation();
    });

    test('16. Baghdad UTC+3 display conversion & speed sanity check (zero when stopped, rejects stale speed)', () {
      // UTC 16:12:25Z -> Asia/Baghdad 19:12:25
      final utcTime = DateTime.utc(2026, 12, 17, 16, 12, 25);
      expect(NavigationState.formatBaghdadTime(utcTime), '19:12:25');

      final nav = RiderNavigationController.forTesting(RiderRoutingService.forTesting(MockClient((_) async => _j({}))));
      final t0 = DateTime.utc(2026, 12, 17, 16, 0, 0);
      nav.onGpsFix(lat: 33.3128, lng: 44.3615, accuracyMeters: 10, heading: 90, speedMps: 0, measuredAt: t0);
      expect(nav.state.speedKmh, 0.0);

      // Stationary (<4m displacement) with stale sensor speed 12 m/s -> rejected & clamped to 0 km/h!
      nav.onGpsFix(lat: 33.31281, lng: 44.36151, accuracyMeters: 10, heading: 90, speedMps: 12.0, measuredAt: t0.add(const Duration(seconds: 5)));
      expect(nav.state.speedKmh, 0.0);

      // Real movement (~100m in 10s = ~36 km/h) -> realistic non-zero speed reported!
      nav.onGpsFix(lat: 33.3137, lng: 44.3615, accuracyMeters: 8, heading: 0, speedMps: 10.0, measuredAt: t0.add(const Duration(seconds: 15)));
      expect(nav.state.speedKmh, greaterThan(20.0));
      expect(nav.state.speedKmh, lessThan(60.0));
      nav.stopNavigation();
    });

    test('17. AppReleaseGuard enforces min_supported_version & redacts sensitive crash data', () {
      expect(AppReleaseGuard.isUpdateRequired(minSupported: '1.0.0', current: '1.0.0'), isFalse);
      expect(AppReleaseGuard.isUpdateRequired(minSupported: '1.1.0', current: '1.0.0'), isTrue);
      expect(AppReleaseGuard.isUpdateRequired(minSupported: '1.0.0', current: '1.0.0', forceFlag: true), isTrue);

      final clean = AppReleaseGuard.sanitizeCrashReport(
        'Error Bearer eyJfake.jwt phone=+9647701112222 at 33.312845,44.361522 token=abc123',
      );
      expect(clean, isNot(contains('eyJfake')));
      expect(clean, isNot(contains('7701112222')));
      expect(clean, isNot(contains('33.312845')));
      expect(clean, isNot(contains('abc123')));
    });
  });
}
