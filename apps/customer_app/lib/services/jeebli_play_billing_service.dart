import 'dart:async';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'jeebli_backend_service.dart';

/// Real Google Play Billing service powered by the official `in_app_purchase` plugin.
/// Queries live subscription products from Google Play Console, opens the native
/// Google Play payment sheet, and sends the real `purchaseToken` to Django for verification.
class JeebliPlayBillingService {
  JeebliPlayBillingService._();
  static final JeebliPlayBillingService instance = JeebliPlayBillingService._();

  final InAppPurchase _iap = InAppPurchase.instance;

  Future<({bool ok, String message})> purchaseSubscription({
    required String planId,
    required String productId,
  }) async {
    final cleanProductId = productId.trim();
    if (cleanProductId.isEmpty) {
      return (
        ok: false,
        message: 'معرّف المنتج في Google Play غير مضبوط من لوحة الإدارة.',
      );
    }

    final available = await _iap.isAvailable();
    if (!available) {
      return (
        ok: false,
        message: 'خدمات الفوترة لمتجر Google Play غير متوفرة على هذا الجهاز حالياً.',
      );
    }

    final ProductDetailsResponse response = await _iap.queryProductDetails({cleanProductId});
    if (response.error != null) {
      return (
        ok: false,
        message: 'تعذر الاتصال بمتجر Google Play: ${response.error!.message}',
      );
    }

    if (response.productDetails.isEmpty) {
      return (
        ok: false,
        message:
            'المنتج ($cleanProductId) غير مفعّل بعد على Google Play Console لحزمة التطبيق. تأكد من رفع التطبيق على مسار الاختبار الداخلي في Google Play Console وتفعيل الاشتراك بنفس المعرّف.',
      );
    }

    final ProductDetails product = response.productDetails.first;
    final completer = Completer<({bool ok, String message})>();
    StreamSubscription<List<PurchaseDetails>>? sub;

    sub = _iap.purchaseStream.listen(
      (List<PurchaseDetails> purchases) async {
        for (final purchase in purchases) {
          if (purchase.productID != cleanProductId) continue;

          if (purchase.status == PurchaseStatus.pending) {
            continue;
          }

          if (purchase.status == PurchaseStatus.canceled) {
            if (!completer.isCompleted) {
              completer.complete((
                ok: false,
                message: 'تم إلغاء عملية الدفع من متجر Google Play.',
              ));
            }
            return;
          }

          if (purchase.status == PurchaseStatus.error) {
            if (!completer.isCompleted) {
              completer.complete((
                ok: false,
                message:
                    'فشلت عملية الدفع عبر Google Play: ${purchase.error?.message ?? 'خطأ غير معروف'}',
              ));
            }
            return;
          }

          if (purchase.status == PurchaseStatus.purchased ||
              purchase.status == PurchaseStatus.restored) {
            final token = purchase.verificationData.serverVerificationData.trim();
            final backendRes = await JeebliBackendService.instance.subscribeJeebliPlus(
              planId: planId,
              paymentMethod: 'google_play',
              purchaseToken: token,
            );
            if (purchase.pendingCompletePurchase) {
              await _iap.completePurchase(purchase);
            }
            if (!completer.isCompleted) {
              completer.complete((ok: backendRes.ok, message: backendRes.message));
            }
            return;
          }
        }
      },
      onError: (Object err) {
        if (!completer.isCompleted) {
          completer.complete((
            ok: false,
            message: 'حدث خطأ أثناء الاتصال بخدمات Google Play: $err',
          ));
        }
      },
    );

    try {
      final launched = await _iap.buyNonConsumable(
        purchaseParam: PurchaseParam(productDetails: product),
      );
      if (!launched && !completer.isCompleted) {
        completer.complete((
          ok: false,
          message: 'تعذر فتح نافذة الدفع الرسمية لمتجر Google Play.',
        ));
      }
      return await completer.future.timeout(
        const Duration(minutes: 3),
        onTimeout: () => (
          ok: false,
          message: 'انتهت مهلة انتظار تأكيد الدفع من متجر Google Play.',
        ),
      );
    } catch (e) {
      return (
        ok: false,
        message: 'تعذر إتمام الدفع عبر Google Play: $e',
      );
    } finally {
      await sub.cancel();
    }
  }
}
