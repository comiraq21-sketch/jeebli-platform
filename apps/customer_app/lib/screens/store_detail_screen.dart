import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_favorites.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_icons.dart';
import '../widgets/restaurant_sheets.dart';
import 'store_chat_screen.dart';
import 'store_courier_order_screen.dart';

import '../state/jeebli_locale.dart';
class StoreDetailScreen extends StatefulWidget {
  final String name;
  final String category;
  final String description;
  final String rating;
  final String reviewCount;
  final String deliveryTime;
  final String deliveryFee;
  final String address;
  final String workingHours;
  final String coverImage;
  final String? iconType;
  final List<String> services;

  const StoreDetailScreen({
    super.key,
    required this.name,
    required this.category,
    required this.description,
    this.rating = '4.8',
    this.reviewCount = '310+',
    this.deliveryTime = '20 - 30 دقيقة',
    this.deliveryFee = '1,000 د.ع',
    this.address = 'بغداد، الكرادة، الشارع العام',
    this.workingHours = 'مفتوح يومياً • 8:00 ص - 12:00 م',
    this.coverImage = 'assets/images/store_supermarket.png',
    this.iconType,
    this.services = const [
      'تسعير فوري عبر الدردشة',
      'فاتورة رسمية من المتجر',
      'إرسال صور أو رسالة صوتية',
      'توصيل سريع عبر مندوب جيبلي',
    ],
  });

  @override
  State<StoreDetailScreen> createState() => _StoreDetailScreenState();
}

class _StoreDetailScreenState extends State<StoreDetailScreen> {
  bool _isFavorite = false;

  @override
  void initState() {
    super.initState();
    _isFavorite = JeebliFavorites.instance.contains('store_${widget.name}');
  }

  Widget _buildStoreLogo() {
    switch (widget.iconType) {
      case 'family':
        return const JeebliFamilyMarketIcon(size: 36);
      case 'carrefour':
        return const JeebliCarrefourIcon(size: 36);
      case 'pharmacy':
        return const JeebliPharmacyIcon(size: 36);
      case 'elec':
        return const JeebliElectronicsIcon(size: 36);
      case 'print':
        return const Icon(Icons.print_rounded, size: 34, color: JeebliColors.navyPrimary);
      case 'laundry':
        return const Icon(Icons.local_laundry_service_rounded, size: 34, color: Color(0xFF0284C7));
      default:
        return const Icon(Icons.storefront_rounded, size: 34, color: JeebliColors.navyPrimary);
    }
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

  void _openReviewsSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => RestaurantReviewsSheet(
        restaurantName: widget.name,
        rating: widget.rating,
        reviewCount: widget.reviewCount,
      ),
    );
  }

  void _openStoreCourier() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StoreCourierOrderScreen(
          storeName: widget.name,
          storeAddress: widget.address,
          storeCategory: widget.category,
          deliveryFee: widget.deliveryFee,
          deliveryTime: widget.deliveryTime,
          iconType: widget.iconType,
        ),
      ),
    );
  }

  void _openStoreChat() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StoreChatScreen(
          storeName: widget.name,
          storeAddress: widget.address,
          storeCategory: widget.category,
          deliveryFee: widget.deliveryFee,
          deliveryTime: widget.deliveryTime,
          iconType: widget.iconType,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.only(bottom: 24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // ==================== 1. Hero Cover + Floating Identity Card ====================
                  Stack(
                    clipBehavior: Clip.none,
                    children: [
                      SizedBox(
                        height: topPad + 200,
                        width: double.infinity,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            buildJeebliSmartImage(widget.coverImage, fit: BoxFit.cover),
                            Container(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  colors: [
                                    JeebliColors.navyDark.withValues(alpha: 0.72),
                                    JeebliColors.navyDark.withValues(alpha: 0.18),
                                    JeebliColors.navyDark.withValues(alpha: 0.78),
                                  ],
                                  stops: const [0.0, 0.45, 1.0],
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Top Floating Action Buttons
                      Positioned(
                        top: topPad + 10,
                        left: 14,
                        right: 14,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            _CircleGlassBtn(
                              icon: Icons.arrow_back_rounded,
                              onTap: () => Navigator.of(context).pop(),
                            ),
                            Row(
                              children: [
                                _CircleGlassBtn(
                                  icon: _isFavorite
                                      ? Icons.favorite_rounded
                                      : Icons.favorite_border_rounded,
                                  iconColor: _isFavorite
                                      ? JeebliColors.badgeRed
                                      : Colors.white,
                                  onTap: () {
                                    setState(() => _isFavorite = !_isFavorite);
                                    JeebliFavorites.instance.setFavorite(
                                      FavoriteEntry(
                                        id: 'store_${widget.name}',
                                        kind: FavoriteKind.store,
                                        title: widget.name,
                                        subtitle: widget.category,
                                        image: widget.coverImage,
                                        rating: widget.rating,
                                        deliveryTime: widget.deliveryTime,
                                        deliveryFee: widget.deliveryFee,
                                        iconType: widget.iconType,
                                      ),
                                      _isFavorite,
                                    );
                                    _showSnack(
                                      _isFavorite
                                          ? 'تمت إضافة ${widget.name} إلى المفضلة'
                                          : 'تمت إزالة المتجر من المفضلة',
                                    );
                                  },
                                ),
                                const SizedBox(width: 8),
                                _CircleGlassBtn(
                                  icon: Icons.share_rounded,
                                  onTap: () {
                                    Clipboard.setData(
                                      ClipboardData(
                                        text: '${widget.name} — ${widget.address}',
                                      ),
                                    );
                                    _showSnack('تم نسخ تفاصيل المتجر للمشاركة');
                                  },
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),

                      // Floating Store Identity Card
                      Container(
                        margin: EdgeInsets.fromLTRB(14, topPad + 148, 14, 0),
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(22),
                          border: Border.all(color: JeebliColors.cardBorder),
                          boxShadow: [
                            BoxShadow(
                              color: JeebliColors.navyDark.withValues(alpha: 0.10),
                              blurRadius: 18,
                              offset: const Offset(0, 6),
                            ),
                          ],
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 62,
                              height: 62,
                              decoration: BoxDecoration(
                                color: JeebliColors.searchFieldBg,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: JeebliColors.cardBorder),
                              ),
                              child: Center(child: _buildStoreLogo()),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 2,
                                        ),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFDCFCE7),
                                          borderRadius: BorderRadius.circular(8),
                                        ),
                                        child: Text(
                                          JeebliLocale.instance.t('مفتوح الآن'),
                                          style: TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 10,
                                            fontWeight: FontWeight.w800,
                                            color: Color(0xFF15803D),
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 6),
                                      Flexible(
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: const Color(0xFFFEF3C7),
                                            borderRadius: BorderRadius.circular(8),
                                          ),
                                          child: Text(
                                            JeebliLocale.instance.t(widget.category),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 10,
                                              fontWeight: FontWeight.w800,
                                              color: JeebliColors.navyDark,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    JeebliLocale.instance.t(widget.name),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 17.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                      height: 1.2,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Row(
                                    children: [
                                      const Icon(
                                        Icons.access_time_rounded,
                                        size: 13,
                                        color: JeebliColors.subText,
                                      ),
                                      const SizedBox(width: 4),
                                      Expanded(
                                        child: Text(
                                          JeebliLocale.instance.t(widget.workingHours),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 11,
                                            color: JeebliColors.subText,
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
                    ],
                  ),

                  const SizedBox(height: 12),

                  // ==================== 2. 3 Metric Cards (Delivery Time | Delivery Fee | Reviews) ====================
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Row(
                      children: [
                        Expanded(
                          child: _StoreMetricCard(
                            icon: Icons.schedule_rounded,
                            iconColor: JeebliColors.navyPrimary,
                            iconBg: const Color(0xFFEFF6FF),
                            value: widget.deliveryTime,
                            label: 'وقت التوصيل',
                          ),
                        ),
                        const SizedBox(width: 9),
                        Expanded(
                          child: _StoreMetricCard(
                            icon: Icons.delivery_dining_rounded,
                            iconColor: const Color(0xFF15803D),
                            iconBg: const Color(0xFFECFDF5),
                            value: widget.deliveryFee,
                            label: 'كلفة التوصيل',
                          ),
                        ),
                        const SizedBox(width: 9),
                        Expanded(
                          child: _StoreMetricCard(
                            icon: Icons.star_rounded,
                            iconColor: JeebliColors.yellowDeep,
                            iconBg: const Color(0xFFFEF3C7),
                            value: '${widget.rating} (${widget.reviewCount})',
                            label: 'التقييمات',
                            onTap: _openReviewsSheet,
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // ==================== 3. Store Address Card ====================
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 44,
                            height: 44,
                            decoration: BoxDecoration(
                              color: const Color(0xFFEFF6FF),
                              borderRadius: BorderRadius.circular(13),
                            ),
                            child: const Icon(
                              Icons.location_on_rounded,
                              color: JeebliColors.navyPrimary,
                              size: 24,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t('عنوان المتجر'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.subText,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t(widget.address),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.navyText,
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
                              color: JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              JeebliLocale.instance.t('1.8 كم'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 12),

                  // ==================== 4. Store Details & Services Card ====================
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Container(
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
                              Icon(
                                Icons.store_mall_directory_rounded,
                                size: 20,
                                color: JeebliColors.navyPrimary,
                              ),
                              SizedBox(width: 7),
                              Text(
                                JeebliLocale.instance.t('تفاصيل المتجر والخدمات'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 15,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            JeebliLocale.instance.t(widget.description),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 13,
                              color: JeebliColors.subText,
                              height: 1.6,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: widget.services.map((s) {
                              return Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFF8FAFC),
                                  borderRadius: BorderRadius.circular(11),
                                  border: Border.all(color: JeebliColors.cardBorder),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(
                                      Icons.check_circle_rounded,
                                      size: 14,
                                      color: Color(0xFF10B981),
                                    ),
                                    const SizedBox(width: 5),
                                    Text(
                                      JeebliLocale.instance.t(s),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w700,
                                        color: JeebliColors.navyText,
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            }).toList(),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 12),

                  // ==================== 5. How It Works Banner (Chat -> Price -> Courier) ====================
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [JeebliColors.navyDark, Color(0xFF133876)],
                          begin: Alignment.topRight,
                          end: Alignment.bottomLeft,
                        ),
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 22,
                            backgroundColor: Color(0x33FFD100),
                            child: Icon(
                              Icons.chat_rounded,
                              color: JeebliColors.yellowBright,
                              size: 22,
                            ),
                          ),
                          SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t('تواصل مع المتجر قبل الطلب'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w900,
                                    color: Colors.white,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t('أرسل صورة أو رسالة صوتية (15 ثانية) للمتجر ليعرض لك الأسعار والتكاليف، أو اطلب المندوب مباشرة.'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    color: Color(0xFFD6E2F5),
                                    height: 1.45,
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
            ),
          ),

          // ==================== 6. Sticky Bottom Dual Action Bar ====================
          Container(
            padding: EdgeInsets.fromLTRB(14, 12, 14, bottomPad + 12),
            decoration: const BoxDecoration(
              color: Colors.white,
              boxShadow: [
                BoxShadow(
                  color: Color(0x180A244D),
                  blurRadius: 16,
                  offset: Offset(0, -4),
                ),
              ],
            ),
            child: Row(
              children: [
                // Button 1: طلب المندوب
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
                      onPressed: _openStoreCourier,
                      icon: const Icon(Icons.delivery_dining_rounded, size: 21),
                      label: Text(
                        JeebliLocale.instance.t('طلب المندوب'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                // Button 2: مراسلة المتجر
                Expanded(
                  child: SizedBox(
                    height: 50,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: JeebliColors.navyDark,
                        foregroundColor: JeebliColors.yellowBright,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(15),
                        ),
                      ),
                      onPressed: _openStoreChat,
                      icon: const Icon(Icons.chat_bubble_rounded, size: 19),
                      label: Text(
                        JeebliLocale.instance.t('مراسلة المتجر'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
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

class _CircleGlassBtn extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final VoidCallback onTap;

  const _CircleGlassBtn({
    required this.icon,
    this.iconColor = Colors.white,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(
          color: Colors.black.withValues(alpha: 0.38),
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white.withValues(alpha: 0.25)),
        ),
        child: Icon(icon, color: iconColor, size: 20),
      ),
    );
  }
}

class _StoreMetricCard extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final Color iconBg;
  final String value;
  final String label;
  final VoidCallback? onTap;

  const _StoreMetricCard({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.value,
    required this.label,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 11),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: JeebliColors.cardBorder),
          boxShadow: [
            BoxShadow(
              color: JeebliColors.navyDark.withValues(alpha: 0.04),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: iconBg,
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 17, color: iconColor),
            ),
            const SizedBox(height: 6),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                JeebliLocale.instance.t(value),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 12.5,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyText,
                ),
              ),
            ),
            Text(
              JeebliLocale.instance.t(label),
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 10.5,
                color: JeebliColors.subText,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
