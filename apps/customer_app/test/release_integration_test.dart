import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:customer_app/services/app_release_guard.dart';
import 'package:customer_app/services/jeebli_backend_service.dart';
import 'package:customer_app/state/jeebli_cart.dart';
import 'package:customer_app/state/jeebli_favorites.dart';

class _InMemorySessionStorage implements JeebliSessionStorage {
  final Map<String, String> data = {};

  @override
  Future<String?> read(String key) async => data[key];

  @override
  Future<void> write(String key, String value) async {
    data[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    data.remove(key);
  }

  @override
  Future<void> deleteAll() async {
    data.clear();
  }
}

http.Response _jsonResp(Object body, {int status = 200}) {
  return http.Response.bytes(
    utf8.encode(jsonEncode(body)),
    status,
    headers: {'content-type': 'application/json; charset=utf-8'},
  );
}

void main() {
  group('Jeebli Customer App Release Readiness Tests', () {
    test('1. Release mode enforces HTTPS-only API URL and rejects local hosts', () {
      expect(JeebliBackendService.isValidProductionUrl('https://api.jeebli.iq'), isTrue);
      expect(JeebliBackendService.isValidProductionUrl('http://api.jeebli.iq'), isFalse);
      expect(JeebliBackendService.isValidProductionUrl('http://127.0.0.1:8000'), isFalse);
      expect(JeebliBackendService.isValidProductionUrl('http://192.168.1.6:8000'), isFalse);
      expect(JeebliBackendService.isValidProductionUrl('http://desktop-clqti9o:8000'), isFalse);
      expect(JeebliBackendService.isValidProductionUrl('https://100.83.125.100:8000'), isFalse);

      expect(
        () => JeebliBackendService.forTesting(
          httpClient: MockClient((_) async => _jsonResp({})),
          storage: _InMemorySessionStorage(),
          baseUrl: 'http://127.0.0.1:8000',
          releaseMode: true,
        ),
        throwsStateError,
      );
    });

    test('2. Login persists session in secure storage and survives app restart', () async {
      final storage = _InMemorySessionStorage();
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'acc_test_1', 'refresh': 'ref_test_1'},
              'user': {
                'id': 'u-test-1',
                'full_name': 'TEST عميل تجريبي',
                'phone': '+9647709990005',
                'email': 'test.customer@test.jeebli.local',
                'wallet_balance_iqd': 100000,
                'loyalty_points': 50,
              },
            },
          });
        }
        if (req.url.path == '/api/v1/accounts/me/') {
          return _jsonResp({
            'success': true,
            'data': {
              'id': 'u-test-1',
              'full_name': 'TEST عميل تجريبي',
              'phone': '+9647709990005',
              'email': 'test.customer@test.jeebli.local',
            },
          });
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc1 = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      final loginRes = await svc1.loginCustomer(
        identifier: '+9647709990005',
        password: 'TestOnlyPassword99!',
      );
      expect(loginRes.ok, isTrue);
      expect(svc1.isLoggedIn, isTrue);
      expect(storage.data.isNotEmpty, isTrue);

      // Simulate full app restart with a new service instance reading the same secure storage
      final svc2 = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      expect(svc2.isLoggedIn, isFalse);
      final restored = await svc2.restoreSession();
      expect(restored, isTrue);
      expect(svc2.isLoggedIn, isTrue);
      expect(svc2.currentUser?.phone, '+9647709990005');
    });

    test('3. Silent 401 token refresh retries authorized request automatically', () async {
      final storage = _InMemorySessionStorage();
      int ordersCalls = 0;
      int refreshCalls = 0;
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'expired_acc', 'refresh': 'valid_ref'},
              'user': {'id': 'u1', 'full_name': 'TEST', 'phone': '+9647709990005'},
            },
          });
        }
        if (req.url.path == '/api/v1/orders/') {
          ordersCalls++;
          if (req.headers['Authorization'] == 'Bearer expired_acc') {
            return _jsonResp({'detail': 'Token expired'}, status: 401);
          }
          return _jsonResp({
            'success': true,
            'data': [
              {'id': 'ord-1', 'order_number': 'JB-TEST-001', 'store_name': 'TEST', 'status': 'CREATED', 'total_iqd': 10000, 'created_at': '2026-12-16T00:00:00Z'},
            ],
          });
        }
        if (req.url.path == '/api/v1/auth/token/refresh/') {
          refreshCalls++;
          return _jsonResp({'access': 'fresh_acc', 'refresh': 'fresh_ref'});
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.loginCustomer(identifier: '+9647709990005', password: 'TestOnlyPassword99!');
      expect(refreshCalls, greaterThanOrEqualTo(1));
      expect(ordersCalls, greaterThanOrEqualTo(2));
      expect(svc.liveOrders.length, 1);
      expect(svc.liveOrders.first.orderNumber, 'JB-TEST-001');
    });

    test('4. Create order with identical Idempotency-Key creates only once on retry', () async {
      final storage = _InMemorySessionStorage();
      final seenKeys = <String, Map<String, dynamic>>{};
      int createdCount = 0;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'acc_ok', 'refresh': 'ref_ok'},
              'user': {'id': 'u1', 'full_name': 'TEST', 'phone': '+9647709990005'},
            },
          });
        }
        if (req.url.path == '/api/v1/orders/' && req.method == 'POST') {
          final key = req.headers['Idempotency-Key'] ?? '';
          expect(key, 'chk-test-idem-001');
          if (!seenKeys.containsKey(key)) {
            createdCount++;
            seenKeys[key] = {
              'id': 'ord-idem-1',
              'order_number': 'JB-IDEM-1001',
              'store_name': 'TEST مطعم الاختبار',
              'status': 'CREATED',
              'total_iqd': 10500,
              'created_at': '2026-12-16T00:00:00Z',
            };
            return _jsonResp({'success': true, 'data': seenKeys[key]}, status: 201);
          }
          return _jsonResp({'success': true, 'data': seenKeys[key]}, status: 200);
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.loginCustomer(identifier: '+9647709990005', password: 'TestOnlyPassword99!');

      final r1 = await svc.createOrder(
        orderType: 'PARTNER_STORE',
        branchId: 'br-1',
        items: [{'item_name_snapshot': 'TEST برغر', 'quantity': 1, 'unit_price_iqd': 8000}],
        dropoffAddressSnapshot: {'address_text': 'TEST شارع الاختبار'},
        paymentMethod: 'COD',
        idempotencyKey: 'chk-test-idem-001',
      );
      final r2 = await svc.createOrder(
        orderType: 'PARTNER_STORE',
        branchId: 'br-1',
        items: [{'item_name_snapshot': 'TEST برغر', 'quantity': 1, 'unit_price_iqd': 8000}],
        dropoffAddressSnapshot: {'address_text': 'TEST شارع الاختبار'},
        paymentMethod: 'COD',
        idempotencyKey: 'chk-test-idem-001',
      );

      expect(r1.ok, isTrue);
      expect(r2.ok, isTrue);
      expect(r1.order?.orderNumber, 'JB-IDEM-1001');
      expect(r2.order?.orderNumber, 'JB-IDEM-1001');
      expect(createdCount, 1);
      expect(svc.liveOrders.length, 1);
    });

    test('5. Network failure during order creation returns error and preserves cart (no fake success)', () async {
      final storage = _InMemorySessionStorage();
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'acc_ok', 'refresh': 'ref_ok'},
              'user': {'id': 'u1', 'full_name': 'TEST', 'phone': '+9647709990005'},
            },
          });
        }
        if (req.url.path == '/api/v1/orders/' && req.method == 'POST') {
          throw Exception('Simulated network outage');
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.loginCustomer(identifier: '+9647709990005', password: 'TestOnlyPassword99!');

      final cart = JeebliCart.instance;
      cart.clear();
      cart.addItem(
        restaurant: 'TEST مطعم الاختبار',
        id: 'p1',
        name: 'TEST برغر كلاسيك',
        notes: 'حجم كبير',
        unitPrice: 8000,
        image: '',
      );
      expect(cart.items.length, 1);

      final res = await svc.createOrder(
        orderType: 'PARTNER_STORE',
        branchId: 'br-1',
        items: [{'item_name_snapshot': 'TEST برغر كلاسيك', 'quantity': 1, 'unit_price_iqd': 8000}],
        dropoffAddressSnapshot: {'address_text': 'TEST عنوان'},
        idempotencyKey: 'chk-net-fail-1',
      );
      expect(res.ok, isFalse);
      expect(res.order, isNull);
      expect(res.error, isNotNull);
      // Cart must NOT be cleared on network failure
      expect(cart.items.length, 1);
      cart.clear();
    });

    test('6. Addresses CRUD and Favorites toggle work cleanly', () async {
      final storage = _InMemorySessionStorage();
      final addrs = <Map<String, dynamic>>[];
      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'acc_ok', 'refresh': 'ref_ok'},
              'user': {'id': 'u1', 'full_name': 'TEST', 'phone': '+9647709990005'},
            },
          });
        }
        if (req.url.path == '/api/v1/regions/addresses/' && req.method == 'POST') {
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          final item = {'id': 'addr-1', ...body};
          addrs.add(item);
          return _jsonResp({'success': true, 'data': item}, status: 201);
        }
        if (req.url.path == '/api/v1/regions/addresses/' && req.method == 'GET') {
          return _jsonResp({'success': true, 'data': addrs});
        }
        if (req.url.path == '/api/v1/regions/addresses/addr-1/' && req.method == 'DELETE') {
          addrs.clear();
          return http.Response('', 204);
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.loginCustomer(identifier: '+9647709990005', password: 'TestOnlyPassword99!');

      final created = await svc.createAddress(label: 'TEST المنزل', street: 'TEST شارع 1');
      expect(created.ok, isTrue);
      expect(svc.liveAddresses.length, 1);
      final deleted = await svc.deleteAddress('addr-1');
      expect(deleted, isTrue);
      expect(svc.liveAddresses, isEmpty);

      final favs = JeebliFavorites.instance;
      const favEntry = FavoriteEntry(
        id: 'store-test-1',
        kind: FavoriteKind.restaurant,
        title: 'TEST مطعم الاختبار',
        subtitle: 'مطاعم',
        rating: '4.8',
        deliveryTime: '25 د',
        deliveryFee: '2500 د.ع',
        image: '',
      );
      favs.setFavorite(favEntry, true);
      expect(favs.contains('store-test-1'), isTrue);
      favs.setFavorite(favEntry, false);
      expect(favs.contains('store-test-1'), isFalse);
    });

    test('7. Wallet balance fetch, top-up submission, tracking, notifications & logout wipe', () async {
      final storage = _InMemorySessionStorage();
      bool logoutCalled = false;
      String? topupIdemKey;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'acc_ok', 'refresh': 'ref_ok'},
              'user': {'id': 'u1', 'full_name': 'TEST', 'phone': '+9647709990005', 'wallet_balance_iqd': 50000},
            },
          });
        }
        if (req.url.path == '/api/v1/wallets/') {
          return _jsonResp({'success': true, 'data': [{'id': 'w1', 'available_balance_iqd': 120000}]});
        }
        if (req.url.path == '/api/v1/wallets/topups/' && req.method == 'POST') {
          topupIdemKey = req.headers['Idempotency-Key'];
          return _jsonResp({'success': true, 'data': {'id': 'tu-1', 'status': 'PENDING'}}, status: 201);
        }
        if (req.url.path == '/api/v1/orders/ord-1/' && req.method == 'GET') {
          return _jsonResp({'success': true, 'data': {'id': 'ord-1', 'order_number': 'JB-900', 'status': 'EN_ROUTE_TO_CUSTOMER'}});
        }
        if (req.url.path == '/api/v1/notifications/my/' && req.method == 'GET') {
          return _jsonResp({
            'success': true,
            'data': {
              'unread_count': 1,
              'items': [{'id': 'n1', 'title_ar': 'TEST إشعار', 'body_ar': 'تم قبول طلبك', 'is_read': false}],
            },
          });
        }
        if (req.url.path == '/api/v1/notifications/my/n1/read/' && req.method == 'POST') {
          return _jsonResp({'success': true});
        }
        if (req.url.path == '/api/v1/auth/logout/' && req.method == 'POST') {
          logoutCalled = true;
          return _jsonResp({'success': true});
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.loginCustomer(identifier: '+9647709990005', password: 'TestOnlyPassword99!');

      final bal = await svc.fetchMyWalletBalance();
      expect(bal, 120000);
      expect(svc.currentUser?.walletBalanceIqd, 120000);

      final tu = await svc.submitWalletTopUp(
        amountIqd: 25000,
        method: 'ZAIN_CASH',
        transferReference: 'TEST-ZC-01',
        idempotencyKey: 'tu-idem-1',
      );
      expect(tu.ok, isTrue);
      expect(topupIdemKey, 'tu-idem-1');

      final detail = await svc.fetchOrderDetail('ord-1');
      expect(detail?['status'], 'EN_ROUTE_TO_CUSTOMER');

      await svc.syncMyNotifications();
      expect(svc.unreadNotificationsCount, 1);
      await svc.markNotificationRead('n1');
      expect(svc.unreadNotificationsCount, 0);

      await svc.logout();
      expect(logoutCalled, isTrue);
      expect(svc.isLoggedIn, isFalse);
      expect(storage.data, isEmpty);
    });

    test('8. Address update, setDefault and self-account deletion hit real backend and wipe session', () async {
      final storage = _InMemorySessionStorage();
      bool deleteAccountCalled = false;
      bool patchCalled = false;

      final client = MockClient((req) async {
        if (req.url.path == '/api/v1/support/public/customer-login/') {
          return _jsonResp({
            'success': true,
            'data': {
              'tokens': {'access': 'acc_ok', 'refresh': 'ref_ok'},
              'user': {'id': 'u1', 'full_name': 'TEST', 'phone': '+9647709990005'},
            },
          });
        }
        if (req.url.path == '/api/v1/regions/addresses/addr-9/' && req.method == 'PATCH') {
          patchCalled = true;
          final body = jsonDecode(req.body) as Map<String, dynamic>;
          return _jsonResp({
            'success': true,
            'data': {
              'id': 'addr-9',
              'label': body['label'] ?? 'TEST محدث',
              'street': 'TEST شارع',
              'is_default': body['is_default'] ?? true,
            },
          });
        }
        if (req.url.path == '/api/v1/accounts/me/delete/' && req.method == 'POST') {
          deleteAccountCalled = true;
          return _jsonResp({'success': true, 'data': {'deleted': true, 'revoked_sessions': 1}});
        }
        return _jsonResp({'success': true, 'data': []});
      });

      final svc = JeebliBackendService.forTesting(
        httpClient: client,
        storage: storage,
        baseUrl: 'https://api.jeebli.iq',
        releaseMode: true,
      );
      await svc.loginCustomer(identifier: '+9647709990005', password: 'TestOnlyPassword99!');

      final defRes = await svc.setDefaultAddress('addr-9');
      expect(defRes.ok, isTrue);
      expect(patchCalled, isTrue);

      final delRes = await svc.deleteMyAccount(reason: 'TEST');
      expect(delRes.ok, isTrue);
      expect(deleteAccountCalled, isTrue);
      expect(svc.isLoggedIn, isFalse);
      expect(storage.data, isEmpty);
    });

    test('9. AppReleaseGuard enforces min_supported_version & redacts sensitive crash data', () {
      expect(AppReleaseGuard.isUpdateRequired(minSupported: '1.0.0', current: '1.0.0'), isFalse);
      expect(AppReleaseGuard.isUpdateRequired(minSupported: '1.2.0', current: '1.0.0'), isTrue);

      final clean = AppReleaseGuard.sanitizeCrashReport(
        'Crash Bearer eyJfake.jwt phone=07709998888 loc=33.315211,44.366199 password=secret',
      );
      expect(clean, isNot(contains('eyJfake')));
      expect(clean, isNot(contains('07709998888')));
      expect(clean, isNot(contains('33.315211')));
      expect(clean, isNot(contains('secret')));
    });
  });
}
