import 'package:flutter/material.dart';
import '../state/jeebli_cart.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import 'jeebli_waves.dart';

/// Custom floating rounded white bottom navigation bar with asymmetric
/// golden-yellow (left) and deep-navy (right) backdrop waves and raised
/// circular yellow center CTA button ("طلب جديد").
class JeebliBottomNav extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;
  final VoidCallback onNewOrderTap;

  const JeebliBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.onNewOrderTap,
  });

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final bottomPad = MediaQuery.of(context).padding.bottom;
    final totalHeight = 94.0 + bottomPad;

    return SizedBox(
      height: totalHeight,
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.bottomCenter,
        children: [
          // Asymmetric yellow/navy backdrop waves extending down to screen bottom
          Positioned.fill(
            child: CustomPaint(
              painter: BottomDockBackdropPainter(),
            ),
          ),

          // Floating rounded white pill dock
          Positioned(
            left: 8,
            right: 8,
            bottom: bottomPad + 6,
            child: Container(
              height: 58,
              decoration: BoxDecoration(
                color: JeebliColors.cardWhite,
                borderRadius: BorderRadius.circular(30),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.16),
                    blurRadius: 16,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  // Tab 0: الرئيسية / Home
                  _NavTabItem(
                    icon: Icons.home_rounded,
                    label: loc.tr('الرئيسية', 'Home'),
                    selected: currentIndex == 0,
                    onTap: () => onTap(0),
                  ),
                  // Tab 1: العروض / Offers
                  _NavTabItem(
                    icon: Icons.local_offer_rounded,
                    label: loc.tr('العروض', 'Offers'),
                    selected: currentIndex == 1,
                    onTap: () => onTap(1),
                  ),
                  // Center spacer for floating circular CTA
                  const SizedBox(width: 82),
                  // Tab 2: طلباتي / Orders
                  _NavTabItem(
                    icon: Icons.assignment_rounded,
                    label: loc.tr('طلباتي', 'Orders'),
                    selected: currentIndex == 2,
                    onTap: () => onTap(2),
                  ),
                  // Tab 3: حسابي / Account
                  _NavTabItem(
                    icon: Icons.person_rounded,
                    label: loc.tr('حسابي', 'Account'),
                    selected: currentIndex == 3,
                    onTap: () => onTap(3),
                  ),
                ],
              ),
            ),
          ),

          // Raised Circular Yellow Center Button ("سلة المشتريات")
          Positioned(
            bottom: bottomPad + 12,
            child: ListenableBuilder(
              listenable: JeebliCart.instance,
              builder: (_, _) {
                final count = JeebliCart.instance.totalCount;
                return GestureDetector(
                  onTap: onNewOrderTap,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Container(
                        width: 76,
                        height: 76,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: const LinearGradient(
                            colors: [
                              JeebliColors.yellowLight,
                              JeebliColors.yellowWave,
                              JeebliColors.yellowDeep,
                            ],
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                          ),
                          border: Border.all(
                            color: Colors.white,
                            width: 4.5,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.18),
                              blurRadius: 12,
                              offset: const Offset(0, 3),
                            ),
                          ],
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const Icon(
                              Icons.shopping_cart_rounded,
                              size: 24,
                              color: JeebliColors.navyPrimary,
                            ),
                            const SizedBox(height: 1),
                            Text(
                              loc.tr('سلة\nالمشتريات', 'My\nCart'),
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 8.8,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyPrimary,
                                height: 1.05,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (count > 0)
                        Positioned(
                          top: 0,
                          right: 0,
                          child: Container(
                            width: 22,
                            height: 22,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: JeebliColors.badgeRed,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 2),
                            ),
                            child: Text(
                              JeebliLocale.instance.t('$count'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10,
                                fontWeight: FontWeight.w900,
                                color: Colors.white,
                                height: 1.0,
                              ),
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
    );
  }
}

class _NavTabItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _NavTabItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final activeColor = const Color(0xFFF6BE00);
    final inactiveColor = JeebliColors.navyPrimary;

    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 23,
              color: selected ? activeColor : inactiveColor,
            ),
            const SizedBox(height: 1),
            Text(
              JeebliLocale.instance.t(label),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 11,
                fontWeight: selected ? FontWeight.w800 : FontWeight.w700,
                color: selected ? activeColor : inactiveColor,
                height: 1.15,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
