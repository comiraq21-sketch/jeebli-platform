import 'package:flutter/material.dart';
import '../main.dart';
import '../services/jeebli_backend_service.dart';
import '../theme/jeebli_theme.dart';

/// Real custom courier/shopping order screen wired to `POST /api/v1/orders/` with Idempotency-Key.
class StoreCourierOrderScreen extends StatefulWidget {
  final String storeName;
  final String storeAddress;
  final String storeCategory;
  final String deliveryFee;
  final String deliveryTime;
  final String? iconType;
  final String? initialNotes;

  const StoreCourierOrderScreen({
    super.key,
    required this.storeName,
    required this.storeAddress,
    required this.storeCategory,
    required this.deliveryFee,
    required this.deliveryTime,
    this.iconType,
    this.initialNotes,
  });

  @override
  State<StoreCourierOrderScreen> createState() => _StoreCourierOrderScreenState();
}

class _StoreCourierOrderScreenState extends State<StoreCourierOrderScreen> {
  late final TextEditingController _taskCtrl;
  final TextEditingController _dropoffCtrl = TextEditingController();
  bool _submitting = false;
  String? _error;
  String _idemKey = 'courier_${DateTime.now().microsecondsSinceEpoch}';

  @override
  void initState() {
    super.initState();
    _taskCtrl = TextEditingController(text: widget.initialNotes ?? '');
  }

  @override
  void dispose() {
    _taskCtrl.dispose();
    _dropoffCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitOrder() async {
    if (_submitting) return;
    final task = _taskCtrl.text.trim();
    final dropoff = _dropoffCtrl.text.trim();
    if (task.isEmpty || dropoff.isEmpty) {
      setState(() => _error = 'يرجى إدخال تفاصيل الطلب وعنوان التوصيل.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await JeebliBackendService.instance.createOrder(
        orderType: 'NON_PARTNER_PURCHASE',
        items: const [],
        pickupAddressSnapshot: {
          'store_name': widget.storeName,
          'address_text': widget.storeAddress,
        },
        dropoffAddressSnapshot: {'address_text': dropoff},
        taskDescription: '${widget.storeName}: $task',
        paymentMethod: 'COD',
        idempotencyKey: _idemKey,
      );
      if (!mounted) return;
      if (!res.ok || res.order == null) {
        setState(() => _error = res.error ?? 'تعذر إرسال طلب المندوب.');
        return;
      }
      _idemKey = 'courier_${DateTime.now().microsecondsSinceEpoch}';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('تم إنشاء طلب المندوب بنجاح #${res.order!.orderNumber}')),
      );
      CustomerMainScreen.switchToTab(2);
      Navigator.of(context).popUntil((r) => r.isFirst);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!JeebliBackendService.instance.nonPartnerPurchaseEnabled) {
      return Scaffold(
        backgroundColor: JeebliColors.pageBg,
        appBar: AppBar(
          backgroundColor: JeebliColors.navyDark,
          foregroundColor: Colors.white,
          title: Text('طلب مندوب — ${widget.storeName}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Container(
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: JeebliColors.cardBorder),
              ),
              child: const Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.storefront_outlined, size: 44, color: JeebliColors.subText),
                  SizedBox(height: 10),
                  Text(
                    'خدمة الشراء من غير الشركاء متوقفة حالياً',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w900, color: JeebliColors.navyText),
                  ),
                  SizedBox(height: 6),
                  Text(
                    'تم إيقاف طلبات الشراء من المتاجر غير الشريكة مؤقتاً من إعدادات المنصة.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: JeebliColors.subText),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: Text('طلب مندوب — ${widget.storeName}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: _taskCtrl,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: 'تفاصيل المشتريات / المهمة للمندوب',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _dropoffCtrl,
            decoration: const InputDecoration(
              labelText: 'عنوان التوصيل',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(),
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(_error!, style: const TextStyle(fontFamily: 'Cairo', color: Color(0xFFDC2626))),
          ],
          const SizedBox(height: 16),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: JeebliColors.navyDark,
              foregroundColor: JeebliColors.yellowBright,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            onPressed: _submitting ? null : _submitOrder,
            child: Text(
              _submitting ? 'جارٍ إرسال الطلب...' : 'تأكيد وإرسال طلب المندوب',
              style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}
