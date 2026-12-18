import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../services/jeebli_play_billing_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

class JeebliPlusPlan {
  final String id;
  final String titleAr;
  final String titleEn;
  final String priceAr;
  final String priceEn;
  final String amountAr;
  final String amountEn;
  final int priceIqd;
  final String playProductId;
  final String badgeAr;
  final String badgeEn;
  final String expiryAr;
  final String expiryEn;
  final int days;

  const JeebliPlusPlan({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.priceAr,
    required this.priceEn,
    required this.amountAr,
    required this.amountEn,
    required this.priceIqd,
    required this.playProductId,
    required this.badgeAr,
    required this.badgeEn,
    required this.expiryAr,
    required this.expiryEn,
    required this.days,
  });
}

String _formatIqdWithCommas(int amount) {
  final s = amount.toString();
  final reg = RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))');
  return s.replaceAllMapped(reg, (m) => '${m[1]},');
}

/// Shared «انضم إلى عضوية جيبلي بلس» bottom sheet used in both
/// Home screen's VIP card and Account -> Manage Membership screen.
void showJeebliPlusJoinSheet(
  BuildContext context, {
  ValueChanged<JeebliPlusPlan>? onPlanActivated,
}) {
  final loc = JeebliLocale.instance;
  final isAr = loc.isArabic;
  final backend = JeebliBackendService.instance;
  final walletEnabled = backend.vipWalletPaymentEnabled;
  final playEnabled = backend.vipGooglePlayBillingEnabled;
  final walletBalance = backend.currentUser?.walletBalanceIqd ?? 0;

  int selectedPlan = 1; // 0 = Monthly, 1 = Quarterly (Best value), 2 = Annual
  String selectedMethod = walletEnabled
      ? 'wallet'
      : (playEnabled ? 'google_play' : 'wallet');
  bool isSubmitting = false;
  String? errorMessage;

  final mPrice = backend.vipMonthlyPriceIqd;
  final qPrice = backend.vipQuarterlyPriceIqd;
  final aPrice = backend.vipAnnualPriceIqd;

  final plans = [
    JeebliPlusPlan(
      id: 'monthly',
      titleAr: 'الباقة الشهرية',
      titleEn: 'Monthly Plan',
      priceAr: '${_formatIqdWithCommas(mPrice)} د.ع / شهرياً',
      priceEn: '${_formatIqdWithCommas(mPrice)} IQD / month',
      amountAr: '${_formatIqdWithCommas(mPrice)} د.ع',
      amountEn: '${_formatIqdWithCommas(mPrice)} IQD',
      priceIqd: mPrice,
      playProductId: backend.vipPlayMonthlyProductId,
      badgeAr: 'مرنة',
      badgeEn: 'Flexible',
      expiryAr: 'بعد 30 يوماً',
      expiryEn: 'In 30 days',
      days: 30,
    ),
    JeebliPlusPlan(
      id: 'quarterly',
      titleAr: 'الباقة الربع سنوية (3 أشهر)',
      titleEn: 'Quarterly Plan (3 Months)',
      priceAr: '${_formatIqdWithCommas(qPrice)} د.ع / 3 أشهر',
      priceEn: '${_formatIqdWithCommas(qPrice)} IQD / 3 mos',
      amountAr: '${_formatIqdWithCommas(qPrice)} د.ع',
      amountEn: '${_formatIqdWithCommas(qPrice)} IQD',
      priceIqd: qPrice,
      playProductId: backend.vipPlayQuarterlyProductId,
      badgeAr: 'الأكثر طلباً • وفّر 16%',
      badgeEn: 'Popular • Save 16%',
      expiryAr: 'بعد 90 يوماً',
      expiryEn: 'In 90 days',
      days: 90,
    ),
    JeebliPlusPlan(
      id: 'annual',
      titleAr: 'الباقة السنوية VIP',
      titleEn: 'Annual VIP Plan',
      priceAr: '${_formatIqdWithCommas(aPrice)} د.ع / سنوياً',
      priceEn: '${_formatIqdWithCommas(aPrice)} IQD / year',
      amountAr: '${_formatIqdWithCommas(aPrice)} د.ع',
      amountEn: '${_formatIqdWithCommas(aPrice)} IQD',
      priceIqd: aPrice,
      playProductId: backend.vipPlayAnnualProductId,
      badgeAr: 'الأوفر • وفّر 33%',
      badgeEn: 'Best Value • Save 33%',
      expiryAr: 'بعد 365 يوماً',
      expiryEn: 'In 365 days',
      days: 365,
    ),
  ];

  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setModalState) => Container(
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: SafeArea(
          top: false,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Branded Navy-Gold Header
              Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 44,
                      height: 4.5,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.35),
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: const BoxDecoration(
                            color: JeebliColors.yellowBright,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.workspace_premium_rounded,
                            color: JeebliColors.navyDark,
                            size: 24,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                loc.tr('انضم إلى عضوية جيبلي بلس', 'Join Jeebli Plus'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                loc.tr(
                                  'اختر الباقة المناسبة واستمتع بتوصيل مجاني غير محدود',
                                  'Choose your plan & enjoy unlimited free delivery',
                                ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  color: Color(0xFFCBD5E1),
                                ),
                              ),
                            ],
                          ),
                        ),
                        InkWell(
                          onTap: () => Navigator.pop(ctx),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.close_rounded,
                              color: Colors.white,
                              size: 19,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),

              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                    ...List.generate(plans.length, (i) {
                      final p = plans[i];
                      final isSel = selectedPlan == i;
                      return GestureDetector(
                        onTap: () => setModalState(() => selectedPlan = i),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: isSel
                                ? const Color(0xFFFEFCE8)
                                : const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: isSel
                                  ? JeebliColors.yellowDeep
                                  : JeebliColors.cardBorder,
                              width: isSel ? 1.8 : 1.0,
                            ),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                isSel
                                    ? Icons.radio_button_checked_rounded
                                    : Icons.radio_button_off_rounded,
                                color: isSel
                                    ? JeebliColors.navyDark
                                    : JeebliColors.mutedText,
                                size: 22,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            isAr ? p.titleAr : p.titleEn,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 13.5,
                                              fontWeight: FontWeight.w900,
                                              color: JeebliColors.navyText,
                                            ),
                                          ),
                                        ),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: isSel
                                                ? JeebliColors.navyDark
                                                : const Color(0xFFE2E8F0),
                                            borderRadius: BorderRadius.circular(10),
                                          ),
                                          child: Text(
                                            isAr ? p.badgeAr : p.badgeEn,
                                            style: TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 10,
                                              fontWeight: FontWeight.w800,
                                              color: isSel
                                                  ? JeebliColors.yellowBright
                                                  : JeebliColors.navyText,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      isAr ? p.priceAr : p.priceEn,
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w800,
                                        color: JeebliColors.navyPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    }),
                    const SizedBox(height: 6),
                    // ==================== طريقة الدفع (محفظة جيبلي / خدمات متجر Play) ====================
                    Text(
                      loc.tr('اختر طريقة الدفع', 'Choose Payment Method'),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13,
                        fontWeight: FontWeight.w900,
                        color: JeebliColors.navyText,
                      ),
                    ),
                    const SizedBox(height: 8),
                    if (!walletEnabled && !playEnabled)
                      Container(
                        padding: const EdgeInsets.all(12),
                        margin: const EdgeInsets.only(bottom: 10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: const Color(0xFFFECACA)),
                        ),
                        child: Text(
                          loc.tr(
                            'طرق الدفع لاشتراكات VIP موقوفة حالياً من إعدادات المنصة.',
                            'VIP payment methods are currently disabled by admin.',
                          ),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFB91C1C),
                          ),
                        ),
                      ),
                    if (walletEnabled)
                      GestureDetector(
                        onTap: () => setModalState(() {
                          selectedMethod = 'wallet';
                          errorMessage = null;
                        }),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                          decoration: BoxDecoration(
                            color: selectedMethod == 'wallet'
                                ? const Color(0xFFEEF2FF)
                                : const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: selectedMethod == 'wallet'
                                  ? JeebliColors.navyPrimary
                                  : JeebliColors.cardBorder,
                              width: selectedMethod == 'wallet' ? 1.8 : 1.0,
                            ),
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 36,
                                height: 36,
                                decoration: BoxDecoration(
                                  color: JeebliColors.navyDark,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: const Icon(
                                  Icons.account_balance_wallet_rounded,
                                  color: JeebliColors.yellowBright,
                                  size: 20,
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      loc.tr('محفظة جيبلي', 'Jeebli Wallet'),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 13,
                                        fontWeight: FontWeight.w900,
                                        color: JeebliColors.navyText,
                                      ),
                                    ),
                                    Text(
                                      loc.tr(
                                        'رصيدك الحالي: ${_formatIqdWithCommas(walletBalance)} د.ع',
                                        'Balance: ${_formatIqdWithCommas(walletBalance)} IQD',
                                      ),
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: walletBalance >= plans[selectedPlan].priceIqd
                                            ? const Color(0xFF15803D)
                                            : const Color(0xFFB45309),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Icon(
                                selectedMethod == 'wallet'
                                    ? Icons.check_circle_rounded
                                    : Icons.radio_button_unchecked_rounded,
                                color: selectedMethod == 'wallet'
                                    ? JeebliColors.navyPrimary
                                    : JeebliColors.mutedText,
                                size: 22,
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (playEnabled)
                      GestureDetector(
                        onTap: () => setModalState(() {
                          selectedMethod = 'google_play';
                          errorMessage = null;
                        }),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                          decoration: BoxDecoration(
                            color: selectedMethod == 'google_play'
                                ? const Color(0xFFECFDF5)
                                : const Color(0xFFF8FAFC),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: selectedMethod == 'google_play'
                                  ? const Color(0xFF059669)
                                  : JeebliColors.cardBorder,
                              width: selectedMethod == 'google_play' ? 1.8 : 1.0,
                            ),
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 36,
                                height: 36,
                                decoration: BoxDecoration(
                                  color: const Color(0xFF059669),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: const Icon(
                                  Icons.shop_rounded,
                                  color: Colors.white,
                                  size: 20,
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      loc.tr('خدمات متجر Google Play', 'Google Play Billing'),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 13,
                                        fontWeight: FontWeight.w900,
                                        color: JeebliColors.navyText,
                                      ),
                                    ),
                                    Text(
                                      loc.tr(
                                        'الدفع الآمن والتجديد عبر حساب Google Play',
                                        'Secure payment & renewal via Google Play',
                                      ),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                        color: JeebliColors.mutedText,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Icon(
                                selectedMethod == 'google_play'
                                    ? Icons.check_circle_rounded
                                    : Icons.radio_button_unchecked_rounded,
                                color: selectedMethod == 'google_play'
                                    ? const Color(0xFF059669)
                                    : JeebliColors.mutedText,
                                size: 22,
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (errorMessage != null)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                        margin: const EdgeInsets.only(bottom: 10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: const Color(0xFFFECACA)),
                        ),
                        child: Text(
                          errorMessage!,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11.8,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFB91C1C),
                          ),
                        ),
                      ),
                    SizedBox(
                      height: 48,
                      child: ElevatedButton.icon(
                        onPressed: (isSubmitting || (!walletEnabled && !playEnabled))
                            ? null
                            : () async {
                                final chosen = plans[selectedPlan];
                                setModalState(() {
                                  isSubmitting = true;
                                  errorMessage = null;
                                });
                                final ({bool ok, String message}) res;
                                if (selectedMethod == 'google_play') {
                                  res = await JeebliPlayBillingService.instance.purchaseSubscription(
                                    planId: chosen.id,
                                    productId: chosen.playProductId,
                                  );
                                } else {
                                  final wRes = await backend.subscribeJeebliPlus(
                                    planId: chosen.id,
                                    paymentMethod: 'wallet',
                                  );
                                  res = (ok: wRes.ok, message: wRes.message);
                                }
                                if (!ctx.mounted) return;
                                if (!res.ok) {
                                  setModalState(() {
                                    isSubmitting = false;
                                    errorMessage = res.message;
                                  });
                                  return;
                                }
                                onPlanActivated?.call(chosen);
                                Navigator.pop(ctx);
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                      loc.tr(
                                        'تم تفعيل ${chosen.titleAr} بنجاح عبر ${selectedMethod == 'wallet' ? 'محفظة جيبلي' : 'متجر Google Play'}!',
                                        '${chosen.titleEn} activated successfully!',
                                      ),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    backgroundColor: const Color(0xFF15803D),
                                    behavior: SnackBarBehavior.floating,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                  ),
                                );
                              },
                        icon: isSubmitting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2.2,
                                  color: JeebliColors.navyDark,
                                ),
                              )
                            : Icon(
                                selectedMethod == 'google_play'
                                    ? Icons.shop_rounded
                                    : Icons.account_balance_wallet_rounded,
                                size: 20,
                              ),
                        label: Text(
                          isSubmitting
                              ? loc.tr('جاري تأكيد الاشتراك...', 'Processing...')
                              : selectedMethod == 'google_play'
                                  ? loc.tr('الاشتراك عبر متجر Google Play', 'Subscribe via Google Play')
                                  : loc.tr('الاشتراك عبر محفظة جيبلي', 'Subscribe via Jeebli Wallet'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: JeebliColors.yellowBright,
                          foregroundColor: JeebliColors.navyDark,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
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
    ),
  );
}

class _MembershipTx {
  final String id;
  final String titleAr;
  final String titleEn;
  final String dateAr;
  final String dateEn;
  final String amountAr;
  final String amountEn;
  final String methodAr;
  final String methodEn;

  const _MembershipTx({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.dateAr,
    required this.dateEn,
    required this.amountAr,
    required this.amountEn,
    required this.methodAr,
    required this.methodEn,
  });
}

class _MembershipFaq {
  final String id;
  final String qAr;
  final String qEn;
  final String aAr;
  final String aEn;

  const _MembershipFaq({
    required this.id,
    required this.qAr,
    required this.qEn,
    required this.aAr,
    required this.aEn,
  });
}

/// Full-screen "إدارة العضوية" (Membership & Subscription Management) page.
/// Displays active subscription tier, expiry date & progress, delivery & VIP perks,
/// "انضم إلينا" (Join Us / Upgrade) flow, "سجل المعاملات" (Transaction History),
/// and Membership-specific FAQs. Supports live Arabic (RTL) & English (LTR).
class MembershipManagementScreen extends StatefulWidget {
  const MembershipManagementScreen({super.key});

  @override
  State<MembershipManagementScreen> createState() =>
      _MembershipManagementScreenState();
}

class _MembershipManagementScreenState extends State<MembershipManagementScreen> {
  bool _isSubscribed = false;
  String _planNameAr = 'عضوية جيبلي العادية';
  String _planNameEn = 'Jeebli Standard Member';
  String _planPriceAr = 'غير مشترك في جيبلي بلس حالياً';
  String _planPriceEn = 'Not subscribed to Jeebli Plus';
  String _expiryDateAr = '';
  String _expiryDateEn = '';
  int _remainingDays = 0;
  bool _autoRenew = false;
  final Set<String> _expandedFaqs = {'mfaq_1'};

  final List<_MembershipTx> _transactions = [];

  static const List<_MembershipFaq> _faqs = [
    _MembershipFaq(
      id: 'mfaq_1',
      qAr: 'ما هي عضوية جيبلي بلس وما مزايا التوصيل فيها؟',
      qEn: 'What is Jeebli Plus and what delivery perks does it include?',
      aAr:
          'عضوية جيبلي بلس هي اشتراك مميز يمنحك توصيلاً مجانياً غير محدود على جميع طلبات المطاعم والأسواق المؤهلة، مع أولوية قصوى في تعيين أقرب كابتن ومضاعفة نقاط جيبلي على كل طلب.',
      aEn:
          'Jeebli Plus is a premium membership offering unlimited free delivery on eligible restaurants and stores, top courier priority, and 2x Jeebli Points on every order.',
    ),
    _MembershipFaq(
      id: 'mfaq_2',
      qAr: 'كيف أشترك أو أرقي باقتي عبر «انضم إلينا»؟',
      qEn: 'How do I subscribe or upgrade via "Join Us"?',
      aAr:
          'اضغط على زر «انضم إلينا» واختر الباقة المناسبة لك (الشهرية، الربع سنوية، أو السنوية الأوفر)، ثم أكمل الدفع بضغطة زر عبر محفظة جيبلي أو زين كاش لتُفعّل جميع المزايا فوراً.',
      aEn:
          'Tap "Join Us", pick your preferred plan (Monthly, Quarterly, or Annual), and confirm via Jeebli Wallet or ZainCash to unlock all perks immediately.',
    ),
    _MembershipFaq(
      id: 'mfaq_3',
      qAr: 'متى ينتهي اشتراكي وكيف أتابع تاريخ الصلاحية؟',
      qEn: 'When does my subscription expire and where do I check it?',
      aAr:
          'يظهر تاريخ صلاحية انتهاء اشتراكك والأيام المتبقية بوضوح في بطاقة الاشتراك أعلى هذه الصفحة. كما نرسل لك إشعاراً تذكيرياً قبل موعد الانتهاء بـ 3 أيام.',
      aEn:
          'Your exact expiry date and remaining days are always displayed on the subscription card at the top of this page, and we send a reminder 3 days before expiry.',
    ),
    _MembershipFaq(
      id: 'mfaq_4',
      qAr: 'هل يمكنني إيقاف التجديد التلقائي أو إلغاء الاشتراك؟',
      qEn: 'Can I turn off auto-renewal or cancel anytime?',
      aAr:
          'نعم بكل سهولة! يمكنك إيقاف خيار «التجديد التلقائي» في أي وقت من هذه الصفحة بدون أي رسوم إضافية، وستستمر بالاستفادة من جميع مزايا التوصيل والخصومات حتى نهاية تاريخ الصلاحية الحالي.',
      aEn:
          'Yes! You can toggle off Auto-Renewal anytime right from this page with zero penalties, and you will keep all delivery and VIP perks until your current expiry date.',
    ),
    _MembershipFaq(
      id: 'mfaq_5',
      qAr: 'هل يشمل التوصيل المجاني جميع المطاعم والمتاجر؟',
      qEn: 'Does free delivery cover all restaurants and stores?',
      aAr:
          'يشمل التوصيل المجاني جميع المطاعم والسوبرماركت والصيدليات المشاركة في جيبلي بلس للطلبات التي تحقق الحد الأدنى البسيط (10,000 د.ع)، مع خصومات إضافية تصل إلى 40% للأعضاء.',
      aEn:
          'Free delivery applies across all participating Jeebli Plus restaurants, supermarkets, and pharmacies on orders meeting the 10,000 IQD minimum, plus up to 40% member-only discounts.',
    ),
    _MembershipFaq(
      id: 'mfaq_6',
      qAr: 'أين أجد فواتير وسجل معاملات اشتراكي؟',
      qEn: 'Where can I view my subscription transaction history?',
      aAr:
          'اضغط على زر «سجل المعاملات» في هذه الصفحة لعرض كامل تفاصيل دفعات الاشتراك والتجديدات والتواريخ وطريقة الدفع المستخدمة لكل عملية.',
      aEn:
          'Tap the "Transaction History" button on this page to view every subscription payment, renewal date, amount, and payment method.',
    ),
  ];

  void _openJoinUsSheet() {
    showJeebliPlusJoinSheet(
      context,
      onPlanActivated: (chosen) {
        setState(() {
          _isSubscribed = true;
          _autoRenew = true;
          _planNameAr = 'جيبلي بلس • ${chosen.titleAr}';
          _planNameEn = 'Jeebli Plus • ${chosen.titleEn}';
          _planPriceAr = chosen.priceAr;
          _planPriceEn = chosen.priceEn;
          _expiryDateAr = chosen.expiryAr;
          _expiryDateEn = chosen.expiryEn;
          _remainingDays = chosen.days;
          _transactions.insert(
            0,
            _MembershipTx(
              id: 'TX-${9100 + _transactions.length}',
              titleAr: 'تفعيل ${chosen.titleAr}',
              titleEn: 'Activated ${chosen.titleEn}',
              dateAr: 'اليوم • الآن',
              dateEn: 'Today • Now',
              amountAr: chosen.amountAr,
              amountEn: chosen.amountEn,
              methodAr: 'محفظة جيبلي',
              methodEn: 'Jeebli Wallet',
            ),
          );
        });
      },
    );
  }

  void _openTransactionsSheet() {
    final loc = JeebliLocale.instance;
    final isAr = loc.isArabic;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.72,
        ),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: SafeArea(
          top: false,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Header
              Container(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 44,
                      height: 4.5,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.35),
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Container(
                          width: 42,
                          height: 42,
                          decoration: const BoxDecoration(
                            color: JeebliColors.yellowBright,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.receipt_long_rounded,
                            color: JeebliColors.navyDark,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                loc.tr('سجل المعاملات', 'Transaction History'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                loc.tr(
                                  'جميع فواتير وتجديدات اشتراكك في جيبلي',
                                  'All your Jeebli subscription payments & renewals',
                                ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.2,
                                  color: Color(0xFFCBD5E1),
                                ),
                              ),
                            ],
                          ),
                        ),
                        InkWell(
                          onTap: () => Navigator.pop(ctx),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.close_rounded,
                              color: Colors.white,
                              size: 19,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),

              Flexible(
                child: _transactions.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.fromLTRB(24, 34, 24, 38),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 58,
                              height: 58,
                              decoration: BoxDecoration(
                                color: JeebliColors.pageBg,
                                shape: BoxShape.circle,
                                border: Border.all(color: JeebliColors.cardBorder),
                              ),
                              child: const Icon(
                                Icons.receipt_long_outlined,
                                color: JeebliColors.mutedText,
                                size: 28,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Text(
                              loc.tr(
                                'لا توجد معاملات اشتراك بعد',
                                'No subscription transactions yet',
                              ),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 14.5,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyText,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              loc.tr(
                                'ستظهر هنا فواتير اشتراكاتك وتجديداتك فور الاشتراك في عضوية جيبلي بلس',
                                'Your subscription invoices and renewals will appear here once you subscribe to Jeebli Plus',
                              ),
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                color: JeebliColors.mutedText,
                              ),
                            ),
                          ],
                        ),
                      )
                    : ListView.separated(
                  shrinkWrap: true,
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 22),
                  itemCount: _transactions.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (_, idx) {
                    final tx = _transactions[idx];
                    return Container(
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            decoration: const BoxDecoration(
                              color: Color(0xFFDCFCE7),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.check_circle_rounded,
                              color: Color(0xFF15803D),
                              size: 21,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  isAr ? tx.titleAr : tx.titleEn,
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 13,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                                Text(
                                  '${isAr ? tx.dateAr : tx.dateEn} • ${isAr ? tx.methodAr : tx.methodEn}',
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    color: JeebliColors.mutedText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(
                                isAr ? tx.amountAr : tx.amountEn,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                              Text(
                                tx.id,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  color: JeebliColors.mutedText,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final isAr = loc.isArabic;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== Branded Header ====================
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 22),
                child: Column(
                  children: [
                    Row(
                      children: [
                        InkWell(
                          onTap: () => Navigator.of(context).pop(),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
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
                                loc.tr('إدارة العضوية', 'Manage Membership'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 18.5,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                loc.tr(
                                  'اشتراكاتك ومزايا التوصيل في تطبيق جيبلي',
                                  'Your Jeebli subscriptions & delivery perks',
                                ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  color: Color(0xFFCBD5E1),
                                ),
                              ),
                            ],
                          ),
                        ),
                        // Transaction History quick icon
                        InkWell(
                          onTap: _openTransactionsSheet,
                          borderRadius: BorderRadius.circular(18),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: JeebliColors.yellowBright.withValues(alpha: 0.45),
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.receipt_long_rounded,
                                  color: JeebliColors.yellowBright,
                                  size: 16,
                                ),
                                const SizedBox(width: 4),
                                Text(
                                  loc.tr('السجل', 'History'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.white,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    // Active Subscription Summary Card
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: [
                            Colors.white.withValues(alpha: 0.14),
                            Colors.white.withValues(alpha: 0.06),
                          ],
                          begin: Alignment.topRight,
                          end: Alignment.bottomLeft,
                        ),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: JeebliColors.yellowBright.withValues(alpha: 0.55),
                          width: 1.2,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 46,
                                height: 46,
                                decoration: const BoxDecoration(
                                  gradient: LinearGradient(
                                    colors: [
                                      JeebliColors.yellowLight,
                                      JeebliColors.yellowDeep,
                                    ],
                                  ),
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.workspace_premium_rounded,
                                  color: JeebliColors.navyDark,
                                  size: 26,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            isAr ? _planNameAr : _planNameEn,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 14.5,
                                              fontWeight: FontWeight.w900,
                                              color: Colors.white,
                                            ),
                                          ),
                                        ),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: _isSubscribed
                                                ? const Color(0xFF10B981)
                                                : const Color(0xFF64748B),
                                            borderRadius: BorderRadius.circular(10),
                                          ),
                                          child: Text(
                                            _isSubscribed
                                                ? loc.tr('نشط', 'Active')
                                                : loc.tr('غير مشترك', 'Inactive'),
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.w900,
                                              color: Colors.white,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    Text(
                                      isAr ? _planPriceAr : _planPriceEn,
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                        color: JeebliColors.yellowLight,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          // Expiry Date & Remaining Days Strip
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                            decoration: BoxDecoration(
                              color: JeebliColors.navyDark.withValues(alpha: 0.55),
                              borderRadius: BorderRadius.circular(13),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  _isSubscribed
                                      ? Icons.event_available_rounded
                                      : Icons.info_outline_rounded,
                                  color: JeebliColors.yellowBright,
                                  size: 18,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    _isSubscribed
                                        ? loc.tr(
                                            'تاريخ انتهاء الاشتراك: $_expiryDateAr',
                                            'Subscription expires: $_expiryDateEn',
                                          )
                                        : loc.tr(
                                            'لست مشتركاً في جيبلي بلس بعد — اشترك للحصول على توصيل مجاني',
                                            'You are not subscribed yet — join for unlimited free delivery',
                                          ),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                                if (_isSubscribed)
                                  Text(
                                    loc.tr('$_remainingDays يوم', '${_remainingDays}d left'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.yellowBright,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                          // Action Buttons: «انضم إلينا» + «سجل المعاملات»
                          Row(
                            children: [
                              Expanded(
                                child: SizedBox(
                                  height: 44,
                                  child: ElevatedButton.icon(
                                    onPressed: _openJoinUsSheet,
                                    icon: const Icon(Icons.bolt_rounded, size: 19),
                                    label: Text(
                                      loc.tr('انضم إلينا', 'Join Us'),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w900,
                                      ),
                                    ),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: JeebliColors.yellowBright,
                                      foregroundColor: JeebliColors.navyDark,
                                      elevation: 0,
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(13),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: SizedBox(
                                  height: 44,
                                  child: OutlinedButton.icon(
                                    onPressed: _openTransactionsSheet,
                                    icon: const Icon(Icons.history_rounded, size: 18),
                                    label: Text(
                                      loc.tr('سجل المعاملات', 'Transactions'),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12.8,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                    style: OutlinedButton.styleFrom(
                                      foregroundColor: Colors.white,
                                      side: BorderSide(
                                        color: Colors.white.withValues(alpha: 0.4),
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(13),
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
          ),

          // ==================== Body Content ====================
          Expanded(
            child: ListView(
              padding: EdgeInsets.fromLTRB(16, 16, 16, bottomInset + 28),
              children: [
                // Auto-Renew Control Card (only visible when subscribed)
                if (_isSubscribed) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: JeebliColors.cardBorder),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 38,
                          height: 38,
                          decoration: const BoxDecoration(
                            color: Color(0xFFFEF3C7),
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.autorenew_rounded,
                            color: JeebliColors.navyDark,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                loc.tr('التجديد التلقائي للاشتراك', 'Auto-Renewal'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                              Text(
                                _autoRenew
                                    ? loc.tr(
                                        'يتجدد تلقائياً في $_expiryDateAr',
                                        'Auto-renews on $_expiryDateEn',
                                      )
                                    : loc.tr(
                                        'التجديد التلقائي متوقف حالياً',
                                        'Auto-renewal is currently off',
                                      ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.2,
                                  color: JeebliColors.mutedText,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Switch(
                          value: _autoRenew,
                          activeThumbColor: JeebliColors.navyDark,
                          activeTrackColor: JeebliColors.yellowBright,
                          onChanged: (v) => setState(() => _autoRenew = v),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                ],

                // Delivery & VIP Perks Section
                Text(
                  loc.tr('مزايا التوصيل والعضوية', 'Delivery & Membership Perks'),
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 15,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyText,
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: JeebliColors.cardBorder),
                  ),
                  child: Column(
                    children: [
                      _PerkTile(
                        icon: Icons.delivery_dining_rounded,
                        iconBg: const Color(0xFFDCFCE7),
                        iconColor: const Color(0xFF15803D),
                        title: loc.tr(
                          'توصيل مجاني غير محدود',
                          'Unlimited Free Delivery',
                        ),
                        subtitle: loc.tr(
                          'توصيل مجاني على جميع المطاعم والمتاجر المشاركة بدون حد شهري',
                          'Free delivery on all participating restaurants & stores',
                        ),
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _PerkTile(
                        icon: Icons.flash_on_rounded,
                        iconBg: const Color(0xFFFEF3C7),
                        iconColor: const Color(0xFFD97706),
                        title: loc.tr(
                          'أولوية قصوى للمندوب والتجهيز',
                          'Priority Courier & Prep',
                        ),
                        subtitle: loc.tr(
                          'تعيين أقرب كابتن فوراً لطلباتك لضمان أسرع وصول ممكن',
                          'Nearest captain assigned immediately for fastest arrival',
                        ),
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _PerkTile(
                        icon: Icons.local_offer_rounded,
                        iconBg: const Color(0xFFFEE2E2),
                        iconColor: JeebliColors.badgeRed,
                        title: loc.tr(
                          'خصومات حصرية تصل إلى 40%',
                          'Exclusive Discounts up to 40%',
                        ),
                        subtitle: loc.tr(
                          'عروض خاصة وكوبونات شهرية مخصصة لمشتركي جيبلي بلس فقط',
                          'Member-only deals and monthly coupons',
                        ),
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _PerkTile(
                        icon: Icons.stars_rounded,
                        iconBg: const Color(0xFFEDE9FE),
                        iconColor: const Color(0xFF6D28D9),
                        title: loc.tr(
                          'مضاعفة نقاط جيبلي (×2)',
                          'Double Jeebli Points (2x)',
                        ),
                        subtitle: loc.tr(
                          'اكسب ضعف النقاط مع كل طلب واستبدلها برصيد وهدايا فورية',
                          'Earn 2x loyalty points on every order for instant rewards',
                        ),
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _PerkTile(
                        icon: Icons.support_agent_rounded,
                        iconBg: const Color(0xFFE0F2FE),
                        iconColor: const Color(0xFF0284C7),
                        title: loc.tr(
                          'دعم فني VIP فوري 24/7',
                          'Instant 24/7 VIP Support',
                        ),
                        subtitle: loc.tr(
                          'أولوية الرد المباشر من فريق خدمة عملاء جيبلي في أي وقت',
                          'Priority live care from our support specialists anytime',
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 18),

                // Membership-specific FAQs Section
                Text(
                  loc.tr(
                    'الأسئلة المتكررة حول الاشتراكات والعضوية',
                    'Membership & Subscription FAQs',
                  ),
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 15,
                    fontWeight: FontWeight.w900,
                    color: JeebliColors.navyText,
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: JeebliColors.cardBorder),
                  ),
                  child: Column(
                    children: List.generate(_faqs.length, (i) {
                      final faq = _faqs[i];
                      final expanded = _expandedFaqs.contains(faq.id);
                      final isLast = i == _faqs.length - 1;
                      return Column(
                        children: [
                          InkWell(
                            onTap: () {
                              setState(() {
                                if (expanded) {
                                  _expandedFaqs.remove(faq.id);
                                } else {
                                  _expandedFaqs.add(faq.id);
                                }
                              });
                            },
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 12,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          isAr ? faq.qAr : faq.qEn,
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 13,
                                            fontWeight: FontWeight.w800,
                                            color: JeebliColors.navyText,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      AnimatedRotation(
                                        turns: expanded ? 0.5 : 0.0,
                                        duration: const Duration(milliseconds: 180),
                                        child: Container(
                                          width: 26,
                                          height: 26,
                                          decoration: BoxDecoration(
                                            color: expanded
                                                ? JeebliColors.yellowBright
                                                : JeebliColors.searchFieldBg,
                                            shape: BoxShape.circle,
                                          ),
                                          child: const Icon(
                                            Icons.keyboard_arrow_down_rounded,
                                            size: 18,
                                            color: JeebliColors.navyDark,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  AnimatedCrossFade(
                                    firstChild: const SizedBox.shrink(),
                                    secondChild: Container(
                                      margin: const EdgeInsets.only(top: 10),
                                      padding: const EdgeInsets.all(12),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF8FAFC),
                                        borderRadius: BorderRadius.circular(12),
                                        border: Border.all(
                                          color: const Color(0xFFE2E8F0),
                                        ),
                                      ),
                                      child: Text(
                                        isAr ? faq.aAr : faq.aEn,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 12.2,
                                          height: 1.6,
                                          fontWeight: FontWeight.w600,
                                          color: Color(0xFF334155),
                                        ),
                                      ),
                                    ),
                                    crossFadeState: expanded
                                        ? CrossFadeState.showSecond
                                        : CrossFadeState.showFirst,
                                    duration: const Duration(milliseconds: 180),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          if (!isLast)
                            const Divider(
                              height: 1,
                              indent: 14,
                              endIndent: 14,
                              color: JeebliColors.cardBorder,
                            ),
                        ],
                      );
                    }),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PerkTile extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String subtitle;

  const _PerkTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: iconBg,
            borderRadius: BorderRadius.circular(13),
          ),
          child: Icon(icon, color: iconColor, size: 22),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13.5,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyText,
                ),
              ),
              Text(
                subtitle,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 11.5,
                  color: JeebliColors.mutedText,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
