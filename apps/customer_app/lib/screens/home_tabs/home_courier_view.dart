import 'package:flutter/material.dart';
import '../../services/jeebli_backend_service.dart';
import '../../screens/courier_map_picker_screen.dart';
import '../../screens/special_offers_coupon_screen.dart';
import '../../services/jeebli_backend_service.dart';
import '../../theme/jeebli_theme.dart';
import '../../widgets/courier_address_sheet.dart';

import '../../state/jeebli_locale.dart';
class HomeCourierView extends StatefulWidget {
  final ValueChanged<String> onSnack;

  const HomeCourierView({
    super.key,
    required this.onSnack,
  });

  @override
  State<HomeCourierView> createState() => _HomeCourierViewState();
}

class _HomeCourierViewState extends State<HomeCourierView> {
  final TextEditingController _orderDetailsCtrl = TextEditingController();

  final List<SavedCourierAddress> _savedAddresses = [];

  SavedCourierAddress? _pickupAddress;
  SavedCourierAddress? _dropoffAddress;

  // Payment & Coupon state
  String _paymentMethod = 'نقد'; // 'نقد' | 'زين كاش'
  bool _useJeebliWallet = false;
  int get _jeebliWalletBalance =>
      JeebliBackendService.instance.currentUser?.walletBalanceIqd ?? 0;
  String? _appliedCouponCode;
  int _couponDiscount = 0;

  // Pricing breakdown
  static const int _deliveryCost = 2500;
  static const int _serviceFee = 500;

  int get _subtotal => _deliveryCost + _serviceFee;

  int get _walletDeduction {
    if (!_useJeebliWallet) return 0;
    final afterCoupon = (_subtotal - _couponDiscount).clamp(0, _subtotal);
    return afterCoupon < _jeebliWalletBalance ? afterCoupon : _jeebliWalletBalance;
  }

  int get _grandTotal =>
      (_subtotal - _couponDiscount - _walletDeduction).clamp(0, _subtotal);

  @override
  void dispose() {
    _orderDetailsCtrl.dispose();
    super.dispose();
  }

  String _formatIqd(int amount) {
    final s = amount.toString();
    final buf = StringBuffer();
    for (int i = 0; i < s.length; i++) {
      final revIdx = s.length - i;
      buf.write(s[i]);
      if (revIdx > 1 && revIdx % 3 == 1) {
        buf.write(',');
      }
    }
    return '${buf.toString()} د.ع';
  }

  void _openAddressSheet({required bool isPickup}) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CourierAddressSheet(
        isPickup: isPickup,
        savedAddresses: _savedAddresses,
        selectedAddress: isPickup ? _pickupAddress : _dropoffAddress,
        onSelectAddress: (addr) {
          setState(() {
            if (isPickup) {
              _pickupAddress = addr;
            } else {
              _dropoffAddress = addr;
            }
          });
        },
        onAddAddress: (addr) {
          setState(() => _savedAddresses.insert(0, addr));
          widget.onSnack('تم حفظ العنوان «${addr.label}» في العناوين المسجلة');
        },
        onUpdateAddress: (updated) {
          setState(() {
            final idx = _savedAddresses.indexWhere((a) => a.id == updated.id);
            if (idx != -1) _savedAddresses[idx] = updated;
            if (_pickupAddress?.id == updated.id) _pickupAddress = updated;
            if (_dropoffAddress?.id == updated.id) _dropoffAddress = updated;
          });
          widget.onSnack('تم تحديث العنوان بنجاح');
        },
        onDeleteAddress: (id) {
          setState(() {
            _savedAddresses.removeWhere((a) => a.id == id);
            if (_pickupAddress?.id == id) _pickupAddress = null;
            if (_dropoffAddress?.id == id) _dropoffAddress = null;
          });
          widget.onSnack('تم حذف العنوان من القائمة');
        },
      ),
    );
  }

  void _swapAddresses() {
    if (_pickupAddress == null && _dropoffAddress == null) return;
    setState(() {
      final tmp = _pickupAddress;
      _pickupAddress = _dropoffAddress;
      _dropoffAddress = tmp;
    });
  }

  void _openPaymentMethodSheet() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          18,
          14,
          18,
          MediaQuery.of(ctx).padding.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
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
            const SizedBox(height: 14),
            Text(
              JeebliLocale.instance.t('اختيار طريقة الدفع'),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 17,
                fontWeight: FontWeight.w900,
                color: JeebliColors.navyText,
              ),
            ),
            const SizedBox(height: 12),
            _PaymentOptionTile(
              title: 'نقد',
              subtitle: 'الدفع نقداً للمندوب عند التوصيل',
              icon: Icons.payments_rounded,
              iconColor: const Color(0xFF15803D),
              selected: _paymentMethod == 'نقد',
              onTap: () {
                setState(() => _paymentMethod = 'نقد');
                Navigator.pop(ctx);
              },
            ),
            const SizedBox(height: 10),
            _PaymentOptionTile(
              title: 'زين كاش',
              subtitle: 'الدفع الإلكتروني السريع عبر محفظة زين كاش',
              icon: Icons.account_balance_wallet_rounded,
              iconColor: const Color(0xFF7C3AED),
              selected: _paymentMethod == 'زين كاش',
              onTap: () {
                setState(() => _paymentMethod = 'زين كاش');
                Navigator.pop(ctx);
              },
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openCouponScreen() async {
    final result = await Navigator.of(context).push<AppliedCouponResult>(
      MaterialPageRoute<AppliedCouponResult>(
        builder: (_) => SpecialOffersCouponScreen(
          initialCode: _appliedCouponCode,
        ),
      ),
    );
    if (!mounted || result == null) return;
    setState(() {
      _appliedCouponCode = result.code;
      _couponDiscount = result.discountAmount;
    });
    widget.onSnack(
      'تم تطبيق قسيمة ${result.code} بخصم ${_formatIqd(result.discountAmount)}',
    );
  }

  bool _submittingCourier = false;
  String _courierIdempotencyKey =
      'parcel_${DateTime.now().microsecondsSinceEpoch}';

  Future<void> _submitOrder() async {
    if (_submittingCourier) return;
    if (_pickupAddress == null) {
      widget.onSnack('يرجى تحديد عنوان الاستلام أولاً');
      return;
    }
    if (_dropoffAddress == null) {
      widget.onSnack('يرجى تحديد عنوان التسليم أولاً');
      return;
    }
    final backend = JeebliBackendService.instance;
    if (!backend.isLoggedIn) {
      widget.onSnack('يرجى تسجيل الدخول أولاً لإرسال طلب المندوب.');
      return;
    }

    setState(() => _submittingCourier = true);
    try {
      final backendPayment = _paymentMethod.contains('محفظة') || _paymentMethod.toUpperCase().contains('WALLET')
          ? 'WALLET'
          : 'COD';
      final res = await backend.createOrder(
        orderType: 'PRIVATE_RIDER',
        items: const [],
        pickupAddressSnapshot: {
          'address_text': _pickupAddress!.address,
          'lat': _pickupAddress!.lat,
          'lng': _pickupAddress!.lng,
        },
        dropoffAddressSnapshot: {
          'address_text': _dropoffAddress!.address,
          'lat': _dropoffAddress!.lat,
          'lng': _dropoffAddress!.lng,
        },
        taskDescription: _orderDetailsCtrl.text.trim().isNotEmpty
            ? _orderDetailsCtrl.text.trim()
            : 'طلب توصيل طرد عبر المندوب',
        paymentMethod: backendPayment,
        couponCode: _appliedCouponCode,
        idempotencyKey: _courierIdempotencyKey,
      );
      if (!mounted) return;
      if (!res.ok || res.order == null) {
        widget.onSnack(res.error ?? 'تعذر إرسال طلب المندوب للخادم.');
        return;
      }
      final created = res.order!;
      _courierIdempotencyKey = 'parcel_${DateTime.now().microsecondsSinceEpoch}';

      await showDialog<void>(
        context: context,
        builder: (ctx) => Dialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 22, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: const BoxDecoration(
                    color: Color(0xFFDCFCE7),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.check_circle_rounded,
                    color: Color(0xFF15803D),
                    size: 38,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  JeebliLocale.instance.t('تم تأكيد طلب المندوب بنجاح!'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyText,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'رقم الطلب: #${created.orderNumber}',
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 14,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyDark,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  JeebliLocale.instance.t('من: ${_pickupAddress!.address}\nإلى: ${_dropoffAddress!.address}\nطريقة الدفع: $_paymentMethod • الإجمالي: ${_formatIqd(created.totalIqd > 0 ? created.totalIqd : _grandTotal)}'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 12,
                    color: JeebliColors.subText,
                    height: 1.6,
                  ),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  height: 44,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: JeebliColors.navyDark,
                      foregroundColor: JeebliColors.yellowBright,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: () => Navigator.pop(ctx),
                    child: Text(
                      JeebliLocale.instance.t('حسناً'),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _submittingCourier = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!JeebliBackendService.instance.privateRiderEnabled) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(14, 16, 14, 24),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: JeebliColors.cardBorder),
          ),
          child: const Column(
            children: [
              Icon(Icons.two_wheeler_rounded, size: 42, color: JeebliColors.subText),
              SizedBox(height: 10),
              Text(
                'خدمة المندوب الخاص متوقفة حالياً',
                textAlign: TextAlign.center,
                style: TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w900, color: JeebliColors.navyText),
              ),
              SizedBox(height: 6),
              Text(
                'تم إيقاف خدمة طلب المندوب الخاص مؤقتاً من إعدادات المنصة.',
                textAlign: TextAlign.center,
                style: TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: JeebliColors.subText),
              ),
            ],
          ),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // ==================== 1. مسار الاستلام والتسليم (Buttons Only) ====================
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: JeebliColors.cardBorder),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.05),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      JeebliLocale.instance.t('مسار الاستلام والتسليم'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: JeebliColors.navyText,
                      ),
                    ),
                    GestureDetector(
                      onTap: _swapAddresses,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: JeebliColors.searchFieldBg,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.swap_vert_rounded,
                              size: 15,
                              color: JeebliColors.navyPrimary,
                            ),
                            SizedBox(width: 4),
                            Text(
                              JeebliLocale.instance.t('تبديل'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // زر استلام
                _RouteActionButton(
                  title: 'استلام',
                  subtitle: _pickupAddress != null
                      ? '${_pickupAddress!.label} • ${_pickupAddress!.address}'
                      : 'اضغط لتحديد عنوان استلام طلبك',
                  isSelected: _pickupAddress != null,
                  dotColor: JeebliColors.yellowBright,
                  dotBorderColor: JeebliColors.navyDark,
                  onTap: () => _openAddressSheet(isPickup: true),
                ),

                // Connecting vertical route line
                Padding(
                  padding: const EdgeInsets.only(right: 22),
                  child: Align(
                    alignment: Alignment.centerRight,
                    child: Container(
                      width: 2,
                      height: 12,
                      color: const Color(0xFFDDE3EE),
                    ),
                  ),
                ),

                // زر تسليم
                _RouteActionButton(
                  title: 'تسليم',
                  subtitle: _dropoffAddress != null
                      ? '${_dropoffAddress!.label} • ${_dropoffAddress!.address}'
                      : 'اضغط لتحديد عنوان تسليم طلبك',
                  isSelected: _dropoffAddress != null,
                  dotColor: const Color(0xFF10B981),
                  dotBorderColor: const Color(0xFF047857),
                  onTap: () => _openAddressSheet(isPickup: false),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // ==================== 2. بطاقة تفاصيل الطلب ====================
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: JeebliColors.cardBorder),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.045),
                  blurRadius: 10,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.description_outlined,
                      size: 19,
                      color: JeebliColors.navyPrimary,
                    ),
                    SizedBox(width: 7),
                    Text(
                      JeebliLocale.instance.t('تفاصيل الطلب'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: JeebliColors.navyText,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 9),
                TextField(
                  controller: _orderDetailsCtrl,
                  minLines: 3,
                  maxLines: 5,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 13,
                    color: JeebliColors.navyText,
                  ),
                  decoration: InputDecoration(
                    hintText: JeebliLocale.instance.tn('اكتب تفاصيل الطلب والملاحظات للمندوب...'),
                    hintStyle: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12,
                      color: JeebliColors.subText,
                    ),
                    filled: true,
                    fillColor: JeebliColors.searchFieldBg,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide.none,
                    ),
                    contentPadding: const EdgeInsets.all(13),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // ==================== 3. بطاقة طريقة الدفع ====================
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: JeebliColors.cardBorder),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.045),
                  blurRadius: 10,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  JeebliLocale.instance.t('طريقة الدفع'),
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 15,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyText,
                  ),
                ),
                const SizedBox(height: 10),

                // زر الدفع (نقد - زين كاش)
                _PaymentRowButton(
                  icon: _paymentMethod == 'نقد'
                      ? Icons.payments_rounded
                      : Icons.account_balance_wallet_rounded,
                  iconColor: _paymentMethod == 'نقد'
                      ? const Color(0xFF15803D)
                      : const Color(0xFF7C3AED),
                  title: 'الدفع',
                  trailingBadge: _paymentMethod,
                  onTap: _openPaymentMethodSheet,
                ),
                const SizedBox(height: 8),

                // زر الرصيد النقدي لدى جيبلي
                InkWell(
                  onTap: () =>
                      setState(() => _useJeebliWallet = !_useJeebliWallet),
                  borderRadius: BorderRadius.circular(14),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: _useJeebliWallet
                          ? const Color(0xFFECFDF5)
                          : JeebliColors.searchFieldBg,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: _useJeebliWallet
                            ? const Color(0xFF10B981)
                            : Colors.transparent,
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(11),
                          ),
                          child: const Icon(
                            Icons.account_balance_wallet_outlined,
                            color: JeebliColors.navyPrimary,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                JeebliLocale.instance.t('الرصيد النقدي لدى جيبلي'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                              Text(
                                JeebliLocale.instance.t('الرصيد المتاح: ${_formatIqd(_jeebliWalletBalance)}'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  color: Color(0xFF15803D),
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Switch(
                          value: _useJeebliWallet,
                          activeThumbColor: JeebliColors.navyDark,
                          activeTrackColor: JeebliColors.yellowBright,
                          onChanged: (v) =>
                              setState(() => _useJeebliWallet = v),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),

                // زر قسيمة الخصم (Opens SpecialOffersCouponScreen)
                _PaymentRowButton(
                  icon: Icons.confirmation_number_rounded,
                  iconColor: JeebliColors.yellowDeep,
                  title: 'قسيمة الخصم',
                  trailingBadge: _appliedCouponCode != null
                      ? '$_appliedCouponCode (-${_formatIqd(_couponDiscount)})'
                      : 'أضف قسيمة',
                  badgeHighlight: _appliedCouponCode != null,
                  onTap: _openCouponScreen,
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // ==================== 4. بطاقة الإجمالي + زر إتمام الطلب ====================
          Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: JeebliColors.yellowBright,
                width: 1.3,
              ),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.06),
                  blurRadius: 14,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _SummaryPriceRow(
                  label: 'تكلفة التوصيل',
                  value: _formatIqd(_deliveryCost),
                ),
                const SizedBox(height: 6),
                _SummaryPriceRow(
                  label: 'رسوم الخدمة',
                  value: _formatIqd(_serviceFee),
                ),
                const SizedBox(height: 6),
                _SummaryPriceRow(
                  label: 'المجموع',
                  value: _formatIqd(_subtotal),
                  bold: true,
                ),
                if (_couponDiscount > 0) ...[
                  const SizedBox(height: 5),
                  _SummaryPriceRow(
                    label: 'خصم القسيمة ($_appliedCouponCode)',
                    value: '- ${_formatIqd(_couponDiscount)}',
                    valueColor: const Color(0xFF15803D),
                  ),
                ],
                if (_walletDeduction > 0) ...[
                  const SizedBox(height: 5),
                  _SummaryPriceRow(
                    label: 'الرصيد النقدي لدى جيبلي',
                    value: '- ${_formatIqd(_walletDeduction)}',
                    valueColor: const Color(0xFF15803D),
                  ),
                ],
                const Divider(height: 20, color: Color(0xFFE2E8F0)),

                // الإجمالي وبجانبه زر إتمام الطلب
                Row(
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          JeebliLocale.instance.t('الإجمالي'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.subText,
                          ),
                        ),
                        Text(
                          JeebliLocale.instance.t(_formatIqd(_grandTotal)),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 19,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                            height: 1.15,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: SizedBox(
                        height: 50,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: JeebliColors.yellowBright,
                            foregroundColor: JeebliColors.navyDark,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(15),
                            ),
                          ),
                          onPressed: _submitOrder,
                          icon: const Icon(Icons.check_circle_rounded, size: 20),
                          label: Text(
                            JeebliLocale.instance.t('إتمام الطلب'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RouteActionButton extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool isSelected;
  final Color dotColor;
  final Color dotBorderColor;
  final VoidCallback onTap;

  const _RouteActionButton({
    required this.title,
    required this.subtitle,
    required this.isSelected,
    required this.dotColor,
    required this.dotBorderColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(15),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 12),
        decoration: BoxDecoration(
          color: isSelected
              ? const Color(0xFFFFFBEB)
              : JeebliColors.searchFieldBg,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(
            color: isSelected
                ? JeebliColors.yellowBright
                : JeebliColors.cardBorder,
            width: isSelected ? 1.4 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 18,
              height: 18,
              decoration: BoxDecoration(
                color: dotColor,
                shape: BoxShape.circle,
                border: Border.all(color: dotBorderColor, width: 2.5),
              ),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    JeebliLocale.instance.t(title),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13.5,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  Text(
                    JeebliLocale.instance.t(subtitle),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.5,
                      fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                      color: isSelected
                          ? JeebliColors.navyPrimary
                          : JeebliColors.subText,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_right_rounded,
              color: JeebliColors.navyPrimary,
              size: 22,
            ),
          ],
        ),
      ),
    );
  }
}

class _PaymentRowButton extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String title;
  final String trailingBadge;
  final bool badgeHighlight;
  final VoidCallback onTap;

  const _PaymentRowButton({
    required this.icon,
    required this.iconColor,
    required this.title,
    required this.trailingBadge,
    this.badgeHighlight = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
        decoration: BoxDecoration(
          color: JeebliColors.searchFieldBg,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(11),
              ),
              child: Icon(icon, color: iconColor, size: 20),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                JeebliLocale.instance.t(title),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13.5,
                  fontWeight: FontWeight.w800,
                  color: JeebliColors.navyText,
                ),
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: badgeHighlight
                    ? const Color(0xFFDCFCE7)
                    : JeebliColors.navyDark,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                JeebliLocale.instance.t(trailingBadge),
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: badgeHighlight
                      ? const Color(0xFF15803D)
                      : JeebliColors.yellowBright,
                ),
              ),
            ),
            const SizedBox(width: 4),
            const Icon(
              Icons.chevron_right_rounded,
              color: JeebliColors.subText,
              size: 20,
            ),
          ],
        ),
      ),
    );
  }
}

class _PaymentOptionTile extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color iconColor;
  final bool selected;
  final VoidCallback onTap;

  const _PaymentOptionTile({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.iconColor,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? const Color(0xFFFFFBEB) : JeebliColors.pageBg,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: selected ? JeebliColors.yellowBright : JeebliColors.cardBorder,
            width: selected ? 1.8 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: iconColor.withValues(alpha: 0.13),
                borderRadius: BorderRadius.circular(13),
              ),
              child: Icon(icon, color: iconColor, size: 23),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    JeebliLocale.instance.t(title),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 14.5,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  Text(
                    JeebliLocale.instance.t(subtitle),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.5,
                      color: JeebliColors.subText,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              selected
                  ? Icons.radio_button_checked_rounded
                  : Icons.radio_button_off_rounded,
              color: selected ? JeebliColors.navyDark : JeebliColors.subText,
            ),
          ],
        ),
      ),
    );
  }
}

class _SummaryPriceRow extends StatelessWidget {
  final String label;
  final String value;
  final bool bold;
  final Color? valueColor;

  const _SummaryPriceRow({
    required this.label,
    required this.value,
    this.bold = false,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          JeebliLocale.instance.t(label),
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: bold ? 13 : 12.5,
            fontWeight: bold ? FontWeight.w900 : FontWeight.w700,
            color: bold ? JeebliColors.navyText : JeebliColors.subText,
          ),
        ),
        Text(
          JeebliLocale.instance.t(value),
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: bold ? 13.5 : 12.5,
            fontWeight: FontWeight.w800,
            color: valueColor ?? JeebliColors.navyText,
          ),
        ),
      ],
    );
  }
}
