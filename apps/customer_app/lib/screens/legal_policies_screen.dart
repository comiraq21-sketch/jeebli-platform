import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

/// Centralized legal & policy URLs configurable from your backend / admin system.
/// Once a URL is set (e.g. 'https://jeebli.iq/privacy'), the embedded in-app
/// browser automatically loads that live webpage inside the app.
class JeebliLegalUrls {
  JeebliLegalUrls._();

  /// رابط سياسة الخصوصية (يُجلب مباشرة من إعدادات لوحة التحكم)
  static String get privacyPolicyUrl =>
      JeebliBackendService.instance.privacyPolicyUrl;

  /// رابط الشروط والاستخدام العامة (يُجلب مباشرة من إعدادات لوحة التحكم)
  static String get generalTermsUrl =>
      JeebliBackendService.instance.generalTermsUrl;

  /// رابط شروط استخدام خدمة الرصيد جيبلي (يُجلب مباشرة من إعدادات لوحة التحكم)
  static String get creditServiceTermsUrl =>
      JeebliBackendService.instance.creditServiceTermsUrl;
}

/// Main "القوانين" (Legal & Policies) screen opened from Account -> القوانين.
class LegalPoliciesScreen extends StatelessWidget {
  const LegalPoliciesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // Branded Navy-Gold Header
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
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 24),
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
                                loc.tr('القوانين', 'Legal & Policies'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 19,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                loc.tr(
                                  'سياسات الخصوصية وشروط الاستخدام المعتمدة في جيبلي',
                                  'Official privacy policies & terms of use on Jeebli',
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
                      ],
                    ),
                    const SizedBox(height: 18),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.10),
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.16),
                        ),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 48,
                            height: 48,
                            decoration: const BoxDecoration(
                              color: JeebliColors.yellowBright,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.verified_user_rounded,
                              color: JeebliColors.navyDark,
                              size: 26,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  loc.tr(
                                    'شفافية كاملة وحماية لحقوقك',
                                    'Full Transparency & User Protection',
                                  ),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w900,
                                    color: Colors.white,
                                  ),
                                ),
                                Text(
                                  loc.tr(
                                    'تصفح جميع الوثائق القانونية مباشرةً عبر المتصفح الآمن داخل التطبيق',
                                    'Browse all legal documents directly via our secure in-app browser',
                                  ),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.2,
                                    color: Color(0xFFE2E8F0),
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
              ),
            ),
          ),

          // Legal Cards List
          Expanded(
            child: ListView(
              padding: EdgeInsets.fromLTRB(16, 18, 16, bottomInset + 24),
              children: [
                _LegalActionCard(
                  icon: Icons.privacy_tip_rounded,
                  iconBg: const Color(0xFFE0F2FE),
                  iconColor: const Color(0xFF0284C7),
                  badgeText: loc.tr('متصفح داخل التطبيق', 'In-App Browser'),
                  title: loc.tr('سياسة الخصوصية', 'Privacy Policy'),
                  subtitle: loc.tr(
                    'كيف نحمي بياناتك الشخصية وموقعك الجغرافي ومعاملاتك داخل جيبلي',
                    'How we protect your personal data, location & transactions',
                  ),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => JeebliInAppBrowserScreen(
                          titleAr: 'سياسة الخصوصية',
                          titleEn: 'Privacy Policy',
                          url: JeebliLegalUrls.privacyPolicyUrl,
                          defaultDisplayUrl: 'https://jeebli.iq/legal/privacy-policy',
                          configKey: 'JeebliLegalUrls.privacyPolicyUrl',
                          previewSectionsAr: const [
                            LegalPreviewClause(
                              heading: '1. جمع واستخدام البيانات',
                              body:
                                  'تلتزم شركة جيبلي بحماية خصوصية مستخدميها. تُجمع البيانات الأساسية (الاسم، رقم الهاتف، عناوين التوصيل) حصراً لتقديم خدمة توصيل دقيقة وسريعة.',
                            ),
                            LegalPreviewClause(
                              heading: '2. أمان المدفوعات والمحفظة',
                              body:
                                  'تتم جميع معاملات الدفع الإلكتروني ومحفظة جيبلي عبر قنوات مشفّرة بالكامل ولا يتم تخزين كلمات المرور السرية لوسائل الدفع.',
                            ),
                            LegalPreviewClause(
                              heading: '3. حقوق المستخدم',
                              body:
                                  'يحق لك تعديل بياناتك أو إدارة الحسابات المرتبطة أو طلب حذف حسابك نهائياً في أي وقت من صفحة الملف الشخصي.',
                            ),
                          ],
                          previewSectionsEn: const [
                            LegalPreviewClause(
                              heading: '1. Data Collection & Usage',
                              body:
                                  'Jeebli is committed to protecting user privacy. Essential details (name, phone number, delivery addresses) are collected strictly to provide fast, accurate delivery.',
                            ),
                            LegalPreviewClause(
                              heading: '2. Payment & Wallet Security',
                              body:
                                  'All electronic payments and Jeebli Wallet transactions are encrypted end-to-end; sensitive payment PINs are never stored.',
                            ),
                            LegalPreviewClause(
                              heading: '3. User Rights',
                              body:
                                  'You may update your profile, manage linked accounts, or request permanent account deletion anytime from your Profile screen.',
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 14),
                _LegalActionCard(
                  icon: Icons.gavel_rounded,
                  iconBg: const Color(0xFFFEF3C7),
                  iconColor: const Color(0xFFD97706),
                  badgeText: loc.tr('قسمان', '2 Sections'),
                  title: loc.tr('الشروط وأحكام الاستخدام', 'Terms & Conditions of Use'),
                  subtitle: loc.tr(
                    'الشروط والاستخدام العامة • شروط استخدام خدمة الرصيد جيبلي',
                    'General Terms of Use • Jeebli Wallet Credit Terms',
                  ),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const TermsOfUseScreen(),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Second page under "القوانين -> الشروط وأحكام الاستخدام":
/// Contains "الشروط والاستخدام العامة" and "شروط استخدام خدمة الرصيد جيبلي".
class TermsOfUseScreen extends StatelessWidget {
  const TermsOfUseScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(26)),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 20),
                child: Row(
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
                            loc.tr('الشروط وأحكام الاستخدام', 'Terms & Conditions of Use'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 17.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            loc.tr(
                              'اختر الوثيقة لعرضها عبر المتصفح داخل التطبيق',
                              'Select a document to view in the in-app browser',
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
                  ],
                ),
              ),
            ),
          ),

          Expanded(
            child: ListView(
              padding: EdgeInsets.fromLTRB(16, 18, 16, bottomInset + 24),
              children: [
                _LegalActionCard(
                  icon: Icons.description_rounded,
                  iconBg: const Color(0xFFEDE9FE),
                  iconColor: const Color(0xFF6D28D9),
                  badgeText: loc.tr('متصفح داخل التطبيق', 'In-App Browser'),
                  title: loc.tr('الشروط والاستخدام العامة', 'General Terms of Use'),
                  subtitle: loc.tr(
                    'القواعد العامة لاستخدام تطبيق جيبلي، الطلبات، التوصيل، وسياسة الإلغاء',
                    'General rules for using Jeebli, orders, delivery & cancellations',
                  ),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => JeebliInAppBrowserScreen(
                          titleAr: 'الشروط والاستخدام العامة',
                          titleEn: 'General Terms of Use',
                          url: JeebliLegalUrls.generalTermsUrl,
                          defaultDisplayUrl: 'https://jeebli.iq/legal/general-terms',
                          configKey: 'JeebliLegalUrls.generalTermsUrl',
                          previewSectionsAr: const [
                            LegalPreviewClause(
                              heading: '1. نطاق الخدمة',
                              body:
                                  'تعمل منصة جيبلي كوسيط تقني يربط العملاء بالمطاعم والمتاجر وأسطول التوصيل داخل العراق وفق أعلى معايير الجودة والسرعة.',
                            ),
                            LegalPreviewClause(
                              heading: '2. الطلبات والتسعير',
                              body:
                                  'تُعرض أسعار الأصناف وكلفة التوصيل بوضوح قبل تأكيد الطلب، ويلتزم العميل بتقديم عنوان ورقم هاتف صحيحين لضمان سرعة التسليم.',
                            ),
                            LegalPreviewClause(
                              heading: '3. الإلغاء والاسترداد',
                              body:
                                  'يمكن إلغاء الطلب مجاناً قبل بدء التحضير، وتخضع حالات الاسترداد للتحقق السريع من فريق خدمة العملاء 24/7.',
                            ),
                          ],
                          previewSectionsEn: const [
                            LegalPreviewClause(
                              heading: '1. Scope of Service',
                              body:
                                  'Jeebli operates as a technology platform connecting customers with restaurants, stores, and couriers across Iraq.',
                            ),
                            LegalPreviewClause(
                              heading: '2. Orders & Pricing',
                              body:
                                  'Item prices and delivery fees are clearly displayed before confirmation. Accurate address and phone details ensure timely delivery.',
                            ),
                            LegalPreviewClause(
                              heading: '3. Cancellations & Refunds',
                              body:
                                  'Orders can be cancelled free before preparation begins. Eligible refunds are promptly processed by our 24/7 support team.',
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 14),
                _LegalActionCard(
                  icon: Icons.account_balance_wallet_rounded,
                  iconBg: const Color(0xFFDCFCE7),
                  iconColor: const Color(0xFF15803D),
                  badgeText: loc.tr('متصفح داخل التطبيق', 'In-App Browser'),
                  title: loc.tr(
                    'شروط استخدام خدمة الرصيد جيبلي',
                    'Jeebli Wallet Credit Terms',
                  ),
                  subtitle: loc.tr(
                    'أحكام شحن محفظة جيبلي عبر زين كاش والتحويل المباشر واستخدام الرصيد في الطلبات',
                    'Rules for topping up via ZainCash/Direct Transfer & using Jeebli credit',
                  ),
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => JeebliInAppBrowserScreen(
                          titleAr: 'شروط استخدام خدمة الرصيد جيبلي',
                          titleEn: 'Jeebli Wallet Credit Terms',
                          url: JeebliLegalUrls.creditServiceTermsUrl,
                          defaultDisplayUrl: 'https://jeebli.iq/legal/jeebli-credit-terms',
                          configKey: 'JeebliLegalUrls.creditServiceTermsUrl',
                          previewSectionsAr: const [
                            LegalPreviewClause(
                              heading: '1. شحن رصيد محفظة جيبلي',
                              body:
                                  'يمكن شحن رصيد محفظة جيبلي عبر بوابة زين كاش العراق الفورية أو التحويل المباشر الموثّق عبر فريق الدعم بحد أدنى 1,000 د.ع.',
                            ),
                            LegalPreviewClause(
                              heading: '2. استخدام الرصيد في الطلبات',
                              body:
                                  'يُستخدم الرصيد المتوفر في محفظة جيبلي للدفع الفوري لجميع طلبات المطاعم والمتاجر وخدمات المندوب داخل التطبيق.',
                            ),
                            LegalPreviewClause(
                              heading: '3. الاسترداد وصلاحية الرصيد',
                              body:
                                  'لا تنتهي صلاحية الرصيد المشحون في محفظة جيبلي، وتُعاد المبالغ المستردة من الطلبات الملغاة تلقائياً إلى رصيدك داخل المحفظة.',
                            ),
                          ],
                          previewSectionsEn: const [
                            LegalPreviewClause(
                              heading: '1. Wallet Top-Ups',
                              body:
                                  'Jeebli Wallet can be topped up via ZainCash Iraq instant gateway or verified Direct Transfer with support (minimum 1,000 IQD).',
                            ),
                            LegalPreviewClause(
                              heading: '2. Using Jeebli Credit',
                              body:
                                  'Available wallet credit can be used for instant payment across all restaurants, stores, and courier services in the app.',
                            ),
                            LegalPreviewClause(
                              heading: '3. Validity & Refunds',
                              body:
                                  'Topped-up Jeebli Wallet balance never expires, and eligible order refunds are credited back automatically.',
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class LegalPreviewClause {
  final String heading;
  final String body;
  const LegalPreviewClause({required this.heading, required this.body});
}

/// Branded In-App Browser screen:
/// - When `url` is configured (non-empty) on Android, embeds a real native Android WebView.
/// - When `url` is not yet configured from the backend system, shows a clean in-app
///   legal document preview ready to automatically load the live URL once added.
class JeebliInAppBrowserScreen extends StatefulWidget {
  final String titleAr;
  final String titleEn;
  final String url;
  final String defaultDisplayUrl;
  final String configKey;
  final List<LegalPreviewClause> previewSectionsAr;
  final List<LegalPreviewClause> previewSectionsEn;

  const JeebliInAppBrowserScreen({
    super.key,
    required this.titleAr,
    required this.titleEn,
    required this.url,
    required this.defaultDisplayUrl,
    required this.configKey,
    required this.previewSectionsAr,
    required this.previewSectionsEn,
  });

  @override
  State<JeebliInAppBrowserScreen> createState() => _JeebliInAppBrowserScreenState();
}

class _JeebliInAppBrowserScreenState extends State<JeebliInAppBrowserScreen> {
  int _reloadKey = 0;

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final isAr = loc.isArabic;
    final hasLiveUrl = widget.url.trim().isNotEmpty;
    final displayUrl = hasLiveUrl ? widget.url.trim() : widget.defaultDisplayUrl;
    final bottomInset = MediaQuery.of(context).padding.bottom;
    final clauses = isAr ? widget.previewSectionsAr : widget.previewSectionsEn;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // Branded In-App Browser Top Bar
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                child: Column(
                  children: [
                    Row(
                      children: [
                        InkWell(
                          onTap: () => Navigator.of(context).pop(),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.close_rounded,
                              color: Colors.white,
                              size: 20,
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            isAr ? widget.titleAr : widget.titleEn,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        InkWell(
                          onTap: () => setState(() => _reloadKey++),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.refresh_rounded,
                              color: Colors.white,
                              size: 19,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    // Address Bar Pill
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.lock_rounded,
                            size: 14,
                            color: JeebliColors.yellowBright,
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Directionality(
                              textDirection: TextDirection.ltr,
                              child: Text(
                                displayUrl,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: Color(0xFFE2E8F0),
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

          // Browser Body: Real Embedded Android WebView when URL is configured,
          // or clean structured in-app legal preview ready for URL binding.
          Expanded(
            child: hasLiveUrl && defaultTargetPlatform == TargetPlatform.android
                ? AndroidView(
                    key: ValueKey('wv_$_reloadKey'),
                    viewType: 'com.jeebli.customer_app/inapp_webview',
                    creationParams: <String, dynamic>{'url': widget.url.trim()},
                    creationParamsCodec: const StandardMessageCodec(),
                  )
                : ListView(
                    padding: EdgeInsets.fromLTRB(16, 16, 16, bottomInset + 28),
                    children: [
                      // Ready-to-link status banner
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF9C3),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: JeebliColors.yellowDeep.withValues(alpha: 0.45),
                          ),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.public_rounded,
                              color: JeebliColors.navyDark,
                              size: 22,
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                loc.tr(
                                  'المتصفح الداخلي جاهز للعمل — فور إضافة الرابط من النظام سيتم فتح صفحتك الرسمية هنا تلقائياً.',
                                  'In-app browser is ready — once the official URL is linked from your system, it will load live right here.',
                                ),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyDark,
                                  height: 1.45,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),

                      // Clean legal document card
                      Container(
                        padding: const EdgeInsets.all(18),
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
                                  width: 38,
                                  height: 38,
                                  decoration: BoxDecoration(
                                    color: JeebliColors.navyDark,
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: const Icon(
                                    Icons.article_rounded,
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
                                        isAr ? widget.titleAr : widget.titleEn,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 15,
                                          fontWeight: FontWeight.w900,
                                          color: JeebliColors.navyText,
                                        ),
                                      ),
                                      Text(
                                        loc.tr(
                                          'منصة جيبلي للتوصيل • العراق',
                                          'Jeebli Delivery Platform • Iraq',
                                        ),
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 11.5,
                                          color: JeebliColors.mutedText,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const Divider(height: 24, color: JeebliColors.cardBorder),
                            ...clauses.map(
                              (c) => Padding(
                                padding: const EdgeInsets.only(bottom: 14),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      c.heading,
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w900,
                                        color: JeebliColors.navyDark,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      c.body,
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12.5,
                                        height: 1.65,
                                        fontWeight: FontWeight.w600,
                                        color: Color(0xFF334155),
                                      ),
                                    ),
                                  ],
                                ),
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

class _LegalActionCard extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String badgeText;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _LegalActionCard({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.badgeText,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.all(16),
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
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(15),
              ),
              child: Icon(icon, color: iconColor, size: 25),
            ),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          title,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: JeebliColors.searchFieldBg,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          badgeText,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.8,
                      height: 1.45,
                      color: JeebliColors.mutedText,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 6),
            const Icon(
              Icons.chevron_right_rounded,
              color: JeebliColors.mutedText,
              size: 22,
            ),
          ],
        ),
      ),
    );
  }
}
