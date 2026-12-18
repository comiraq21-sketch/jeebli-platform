import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

/// Full-screen "دعوة الأصدقاء" (Invite Friends) referral screen.
/// Features professional referral copy (1 free delivery reward),
/// prominent "دعوة صديق" button opening a rich share sheet with the exact
/// referral message + link, and a referral code field with Copy button right below.
class InviteFriendsScreen extends StatefulWidget {
  const InviteFriendsScreen({super.key});

  @override
  State<InviteFriendsScreen> createState() => _InviteFriendsScreenState();
}

class _InviteFriendsScreenState extends State<InviteFriendsScreen> {
  static const MethodChannel _shareChannel = MethodChannel('com.jeebli.customer_app/share');
  String get _referralCode {
    final u = JeebliBackendService.instance.currentUser;
    if (u == null || u.id.trim().isEmpty) return 'JEEBLI';
    final clean = u.id.replaceAll('-', '').toUpperCase();
    final suffix = clean.length >= 6 ? clean.substring(0, 6) : clean;
    return 'JEEBLI-$suffix';
  }
  String get _referralLink => 'https://jeebli.iq/invite/$_referralCode';
  bool _codeCopied = false;

  Future<void> _launchNativeShare(String text, {String? packageName}) async {
    final loc = JeebliLocale.instance;
    try {
      await _shareChannel.invokeMethod<bool>('shareText', <String, dynamic>{
        'text': text,
        'title': loc.tr('مشاركة دعوة جيبلي', 'Share Jeebli Invite'),
        'package': packageName,
      });
    } catch (_) {
      // Fallback gracefully on non-Android/test environments
      await Clipboard.setData(ClipboardData(text: text));
    }
  }

  String _buildShareMessage(JeebliLocale loc) {
    if (loc.isArabic) {
      return 'مرحباً، احصل على توصيل مجاني من جيبلي على حسابي 🛵🎁\n'
          'استخدم الرمز: $_referralCode\n'
          'أو هذا الرابط:\n$_referralLink';
    }
    return 'Hello! Get a free delivery from Jeebli on me 🛵🎁\n'
        'Use code: $_referralCode\n'
        'Or this link:\n$_referralLink';
  }

  void _copyCode() {
    final loc = JeebliLocale.instance;
    Clipboard.setData(ClipboardData(text: _referralCode));
    setState(() => _codeCopied = true);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          loc.tr(
            'تم نسخ رمز الدعوة $_referralCode بنجاح!',
            'Referral code $_referralCode copied!',
          ),
          style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700),
        ),
        backgroundColor: JeebliColors.navyDark,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
    Future<void>.delayed(const Duration(seconds: 2), () {
      if (mounted) setState(() => _codeCopied = false);
    });
  }

  Future<void> _shareInviteDirectly() async {
    final loc = JeebliLocale.instance;
    final shareText = _buildShareMessage(loc);
    await _launchNativeShare(shareText);
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== Branded Navy-Gold Hero Header ====================
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(30)),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 26),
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
                          child: Text(
                            loc.tr('دعوة الأصدقاء', 'Invite Friends'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 18.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.local_shipping_rounded,
                                size: 14,
                                color: JeebliColors.navyDark,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                loc.tr('توصيل مجاني', 'Free Delivery'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 22),

                    // Gift / Referral Emblem
                    Container(
                      width: 86,
                      height: 86,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: const LinearGradient(
                          colors: [JeebliColors.yellowLight, JeebliColors.yellowDeep],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.yellowBright.withValues(alpha: 0.38),
                            blurRadius: 22,
                            offset: const Offset(0, 8),
                          ),
                        ],
                      ),
                      child: const Icon(
                        Icons.card_giftcard_rounded,
                        size: 44,
                        color: JeebliColors.navyDark,
                      ),
                    ),
                    const SizedBox(height: 16),

                    Text(
                      loc.tr(
                        'ادعُ صديقك واربح توصيلاً مجانياً!',
                        'Invite a Friend & Win Free Delivery!',
                      ),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 20,
                        fontWeight: FontWeight.w900,
                        color: Colors.white,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      child: Text(
                        loc.tr(
                          'شارك جيبلي مع أصدقائك وعائلتك! بمجرد دعوة صديق وإتمام أول طلب له عبر التطبيق، ستربح معنا خدمة توصيل مجانية لطلب واحد تلقائياً في حسابك، ويحصل صديقك أيضاً على توصيل مجاني لطلبه الأول.',
                          'Share Jeebli with friends & family! Once your friend signs up and completes their first order, you automatically earn 1 free delivery on your next order—and your friend gets free delivery on their first order too.',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.6,
                          height: 1.6,
                          color: Color(0xFFE2E8F0),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // ==================== Main Content ====================
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
              children: [
                // Primary CTA Card: «دعوة صديق» + Code Field with «نسخ» directly below
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: JeebliColors.cardBorder),
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.055),
                        blurRadius: 14,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Prominent «دعوة صديق» Button (opens native Android share sheet directly)
                      SizedBox(
                        height: 52,
                        child: ElevatedButton.icon(
                          onPressed: _shareInviteDirectly,
                          icon: const Icon(Icons.person_add_alt_1_rounded, size: 22),
                          label: Text(
                            loc.tr('دعوة صديق', 'Invite a Friend'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: JeebliColors.yellowBright,
                            foregroundColor: JeebliColors.navyDark,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),

                      Text(
                        loc.tr('رمز الدعوة الخاص بك', 'Your Referral Code'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: JeebliColors.mutedText,
                        ),
                      ),
                      const SizedBox(height: 8),

                      // Code Field + Copy Button right beside it
                      Container(
                        padding: const EdgeInsets.fromLTRB(8, 6, 14, 6),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF8FAFC),
                          borderRadius: BorderRadius.circular(15),
                          border: Border.all(
                            color: _codeCopied
                                ? const Color(0xFF15803D)
                                : JeebliColors.navyPrimary.withValues(alpha: 0.25),
                            width: 1.4,
                          ),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.confirmation_number_rounded,
                              color: JeebliColors.navyPrimary,
                              size: 20,
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Align(
                                alignment: AlignmentDirectional.centerStart,
                                child: Directionality(
                                  textDirection: TextDirection.ltr,
                                  child: Text(
                                    _referralCode,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 16,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 1.1,
                                      color: JeebliColors.navyDark,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            ElevatedButton.icon(
                              onPressed: _copyCode,
                              icon: Icon(
                                _codeCopied ? Icons.check_rounded : Icons.copy_rounded,
                                size: 16,
                              ),
                              label: Text(
                                _codeCopied
                                    ? loc.tr('تم النسخ', 'Copied')
                                    : loc.tr('نسخ', 'Copy'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: _codeCopied
                                    ? const Color(0xFF15803D)
                                    : JeebliColors.navyDark,
                                foregroundColor: Colors.white,
                                elevation: 0,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 10,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 16),

                // How It Works Card (3 clean steps)
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: JeebliColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        loc.tr('كيف تحصل على التوصيل المجاني؟', 'How to earn your free delivery?'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyText,
                        ),
                      ),
                      const SizedBox(height: 14),
                      _StepRow(
                        number: '1',
                        title: loc.tr('شارك الرمز أو الرابط', 'Share your code or link'),
                        subtitle: loc.tr(
                          'اضغط على «دعوة صديق» وأرسل الدعوة عبر واتساب أو أي تطبيق',
                          'Tap Invite a Friend and send via WhatsApp or any app',
                        ),
                      ),
                      const SizedBox(height: 12),
                      _StepRow(
                        number: '2',
                        title: loc.tr('يسجّل صديقك ويطلب أول طلب', 'Your friend joins & orders'),
                        subtitle: loc.tr(
                          'يستخدم صديقك رمز الدعوة عند الطلب ويحصل على توصيل مجاني',
                          'Your friend uses your code and gets free delivery on their first order',
                        ),
                      ),
                      const SizedBox(height: 12),
                      _StepRow(
                        number: '3',
                        title: loc.tr('تربح خدمة توصيل مجانية لطلب واحد', 'You earn 1 free delivery'),
                        subtitle: loc.tr(
                          'تُضاف مكافأة التوصيل المجاني فوراً إلى حسابك لطلبك القادم',
                          'Your free delivery reward is credited immediately to your account',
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
    );
  }
}

class _StepRow extends StatelessWidget {
  final String number;
  final String title;
  final String subtitle;

  const _StepRow({
    required this.number,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 28,
          height: 28,
          decoration: const BoxDecoration(
            color: JeebliColors.yellowBright,
            shape: BoxShape.circle,
          ),
          alignment: Alignment.center,
          child: Text(
            number,
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 13,
              fontWeight: FontWeight.w900,
              color: JeebliColors.navyDark,
            ),
          ),
        ),
        const SizedBox(width: 11),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13.2,
                  fontWeight: FontWeight.w800,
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
