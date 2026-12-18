import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

/// Full-screen "عن تطبيق جيبلي" (About Jeebli App) page.
/// Displays brand overview, version number & release date details,
/// official social media buttons, and copyright notice.
/// Supports live Arabic (RTL) & English (LTR).
class AboutJeebliScreen extends StatelessWidget {
  const AboutJeebliScreen({super.key});

  void _onSocialTap(BuildContext context, String platform, String handle) {
    final loc = JeebliLocale.instance;
    Clipboard.setData(ClipboardData(text: handle));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          loc.tr(
            'تم فتح/نسخ حساب جيبلي على $platform: $handle',
            'Jeebli $platform link copied: $handle',
          ),
          style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700),
        ),
        backgroundColor: JeebliColors.navyDark,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== Branded Hero Header ====================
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
                            loc.tr('عن تطبيق جيبلي', 'About Jeebli App'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 18.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Text(
                            'v1.0.0',
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 18),

                    // Brand Logo Showcase
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 14),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: JeebliColors.yellowBright.withValues(alpha: 0.35),
                        ),
                      ),
                      child: Image.asset(
                        'assets/images/jeebli_logo.png',
                        height: 62,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.delivery_dining_rounded,
                              color: JeebliColors.yellowBright,
                              size: 36,
                            ),
                            SizedBox(width: 8),
                            Text(
                              'JEEBLI',
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 24,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.yellowBright,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      loc.tr(
                        'منصة جيبلي للتوصيل السريع 🇮🇶',
                        'Jeebli Express Delivery Platform 🇮🇶',
                      ),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      loc.tr(
                        'كل ما تحتاجه من مطاعم، أسواق، صيدليات ومندوبين .. نوصله إليك بأسرع وقت',
                        'Restaurants, markets, pharmacies & couriers .. delivered fast to your door',
                      ),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11.8,
                        color: Color(0xFFCBD5E1),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // ==================== Main Details ====================
          Expanded(
            child: ListView(
              padding: EdgeInsets.fromLTRB(16, 16, 16, bottomInset + 28),
              children: [
                // 1. About Overview Card
                Container(
                  padding: const EdgeInsets.all(16),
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
                          Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: const Color(0xFFFEF3C7),
                              borderRadius: BorderRadius.circular(11),
                            ),
                            child: const Icon(
                              Icons.auto_awesome_rounded,
                              color: JeebliColors.navyDark,
                              size: 20,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Text(
                            loc.tr('نبذة عن المنصة', 'About the Platform'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14.5,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.navyText,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        loc.tr(
                          'تطبيق جيبلي هو منصة عراقية متكاملة للتوصيل السريع، صُممت لتمنحك تجربة طلب سهلة وموثوقة من آلاف المطاعم والأسواق والصيدليات والمتاجر، مع تتبع مباشر على الخريطة، محفظة إلكترونية ذكية، ودعم فني متواصل على مدار الساعة 24/7.',
                          'Jeebli is Iraq\'s all-in-one express delivery platform, crafted to give you a seamless and reliable ordering experience from thousands of restaurants, markets, pharmacies, and stores—with live map tracking, smart wallet payments, and 24/7 customer care.',
                        ),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.6,
                          height: 1.65,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF334155),
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),

                // 2. Version & Release Info Card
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
                      Row(
                        children: [
                          Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: const Color(0xFFE0F2FE),
                              borderRadius: BorderRadius.circular(11),
                            ),
                            child: const Icon(
                              Icons.info_rounded,
                              color: Color(0xFF0284C7),
                              size: 20,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Text(
                            loc.tr('تفاصيل الإصدار', 'Release Details'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14.5,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.navyText,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      _InfoRow(
                        icon: Icons.tag_rounded,
                        label: loc.tr('رقم الإصدار', 'Version Number'),
                        value: '1.0.0 (Build 100)',
                        valueIsLtr: true,
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _InfoRow(
                        icon: Icons.calendar_month_rounded,
                        label: loc.tr('تاريخ الإصدار', 'Release Date'),
                        value: loc.tr('ديسمبر 2026', 'December 2026'),
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _InfoRow(
                        icon: Icons.verified_rounded,
                        label: loc.tr('حالة التطبيق', 'App Status'),
                        value: loc.tr('محدّث لآخر إصدار ✓', 'Up to date ✓'),
                        valueColor: const Color(0xFF15803D),
                      ),
                      const Divider(height: 18, color: JeebliColors.cardBorder),
                      _InfoRow(
                        icon: Icons.location_city_rounded,
                        label: loc.tr('المقر الرئيسي', 'Headquarters'),
                        value: loc.tr('بغداد، العراق', 'Baghdad, Iraq'),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),

                // 3. Social Media Links Card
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
                      Row(
                        children: [
                          Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: const Color(0xFFEDE9FE),
                              borderRadius: BorderRadius.circular(11),
                            ),
                            child: const Icon(
                              Icons.public_rounded,
                              color: Color(0xFF6D28D9),
                              size: 20,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  loc.tr(
                                    'تابعنا على مواقع التواصل الاجتماعي',
                                    'Follow Us on Social Media',
                                  ),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 14,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                                Text(
                                  loc.tr(
                                    'أحدث العروض والمسابقات والأخبار من جيبلي',
                                    'Latest deals, giveaways & news from Jeebli',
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
                        ],
                      ),
                      const SizedBox(height: 14),
                      GridView.count(
                        crossAxisCount: 3,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        crossAxisSpacing: 10,
                        mainAxisSpacing: 10,
                        childAspectRatio: 1.12,
                        children: [
                          _SocialTile(
                            label: loc.tr('فيسبوك', 'Facebook'),
                            icon: Icons.facebook_rounded,
                            bg: const Color(0xFFDBEAFE),
                            color: const Color(0xFF1D4ED8),
                            onTap: () => _onSocialTap(
                              context,
                              loc.tr('فيسبوك', 'Facebook'),
                              'https://facebook.com/jeebli.iq',
                            ),
                          ),
                          _SocialTile(
                            label: loc.tr('إنستغرام', 'Instagram'),
                            icon: Icons.camera_alt_rounded,
                            bg: const Color(0xFFFCE7F3),
                            color: const Color(0xFFDB2777),
                            onTap: () => _onSocialTap(
                              context,
                              loc.tr('إنستغرام', 'Instagram'),
                              'https://instagram.com/jeebli.iq',
                            ),
                          ),
                          _SocialTile(
                            label: loc.tr('تيك توك', 'TikTok'),
                            icon: Icons.music_note_rounded,
                            bg: const Color(0xFFF1F5F9),
                            color: const Color(0xFF0F172A),
                            onTap: () => _onSocialTap(
                              context,
                              loc.tr('تيك توك', 'TikTok'),
                              'https://tiktok.com/@jeebli.iq',
                            ),
                          ),
                          _SocialTile(
                            label: loc.tr('تيليغرام', 'Telegram'),
                            icon: Icons.send_rounded,
                            bg: const Color(0xFFE0F2FE),
                            color: const Color(0xFF0284C7),
                            onTap: () => _onSocialTap(
                              context,
                              loc.tr('تيليغرام', 'Telegram'),
                              'https://t.me/jeebli_iq',
                            ),
                          ),
                          _SocialTile(
                            label: loc.tr('يوتيوب', 'YouTube'),
                            icon: Icons.play_circle_fill_rounded,
                            bg: const Color(0xFFFEE2E2),
                            color: const Color(0xFFDC2626),
                            onTap: () => _onSocialTap(
                              context,
                              loc.tr('يوتيوب', 'YouTube'),
                              'https://youtube.com/@jeebli_iq',
                            ),
                          ),
                          _SocialTile(
                            label: loc.tr('موقعنا', 'Website'),
                            icon: Icons.language_rounded,
                            bg: const Color(0xFFDCFCE7),
                            color: const Color(0xFF15803D),
                            onTap: () => _onSocialTap(
                              context,
                              loc.tr('الموقع الرسمي', 'Website'),
                              'https://jeebli.iq',
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 18),

                // 4. Copyright Footer
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  decoration: BoxDecoration(
                    color: JeebliColors.navyDark.withValues(alpha: 0.05),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: JeebliColors.navyDark.withValues(alpha: 0.08),
                    ),
                  ),
                  child: Column(
                    children: [
                      const Icon(
                        Icons.copyright_rounded,
                        size: 18,
                        color: JeebliColors.navyPrimary,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        loc.tr(
                          'جميع الحقوق محفوظة لدى منصة جيبلي للتوصيل السريع © 2026',
                          'All rights reserved to Jeebli Express Delivery Platform © 2026',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: JeebliColors.navyText,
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

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color? valueColor;
  final bool valueIsLtr;

  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
    this.valueColor,
    this.valueIsLtr = false,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 18, color: JeebliColors.navyPrimary),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            label,
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12.8,
              fontWeight: FontWeight.w700,
              color: JeebliColors.mutedText,
            ),
          ),
        ),
        Directionality(
          textDirection: valueIsLtr ? TextDirection.ltr : Directionality.of(context),
          child: Text(
            value,
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 13,
              fontWeight: FontWeight.w900,
              color: valueColor ?? JeebliColors.navyText,
            ),
          ),
        ),
      ],
    );
  }
}

class _SocialTile extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color bg;
  final Color color;
  final VoidCallback onTap;

  const _SocialTile({
    required this.label,
    required this.icon,
    required this.bg,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        decoration: BoxDecoration(
          color: const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: JeebliColors.cardBorder),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
              child: Icon(icon, color: color, size: 22),
            ),
            const SizedBox(height: 6),
            Text(
              label,
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
                color: JeebliColors.navyText,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
