import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_cart.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';
import 'checkout_screen.dart';

import '../state/jeebli_locale.dart';
class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;
    final cart = JeebliCart.instance;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: ListenableBuilder(
        listenable: cart,
        builder: (context, _) {
          return Column(
            children: [
              // ==================== 1. Curved Navy + Gold Header ====================
              Stack(
                children: [
                  CustomPaint(
                    size: Size(MediaQuery.of(context).size.width, topPad + 112),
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
                                JeebliLocale.instance.t('سلة المشتريات'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 20,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                  height: 1.15,
                                ),
                              ),
                              Text(
                                JeebliLocale.instance.t('راجع طلباتك قبل إتمام الشراء'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  color: Color(0xFFD6E2F5),
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright,
                            borderRadius: BorderRadius.circular(13),
                          ),
                          child: Text(
                            JeebliLocale.instance.t('${cart.totalCount} أصناف'),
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
                ],
              ),

              // ==================== 2. Restaurant Card + Ordered Items + Subtotal ====================
              Expanded(
                child: cart.isEmpty
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 82,
                                height: 82,
                                decoration: BoxDecoration(
                                  color: JeebliColors.navyDark.withValues(alpha: 0.08),
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.shopping_cart_outlined,
                                  size: 42,
                                  color: JeebliColors.navyPrimary,
                                ),
                              ),
                              const SizedBox(height: 14),
                              Text(
                                JeebliLocale.instance.t('سلة المشتريات فارغة حالياً'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                JeebliLocale.instance.t('تصفح المطاعم والمتاجر وأضف أصنافك المفضلة إلى السلة'),
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12.5,
                                  color: JeebliColors.subText,
                                ),
                              ),
                            ],
                          ),
                        ),
                      )
                    : SingleChildScrollView(
                        padding: const EdgeInsets.fromLTRB(14, 6, 14, 24),
                        child: Container(
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: JeebliColors.cardBorder),
                            boxShadow: [
                              BoxShadow(
                                color: JeebliColors.navyDark.withValues(alpha: 0.06),
                                blurRadius: 14,
                                offset: const Offset(0, 5),
                              ),
                            ],
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              // بطاقة اسم المطعم
                              Container(
                                padding: const EdgeInsets.all(14),
                                decoration: const BoxDecoration(
                                  color: JeebliColors.navyDark,
                                  borderRadius: BorderRadius.vertical(
                                    top: Radius.circular(21),
                                  ),
                                ),
                                child: Row(
                                  children: [
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(12),
                                      child: SizedBox(
                                        width: 46,
                                        height: 46,
                                        child: buildJeebliSmartImage(
                                          cart.restaurantImage,
                                          fit: BoxFit.cover,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 11),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            JeebliLocale.instance.t('الطلب من'),
                                            style: TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 10.5,
                                              color: JeebliColors.yellowBright,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                          Text(
                                            JeebliLocale.instance.t(cart.restaurantName),
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 15.5,
                                              fontWeight: FontWeight.w900,
                                              color: Colors.white,
                                              height: 1.2,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 3,
                                      ),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFDCFCE7),
                                        borderRadius: BorderRadius.circular(9),
                                      ),
                                      child: Text(
                                        JeebliLocale.instance.t('مفتوح'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w800,
                                          color: Color(0xFF15803D),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),

                              // الأصناف والمنتجات المطلوبة مع السعر
                              Padding(
                                padding: const EdgeInsets.fromLTRB(14, 12, 14, 4),
                                child: Column(
                                  children: cart.items.map((item) {
                                    return Container(
                                      margin: const EdgeInsets.only(bottom: 10),
                                      padding: const EdgeInsets.all(10),
                                      decoration: BoxDecoration(
                                        color: JeebliColors.pageBg,
                                        borderRadius: BorderRadius.circular(16),
                                        border: Border.all(
                                          color: JeebliColors.cardBorder,
                                        ),
                                      ),
                                      child: Row(
                                        children: [
                                          ClipRRect(
                                            borderRadius:
                                                BorderRadius.circular(12),
                                            child: SizedBox(
                                              width: 60,
                                              height: 60,
                                              child: buildJeebliSmartImage(
                                                item.image,
                                                fit: BoxFit.cover,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 11),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  JeebliLocale.instance.t(item.name),
                                                  style: const TextStyle(
                                                    fontFamily: 'Cairo',
                                                    fontSize: 13.5,
                                                    fontWeight: FontWeight.w900,
                                                    color: JeebliColors.navyText,
                                                  ),
                                                ),
                                                if (item.notes != null &&
                                                    item.notes!.isNotEmpty)
                                                  Text(
                                                    JeebliLocale.instance.t(item.notes!),
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                      fontFamily: 'Cairo',
                                                      fontSize: 10.5,
                                                      color: JeebliColors.subText,
                                                    ),
                                                  ),
                                                const SizedBox(height: 5),
                                                Row(
                                                  mainAxisAlignment:
                                                      MainAxisAlignment
                                                          .spaceBetween,
                                                  children: [
                                                    Text(
                                                      JeebliLocale.instance.t(JeebliCart.formatIqd(
                                                        item.lineTotal,
                                                      )),
                                                      style: const TextStyle(
                                                        fontFamily: 'Cairo',
                                                        fontSize: 13.5,
                                                        fontWeight:
                                                            FontWeight.w900,
                                                        color: Color(0xFF15803D),
                                                      ),
                                                    ),
                                                    // Quantity stepper
                                                    Container(
                                                      decoration: BoxDecoration(
                                                        color: Colors.white,
                                                        borderRadius:
                                                            BorderRadius.circular(
                                                          10,
                                                        ),
                                                        border: Border.all(
                                                          color: JeebliColors
                                                              .cardBorder,
                                                        ),
                                                      ),
                                                      child: Row(
                                                        mainAxisSize:
                                                            MainAxisSize.min,
                                                        children: [
                                                          _QtyIconBtn(
                                                            icon: Icons
                                                                .add_rounded,
                                                            onTap: () => cart
                                                                .increment(
                                                              item.id,
                                                            ),
                                                          ),
                                                          Padding(
                                                            padding:
                                                                const EdgeInsets
                                                                    .symmetric(
                                                              horizontal: 9,
                                                            ),
                                                            child: Text(
                                                              JeebliLocale.instance.t('${item.quantity}'),
                                                              style:
                                                                  const TextStyle(
                                                                fontFamily:
                                                                    'Cairo',
                                                                fontSize: 12.5,
                                                                fontWeight:
                                                                    FontWeight
                                                                        .w900,
                                                                color: JeebliColors
                                                                    .navyText,
                                                              ),
                                                            ),
                                                          ),
                                                          _QtyIconBtn(
                                                            icon: item.quantity >
                                                                    1
                                                                ? Icons
                                                                    .remove_rounded
                                                                : Icons
                                                                    .delete_outline_rounded,
                                                            color:
                                                                item.quantity ==
                                                                        1
                                                                    ? JeebliColors
                                                                        .badgeRed
                                                                    : JeebliColors
                                                                        .navyDark,
                                                            onTap: () => cart
                                                                .decrement(
                                                              item.id,
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  }).toList(),
                                ),
                              ),

                              // المجموع الجزئي
                              Container(
                                margin: const EdgeInsets.fromLTRB(14, 2, 14, 14),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 12,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFFFFBEB),
                                  borderRadius: BorderRadius.circular(14),
                                  border: Border.all(
                                    color: JeebliColors.yellowBright,
                                    width: 1.2,
                                  ),
                                ),
                                child: Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(
                                      JeebliLocale.instance.t('المجموع الجزئي'),
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 14,
                                        fontWeight: FontWeight.w900,
                                        color: JeebliColors.navyText,
                                      ),
                                    ),
                                    Text(
                                      JeebliLocale.instance.t(JeebliCart.formatIqd(cart.subtotal)),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 16,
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
                      ),
              ),

              // ==================== 3. Bottom Actions: أضف المزيد + إتمام الشراء ====================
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
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // زر أضف المزيد -> يغلق السلة لمواصلة التصفح والطلب
                    SizedBox(
                      height: 46,
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: JeebliColors.navyDark,
                          side: const BorderSide(
                            color: JeebliColors.navyPrimary,
                            width: 1.4,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        onPressed: () => Navigator.of(context).pop(),
                        icon: const Icon(Icons.add_shopping_cart_rounded, size: 19),
                        label: Text(
                          JeebliLocale.instance.t('أضف المزيد'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                    if (!cart.isEmpty) ...[
                      const SizedBox(height: 9),
                      // زر إتمام الشراء -> يفتح صفحة إتمام الشراء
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
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => const CheckoutScreen(),
                              ),
                            );
                          },
                          icon: const Icon(Icons.shopping_bag_rounded, size: 20),
                          label: Text(
                            JeebliLocale.instance.t('إتمام الشراء'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _QtyIconBtn extends StatelessWidget {
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _QtyIconBtn({
    required this.icon,
    this.color = JeebliColors.navyDark,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(6),
        child: Icon(icon, size: 17, color: color),
      ),
    );
  }
}
