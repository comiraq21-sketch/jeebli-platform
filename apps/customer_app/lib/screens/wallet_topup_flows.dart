import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

class ZainCashIraqIcon extends StatelessWidget {
  final double size;
  const ZainCashIraqIcon({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: JeebliColors.navyDark,
        borderRadius: BorderRadius.circular(12),
      ),
      child: const Icon(Icons.account_balance_wallet_rounded, color: JeebliColors.yellowBright),
    );
  }
}

class DirectTransferIcon extends StatelessWidget {
  final double size;
  const DirectTransferIcon({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: const Color(0xFF0284C7),
        borderRadius: BorderRadius.circular(12),
      ),
      child: const Icon(Icons.receipt_long_rounded, color: Colors.white),
    );
  }
}

/// Real manual top-up request sheet wired to `POST /api/v1/wallets/topups/` with Idempotency-Key.
/// Never asks for ZainCash PIN or simulates an automated payment gateway.
class WalletTopUpSheet extends StatefulWidget {
  final int currentBalance;
  final ValueChanged<int> onTopUpSuccess;

  const WalletTopUpSheet({
    super.key,
    required this.currentBalance,
    required this.onTopUpSuccess,
  });

  @override
  State<WalletTopUpSheet> createState() => _WalletTopUpSheetState();
}

class _WalletTopUpSheetState extends State<WalletTopUpSheet> {
  final TextEditingController _amountCtrl = TextEditingController(text: '10000');
  final TextEditingController _refCtrl = TextEditingController();
  String _method = 'ZAIN_CASH';
  bool _submitting = false;
  String? _error;
  String _idemKey = 'topup_${DateTime.now().microsecondsSinceEpoch}';

  @override
  void dispose() {
    _amountCtrl.dispose();
    _refCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitTopUp() async {
    if (_submitting) return;
    final amount = int.tryParse(_amountCtrl.text.replaceAll(',', '').trim()) ?? 0;
    final ref = _refCtrl.text.trim();
    if (amount < 1000) {
      setState(() => _error = 'يرجى إدخال مبلغ لا يقل عن 1,000 د.ع.');
      return;
    }
    if (ref.isEmpty) {
      setState(() => _error = 'يرجى إدخال رقم مرجع التحويل للمراجعة من الإدارة.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await JeebliBackendService.instance.submitWalletTopUp(
        amountIqd: amount,
        method: _method,
        transferReference: ref,
        idempotencyKey: _idemKey,
      );
      if (!mounted) return;
      if (!res.ok) {
        setState(() => _error = res.error ?? 'تعذر إرسال طلب الشحن.');
        return;
      }
      _idemKey = 'topup_${DateTime.now().microsecondsSinceEpoch}';
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'تم إرسال طلب شحن المحفظة بنجاح وسيتم إضافة الرصيد فور اعتماد الإدارة.',
            style: TextStyle(fontFamily: 'Cairo'),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        18,
        18,
        18,
        MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              loc.tr('طلب شحن رصيد المحفظة', 'Wallet Top-Up Request'),
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 17,
                fontWeight: FontWeight.w900,
                color: JeebliColors.navyText,
              ),
            ),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: const Color(0xFFFDE68A)),
              ),
              child: const Text(
                'الشحن يتم عبر مراجعة يدوية من الإدارة (الوقت المتوقع للاعتماد: 15 إلى 60 دقيقة خلال ساعات العمل). بوابة الدفع الإلكتروني الآلي غير مفعلة حالياً ولا يوجد خصم فوري، ولا يُطلب منك إدخال رقم سري (PIN) داخل التطبيق مطلقاً.',
                style: TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFF92400E)),
              ),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: _method,
              decoration: const InputDecoration(
                labelText: 'طريقة التحويل',
                border: OutlineInputBorder(),
              ),
              items: const [
                DropdownMenuItem(value: 'ZAIN_CASH', child: Text('تحويل زين كاش (برقم مرجع)')),
                DropdownMenuItem(value: 'BANK_TRANSFER', child: Text('تحويل مصرفي')),
                DropdownMenuItem(value: 'CASH_OFFICE', child: Text('إيداع نقدي بالمكتب')),
              ],
              onChanged: (v) => setState(() => _method = v ?? 'ZAIN_CASH'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _amountCtrl,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'المبلغ (د.ع)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _refCtrl,
              decoration: const InputDecoration(
                labelText: 'رقم مرجع التحويل / الإيصال',
                border: OutlineInputBorder(),
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(_error!, style: const TextStyle(fontFamily: 'Cairo', color: Color(0xFFDC2626), fontSize: 12.5)),
            ],
            const SizedBox(height: 14),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: JeebliColors.navyDark,
                foregroundColor: JeebliColors.yellowBright,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              onPressed: _submitting ? null : _submitTopUp,
              child: Text(
                _submitting ? 'جارٍ الإرسال...' : 'إرسال طلب الشحن للمراجعة',
                style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Explicitly disabled automated ZainCash gateway (no PIN collection inside app).
class ZainCashGatewayScreen extends StatelessWidget {
  final int amount;
  final VoidCallback onPaid;

  const ZainCashGatewayScreen({
    super.key,
    required this.amount,
    required this.onPaid,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: const Text('الدفع الإلكتروني', style: TextStyle(fontFamily: 'Cairo')),
      ),
      body: const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'بوابة الدفع الإلكتروني الآلي غير مفعلة حالياً لحين اكتمال التكامل الرسمي مع مزود الدفع والـ Webhook. لا يُطلب منك إدخال رمز PIN داخل التطبيق.',
            textAlign: TextAlign.center,
            style: TextStyle(fontFamily: 'Cairo', fontSize: 14, color: JeebliColors.subText),
          ),
        ),
      ),
    );
  }
}

class WalletSupportChatScreen extends StatelessWidget {
  final int requestedAmount;
  final VoidCallback onTransferSubmitted;

  const WalletSupportChatScreen({
    super.key,
    required this.requestedAmount,
    required this.onTransferSubmitted,
  });

  @override
  Widget build(BuildContext context) {
    final backend = JeebliBackendService.instance;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: const Text('دعم شحن المحفظة', style: TextStyle(fontFamily: 'Cairo')),
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            'الدردشة الفورية للشحن غير مفعلة حالياً.\nللمساعدة في شحن المحفظة، تواصل مع الدعم الرسمي على الرقم ${backend.hotlineNumber} أو البريد ${backend.supportEmail}.',
            textAlign: TextAlign.center,
            style: const TextStyle(fontFamily: 'Cairo', fontSize: 14, color: JeebliColors.subText),
          ),
        ),
      ),
    );
  }
}

class GeneralSupportChatScreen extends StatelessWidget {
  const GeneralSupportChatScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final backend = JeebliBackendService.instance;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: const Text('خدمة العملاء والدعم', style: TextStyle(fontFamily: 'Cairo')),
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            'الدردشة العامة المباشرة غير مفعلة حالياً.\nيمكنك استخدام دردشة الطلب الفعلية من داخل تفاصيل طلبك، أو التواصل عبر الخط الساخن ${backend.hotlineNumber} أو ${backend.supportEmail}.',
            textAlign: TextAlign.center,
            style: const TextStyle(fontFamily: 'Cairo', fontSize: 14, color: JeebliColors.subText),
          ),
        ),
      ),
    );
  }
}
