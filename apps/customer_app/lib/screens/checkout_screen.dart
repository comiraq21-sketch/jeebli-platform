import 'package:flutter/material.dart';
import '../main.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_cart.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/courier_address_sheet.dart';
import '../widgets/jeebli_waves.dart';
import 'courier_map_picker_screen.dart';
import 'special_offers_coupon_screen.dart';

import '../state/jeebli_locale.dart';
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final TextEditingController _orderDetailsCtrl = TextEditingController();
  bool _submittingOrder = false;
  String _checkoutIdempotencyKey =
      'chk_${DateTime.now().microsecondsSinceEpoch}';

  // 1. Order Time («وقت طلبك»)
  bool _isScheduled = false;
  String _scheduleDayMode = 'اليوم'; // 'اليوم' | 'غداً' | 'تحديد تاريخ ووقت'
  DateTime _customDate = DateTime.now().add(const Duration(days: 2));
  String _fromTime = '06:00 م';
  String _toTime = '07:00 م';

  TimeOfDay _parseTimeOfDay(String raw) {
    final isPm = raw.contains('م') || raw.toUpperCase().contains('PM');
    final match = RegExp(r'(\d{1,2}):(\d{2})').firstMatch(raw);
    int h = int.tryParse(match?.group(1) ?? '') ?? 6;
    final m = int.tryParse(match?.group(2) ?? '') ?? 0;
    if (isPm && h < 12) h += 12;
    if (!isPm && h == 12) h = 0;
    return TimeOfDay(hour: h.clamp(0, 23), minute: m.clamp(0, 59));
  }

  String _formatTimeOfDay(TimeOfDay t) {
    final isPm = t.hour >= 12;
    final h12 = t.hourOfPeriod == 0 ? 12 : t.hourOfPeriod;
    final hh = h12.toString().padLeft(2, '0');
    final mm = t.minute.toString().padLeft(2, '0');
    return '$hh:$mm ${isPm ? 'م' : 'ص'}';
  }

  Future<String?> _pickClockTime(
    BuildContext pickerCtx, {
    required String label,
    required String currentValue,
  }) async {
    final loc = JeebliLocale.instance;
    final picked = await showTimePicker(
      context: pickerCtx,
      initialTime: _parseTimeOfDay(currentValue),
      helpText: loc.tr('اختر الوقت ($label)', 'Select Time (${loc.t(label)})'),
      confirmText: loc.tr('تأكيد', 'Confirm'),
      cancelText: loc.tr('إلغاء', 'Cancel'),
      hourLabelText: loc.tr('الساعة', 'Hour'),
      minuteLabelText: loc.tr('الدقيقة', 'Minute'),
      builder: (context, child) {
        return MediaQuery(
          data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: false),
          child: Theme(
            data: Theme.of(context).copyWith(
              colorScheme: const ColorScheme.light(
                primary: JeebliColors.navyDark,
                onPrimary: JeebliColors.yellowBright,
                secondary: JeebliColors.yellowBright,
                onSecondary: JeebliColors.navyDark,
                surface: Colors.white,
                onSurface: JeebliColors.navyText,
              ),
              timePickerTheme: TimePickerThemeData(
                backgroundColor: Colors.white,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(28),
                ),
                dialHandColor: JeebliColors.navyDark,
                dialBackgroundColor: const Color(0xFFF1F5F9),
                dialTextColor: WidgetStateColor.resolveWith(
                  (states) => states.contains(WidgetState.selected)
                      ? JeebliColors.yellowBright
                      : JeebliColors.navyText,
                ),
                hourMinuteColor: WidgetStateColor.resolveWith(
                  (states) => states.contains(WidgetState.selected)
                      ? JeebliColors.navyDark
                      : const Color(0xFFF1F5F9),
                ),
                hourMinuteTextColor: WidgetStateColor.resolveWith(
                  (states) => states.contains(WidgetState.selected)
                      ? JeebliColors.yellowBright
                      : JeebliColors.navyDark,
                ),
                dayPeriodColor: WidgetStateColor.resolveWith(
                  (states) => states.contains(WidgetState.selected)
                      ? JeebliColors.yellowBright
                      : const Color(0xFFF1F5F9),
                ),
                dayPeriodTextColor: WidgetStateColor.resolveWith(
                  (states) => states.contains(WidgetState.selected)
                      ? JeebliColors.navyDark
                      : JeebliColors.mutedText,
                ),
                dayPeriodBorderSide: const BorderSide(
                  color: JeebliColors.cardBorder,
                  width: 1.2,
                ),
                dayPeriodShape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                helpTextStyle: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyDark,
                ),
              ),
              textButtonTheme: TextButtonThemeData(
                style: TextButton.styleFrom(
                  foregroundColor: JeebliColors.navyDark,
                  textStyle: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 14,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ),
            child: child ?? const SizedBox.shrink(),
          ),
        );
      },
    );
    if (picked == null) return null;
    return _formatTimeOfDay(picked);
  }

  // 2. Order Address («عنوان طلبك» — exact same CourierAddressSheet + saved addresses)
  final List<SavedCourierAddress> _savedAddresses = [];
  SavedCourierAddress? _selectedAddress;

  // 3. Payment & Coupon («طريقة الدفع»)
  String _paymentMethod = 'نقد'; // 'نقد' | 'زين كاش' | 'محفظة جيبلي'
  int get _jeebliWalletBalance =>
      JeebliBackendService.instance.currentUser?.walletBalanceIqd ?? 0;
  String? _appliedCouponCode;
  int _couponDiscount = 0;

  // 4. Totals («المجموع»)
  static const int _deliveryCost = 2000;
  static const int _serviceFee = 500;

  @override
  void initState() {
    super.initState();
    _selectedAddress = _savedAddresses.isNotEmpty ? _savedAddresses.first : null;
  }

  @override
  void dispose() {
    _orderDetailsCtrl.dispose();
    super.dispose();
  }

  String _formatDate(DateTime d) {
    final y = d.year;
    final m = d.month.toString().padLeft(2, '0');
    final day = d.day.toString().padLeft(2, '0');
    return '$y/$m/$day';
  }

  String get _scheduledSummary {
    if (_scheduleDayMode == 'تحديد تاريخ ووقت') {
      return '${_formatDate(_customDate)} • من $_fromTime إلى $_toTime';
    }
    return '$_scheduleDayMode • من $_fromTime إلى $_toTime';
  }

  void _showSnack(String msg) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: JeebliColors.navyPrimary,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text(
          JeebliLocale.instance.t(msg),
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

  // ==================== Modal: حدد موعد التوصيل ====================
  void _openScheduleDeliverySheet() {
    String tempMode = _scheduleDayMode;
    DateTime tempDate = _customDate;
    String tempFrom = _fromTime;
    String tempTo = _toTime;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModal) => Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 46,
                      height: 4.5,
                      decoration: BoxDecoration(
                        color: const Color(0xFFDDE3EE),
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(
                          Icons.schedule_rounded,
                          color: JeebliColors.navyDark,
                          size: 22,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          JeebliLocale.instance.t('حدد موعد التوصيل'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 17.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ),
                      GestureDetector(
                        onTap: () => Navigator.pop(ctx),
                        child: Container(
                          width: 34,
                          height: 34,
                          decoration: const BoxDecoration(
                            color: JeebliColors.searchFieldBg,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.close_rounded,
                            size: 19,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // 3 Options: اليوم | غداً | تحديد تاريخ ووقت
                  Row(
                    children: ['اليوم', 'غداً', 'تحديد تاريخ ووقت'].map((m) {
                      final active = tempMode == m;
                      return Expanded(
                        flex: m == 'تحديد تاريخ ووقت' ? 5 : 3,
                        child: GestureDetector(
                          onTap: () => setModal(() => tempMode = m),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 180),
                            margin: EdgeInsets.only(
                              left: m == 'تحديد تاريخ ووقت' ? 0 : 6,
                            ),
                            padding: const EdgeInsets.symmetric(
                              vertical: 10,
                              horizontal: 6,
                            ),
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: active
                                  ? JeebliColors.navyDark
                                  : JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(13),
                              border: Border.all(
                                color: active
                                    ? JeebliColors.yellowBright
                                    : JeebliColors.cardBorder,
                                width: active ? 1.5 : 1,
                              ),
                            ),
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                JeebliLocale.instance.t(m),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: active
                                      ? JeebliColors.yellowBright
                                      : JeebliColors.navyText,
                                ),
                              ),
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),

                  const SizedBox(height: 14),

                  // If «تحديد تاريخ ووقت» -> Date Picker Field first
                  if (tempMode == 'تحديد تاريخ ووقت') ...[
                    Text(
                      JeebliLocale.instance.t('التاريخ'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyText,
                      ),
                    ),
                    const SizedBox(height: 6),
                    InkWell(
                      onTap: () async {
                        final picked = await showDatePicker(
                          context: ctx,
                          initialDate: tempDate,
                          firstDate: DateTime.now(),
                          lastDate: DateTime.now().add(const Duration(days: 60)),
                        );
                        if (picked != null) {
                          setModal(() => tempDate = picked);
                        }
                      },
                      borderRadius: BorderRadius.circular(14),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 13,
                        ),
                        decoration: BoxDecoration(
                          color: JeebliColors.searchFieldBg,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: JeebliColors.cardBorder),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.calendar_month_rounded,
                              color: JeebliColors.navyPrimary,
                              size: 20,
                            ),
                            const SizedBox(width: 9),
                            Expanded(
                              child: Text(
                                JeebliLocale.instance.t(_formatDate(tempDate)),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                            ),
                            const Icon(
                              Icons.keyboard_arrow_down_rounded,
                              color: JeebliColors.subText,
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],

                  // Time Window: من — إلى (Shown for اليوم, غداً, and تحديد تاريخ ووقت)
                  Text(
                    JeebliLocale.instance.t('الوقت (من — إلى)'),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: _TimeClockPickerBox(
                          label: 'من',
                          value: tempFrom,
                          onTap: () async {
                            final picked = await _pickClockTime(
                              ctx,
                              label: 'من',
                              currentValue: tempFrom,
                            );
                            if (picked != null) {
                              setModal(() => tempFrom = picked);
                            }
                          },
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _TimeClockPickerBox(
                          label: 'إلى',
                          value: tempTo,
                          onTap: () async {
                            final picked = await _pickClockTime(
                              ctx,
                              label: 'إلى',
                              currentValue: tempTo,
                            );
                            if (picked != null) {
                              setModal(() => tempTo = picked);
                            }
                          },
                        ),
                      ),
                    ],
                  ),

                  const SizedBox(height: 18),

                  SizedBox(
                    height: 50,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: JeebliColors.yellowBright,
                        foregroundColor: JeebliColors.navyDark,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      onPressed: () {
                        setState(() {
                          _isScheduled = true;
                          _scheduleDayMode = tempMode;
                          _customDate = tempDate;
                          _fromTime = tempFrom;
                          _toTime = tempTo;
                        });
                        Navigator.pop(ctx);
                      },
                      icon: const Icon(Icons.check_circle_rounded, size: 20),
                      label: Text(
                        JeebliLocale.instance.t('تأكيد موعد التوصيل'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14.5,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  // ==================== Modal: عنوان استلام طلبك (Same CourierAddressSheet) ====================
  void _openAddressSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CourierAddressSheet(
        isPickup: true,
        savedAddresses: _savedAddresses,
        selectedAddress: _selectedAddress,
        onSelectAddress: (addr) => setState(() => _selectedAddress = addr),
        onAddAddress: (addr) {
          setState(() => _savedAddresses.insert(0, addr));
          _showSnack('تم حفظ العنوان «${addr.label}» بنجاح');
        },
        onUpdateAddress: (updated) {
          setState(() {
            final idx = _savedAddresses.indexWhere((a) => a.id == updated.id);
            if (idx != -1) _savedAddresses[idx] = updated;
            if (_selectedAddress?.id == updated.id) _selectedAddress = updated;
          });
          _showSnack('تم تحديث العنوان بنجاح');
        },
        onDeleteAddress: (id) {
          setState(() {
            _savedAddresses.removeWhere((a) => a.id == id);
            if (_selectedAddress?.id == id) {
              _selectedAddress =
                  _savedAddresses.isNotEmpty ? _savedAddresses.first : null;
            }
          });
          _showSnack('تم حذف العنوان من القائمة');
        },
      ),
    );
  }

  // ==================== Modal: اختيار طريقة الدفع (نقد - زين كاش - محفظة جيبلي) ====================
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
            _CheckoutPaymentTile(
              title: 'نقد',
              subtitle: 'الدفع نقداً للمندوب عند استلام الطلب',
              icon: Icons.payments_rounded,
              iconColor: const Color(0xFF15803D),
              selected: _paymentMethod == 'نقد',
              onTap: () {
                setState(() => _paymentMethod = 'نقد');
                Navigator.pop(ctx);
              },
            ),
            const SizedBox(height: 10),
            _CheckoutPaymentTile(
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
            if (JeebliBackendService.instance.walletCheckoutEnabled) ...[
              const SizedBox(height: 10),
              _CheckoutPaymentTile(
                title: 'الدفع عن طريق محفظة جيبلي',
                subtitle:
                    'المحفظة الخاصة بالعميل • الرصيد: ${JeebliCart.formatIqd(_jeebliWalletBalance)}',
                icon: Icons.wallet_rounded,
                iconColor: JeebliColors.navyPrimary,
                selected: _paymentMethod == 'محفظة جيبلي',
                onTap: () {
                  setState(() => _paymentMethod = 'محفظة جيبلي');
                  Navigator.pop(ctx);
                },
              ),
            ] else ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: JeebliColors.cardBorder),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.info_outline_rounded, color: JeebliColors.subText, size: 18),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'الدفع عبر محفظة جيبلي غير مفعّل حالياً في إعدادات المنصة.',
                        style: TextStyle(fontFamily: 'Cairo', fontSize: 12, color: JeebliColors.subText, fontWeight: FontWeight.w700),
                      ),
                    ),
                  ],
                ),
              ),
            ],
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
    _showSnack(
      'تم تطبيق قسيمة ${result.code} بخصم ${JeebliCart.formatIqd(result.discountAmount)}',
    );
  }

  Future<void> _confirmCheckoutOrder(int grandTotal) async {
    if (_submittingOrder) return;
    if (_selectedAddress == null) {
      _showSnack('يرجى تحديد عنوان طلبك أولاً');
      return;
    }
    final cart = JeebliCart.instance;
    if (cart.items.isEmpty) {
      _showSnack('سلة المشتريات فارغة.');
      return;
    }
    final backend = JeebliBackendService.instance;
    if (!backend.isLoggedIn) {
      _showSnack('يرجى تسجيل الدخول أولاً لإرسال الطلب.');
      return;
    }

    setState(() => _submittingOrder = true);
    try {
      final matchedStore = backend.liveStores.cast<LiveStoreSummary?>().firstWhere(
            (s) =>
                s != null &&
                (s.nameAr == cart.restaurantName || s.nameEn == cart.restaurantName) &&
                s.defaultBranchId.isNotEmpty,
            orElse: () => null,
          );
      final hasBranch = matchedStore != null && matchedStore.defaultBranchId.isNotEmpty;
      final backendPayment = _paymentMethod.contains('محفظة') || _paymentMethod.toUpperCase().contains('WALLET')
          ? 'WALLET'
          : (_paymentMethod.contains('بطاقة') || _paymentMethod.contains('زين') || _paymentMethod.toUpperCase().contains('ONLINE')
              ? 'ONLINE'
              : 'COD');

      final orderItems = cart.items
          .map(
            (ci) => <String, dynamic>{
              'item_name_snapshot': ci.name,
              'quantity': ci.quantity,
              'unit_price_iqd': ci.unitPrice,
              'options_snapshot': (ci.notes != null && ci.notes!.isNotEmpty) ? [ci.notes!] : <String>[],
              'notes': _orderDetailsCtrl.text.trim(),
            },
          )
          .toList();

      final res = await backend.createOrder(
        orderType: hasBranch ? 'PARTNER_STORE' : 'NON_PARTNER_PURCHASE',
        branchId: hasBranch ? matchedStore.defaultBranchId : null,
        items: orderItems,
        dropoffAddressSnapshot: {
          'address_text': _selectedAddress!.address,
          'lat': _selectedAddress!.lat,
          'lng': _selectedAddress!.lng,
        },
        taskDescription: _orderDetailsCtrl.text.trim(),
        paymentMethod: backendPayment,
        couponCode: _appliedCouponCode,
        scheduledFor: _isScheduled ? _customDate : null,
        idempotencyKey: _checkoutIdempotencyKey,
      );

      if (!mounted) return;
      if (!res.ok || res.order == null) {
        _showSnack(res.error ?? 'تعذر إرسال الطلب للخادم. لم يتم تفريغ السلة.');
        return;
      }

      final createdOrder = res.order!;
      cart.clear();
      _checkoutIdempotencyKey = 'chk_${DateTime.now().microsecondsSinceEpoch}';

      await showDialog<void>(
        context: context,
        barrierDismissible: false,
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
                  JeebliLocale.instance.t('تم تأكيد طلبك بنجاح!'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 17.5,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyText,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'رقم الطلب: #${createdOrder.orderNumber}',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 14,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyDark,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  JeebliLocale.instance.t(
                    'وقت التوصيل: ${_isScheduled ? _scheduledSummary : "الآن"}\nالعنوان: ${_selectedAddress!.address}\nطريقة الدفع: $_paymentMethod\nالمجموع الكلي: ${JeebliCart.formatIqd(createdOrder.totalIqd > 0 ? createdOrder.totalIqd : grandTotal)}',
                  ),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 12,
                    color: JeebliColors.subText,
                    height: 1.65,
                  ),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  height: 46,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: JeebliColors.navyDark,
                      foregroundColor: JeebliColors.yellowBright,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: () {
                      Navigator.pop(ctx);
                      CustomerMainScreen.switchToTab(2);
                      Navigator.of(context).popUntil((r) => r.isFirst);
                    },
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.receipt_long_rounded, size: 19),
                        const SizedBox(width: 7),
                        Text(
                          JeebliLocale.instance.t('عرض تفاصيل طلبك'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _submittingOrder = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final cart = JeebliCart.instance;
    final subtotal = cart.subtotal;
    final beforeDiscounts = subtotal + _deliveryCost + _serviceFee;
    final grandTotal = (beforeDiscounts - _couponDiscount).clamp(0, beforeDiscounts);

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== Header ====================
          Stack(
            children: [
              CustomPaint(
                size: Size(MediaQuery.of(context).size.width, topPad + 108),
                painter: SubpageWaveHeaderPainter(),
              ),
              Positioned(
                top: topPad + 10,
                left: 14,
                right: 14,
                child: Row(
                  children: [
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      child: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.14),
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.25),
                          ),
                        ),
                        child: const Icon(
                          Icons.arrow_back_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            JeebliLocale.instance.t('إتمام الشراء'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 20,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              height: 1.15,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t(cart.restaurantName),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              color: JeebliColors.yellowBright,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),

          // ==================== Scrollable Checkout Cards ====================
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(14, 4, 14, 28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // 1. بطاقة وقت طلبك (الآن | توصيل بغير وقت)
                  _CheckoutCard(
                    title: 'وقت طلبك',
                    icon: Icons.schedule_rounded,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: _TimeModeBtn(
                                label: 'الآن',
                                icon: Icons.flash_on_rounded,
                                selected: !_isScheduled,
                                onTap: () => setState(() => _isScheduled = false),
                              ),
                            ),
                            const SizedBox(width: 9),
                            Expanded(
                              child: _TimeModeBtn(
                                label: 'توصيل بغير وقت',
                                icon: Icons.calendar_today_rounded,
                                selected: _isScheduled,
                                onTap: _openScheduleDeliverySheet,
                              ),
                            ),
                          ],
                        ),
                        if (_isScheduled) ...[
                          const SizedBox(height: 10),
                          GestureDetector(
                            onTap: _openScheduleDeliverySheet,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 9,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFFFFFBEB),
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: JeebliColors.yellowBright,
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.event_available_rounded,
                                    size: 18,
                                    color: JeebliColors.navyDark,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      JeebliLocale.instance.t('الموعد المحدد: $_scheduledSummary'),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12,
                                        fontWeight: FontWeight.w800,
                                        color: JeebliColors.navyText,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t('تغيير'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyPrimary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // 2. بطاقة عنوان طلبك (Opens CourierAddressSheet)
                  _CheckoutCard(
                    title: 'عنوان طلبك',
                    icon: Icons.location_on_rounded,
                    child: InkWell(
                      onTap: _openAddressSheet,
                      borderRadius: BorderRadius.circular(14),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 13,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          color: _selectedAddress != null
                              ? const Color(0xFFFFFBEB)
                              : JeebliColors.searchFieldBg,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: _selectedAddress != null
                                ? JeebliColors.yellowBright
                                : JeebliColors.cardBorder,
                          ),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                color: JeebliColors.navyDark,
                                borderRadius: BorderRadius.circular(11),
                              ),
                              child: const Icon(
                                Icons.my_location_rounded,
                                color: JeebliColors.yellowBright,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t(_selectedAddress?.label ?? 'حدد عنوان طلبك'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t(_selectedAddress?.address ??
                                        'اضغط لاختيار أو إضافة عنوان على الخريطة'),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      color: JeebliColors.subText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const Icon(
                              Icons.chevron_right_rounded,
                              color: JeebliColors.navyPrimary,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                  const SizedBox(height: 12),

                  // 3. بطاقة تفاصيل الطلب
                  _CheckoutCard(
                    title: 'تفاصيل الطلب',
                    icon: Icons.description_outlined,
                    child: TextField(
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
                  ),

                  const SizedBox(height: 12),

                  // 4. بطاقة طريقة الدفع (الدفع: نقد / زين كاش / محفظة جيبلي + قسيمة الخصم)
                  _CheckoutCard(
                    title: 'طريقة الدفع',
                    icon: Icons.payments_outlined,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // زر الدفع
                        _CheckoutRowBtn(
                          icon: _paymentMethod == 'نقد'
                              ? Icons.payments_rounded
                              : (_paymentMethod == 'زين كاش'
                                  ? Icons.account_balance_wallet_rounded
                                  : Icons.wallet_rounded),
                          iconColor: _paymentMethod == 'نقد'
                              ? const Color(0xFF15803D)
                              : (_paymentMethod == 'زين كاش'
                                  ? const Color(0xFF7C3AED)
                                  : JeebliColors.navyPrimary),
                          title: 'الدفع',
                          badge: _paymentMethod,
                          onTap: _openPaymentMethodSheet,
                        ),
                        const SizedBox(height: 8),

                        // زر قسيمة الخصم
                        _CheckoutRowBtn(
                          icon: Icons.confirmation_number_rounded,
                          iconColor: JeebliColors.yellowDeep,
                          title: 'قسيمة الخصم',
                          badge: _appliedCouponCode != null
                              ? '$_appliedCouponCode (-${JeebliCart.formatIqd(_couponDiscount)})'
                              : 'أضف قسيمة',
                          badgeHighlight: _appliedCouponCode != null,
                          onTap: _openCouponScreen,
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // 5. بطاقة المجموع (المجموع الجزئي | تكلفة التوصيل | رسوم الخدمة | المجموع الكلي)
                  Container(
                    padding: const EdgeInsets.all(15),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: JeebliColors.yellowBright,
                        width: 1.4,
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
                        Text(
                          JeebliLocale.instance.t('المجموع'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        const SizedBox(height: 10),
                        _TotalRow(
                          label: 'المجموع الجزئي',
                          value: JeebliCart.formatIqd(subtotal),
                        ),
                        const SizedBox(height: 6),
                        _TotalRow(
                          label: 'تكلفة التوصيل',
                          value: JeebliCart.formatIqd(_deliveryCost),
                        ),
                        const SizedBox(height: 6),
                        _TotalRow(
                          label: 'رسوم الخدمة',
                          value: JeebliCart.formatIqd(_serviceFee),
                        ),
                        if (_couponDiscount > 0) ...[
                          const SizedBox(height: 6),
                          _TotalRow(
                            label: 'خصم القسيمة ($_appliedCouponCode)',
                            value: '- ${JeebliCart.formatIqd(_couponDiscount)}',
                            valueColor: const Color(0xFF15803D),
                          ),
                        ],
                        const Divider(height: 20, color: Color(0xFFE2E8F0)),
                        Row(
                          children: [
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t('المجموع الكلي'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.subText,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t(JeebliCart.formatIqd(grandTotal)),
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
                                  onPressed: () =>
                                      _confirmCheckoutOrder(grandTotal),
                                  icon: const Icon(
                                    Icons.check_circle_rounded,
                                    size: 20,
                                  ),
                                  label: Text(
                                    JeebliLocale.instance.t('تأكيد الطلب'),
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
            ),
          ),
        ],
      ),
    );
  }
}

class _CheckoutCard extends StatelessWidget {
  final String title;
  final IconData icon;
  final Widget child;

  const _CheckoutCard({
    required this.title,
    required this.icon,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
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
          Row(
            children: [
              Icon(icon, size: 19, color: JeebliColors.navyPrimary),
              const SizedBox(width: 7),
              Text(
                JeebliLocale.instance.t(title),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyText,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}

class _TimeModeBtn extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  const _TimeModeBtn({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 10),
        decoration: BoxDecoration(
          color: selected ? JeebliColors.navyDark : JeebliColors.searchFieldBg,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: selected ? JeebliColors.yellowBright : JeebliColors.cardBorder,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 18,
              color: selected ? JeebliColors.yellowBright : JeebliColors.navyPrimary,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  JeebliLocale.instance.t(label),
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 13,
                    fontWeight: FontWeight.w900,
                    color: selected
                        ? JeebliColors.yellowBright
                        : JeebliColors.navyText,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TimeClockPickerBox extends StatelessWidget {
  final String label;
  final String value;
  final VoidCallback onTap;

  const _TimeClockPickerBox({
    required this.label,
    required this.value,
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
          border: Border.all(
            color: JeebliColors.navyPrimary.withValues(alpha: 0.25),
            width: 1.2,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 30,
              height: 30,
              decoration: const BoxDecoration(
                color: JeebliColors.navyDark,
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.access_time_filled_rounded,
                size: 16,
                color: JeebliColors.yellowBright,
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    JeebliLocale.instance.t(label),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 10.5,
                      fontWeight: FontWeight.w800,
                      color: JeebliColors.subText,
                      height: 1.1,
                    ),
                  ),
                  Text(
                    JeebliLocale.instance.t(value),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13.5,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                      height: 1.25,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.keyboard_arrow_down_rounded,
              size: 18,
              color: JeebliColors.navyPrimary,
            ),
          ],
        ),
      ),
    );
  }
}

class _CheckoutRowBtn extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String title;
  final String badge;
  final bool badgeHighlight;
  final VoidCallback onTap;

  const _CheckoutRowBtn({
    required this.icon,
    required this.iconColor,
    required this.title,
    required this.badge,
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
                JeebliLocale.instance.t(badge),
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

class _CheckoutPaymentTile extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color iconColor;
  final bool selected;
  final VoidCallback onTap;

  const _CheckoutPaymentTile({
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
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  Text(
                    JeebliLocale.instance.t(subtitle),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11,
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

class _TotalRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? valueColor;

  const _TotalRow({
    required this.label,
    required this.value,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          JeebliLocale.instance.t(label),
          style: const TextStyle(
            fontFamily: 'Cairo',
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: JeebliColors.subText,
          ),
        ),
        Text(
          JeebliLocale.instance.t(value),
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 13,
            fontWeight: FontWeight.w800,
            color: valueColor ?? JeebliColors.navyText,
          ),
        ),
      ],
    );
  }
}
