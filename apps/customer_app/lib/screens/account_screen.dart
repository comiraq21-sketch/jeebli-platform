import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_favorites.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';
import 'courier_map_picker_screen.dart';
import 'about_jeebli_screen.dart';
import 'auth_screens.dart';
import 'delivery_addresses_screen.dart';
import 'faq_screen.dart';
import 'favorites_screen.dart';
import 'invite_friends_screen.dart';
import 'legal_policies_screen.dart';
import 'membership_management_screen.dart';
import 'membership_rewards_screen.dart';
import 'profile_screen.dart';
import 'wallet_topup_flows.dart';

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  CustomerProfileData _profile = CustomerProfileData(
    firstName: 'عميل',
    lastName: 'جيبلي',
    nickname: '',
    birthDate: DateTime(1998, 1, 1),
    gender: 'ذكر',
    phone: '',
    facebookLinked: false,
    googleLinked: false,
    phoneLinked: true,
  );
  int _walletBalance = 0;
  String _selectedAddressId = 'acc_addr_1';
  String _selectedPaymentMethod = 'نقداً عند الاستلام';
  bool _notificationsEnabled = true;

  String get _userName {
    final live = JeebliBackendService.instance.currentUser;
    if (live != null && live.fullName.trim().isNotEmpty) return live.fullName;
    return _profile.fullName;
  }

  String get _userPhone {
    final live = JeebliBackendService.instance.currentUser;
    if (live != null) {
      if (live.phone.trim().isNotEmpty) return live.phone;
      if (live.email.trim().isNotEmpty) return live.email;
    }
    return _profile.phone;
  }

  int get _effectiveWalletBalance {
    final live = JeebliBackendService.instance.currentUser;
    if (live != null) return live.walletBalanceIqd + _walletBalance;
    return _walletBalance;
  }

  final List<SavedCourierAddress> _savedAddresses = [];

  String get _selectedAddress {
    final found = _savedAddresses.where((a) => a.id == _selectedAddressId);
    if (found.isNotEmpty) return found.first.address;
    return _savedAddresses.isNotEmpty ? _savedAddresses.first.address : 'أضف عنوان التوصيل';
  }

  String _formatIqd(int amount) {
    final str = amount.toString();
    final reg = RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))');
    final formatted = str.replaceAllMapped(reg, (m) => '${m[1]},');
    return '$formatted د.ع';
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

  void _openProfileScreen() {
    final live = JeebliBackendService.instance.currentUser;
    CustomerProfileData initial = _profile;
    if (live != null) {
      final parts = live.fullName.trim().split(RegExp(r'\s+'));
      initial = _profile.copyWith(
        firstName: parts.isNotEmpty && parts.first.isNotEmpty ? parts.first : _profile.firstName,
        lastName: parts.length > 1 ? parts.sublist(1).join(' ') : '',
        phone: live.phone.trim(),
        phoneLinked: live.phone.trim().isNotEmpty,
        googleLinked: false,
        facebookLinked: false,
      );
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ProfileScreen(
          initialData: initial,
          onSave: (updated) {
            setState(() => _profile = updated);
          },
          onDeleteAccount: () async {
            final res = await JeebliBackendService.instance.deleteMyAccount();
            if (!mounted) return;
            if (!res.ok) {
              _showSnack(res.error ?? 'تعذر تنفيذ حذف الحساب. يرجى المحاولة لاحقاً.');
              return;
            }
            _showSnack('تم تعطيل الحساب وإبطال جميع الجلسات بنجاح');
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute<void>(builder: (_) => const AuthLoginScreen()),
              (_) => false,
            );
          },
        ),
      ),
    );
  }

  void _openLanguageSheet() {
    String tempLang = JeebliLocale.instance.languageCode;
    final loc = JeebliLocale.instance;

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
                Container(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                      begin: Alignment.topRight,
                      end: Alignment.bottomLeft,
                    ),
                    borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                  ),
                  child: Column(
                    children: [
                      Container(
                        width: 44,
                        height: 4,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.35),
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                      const SizedBox(height: 12),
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
                              Icons.language_rounded,
                              color: JeebliColors.navyDark,
                              size: 23,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  loc.tr('لغة التطبيق', 'App Language'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 16.5,
                                    fontWeight: FontWeight.w900,
                                    color: Colors.white,
                                  ),
                                ),
                                Text(
                                  loc.tr(
                                    'اختر لغتك المفضلة للتطبيق',
                                    'Choose your preferred app language',
                                  ),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: JeebliColors.yellowLight,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          GestureDetector(
                            onTap: () => Navigator.pop(ctx),
                            child: Container(
                              width: 32,
                              height: 32,
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.16),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.close_rounded,
                                color: Colors.white,
                                size: 18,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _PaymentChoiceTile(
                        icon: Icons.translate_rounded,
                        iconBg: const Color(0xFFDCFCE7),
                        iconColor: const Color(0xFF15803D),
                        title: 'العربية',
                        subtitle: 'اللغة العربية (من اليمين إلى اليسار)',
                        selected: tempLang == 'ar',
                        onTap: () => setModalState(() => tempLang = 'ar'),
                      ),
                      const SizedBox(height: 10),
                      _PaymentChoiceTile(
                        icon: Icons.public_rounded,
                        iconBg: const Color(0xFFEDE9FE),
                        iconColor: const Color(0xFF6D28D9),
                        title: 'English',
                        subtitle: 'English Language (Left to Right)',
                        selected: tempLang == 'en',
                        onTap: () => setModalState(() => tempLang = 'en'),
                      ),
                      const SizedBox(height: 18),
                      SizedBox(
                        height: 48,
                        child: ElevatedButton.icon(
                          onPressed: () {
                            JeebliLocale.instance.setLanguage(tempLang);
                            Navigator.pop(ctx);
                            _showSnack(
                              tempLang == 'ar'
                                  ? 'تم تحويل لغة التطبيق إلى العربية'
                                  : 'App language switched to English',
                            );
                          },
                          icon: const Icon(Icons.check_circle_rounded, size: 20),
                          label: Text(
                            tempLang == 'ar' ? 'حفظ' : 'Save',
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15,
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
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openPaymentMethodSheet() {
    String tempMethod = _selectedPaymentMethod;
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
                      colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                      begin: Alignment.topRight,
                      end: Alignment.bottomLeft,
                    ),
                    borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                  ),
                  child: Column(
                    children: [
                      Container(
                        width: 44,
                        height: 4,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.35),
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                      const SizedBox(height: 12),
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
                              Icons.credit_card_rounded,
                              color: JeebliColors.navyDark,
                              size: 22,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t('اختيار طريقة الدفع'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 16.5,
                                    fontWeight: FontWeight.w900,
                                    color: Colors.white,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t('حدد طريقة الدفع الافتراضية لطلباتك'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: JeebliColors.yellowLight,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          GestureDetector(
                            onTap: () => Navigator.pop(ctx),
                            child: Container(
                              width: 32,
                              height: 32,
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.16),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.close_rounded,
                                color: Colors.white,
                                size: 18,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Option 1: نقداً عند الاستلام
                      _PaymentChoiceTile(
                        icon: Icons.payments_rounded,
                        iconBg: const Color(0xFFDCFCE7),
                        iconColor: const Color(0xFF15803D),
                        title: 'نقداً عند الاستلام',
                        subtitle: 'ادفع للمندوب نقداً فور استلام طلبك',
                        selected: tempMethod == 'نقداً عند الاستلام',
                        onTap: () => setModalState(() => tempMethod = 'نقداً عند الاستلام'),
                      ),
                      const SizedBox(height: 10),

                      // Option 2: عن طريق محفظة جيبلي
                      _PaymentChoiceTile(
                        icon: Icons.account_balance_wallet_rounded,
                        iconBg: JeebliColors.navyDark,
                        iconColor: JeebliColors.yellowBright,
                        title: 'عن طريق محفظة جيبلي',
                        subtitle: 'رصيدك المتاح: ${_formatIqd(_effectiveWalletBalance)}',
                        selected: tempMethod == 'عن طريق محفظة جيبلي',
                        onTap: () => setModalState(() => tempMethod = 'عن طريق محفظة جيبلي'),
                      ),

                      const SizedBox(height: 18),

                      // Save Button («حفظ»)
                      SizedBox(
                        height: 48,
                        child: ElevatedButton.icon(
                          onPressed: () {
                            setState(() => _selectedPaymentMethod = tempMethod);
                            Navigator.pop(ctx);
                            _showSnack('تم حفظ طريقة الدفع: $tempMethod');
                          },
                          icon: const Icon(Icons.check_circle_rounded, size: 20),
                          label: Text(
                            JeebliLocale.instance.t('حفظ'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15,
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
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _openTopUpSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => WalletTopUpSheet(
        currentBalance: _walletBalance,
        onTopUpSuccess: (amount) {
          setState(() => _walletBalance += amount);
          _showSnack('تم شحن ${_formatIqd(amount)} بنجاح في محفظة جيبلي!');
        },
      ),
    );
  }

  void _openAddressesSheet() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => DeliveryAddressesScreen(
          initialAddresses: _savedAddresses,
          selectedAddressId: _selectedAddressId,
          onSelectDefault: (addr) {
            setState(() => _selectedAddressId = addr.id);
          },
          onAddAddress: (addr) {
            setState(() {
              _savedAddresses.insert(0, addr);
              _selectedAddressId = addr.id;
            });
          },
          onUpdateAddress: (addr) {
            setState(() {
              final idx = _savedAddresses.indexWhere((a) => a.id == addr.id);
              if (idx != -1) _savedAddresses[idx] = addr;
            });
          },
          onDeleteAddress: (id) {
            setState(() {
              _savedAddresses.removeWhere((a) => a.id == id);
              if (_selectedAddressId == id && _savedAddresses.isNotEmpty) {
                _selectedAddressId = _savedAddresses.first.id;
              }
            });
          },
        ),
      ),
    );
  }

  void _openSupportSheet() {
    final loc = JeebliLocale.instance;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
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
                    colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 44,
                      height: 4,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.35),
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                    const SizedBox(height: 12),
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
                            Icons.headset_mic_rounded,
                            color: JeebliColors.navyDark,
                            size: 24,
                          ),
                        ),
                        const SizedBox(width: 11),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                loc.tr('المساعدة والدعم الفني', 'Help & Support'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                loc.tr(
                                  'فريق خدمة عملاء جيبلي جاهز لمساعدتك 24/7',
                                  'Jeebli support team is here for you 24/7',
                                ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  color: JeebliColors.yellowLight,
                                ),
                              ),
                            ],
                          ),
                        ),
                        GestureDetector(
                          onTap: () => Navigator.pop(ctx),
                          child: Container(
                            width: 32,
                            height: 32,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.16),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.close_rounded,
                              color: Colors.white,
                              size: 18,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),

              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF8FAFC),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Text(
                        loc.tr(
                          'الدعم الفوري والاتصال المباشر غير مفعلين حالياً داخل التطبيق.\nلمتابعة أي طلب حالي يمكنك استخدام دردشة الطلب داخل شاشة «طلباتي»، أو التواصل عبر ${JeebliBackendService.instance.supportEmail}.',
                          'Live chat and direct calling are not enabled inside the app yet.\nUse real order chat inside My Orders or email ${JeebliBackendService.instance.supportEmail}.',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.5,
                          color: JeebliColors.subText,
                          height: 1.6,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _confirmLogout() {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          JeebliLocale.instance.t('تسجيل الخروج'),
          style: TextStyle(
            fontFamily: 'Cairo',
            fontWeight: FontWeight.w800,
            color: JeebliColors.navyText,
          ),
        ),
        content: Text(
          JeebliLocale.instance.t('هل أنت متأكد من رغبتك في تسجيل الخروج من حسابك؟'),
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 13.5,
            color: JeebliColors.subText,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(
              JeebliLocale.instance.t('إلغاء'),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontWeight: FontWeight.w700,
                color: JeebliColors.navyText,
              ),
            ),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: JeebliColors.badgeRed,
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            onPressed: () async {
              Navigator.pop(ctx);
              await JeebliBackendService.instance.logout();
              if (!context.mounted) return;
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute<void>(builder: (_) => const AuthLoginScreen()),
                (_) => false,
              );
            },
            child: Text(
              JeebliLocale.instance.t('خروج'),
              style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final media = MediaQuery.of(context);
    final topPad = media.padding.top;
    final bottomPad = media.padding.bottom;

    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      padding: EdgeInsets.only(bottom: 112 + bottomPad),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // ==================== 1. Curved Navy & Gold Profile Header + Stats Bar ====================
          SizedBox(
            height: 192 + topPad,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 158 + topPad,
                  child: CustomPaint(
                    painter: SubpageWaveHeaderPainter(),
                  ),
                ),

                // User Profile Header Row
                Positioned(
                  top: topPad + 12,
                  left: 16,
                  right: 16,
                  child: Row(
                    children: [
                      // Golden-ringed Avatar
                      Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Container(
                            width: 62,
                            height: 62,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              gradient: const LinearGradient(
                                colors: [JeebliColors.yellowLight, JeebliColors.yellowDeep],
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              ),
                              border: Border.all(color: Colors.white, width: 2.5),
                            ),
                            child: Icon(
                              _profile.gender == 'أنثى'
                                  ? Icons.face_3_rounded
                                  : Icons.person_rounded,
                              size: 35,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                          Positioned(
                            left: -2,
                            bottom: 0,
                            child: Container(
                              width: 21,
                              height: 21,
                              decoration: BoxDecoration(
                                color: const Color(0xFF10B981),
                                shape: BoxShape.circle,
                                border: Border.all(color: JeebliColors.navyDark, width: 2),
                              ),
                              child: const Icon(Icons.check_rounded, size: 12, color: Colors.white),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(width: 12),

                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              JeebliLocale.instance.t(_userName),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 17.5,
                                fontWeight: FontWeight.w900,
                                color: Colors.white,
                                height: 1.15,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Directionality(
                              textDirection: TextDirection.ltr,
                              child: Text(
                                JeebliLocale.instance.t(_userPhone),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFFCBD5E1),
                                ),
                              ),
                            ),
                            const SizedBox(height: 4),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.workspace_premium_rounded,
                                    size: 13,
                                    color: JeebliColors.navyDark,
                                  ),
                                  SizedBox(width: 3),
                                  Text(
                                    JeebliLocale.instance.t(
                                      (JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0) == 0
                                          ? 'عضو جيبلي'
                                          : 'عضو جيبلي ${MembershipTier.forPoints(JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0).name}',
                                    ),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.navyDark,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Stacked Icon-Only Action Buttons: Profile (top) + Manage Membership (below)
                      Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Tooltip(
                            message: loc.tr('الملف الشخصي', 'Profile'),
                            child: InkWell(
                              onTap: _openProfileScreen,
                              borderRadius: BorderRadius.circular(20),
                              child: Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.16),
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: JeebliColors.yellowBright.withValues(alpha: 0.72),
                                    width: 1.3,
                                  ),
                                ),
                                child: const Icon(
                                  Icons.person_outline_rounded,
                                  color: JeebliColors.yellowBright,
                                  size: 20,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 8),
                          Tooltip(
                            message: loc.tr('إدارة العضوية', 'Manage Membership'),
                            child: InkWell(
                              onTap: () {
                                Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => const MembershipManagementScreen(),
                                  ),
                                );
                              },
                              borderRadius: BorderRadius.circular(20),
                              child: Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  gradient: const LinearGradient(
                                    colors: [
                                      JeebliColors.yellowLight,
                                      JeebliColors.yellowDeep,
                                    ],
                                    begin: Alignment.topLeft,
                                    end: Alignment.bottomRight,
                                  ),
                                  shape: BoxShape.circle,
                                  boxShadow: [
                                    BoxShadow(
                                      color: JeebliColors.yellowBright.withValues(alpha: 0.35),
                                      blurRadius: 8,
                                      offset: const Offset(0, 2),
                                    ),
                                  ],
                                ),
                                child: const Icon(
                                  Icons.workspace_premium_rounded,
                                  color: JeebliColors.navyDark,
                                  size: 20,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                // Floating 3-Metric Stats Bar overlapping the wave
                Positioned(
                  left: 14,
                  right: 14,
                  bottom: 0,
                  child: Container(
                    height: 66,
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: JeebliColors.navyDark.withValues(alpha: 0.10),
                          blurRadius: 14,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        _StatCell(
                          value: _formatIqd(_effectiveWalletBalance),
                          label: 'المحفظة',
                        ),
                        Container(width: 1, height: 34, color: JeebliColors.cardBorder),
                        _StatCell(
                          value: '${JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0}',
                          label: 'نقاط جيبلي',
                        ),
                        Container(width: 1, height: 34, color: JeebliColors.cardBorder),
                        _StatCell(
                          value: '${JeebliBackendService.instance.liveOrders.length}',
                          label: 'طلباتي',
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 14),

          // ==================== 2. Jeebli Wallet Hero Card ====================
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                gradient: const LinearGradient(
                  colors: [JeebliColors.navyDark, Color(0xFF123573)],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
                boxShadow: [
                  BoxShadow(
                    color: JeebliColors.navyDark.withValues(alpha: 0.22),
                    blurRadius: 14,
                    offset: const Offset(0, 5),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(
                              Icons.account_balance_wallet_rounded,
                              color: JeebliColors.yellowBright,
                              size: 18,
                            ),
                            SizedBox(width: 6),
                            Text(
                              JeebliLocale.instance.t('محفظة جيبلي'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFFCBD5E1),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          JeebliLocale.instance.t(_formatIqd(_effectiveWalletBalance)),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 23,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                            height: 1.1,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          JeebliLocale.instance.t('متاح للدفع الفوري في جميع الطلبات'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            color: Color(0xFF94A3B8),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Material(
                    color: JeebliColors.yellowBright,
                    borderRadius: BorderRadius.circular(14),
                    child: InkWell(
                      onTap: _openTopUpSheet,
                      borderRadius: BorderRadius.circular(14),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        child: Text(
                          loc.tr('شحن الرصيد +', 'Top Up +'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyDark,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // ==================== 3. Grouped Menu Items ("حسابي وتفضيلاتي") ====================
          _GroupTitle(title: loc.tr('حسابي وتفضيلاتي', 'My Account & Preferences')),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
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
                children: [
                  _AccountMenuItem(
                    icon: Icons.location_on_rounded,
                    iconBg: const Color(0xFFFEF3C7),
                    iconColor: JeebliColors.navyDark,
                    title: loc.tr('عناوين التوصيل', 'Delivery Addresses'),
                    subtitle: _selectedAddress,
                    onTap: _openAddressesSheet,
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  ListenableBuilder(
                    listenable: JeebliFavorites.instance,
                    builder: (_, _) {
                      final count = JeebliFavorites.instance.items.length;
                      return _AccountMenuItem(
                        icon: Icons.favorite_rounded,
                        iconBg: const Color(0xFFFEE2E2),
                        iconColor: JeebliColors.badgeRed,
                        title: loc.tr('المفضلة', 'Favorites'),
                        subtitle: loc.tr('$count مطاعم ومتاجر وأكلات', '$count saved items'),
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => const FavoritesScreen(),
                            ),
                          );
                        },
                      );
                    },
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.credit_card_rounded,
                    iconBg: const Color(0xFFE0F2FE),
                    iconColor: const Color(0xFF0369A1),
                    title: loc.tr('طرق الدفع', 'Payment Methods'),
                    subtitle: _selectedPaymentMethod == 'نقداً عند الاستلام'
                        ? loc.tr('نقداً عند الاستلام', 'Cash on Delivery')
                        : loc.tr('عن طريق محفظة جيبلي', 'Jeebli Wallet'),
                    onTap: _openPaymentMethodSheet,
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.card_giftcard_rounded,
                    iconBg: const Color(0xFFDCFCE7),
                    iconColor: const Color(0xFF15803D),
                    title: loc.tr('المكافآت والهدايا', 'Rewards & Gifts'),
                    subtitle: loc.tr(
                      '${JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0} نقطة • نطاق الترقية والمكافآت',
                      '${JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0} pts • Membership Tiers',
                    ),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => MembershipRewardsScreen(
                            initialPoints: JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0,
                          ),
                        ),
                      );
                    },
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.group_add_rounded,
                    iconBg: const Color(0xFFFEF3C7),
                    iconColor: const Color(0xFFD97706),
                    title: loc.tr('دعوة الأصدقاء', 'Invite Friends'),
                    subtitle: loc.tr(
                      'ادعُ صديقك واربح توصيل مجاني لطلب واحد',
                      'Invite a friend & earn 1 free delivery',
                    ),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const InviteFriendsScreen(),
                        ),
                      );
                    },
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // ==================== 4. Grouped Settings ("الإعدادات والدعم") ====================
          _GroupTitle(title: loc.tr('الإعدادات والدعم', 'Settings & Support')),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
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
                children: [
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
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
                            Icons.notifications_active_rounded,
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
                                loc.tr('إشعارات داخل التطبيق', 'In-App Notifications'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                              Text(
                                loc.tr(
                                  'تعمل داخل التطبيق • إشعارات الدفع الفوري (Push) غير مفعلة حالياً',
                                  'In-app active • Device Push Notifications not enabled yet',
                                ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  color: JeebliColors.mutedText,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Icon(Icons.notifications_active_outlined, size: 18, color: JeebliColors.mutedText),
                      ],
                    ),
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.language_rounded,
                    iconBg: const Color(0xFFEDE9FE),
                    iconColor: const Color(0xFF6D28D9),
                    title: loc.tr('لغة التطبيق', 'App Language'),
                    subtitle: loc.isArabic ? 'العربية' : 'English',
                    onTap: _openLanguageSheet,
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.headset_mic_rounded,
                    iconBg: const Color(0xFFE0F2FE),
                    iconColor: const Color(0xFF0284C7),
                    title: loc.tr('المساعدة والدعم الفني', 'Help & Support'),
                    subtitle: loc.tr('متاح 24/7 لخدمتك', 'Available 24/7 for you'),
                    onTap: _openSupportSheet,
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.quiz_rounded,
                    iconBg: const Color(0xFFFEF3C7),
                    iconColor: const Color(0xFFD97706),
                    title: loc.tr('الأسئلة المتكررة', 'Frequently Asked Questions'),
                    subtitle: loc.tr(
                      'إجابات شاملة حول جيبلي والطلبات والتوصيل',
                      'Answers about Jeebli, orders & delivery',
                    ),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const FaqScreen(),
                        ),
                      );
                    },
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.gavel_rounded,
                    iconBg: const Color(0xFFCCFBF1),
                    iconColor: const Color(0xFF0F766E),
                    title: loc.tr('القوانين', 'Legal & Policies'),
                    subtitle: loc.tr(
                      'سياسة الخصوصية والشروط وأحكام الاستخدام',
                      'Privacy policy & terms of use',
                    ),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const LegalPoliciesScreen(),
                        ),
                      );
                    },
                  ),
                  const Divider(height: 1, indent: 16, endIndent: 16, color: JeebliColors.cardBorder),
                  _AccountMenuItem(
                    icon: Icons.info_outline_rounded,
                    iconBg: JeebliColors.searchFieldBg,
                    iconColor: JeebliColors.navyPrimary,
                    title: loc.tr('عن تطبيق جيبلي', 'About Jeebli'),
                    subtitle: loc.tr('الإصدار 1.0.0', 'Version 1.0.0'),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const AboutJeebliScreen(),
                        ),
                      );
                    },
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // ==================== 5. Logout Button ====================
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: SizedBox(
              height: 48,
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: JeebliColors.badgeRed,
                  backgroundColor: Colors.white,
                  side: BorderSide(
                    color: JeebliColors.badgeRed.withValues(alpha: 0.35),
                    width: 1.2,
                  ),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                ),
                onPressed: _confirmLogout,
                icon: const Icon(Icons.logout_rounded, size: 19),
                label: Text(
                  JeebliLocale.instance.t('تسجيل الخروج'),
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatCell extends StatelessWidget {
  final String value;
  final String label;

  const _StatCell({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              JeebliLocale.instance.t(value),
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 13.5,
                fontWeight: FontWeight.w900,
                color: JeebliColors.navyDark,
                height: 1.15,
              ),
            ),
          ),
          const SizedBox(height: 1),
          Text(
            JeebliLocale.instance.t(label),
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
              color: JeebliColors.mutedText,
            ),
          ),
        ],
      ),
    );
  }
}

class _PaymentChoiceTile extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  const _PaymentChoiceTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.all(13),
        decoration: BoxDecoration(
          color: selected
              ? JeebliColors.yellowBright.withValues(alpha: 0.14)
              : JeebliColors.pageBg,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: selected ? JeebliColors.yellowBright : JeebliColors.cardBorder,
            width: selected ? 1.8 : 1.1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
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
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: JeebliColors.subText,
                    ),
                  ),
                ],
              ),
            ),
            Container(
              width: 24,
              height: 24,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: selected ? JeebliColors.navyDark : Colors.white,
                border: Border.all(
                  color: selected ? JeebliColors.navyDark : const Color(0xFFCBD5E1),
                  width: 2,
                ),
              ),
              child: selected
                  ? const Icon(
                      Icons.check_rounded,
                      size: 15,
                      color: JeebliColors.yellowBright,
                    )
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}

class _GroupTitle extends StatelessWidget {
  final String title;
  const _GroupTitle({required this.title});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Text(
        JeebliLocale.instance.t(title),
        style: const TextStyle(
          fontFamily: 'Cairo',
          fontSize: 14.5,
          fontWeight: FontWeight.w800,
          color: JeebliColors.navyText,
        ),
      ),
    );
  }
}

class _AccountMenuItem extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _AccountMenuItem({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
              child: Icon(icon, color: iconColor, size: 20),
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
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  Text(
                    JeebliLocale.instance.t(subtitle),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11,
                      fontWeight: FontWeight.w500,
                      color: JeebliColors.mutedText,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_right_rounded,
              size: 20,
              color: JeebliColors.mutedText,
            ),
          ],
        ),
      ),
    );
  }
}
