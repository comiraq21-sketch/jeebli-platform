import 'package:flutter/material.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';

import '../state/jeebli_locale.dart';
class MembershipTier {
  final String id;
  final String name;
  final int minPoints;
  final int? nextTierPoints;
  final Color iconColor;
  final Color bgTint;
  final IconData icon;
  final List<String> perks;

  const MembershipTier({
    required this.id,
    required this.name,
    required this.minPoints,
    this.nextTierPoints,
    required this.iconColor,
    required this.bgTint,
    required this.icon,
    required this.perks,
  });

  static const List<MembershipTier> allTiers = [
    MembershipTier(
      id: 'normal',
      name: 'عادي',
      minPoints: 0,
      nextTierPoints: 500,
      iconColor: Color(0xFF111827), // أسود
      bgTint: Color(0xFFF1F5F9),
      icon: Icons.workspace_premium_rounded,
      perks: [
        'اكسب 10 نقاط مع كل طلب توصيل أو مطعم',
        'كوبونات خصم أسبوعية على المطاعم والمتاجر',
      ],
    ),
    MembershipTier(
      id: 'silver',
      name: 'فضي',
      minPoints: 500,
      nextTierPoints: 1500,
      iconColor: Color(0xFF64748B), // رصاصي
      bgTint: Color(0xFFE2E8F0),
      icon: Icons.workspace_premium_rounded,
      perks: [
        'خصم 10% على كلفة التوصيل في جميع الطلبات',
        'أولوية في خدمة العملاء والدعم الفوري',
        'نقاط مضاعفة في عطلة نهاية الأسبوع',
      ],
    ),
    MembershipTier(
      id: 'gold',
      name: 'ذهبي',
      minPoints: 1500,
      nextTierPoints: 3000,
      iconColor: Color(0xFFF97316), // برتقالي
      bgTint: Color(0xFFFFEDD5),
      icon: Icons.workspace_premium_rounded,
      perks: [
        'توصيل مجاني مرتين كل أسبوع',
        'عروض حصرية وخصومات تصل إلى 40% للمشتركين',
        'أولوية تعيين أقرب مندوب لطلباتك',
      ],
    ),
    MembershipTier(
      id: 'vip',
      name: 'VIP',
      minPoints: 3000,
      nextTierPoints: null,
      iconColor: Color(0xFFDC2626), // أحمر
      bgTint: Color(0xFFFEE2E2),
      icon: Icons.workspace_premium_rounded,
      perks: [
        'توصيل مجاني دائم على جميع الطلبات',
        'أولوية قصوى للمندوب وتجهيز فوري للطلبات',
        'هدايا شهرية ورصيد نقدي مجاني في محفظة جيبلي',
      ],
    ),
  ];

  static MembershipTier forPoints(int points) {
    MembershipTier current = allTiers.first;
    for (final tier in allTiers) {
      if (points >= tier.minPoints) {
        current = tier;
      }
    }
    return current;
  }

  static MembershipTier? nextFor(MembershipTier current) {
    final idx = allTiers.indexWhere((t) => t.id == current.id);
    if (idx == -1 || idx >= allTiers.length - 1) return null;
    return allTiers[idx + 1];
  }
}

class _PointsHistoryEntry {
  final String title;
  final String orderRef;
  final String date;
  final int points;
  final IconData icon;

  const _PointsHistoryEntry({
    required this.title,
    required this.orderRef,
    required this.date,
    required this.points,
    required this.icon,
  });
}

class MembershipRewardsScreen extends StatefulWidget {
  final int initialPoints;

  const MembershipRewardsScreen({
    super.key,
    required this.initialPoints,
  });

  @override
  State<MembershipRewardsScreen> createState() =>
      _MembershipRewardsScreenState();
}

class _MembershipRewardsScreenState extends State<MembershipRewardsScreen> {
  late final int _points;

  final List<_PointsHistoryEntry> _history = const [];

  @override
  void initState() {
    super.initState();
    _points = widget.initialPoints;
  }

  String _formatNum(int n) {
    final s = n.toString();
    final buf = StringBuffer();
    for (int i = 0; i < s.length; i++) {
      final revIdx = s.length - i;
      buf.write(s[i]);
      if (revIdx > 1 && revIdx % 3 == 1) buf.write(',');
    }
    return buf.toString();
  }

  void _openPointsHistorySheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        height: MediaQuery.of(ctx).size.height * 0.78,
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: SafeArea(
          top: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                child: Column(
                  children: [
                    Container(
                      width: 46,
                      height: 4.5,
                      decoration: BoxDecoration(
                        color: const Color(0xFFDDE3EE),
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                    const SizedBox(height: 12),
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
                            Icons.history_rounded,
                            color: JeebliColors.navyDark,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                JeebliLocale.instance.t('سجل النقاط'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 17.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                              Text(
                                JeebliLocale.instance.t('رصيدك الحالي: ${_formatNum(_points)} نقطة من الطلبات'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  color: JeebliColors.subText,
                                ),
                              ),
                            ],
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
                  ],
                ),
              ),
              Expanded(
                child: _history.isEmpty
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(28),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.stars_outlined,
                                size: 48,
                                color: JeebliColors.mutedText,
                              ),
                              const SizedBox(height: 10),
                              Text(
                                JeebliLocale.instance.t('لا يوجد سجل نقاط بعد'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 15,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                JeebliLocale.instance.t(
                                  'ستظهر هنا جميع النقاط التي تكسبها من طلباتك الحقيقية',
                                ),
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12,
                                  color: JeebliColors.subText,
                                ),
                              ),
                            ],
                          ),
                        ),
                      )
                    : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 18),
                  itemCount: _history.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 9),
                  itemBuilder: (_, i) {
                    final h = _history[i];
                    return Container(
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Icon(
                              h.icon,
                              color: JeebliColors.navyPrimary,
                              size: 21,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t(h.title),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 13,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t('${h.orderRef} • ${h.date}'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    color: JeebliColors.subText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFDCFCE7),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              JeebliLocale.instance.t('+${h.points} نقطة'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.5,
                                fontWeight: FontWeight.w900,
                                color: Color(0xFF15803D),
                              ),
                            ),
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
    final topPad = MediaQuery.of(context).padding.top;
    final tier = MembershipTier.forPoints(_points);
    final nextTier = MembershipTier.nextFor(tier);
    final progress = nextTier == null
        ? 1.0
        : ((_points - tier.minPoints) / (nextTier.minPoints - tier.minPoints))
            .clamp(0.0, 1.0);
    final remaining = nextTier == null ? 0 : (nextTier.minPoints - _points);

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== 1. Curved Navy + Gold Header ====================
          Stack(
            children: [
              CustomPaint(
                size: Size(MediaQuery.of(context).size.width, topPad + 114),
                painter: SubpageWaveHeaderPainter(),
              ),
              Positioned(
                top: topPad + 12,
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
                            JeebliLocale.instance.t('نطاق الترقية والمكافآت'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 19.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              height: 1.2,
                            ),
                          ),
                          SizedBox(height: 2),
                          Text(
                            JeebliLocale.instance.t('اجمع نقاط العضوية مع كل طلب لترقية مستواك'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              color: Color(0xFFD6E2F5),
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

          // ==================== 2. Scrollable Content ====================
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Flagship Current Membership Hero Card
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [JeebliColors.navyDark, Color(0xFF133876)],
                        begin: Alignment.topRight,
                        end: Alignment.bottomLeft,
                      ),
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(
                        color: tier.iconColor.withValues(alpha: 0.75),
                        width: 1.8,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: JeebliColors.navyDark.withValues(alpha: 0.2),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            // Dynamic Colored Tier Icon (أسود / رصاصي / برتقالي / أحمر)
                            Container(
                              width: 58,
                              height: 58,
                              decoration: BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: tier.iconColor,
                                  width: 3,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: tier.iconColor.withValues(alpha: 0.45),
                                    blurRadius: 12,
                                  ),
                                ],
                              ),
                              child: Icon(
                                tier.icon,
                                color: tier.iconColor,
                                size: 32,
                              ),
                            ),
                            const SizedBox(width: 13),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('مستوى عضويتك الحالي'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      color: Color(0xFFCBD5E1),
                                    ),
                                  ),
                                  Row(
                                    children: [
                                      Text(
                                        JeebliLocale.instance.t('عضوية ${tier.name}'),
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 20,
                                          fontWeight: FontWeight.w900,
                                          color: Colors.white,
                                          height: 1.15,
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 9,
                                          vertical: 2,
                                        ),
                                        decoration: BoxDecoration(
                                          color: tier.iconColor,
                                          borderRadius: BorderRadius.circular(9),
                                        ),
                                        child: Text(
                                          JeebliLocale.instance.t(tier.name),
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
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),

                        // Points Counter Row
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 11,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('نقاط العضوية'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      color: Color(0xFFCBD5E1),
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t('${_formatNum(_points)} نقطة'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 22,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.yellowBright,
                                      height: 1.15,
                                    ),
                                  ),
                                ],
                              ),
                              ElevatedButton.icon(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: Colors.white,
                                  foregroundColor: JeebliColors.navyDark,
                                  elevation: 0,
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                onPressed: _openPointsHistorySheet,
                                icon: const Icon(Icons.receipt_long_rounded, size: 17),
                                label: Text(
                                  JeebliLocale.instance.t('سجل النقاط'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),

                        const SizedBox(height: 14),

                        // Progress Bar to Next Tier
                        ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: LinearProgressIndicator(
                            value: progress,
                            minHeight: 8,
                            backgroundColor: Colors.white.withValues(alpha: 0.18),
                            valueColor: AlwaysStoppedAnimation<Color>(
                              tier.id == 'normal'
                                  ? JeebliColors.yellowBright
                                  : tier.iconColor,
                            ),
                          ),
                        ),
                        const SizedBox(height: 7),
                        Text(
                          JeebliLocale.instance.t(nextTier == null
                              ? 'تهانينا! لقد وصلت إلى أعلى مستوى (VIP)'
                              : 'تبقى ${_formatNum(remaining)} نقطة للترقية إلى مستوى ${nextTier.name}'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFE2E8F0),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 16),

                  Text(
                    JeebliLocale.instance.t('مستويات نطاق الترقية'),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15.5,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    JeebliLocale.instance.t('يتغير مستوى ولون أيقونة العضوية تلقائياً عند وصولك إلى الحد المطلوب من نقاط الطلبات'),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.5,
                      color: JeebliColors.subText,
                    ),
                  ),
                  const SizedBox(height: 10),

                  // All 4 Tiers Cards (Read-only automatic progression: عادي -> فضي -> ذهبي -> VIP)
                  ...MembershipTier.allTiers.map((t) {
                    final isCurrent = t.id == tier.id;
                    final unlocked = _points >= t.minPoints;

                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(
                            color: isCurrent
                                ? t.iconColor
                                : JeebliColors.cardBorder,
                            width: isCurrent ? 2 : 1,
                          ),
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
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: t.bgTint,
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: t.iconColor,
                                      width: 2,
                                    ),
                                  ),
                                  child: Icon(
                                    t.icon,
                                    color: t.iconColor,
                                    size: 24,
                                  ),
                                ),
                                const SizedBox(width: 11),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Text(
                                            JeebliLocale.instance.t(t.name),
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 15,
                                              fontWeight: FontWeight.w900,
                                              color: JeebliColors.navyText,
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                          if (isCurrent)
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 8,
                                                vertical: 1.5,
                                              ),
                                              decoration: BoxDecoration(
                                                color: t.iconColor,
                                                borderRadius:
                                                    BorderRadius.circular(8),
                                              ),
                                              child: Text(
                                                JeebliLocale.instance.t('مستواك الحالي'),
                                                style: TextStyle(
                                                  fontFamily: 'Cairo',
                                                  fontSize: 10,
                                                  fontWeight: FontWeight.w800,
                                                  color: Colors.white,
                                                ),
                                              ),
                                            ),
                                        ],
                                      ),
                                      Text(
                                        JeebliLocale.instance.t(t.minPoints == 0
                                            ? 'من 0 إلى 499 نقطة'
                                            : (t.nextTierPoints == null
                                                ? 'من ${_formatNum(t.minPoints)} نقطة فأكثر'
                                                : 'من ${_formatNum(t.minPoints)} إلى ${_formatNum(t.nextTierPoints! - 1)} نقطة')),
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
                                  unlocked
                                      ? Icons.check_circle_rounded
                                      : Icons.lock_outline_rounded,
                                  color: unlocked
                                      ? const Color(0xFF10B981)
                                      : JeebliColors.subText,
                                  size: 21,
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            ...t.perks.map(
                              (perk) => Padding(
                                padding: const EdgeInsets.only(bottom: 4),
                                child: Row(
                                  children: [
                                    Icon(
                                      Icons.star_rounded,
                                      size: 14,
                                      color: t.iconColor,
                                    ),
                                    const SizedBox(width: 6),
                                    Expanded(
                                      child: Text(
                                        JeebliLocale.instance.t(perk),
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 11.5,
                                          color: JeebliColors.navyText,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      );
                  }),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
