import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
/// Flagship large-cover hero card for Restaurants, Supermarkets, and Stores.
/// Used uniformly across الكل, المطاعم, and الأسواق والمتاجر tabs.
class JeebliPlaceHeroCard extends StatefulWidget {
  final String name;
  final String subtitle;
  final String rating;
  final String deliveryTime;
  final String deliveryFee;
  final bool isFreeDelivery;
  final String coverImage;
  final Widget? logoWidget;
  final String? badgeText;
  final Color? badgeColor;
  final String? typeTag;
  final bool isMarket;
  final VoidCallback onTap;

  const JeebliPlaceHeroCard({
    super.key,
    required this.name,
    required this.subtitle,
    required this.rating,
    required this.deliveryTime,
    required this.deliveryFee,
    this.isFreeDelivery = false,
    required this.coverImage,
    this.logoWidget,
    this.badgeText,
    this.badgeColor,
    this.typeTag,
    this.isMarket = false,
    required this.onTap,
  });

  @override
  State<JeebliPlaceHeroCard> createState() => _JeebliPlaceHeroCardState();
}

class _JeebliPlaceHeroCardState extends State<JeebliPlaceHeroCard> {
  bool _isFavorite = false;

  @override
  Widget build(BuildContext context) {
    final badgeBg = widget.badgeColor ??
        (widget.isFreeDelivery ? const Color(0xFF10B981) : JeebliColors.badgeRed);

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: JeebliColors.cardBorder, width: 1),
        boxShadow: [
          BoxShadow(
            color: JeebliColors.navyDark.withValues(alpha: 0.075),
            blurRadius: 16,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(22),
        child: InkWell(
          onTap: widget.onTap,
          borderRadius: BorderRadius.circular(22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // ==================== 1. Large Clear Cover Photo + Floating Brand Logo ====================
              Stack(
                clipBehavior: Clip.none,
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(21)),
                    child: SizedBox(
                      height: 152,
                      width: double.infinity,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          buildJeebliSmartImage(
                            widget.coverImage,
                            fit: BoxFit.cover,
                          ),
                          // Subtle top & bottom gradient scrim for badge legibility
                          Container(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                colors: [
                                  Colors.black.withValues(alpha: 0.34),
                                  Colors.transparent,
                                  Colors.black.withValues(alpha: 0.42),
                                ],
                                stops: const [0.0, 0.48, 1.0],
                                begin: Alignment.topCenter,
                                end: Alignment.bottomCenter,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // Top-Right Promo / Offer Badge
                  if (widget.badgeText != null && widget.badgeText!.isNotEmpty)
                    Positioned(
                      top: 10,
                      right: 10,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: badgeBg,
                          borderRadius: BorderRadius.circular(10),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.22),
                              blurRadius: 6,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Text(
                          JeebliLocale.instance.t(widget.badgeText!),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),

                  // Top-Left Favorite Glass Button
                  Positioned(
                    top: 10,
                    left: 10,
                    child: GestureDetector(
                      onTap: () => setState(() => _isFavorite = !_isFavorite),
                      child: Container(
                        width: 34,
                        height: 34,
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.40),
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.38),
                            width: 1.1,
                          ),
                        ),
                        child: Icon(
                          _isFavorite ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                          size: 18,
                          color: _isFavorite ? const Color(0xFFFF4D5A) : Colors.white,
                        ),
                      ),
                    ),
                  ),

                  // Floating Large Brand Logo Emblem (Overlapping Cover Bottom-Right)
                  Positioned(
                    right: 14,
                    bottom: -22,
                    child: Container(
                      width: 60,
                      height: 60,
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: Colors.white, width: 3),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.navyDark.withValues(alpha: 0.16),
                            blurRadius: 10,
                            offset: const Offset(0, 3),
                          ),
                        ],
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(13),
                        child: widget.logoWidget ??
                            Stack(
                              fit: StackFit.expand,
                              children: [
                                Image.asset(widget.coverImage, fit: BoxFit.cover),
                                Container(
                                  color: JeebliColors.navyDark.withValues(alpha: 0.45),
                                  child: Icon(
                                    widget.isMarket
                                        ? Icons.storefront_rounded
                                        : Icons.restaurant_rounded,
                                    color: JeebliColors.yellowBright,
                                    size: 26,
                                  ),
                                ),
                              ],
                            ),
                      ),
                    ),
                  ),

                  // Optional Type Pill (مطعم / متجر) at Bottom-Left of Cover
                  if (widget.typeTag != null)
                    Positioned(
                      left: 10,
                      bottom: 10,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                        decoration: BoxDecoration(
                          color: widget.isMarket
                              ? const Color(0xFF047857).withValues(alpha: 0.92)
                              : JeebliColors.navyDark.withValues(alpha: 0.88),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          JeebliLocale.instance.t(widget.typeTag!),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                ],
              ),

              // ==================== 2. Name, Subtitle & Metrics (التوصيل | وقت التوصيل | التقييمات) ====================
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 28, 14, 13),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            JeebliLocale.instance.t(widget.name),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.navyText,
                              height: 1.15,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: const Color(0xFFDCFCE7),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            JeebliLocale.instance.t('مفتوح'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF15803D),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      JeebliLocale.instance.t(widget.subtitle),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: JeebliColors.subText,
                      ),
                    ),
                    const SizedBox(height: 10),
                    const Divider(height: 1, color: Color(0xFFF1F5F9)),
                    const SizedBox(height: 9),

                    // Metrics Strip: التوصيل | وقت التوصيل | التقييمات
                    Row(
                      children: [
                        // 1. Delivery Fee (كلفة التوصيل)
                        Expanded(
                          child: _CardMetricPill(
                            icon: Icons.delivery_dining_rounded,
                            iconColor: widget.isFreeDelivery
                                ? const Color(0xFF15803D)
                                : JeebliColors.navyPrimary,
                            bgColor: widget.isFreeDelivery
                                ? const Color(0xFFECFDF5)
                                : JeebliColors.searchFieldBg,
                            text: widget.isFreeDelivery
                                ? 'توصيل مجاني'
                                : widget.deliveryFee,
                            textColor: widget.isFreeDelivery
                                ? const Color(0xFF15803D)
                                : JeebliColors.navyDark,
                          ),
                        ),
                        const SizedBox(width: 7),
                        // 2. Delivery Time (وقت التوصيل)
                        Expanded(
                          child: _CardMetricPill(
                            icon: Icons.access_time_filled_rounded,
                            iconColor: JeebliColors.navyPrimary,
                            bgColor: JeebliColors.searchFieldBg,
                            text: widget.deliveryTime,
                            textColor: JeebliColors.navyText,
                          ),
                        ),
                        const SizedBox(width: 7),
                        // 3. Rating (التقييمات)
                        _CardMetricPill(
                          icon: Icons.star_rounded,
                          iconColor: JeebliColors.yellowDeep,
                          bgColor: const Color(0xFFFFFBEB),
                          borderColor: JeebliColors.yellowBright.withValues(alpha: 0.6),
                          text: widget.rating,
                          textColor: JeebliColors.navyDark,
                          horizontalPad: 10,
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
    );
  }
}

class _CardMetricPill extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final Color bgColor;
  final Color? borderColor;
  final String text;
  final Color textColor;
  final double horizontalPad;

  const _CardMetricPill({
    required this.icon,
    required this.iconColor,
    required this.bgColor,
    this.borderColor,
    required this.text,
    required this.textColor,
    this.horizontalPad = 7,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: horizontalPad, vertical: 6),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(11),
        border: borderColor != null ? Border.all(color: borderColor!, width: 1) : null,
      ),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: iconColor),
            const SizedBox(width: 4),
            Text(
              JeebliLocale.instance.t(text),
              maxLines: 1,
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: textColor,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
