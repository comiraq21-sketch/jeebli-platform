import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_cart.dart';
import '../theme/jeebli_theme.dart';

class AppliedCouponResult {
  final String code;
  final int discountAmount;

  const AppliedCouponResult({
    required this.code,
    required this.discountAmount,
  });
}

/// Validates promo codes exclusively against live CMS coupons (`content-bundle`).
class SpecialOffersCouponScreen extends StatefulWidget {
  final String? initialCode;

  const SpecialOffersCouponScreen({super.key, this.initialCode});

  @override
  State<SpecialOffersCouponScreen> createState() =>
      _SpecialOffersCouponScreenState();
}

class _SpecialOffersCouponScreenState extends State<SpecialOffersCouponScreen> {
  late final TextEditingController _couponCtrl;
  String? _error;

  @override
  void initState() {
    super.initState();
    _couponCtrl = TextEditingController(text: widget.initialCode ?? '');
    JeebliBackendService.instance.fetchContentBundle();
  }

  @override
  void dispose() {
    _couponCtrl.dispose();
    super.dispose();
  }

  void _applyCode(String raw) {
    final code = raw.trim().toUpperCase();
    if (code.isEmpty) {
      setState(() => _error = 'يرجى إدخال كود الخصم.');
      return;
    }
    final coupons = JeebliBackendService.instance.cmsCoupons;
    final match = coupons.cast<LiveCmsCouponItem?>().firstWhere(
          (c) => c != null && c.isActive && c.code.toUpperCase() == code,
          orElse: () => null,
        );
    if (match == null) {
      setState(() => _error = 'كود الخصم غير صالح أو غير متوفر حالياً.');
      return;
    }
    final subtotal = JeebliCart.instance.subtotal;
    if (subtotal < match.minOrderIqd) {
      setState(() => _error = 'الحد الأدنى لهذا الكوبون هو ${match.minOrderIqd} د.ع.');
      return;
    }
    final discount = match.discountType == 'PERCENT'
        ? ((subtotal * match.discountValue) ~/ 100)
        : match.discountValue;
    Navigator.pop(
      context,
      AppliedCouponResult(code: match.code, discountAmount: discount.clamp(0, subtotal)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: JeebliBackendService.instance,
      builder: (context, _) {
        final coupons = JeebliBackendService.instance.cmsCoupons;
        return Scaffold(
          backgroundColor: JeebliColors.pageBg,
          appBar: AppBar(
            backgroundColor: JeebliColors.navyDark,
            foregroundColor: Colors.white,
            title: const Text('أكواد الخصم', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
          ),
          body: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _couponCtrl,
                      decoration: const InputDecoration(
                        hintText: 'أدخل كود الخصم...',
                        filled: true,
                        fillColor: Colors.white,
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: JeebliColors.navyDark,
                      foregroundColor: JeebliColors.yellowBright,
                      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
                    ),
                    onPressed: () => _applyCode(_couponCtrl.text),
                    child: const Text('تطبيق', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
                  ),
                ],
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(_error!, style: const TextStyle(fontFamily: 'Cairo', color: Color(0xFFDC2626))),
              ],
              const SizedBox(height: 18),
              const Text('الكوبونات المتاحة من CMS', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              if (coupons.isEmpty)
                const Text('لا توجد كوبونات نشطة حالياً.', style: TextStyle(fontFamily: 'Cairo', color: JeebliColors.subText))
              else
                ...coupons.map(
                  (c) => Card(
                    child: ListTile(
                      title: Text(c.code, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900)),
                      subtitle: Text(
                        c.discountType == 'PERCENT' ? 'خصم ${c.discountValue}%' : 'خصم ${c.discountValue} د.ع',
                        style: const TextStyle(fontFamily: 'Cairo'),
                      ),
                      trailing: TextButton(
                        onPressed: () => _applyCode(c.code),
                        child: const Text('اختيار', style: TextStyle(fontFamily: 'Cairo')),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}
