import 'package:flutter/material.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_icons.dart';
import 'restaurant_detail_screen.dart';
import 'store_detail_screen.dart';

import '../state/jeebli_locale.dart';
// ============================================================================
// 1. نافذة منبثقة احترافية لتقييم الكابتن / المندوب (تظهر فوراً بعد التوصيل)
// ============================================================================
class CaptainRatingPopupDialog extends StatefulWidget {
  final String captainName;
  final String orderId;
  final int initialStars;
  final ValueChanged<int> onSubmitRating;

  const CaptainRatingPopupDialog({
    super.key,
    this.captainName = 'الكابتن مصطفى كريم',
    required this.orderId,
    this.initialStars = 5,
    required this.onSubmitRating,
  });

  @override
  State<CaptainRatingPopupDialog> createState() => _CaptainRatingPopupDialogState();
}

class _CaptainRatingPopupDialogState extends State<CaptainRatingPopupDialog> {
  late int _stars;
  final Set<String> _selectedBadges = {'سريع بالوصول', 'تعامل راقٍ ومحترم'};
  final TextEditingController _noteCtrl = TextEditingController();

  static const List<String> _captainBadges = [
    'سريع بالوصول',
    'تعامل راقٍ ومحترم',
    'حافظ على سلامة الطلب',
    'التزم بموقع التوصيل',
    'مظهر وأناقة ممتازة',
  ];

  @override
  void initState() {
    super.initState();
    _stars = widget.initialStars;
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  String _verdict(int stars) => switch (stars) {
        5 => 'ممتاز جداً! كابتن محترف',
        4 => 'جيد جداً • شكراً للكابتن',
        3 => 'توصيل جيد',
        2 => 'مقبول، يحتاج تحسين',
        _ => 'تجربة غير مرضية',
      };

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: EdgeInsets.fromLTRB(18, 20, 18, 20 + bottomInset * 0.4),
      child: SingleChildScrollView(
        physics: const BouncingScrollPhysics(),
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(28),
            border: Border.all(
              color: JeebliColors.yellowBright.withValues(alpha: 0.75),
              width: 1.5,
            ),
            boxShadow: [
              BoxShadow(
                color: JeebliColors.navyDark.withValues(alpha: 0.30),
                blurRadius: 28,
                offset: const Offset(0, 12),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Navy-to-Gold Celebratory Header
              Container(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
                ),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                          decoration: BoxDecoration(
                            color: const Color(0xFF10B981),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.check_circle_rounded, color: Colors.white, size: 13),
                              SizedBox(width: 4),
                              Text(
                                JeebliLocale.instance.t('تم التوصيل بنجاح'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                        GestureDetector(
                          onTap: () => Navigator.of(context).pop(),
                          child: Container(
                            width: 30,
                            height: 30,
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
                    const SizedBox(height: 12),
                    Container(
                      width: 68,
                      height: 68,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 2.5),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.yellowBright.withValues(alpha: 0.45),
                            blurRadius: 18,
                          ),
                        ],
                      ),
                      child: Image.asset(
                        'assets/images/jeebli_bike.png',
                        fit: BoxFit.contain,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      JeebliLocale.instance.t('تقييم الكابتن'),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 17.5,
                        fontWeight: FontWeight.w900,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      JeebliLocale.instance.t('${widget.captainName} • طلب ${widget.orderId}'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: JeebliColors.yellowLight,
                      ),
                    ),
                  ],
                ),
              ),

              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // 5-Star Selector Box
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(
                          color: JeebliColors.yellowBright.withValues(alpha: 0.55),
                        ),
                      ),
                      child: Column(
                        children: [
                          Text(
                            JeebliLocale.instance.t('كيف كانت تجربتك مع الكابتن؟'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: JeebliColors.subText,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: List.generate(5, (i) {
                              final val = i + 1;
                              final active = val <= _stars;
                              return GestureDetector(
                                onTap: () => setState(() => _stars = val),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 3),
                                  child: AnimatedScale(
                                    duration: const Duration(milliseconds: 150),
                                    scale: active ? 1.12 : 0.94,
                                    child: Icon(
                                      active ? Icons.star_rounded : Icons.star_outline_rounded,
                                      size: 38,
                                      color: active
                                          ? JeebliColors.yellowBright
                                          : const Color(0xFFCBD5E1),
                                    ),
                                  ),
                                ),
                              );
                            }),
                          ),
                          const SizedBox(height: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 3),
                            decoration: BoxDecoration(
                              color: JeebliColors.yellowBright.withValues(alpha: 0.24),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              JeebliLocale.instance.t('${_verdict(_stars)} ($_stars / 5)'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.5,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Captain Praise Pills
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      alignment: WrapAlignment.center,
                      children: _captainBadges.map((tag) {
                        final sel = _selectedBadges.contains(tag);
                        return GestureDetector(
                          onTap: () {
                            setState(() {
                              if (sel) {
                                _selectedBadges.remove(tag);
                              } else {
                                _selectedBadges.add(tag);
                              }
                            });
                          },
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 150),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: sel ? JeebliColors.navyDark : Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: sel ? JeebliColors.yellowBright : JeebliColors.cardBorder,
                                width: sel ? 1.4 : 1,
                              ),
                            ),
                            child: Text(
                              JeebliLocale.instance.t(tag),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: sel ? JeebliColors.yellowBright : JeebliColors.navyText,
                              ),
                            ),
                          ),
                        );
                      }).toList(),
                    ),

                    const SizedBox(height: 10),

                    // Optional Comment Field
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
                      decoration: BoxDecoration(
                        color: JeebliColors.searchFieldBg,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: TextField(
                        controller: _noteCtrl,
                        maxLines: 2,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: InputDecoration(
                          hintText: JeebliLocale.instance.tn('أضف ملاحظة أو كلمة شكر للكابتن (اختياري)...'),
                          hintStyle: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            color: JeebliColors.mutedText,
                          ),
                          border: InputBorder.none,
                        ),
                      ),
                    ),

                    const SizedBox(height: 14),

                    ElevatedButton.icon(
                      onPressed: () {
                        widget.onSubmitRating(_stars);
                        Navigator.of(context).pop();
                      },
                      icon: const Icon(Icons.verified_rounded, size: 19),
                      label: Text(
                        JeebliLocale.instance.t('إرسال تقييم الكابتن'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: JeebliColors.yellowBright,
                        foregroundColor: JeebliColors.navyDark,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    TextButton(
                      onPressed: () => Navigator.of(context).pop(),
                      child: Text(
                        JeebliLocale.instance.t('تخطي الآن'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.mutedText,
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
}

// ============================================================================
// 2. صفحة تفاصيل الطلب السابق الاحترافية الكاملة
// ============================================================================
class PastOrderDetailScreen extends StatefulWidget {
  final Map<String, dynamic> order;
  final int? initialOrderRating;
  final int? initialDriverRating;
  final ValueChanged<int> onOrderRated;
  final ValueChanged<int> onDriverRated;
  final VoidCallback onReorder;

  const PastOrderDetailScreen({
    super.key,
    required this.order,
    this.initialOrderRating,
    this.initialDriverRating,
    required this.onOrderRated,
    required this.onDriverRated,
    required this.onReorder,
  });

  @override
  State<PastOrderDetailScreen> createState() => _PastOrderDetailScreenState();
}

class _PastOrderDetailScreenState extends State<PastOrderDetailScreen> {
  int? _orderRating;
  int? _driverRating;

  @override
  void initState() {
    super.initState();
    _orderRating = widget.initialOrderRating;
    _driverRating = widget.initialDriverRating;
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

  void _openMerchantPage() {
    final storeName = widget.order['store'] as String;
    final isMarket = widget.order['iconType'] == 'market';
    final image = (widget.order['image'] as String?) ?? 'assets/images/food_burger.png';

    if (isMarket) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => StoreDetailScreen(
            name: storeName,
            category: 'أسواق ومواد غذائية',
            description: 'تشكيلة طازجة يومياً من المواد الغذائية والخضار ومستلزمات المنزل مع توصيل سريع.',
            iconType: 'market',
          ),
        ),
      );
    } else {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => RestaurantDetailScreen(
            name: storeName,
            subtitle: 'وجبات طازجة • توصيل سريع عبر جيبلي',
            coverImage: image,
          ),
        ),
      );
    }
  }

  void _openSupportDialog() {
    final orderId = widget.order['id'] as String;
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        title: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.support_agent_rounded, color: JeebliColors.navyDark),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                JeebliLocale.instance.t('دعم جيبلي للطلبات'),
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyText,
                ),
              ),
            ),
          ],
        ),
        content: Text(
          JeebliLocale.instance.t('فريق دعم جيبلي متواجد لخدمتك على مدار الساعة بخصوص طلبك $orderId. تم تسجيل تذكرة مساعدة وسنتواصل معك فوراً.'),
          style: const TextStyle(
            fontFamily: 'Cairo',
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
            color: JeebliColors.subText,
            height: 1.5,
          ),
        ),
        actions: [
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              _showSnack('تم إرسال طلب الدعم بنجاح بخصوص $orderId');
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: JeebliColors.yellowBright,
              foregroundColor: JeebliColors.navyDark,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            child: Text(
              JeebliLocale.instance.t('حسناً'),
              style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900),
            ),
          ),
        ],
      ),
    );
  }

  void _openDriverRatingPopup() {
    showDialog<void>(
      context: context,
      builder: (_) => CaptainRatingPopupDialog(
        captainName: (widget.order['driver'] as String?) ?? 'الكابتن مصطفى كريم',
        orderId: widget.order['id'] as String,
        initialStars: _driverRating ?? 5,
        onSubmitRating: (stars) {
          setState(() => _driverRating = stars);
          widget.onDriverRated(stars);
          _showSnack('شكراً لتقييمك الكابتن ($stars نجوم)');
        },
      ),
    );
  }

  List<Map<String, String>> _buildOrderLines() {
    final rawLines = widget.order['lines'];
    if (rawLines is List<Map<String, String>>) return rawLines;

    final itemsText = (widget.order['items'] as String?) ?? '';
    final parts = itemsText.split('•').map((e) => e.trim()).where((e) => e.isNotEmpty).toList();
    if (parts.isEmpty) {
      return [
        {'title': 'وجبة الطلب', 'price': (widget.order['price'] as String?) ?? '15,000 د.ع'},
      ];
    }
    return parts.asMap().entries.map((e) {
      return {
        'title': e.value,
        'price': e.key == 0 ? '12,000 د.ع' : (e.key == 1 ? '3,500 د.ع' : '1,500 د.ع'),
      };
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final topPad = media.padding.top;
    final bottomPad = media.padding.bottom;

    final orderId = widget.order['id'] as String;
    final storeName = widget.order['store'] as String;
    final date = widget.order['date'] as String;
    final status = widget.order['status'] as String;
    final isCompleted = (widget.order['isCompleted'] as bool?) ?? true;
    final hasImage = widget.order.containsKey('image');
    final isMarket = widget.order['iconType'] == 'market';
    final customerAddress =
        (widget.order['address'] as String?) ?? 'بغداد، الكرادة، شارع 14 • المنزل';
    final driverName = (widget.order['driver'] as String?) ?? 'الكابتن مصطفى كريم';
    final subtotal = (widget.order['subtotal'] as String?) ?? '15,500 د.ع';
    final deliveryFee = (widget.order['deliveryFee'] as String?) ?? '1,000 د.ع';
    final serviceFee = (widget.order['serviceFee'] as String?) ?? '500 د.ع';
    final total = (widget.order['price'] as String?) ?? '17,000 د.ع';
    final paidVia = (widget.order['paidVia'] as String?) ?? 'نقداً عند الاستلام';

    final orderLines = _buildOrderLines();

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== 1. Top Navy-Gold Header with «إغلاق» Button ====================
          Container(
            padding: EdgeInsets.fromLTRB(16, topPad + 12, 16, 16),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(26)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            JeebliLocale.instance.t('تفاصيل الطلب $orderId'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 17,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(
                              color: isCompleted
                                  ? const Color(0xFF10B981)
                                  : JeebliColors.badgeRed,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              JeebliLocale.instance.t(status),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        JeebliLocale.instance.t(date),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: JeebliColors.yellowLight,
                        ),
                      ),
                    ],
                  ),
                ),
                // Top Close («إغلاق») Button
                GestureDetector(
                  onTap: () => Navigator.of(context).pop(),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: JeebliColors.yellowBright.withValues(alpha: 0.55),
                      ),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          JeebliLocale.instance.t('إغلاق'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                        SizedBox(width: 4),
                        Icon(Icons.close_rounded, size: 17, color: JeebliColors.yellowBright),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          // ==================== 2. Scrollable Body ====================
          Expanded(
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: EdgeInsets.fromLTRB(14, 14, 14, 24 + bottomPad),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // 2a. Clickable Restaurant / Store Card -> Opens Merchant Page
                  InkWell(
                    onTap: _openMerchantPage,
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: JeebliColors.cardBorder),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.navyDark.withValues(alpha: 0.05),
                            blurRadius: 10,
                            offset: const Offset(0, 3),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              width: 56,
                              height: 56,
                              color: JeebliColors.searchFieldBg,
                              child: hasImage
                                  ? Image.asset(
                                      widget.order['image'] as String,
                                      fit: BoxFit.cover,
                                    )
                                  : const Center(child: JeebliFamilyMarketIcon(size: 36)),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t(storeName),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 15.5,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t(isMarket
                                      ? 'اضغط لعرض صفحة المتجر'
                                      : 'اضغط لعرض صفحة المطعم والقائمة'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: JeebliColors.navyPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.arrow_forward_ios_rounded,
                              size: 15,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 11),

                  // 2b. Customer Address Card
                  Container(
                    padding: const EdgeInsets.all(13),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: JeebliColors.cardBorder),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: JeebliColors.navyPrimary.withValues(alpha: 0.10),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            Icons.location_on_rounded,
                            color: JeebliColors.navyPrimary,
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 11),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                JeebliLocale.instance.t('عنوان العميل'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: JeebliColors.mutedText,
                                ),
                              ),
                              Text(
                                JeebliLocale.instance.t(customerAddress),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13,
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

                  const SizedBox(height: 11),

                  // 2c. Action Buttons Row: الدعم + اطلب مجدداً
                  Row(
                    children: [
                      Expanded(
                        child: SizedBox(
                          height: 46,
                          child: OutlinedButton.icon(
                            onPressed: _openSupportDialog,
                            icon: const Icon(Icons.support_agent_rounded, size: 19),
                            label: Text(
                              JeebliLocale.instance.t('الدعم'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 13.5,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            style: OutlinedButton.styleFrom(
                              backgroundColor: Colors.white,
                              foregroundColor: JeebliColors.navyDark,
                              side: const BorderSide(color: JeebliColors.navyPrimary, width: 1.3),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: SizedBox(
                          height: 46,
                          child: ElevatedButton.icon(
                            onPressed: () {
                              widget.onReorder();
                              _showSnack('تمت إضافة أصناف $storeName إلى سلة المشتريات');
                            },
                            icon: const Icon(Icons.replay_rounded, size: 19),
                            label: Text(
                              JeebliLocale.instance.t('اطلب مجدداً'),
                              style: TextStyle(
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
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),

                  const SizedBox(height: 12),

                  // 2d. تقييم الطلب Card
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: JeebliColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                Icon(Icons.restaurant_rounded, size: 18, color: JeebliColors.navyPrimary),
                                SizedBox(width: 7),
                                Text(
                                  JeebliLocale.instance.t('تقييم الطلب'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                              ],
                            ),
                            Text(
                              JeebliLocale.instance.t(_orderRating != null ? '$_orderRating / 5 نجوم' : 'لم يُقيّم بعد'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: _orderRating != null
                                    ? JeebliColors.yellowDeep
                                    : JeebliColors.mutedText,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List.generate(5, (i) {
                            final val = i + 1;
                            final active = _orderRating != null && val <= _orderRating!;
                            return GestureDetector(
                              onTap: () {
                                setState(() => _orderRating = val);
                                widget.onOrderRated(val);
                                _showSnack('تم حفظ تقييم الطلب ($val نجوم)');
                              },
                              child: Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 5),
                                child: Icon(
                                  active ? Icons.star_rounded : Icons.star_outline_rounded,
                                  size: 32,
                                  color: active
                                      ? JeebliColors.yellowBright
                                      : const Color(0xFFCBD5E1),
                                ),
                              ),
                            );
                          }),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 11),

                  // 2e. تقييم السائق Card
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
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
                              padding: const EdgeInsets.all(5),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright,
                                shape: BoxShape.circle,
                                border: Border.all(color: JeebliColors.navyDark, width: 1.5),
                              ),
                              child: Image.asset(
                                'assets/images/jeebli_bike.png',
                                fit: BoxFit.contain,
                              ),
                            ),
                            const SizedBox(width: 9),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('تقييم الكابتن'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t(driverName),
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
                            GestureDetector(
                              onTap: _openDriverRatingPopup,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                decoration: BoxDecoration(
                                  color: JeebliColors.navyDark,
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: Text(
                                  JeebliLocale.instance.t(_driverRating != null ? 'تعديل ($_driverRating★)' : 'قيّم الآن'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.yellowBright,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List.generate(5, (i) {
                            final val = i + 1;
                            final active = _driverRating != null && val <= _driverRating!;
                            return GestureDetector(
                              onTap: () {
                                setState(() => _driverRating = val);
                                widget.onDriverRated(val);
                                _showSnack('تم حفظ تقييم الكابتن ($val نجوم)');
                              },
                              child: Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 5),
                                child: Icon(
                                  active ? Icons.star_rounded : Icons.star_outline_rounded,
                                  size: 32,
                                  color: active
                                      ? JeebliColors.yellowBright
                                      : const Color(0xFFCBD5E1),
                                ),
                              ),
                            );
                          }),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // 2f. بطاقة طلبك (Order Items + Prices)
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: JeebliColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.receipt_long_rounded, size: 18, color: JeebliColors.navyPrimary),
                            SizedBox(width: 7),
                            Text(
                              JeebliLocale.instance.t('طلبك'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 14,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyText,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        ...orderLines.map(
                          (line) => Padding(
                            padding: const EdgeInsets.symmetric(vertical: 5),
                            child: Row(
                              children: [
                                Container(
                                  width: 7,
                                  height: 7,
                                  decoration: const BoxDecoration(
                                    color: JeebliColors.yellowBright,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    JeebliLocale.instance.t(line['title']!),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w700,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t(line['price']!),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // 2g. بطاقة المجموع (المجموع الجزئي، تكلفة التوصيل، رسوم الخدمة، المجموع، دفع عبر)
                  Container(
                    padding: const EdgeInsets.all(15),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: JeebliColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          JeebliLocale.instance.t('المجموع'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        const SizedBox(height: 10),
                        _SummaryRow(label: 'المجموع الجزئي', value: subtotal),
                        _SummaryRow(label: 'تكلفة التوصيل', value: deliveryFee),
                        _SummaryRow(label: 'رسوم الخدمة', value: serviceFee),
                        const Divider(height: 20, color: JeebliColors.cardBorder),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              JeebliLocale.instance.t('المجموع'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 14.5,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                            Text(
                              JeebliLocale.instance.t(total),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 16,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyPrimary,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          decoration: BoxDecoration(
                            color: JeebliColors.pageBg,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: JeebliColors.cardBorder),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Row(
                                children: [
                                  Icon(
                                    Icons.account_balance_wallet_rounded,
                                    size: 18,
                                    color: JeebliColors.navyPrimary,
                                  ),
                                  SizedBox(width: 7),
                                  Text(
                                    JeebliLocale.instance.t('دفع عبر'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.subText,
                                    ),
                                  ),
                                ],
                              ),
                              Text(
                                JeebliLocale.instance.t(paidVia),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyDark,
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
        ],
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  final String label;
  final String value;

  const _SummaryRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            JeebliLocale.instance.t(label),
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: JeebliColors.subText,
            ),
          ),
          Text(
            JeebliLocale.instance.t(value),
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12.5,
              fontWeight: FontWeight.w800,
              color: JeebliColors.navyText,
            ),
          ),
        ],
      ),
    );
  }
}
