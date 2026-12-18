import 'package:flutter/material.dart';
import '../state/jeebli_cart.dart';
import '../state/jeebli_favorites.dart';
import '../theme/jeebli_theme.dart';
import 'restaurant_detail_screen.dart';
import 'store_detail_screen.dart';

import '../state/jeebli_locale.dart';
class FavoritesScreen extends StatefulWidget {
  const FavoritesScreen({super.key});

  @override
  State<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends State<FavoritesScreen> {
  final JeebliFavorites _favs = JeebliFavorites.instance;
  FavoriteKind? _selectedKind; // null = الكل

  @override
  void initState() {
    super.initState();
    _favs.addListener(_onChanged);
  }

  @override
  void dispose() {
    _favs.removeListener(_onChanged);
    super.dispose();
  }

  void _onChanged() {
    if (mounted) setState(() {});
  }

  String _formatIqd(int amount) {
    final s = amount.toString();
    final reg = RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))');
    return '${s.replaceAllMapped(reg, (m) => '${m[1]},')} د.ع';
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

  void _openFavoriteItem(FavoriteEntry item) {
    if (item.kind == FavoriteKind.restaurant) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => RestaurantDetailScreen(
            name: item.title,
            subtitle: item.subtitle,
            rating: item.rating,
            deliveryTime: item.deliveryTime,
            deliveryFee: item.deliveryFee,
            coverImage: item.image,
          ),
        ),
      );
    } else if (item.kind == FavoriteKind.store) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => StoreDetailScreen(
            name: item.title,
            category: item.subtitle,
            description: 'تصفح المنتجات المتاحة من المتجر.',
            rating: item.rating,
            deliveryTime: item.deliveryTime,
            deliveryFee: item.deliveryFee,
            coverImage: item.image,
            iconType: item.iconType,
          ),
        ),
      );
    } else {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => RestaurantDetailScreen(
            name: item.parentName ?? item.title,
            coverImage: item.image,
          ),
        ),
      );
    }
  }

  String _kindLabel(FavoriteKind k) => switch (k) {
        FavoriteKind.restaurant => 'مطعم',
        FavoriteKind.store => 'متجر',
        FavoriteKind.dish => 'أكلة',
      };

  Color _kindColor(FavoriteKind k) => switch (k) {
        FavoriteKind.restaurant => JeebliColors.navyPrimary,
        FavoriteKind.store => const Color(0xFF047857),
        FavoriteKind.dish => const Color(0xFFB45309),
      };

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;

    final allCount = _favs.items.length;
    final restCount = _favs.byKind(FavoriteKind.restaurant).length;
    final storeCount = _favs.byKind(FavoriteKind.store).length;
    final dishCount = _favs.byKind(FavoriteKind.dish).length;

    final visible = _favs.byKind(_selectedKind);

    final filters = <({FavoriteKind? kind, String label, int count})>[
      (kind: null, label: 'الكل', count: allCount),
      (kind: FavoriteKind.restaurant, label: 'المطاعم', count: restCount),
      (kind: FavoriteKind.store, label: 'المتاجر والأسواق', count: storeCount),
      (kind: FavoriteKind.dish, label: 'الأكلات والمنتجات', count: dishCount),
    ];

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== Top Navy-Gold Header ====================
          Container(
            padding: EdgeInsets.fromLTRB(14, topPad + 10, 14, 16),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(26)),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      child: Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.16),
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
                            JeebliLocale.instance.t('المفضلة (محفوظة محلياً على الجهاز)'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 18,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              height: 1.15,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t('جميع المطاعم والمتاجر والأكلات التي أحببتها'),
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
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.favorite_rounded, size: 14, color: JeebliColors.badgeRed),
                          const SizedBox(width: 4),
                          Text(
                            JeebliLocale.instance.t('$allCount'),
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
                const SizedBox(height: 12),
                // Category Filter Pills
                SizedBox(
                  height: 34,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: filters.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 7),
                    itemBuilder: (_, idx) {
                      final f = filters[idx];
                      final sel = _selectedKind == f.kind;
                      return GestureDetector(
                        onTap: () => setState(() => _selectedKind = f.kind),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: sel
                                ? JeebliColors.yellowBright
                                : Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(17),
                            border: Border.all(
                              color: sel
                                  ? JeebliColors.yellowBright
                                  : Colors.white.withValues(alpha: 0.25),
                            ),
                          ),
                          child: Text(
                            JeebliLocale.instance.t('${f.label} (${f.count})'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: sel ? JeebliColors.navyDark : Colors.white,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),

          // ==================== Favorites List ====================
          Expanded(
            child: visible.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(28),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 72,
                            height: 72,
                            decoration: BoxDecoration(
                              color: JeebliColors.badgeRed.withValues(alpha: 0.10),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.favorite_border_rounded,
                              size: 38,
                              color: JeebliColors.badgeRed,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            JeebliLocale.instance.t('لا توجد عناصر في هذا القسم حالياً'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.navyText,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            JeebliLocale.instance.t('اضغط على أيقونة القلب في أي مطعم أو متجر أو وجبة لإضافتها هنا والوصول إليها بسرعة.'),
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12,
                              color: JeebliColors.mutedText,
                              height: 1.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView.builder(
                    physics: const BouncingScrollPhysics(),
                    padding: EdgeInsets.fromLTRB(14, 14, 14, 24 + bottomPad),
                    itemCount: visible.length,
                    itemBuilder: (_, idx) {
                      final item = visible[idx];
                      final isDish = item.kind == FavoriteKind.dish;

                      return Container(
                        margin: const EdgeInsets.only(bottom: 11),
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
                        child: InkWell(
                          onTap: () => _openFavoriteItem(item),
                          borderRadius: BorderRadius.circular(20),
                          child: Padding(
                            padding: const EdgeInsets.all(11),
                            child: Row(
                              children: [
                                // Photo Thumbnail + Type Tag
                                Stack(
                                  children: [
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(14),
                                      child: Image.asset(
                                        item.image,
                                        width: 74,
                                        height: 74,
                                        fit: BoxFit.cover,
                                      ),
                                    ),
                                    Positioned(
                                      top: 4,
                                      right: 4,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 6,
                                          vertical: 1,
                                        ),
                                        decoration: BoxDecoration(
                                          color: _kindColor(item.kind),
                                          borderRadius: BorderRadius.circular(7),
                                        ),
                                        child: Text(
                                          JeebliLocale.instance.t(_kindLabel(item.kind)),
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 8.5,
                                            fontWeight: FontWeight.w800,
                                            color: Colors.white,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(width: 11),

                                // Info Column
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        JeebliLocale.instance.t(item.title),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w900,
                                          color: JeebliColors.navyText,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        JeebliLocale.instance.t(isDish && item.parentName != null
                                            ? 'من ${item.parentName}'
                                            : item.subtitle),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 11,
                                          fontWeight: FontWeight.w600,
                                          color: JeebliColors.subText,
                                        ),
                                      ),
                                      const SizedBox(height: 6),
                                      Row(
                                        children: [
                                          if (isDish && item.priceIqd != null) ...[
                                            Text(
                                              JeebliLocale.instance.t(_formatIqd(item.priceIqd!)),
                                              style: const TextStyle(
                                                fontFamily: 'Cairo',
                                                fontSize: 12.5,
                                                fontWeight: FontWeight.w900,
                                                color: JeebliColors.navyPrimary,
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            GestureDetector(
                                              onTap: () {
                                                JeebliCart.instance.addItem(
                                                  restaurant:
                                                      item.parentName ?? item.title,
                                                  id: item.id,
                                                  name: item.title,
                                                  image: item.image,
                                                  unitPrice: item.priceIqd!,
                                                );
                                                _showSnack('تمت إضافة ${item.title} إلى السلة');
                                              },
                                              child: Container(
                                                padding: const EdgeInsets.symmetric(
                                                  horizontal: 9,
                                                  vertical: 3,
                                                ),
                                                decoration: BoxDecoration(
                                                  color: JeebliColors.yellowBright,
                                                  borderRadius: BorderRadius.circular(10),
                                                ),
                                                child: Text(
                                                  JeebliLocale.instance.t('أضف للسلة'),
                                                  style: TextStyle(
                                                    fontFamily: 'Cairo',
                                                    fontSize: 10,
                                                    fontWeight: FontWeight.w900,
                                                    color: JeebliColors.navyDark,
                                                  ),
                                                ),
                                              ),
                                            ),
                                          ] else ...[
                                            const Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: JeebliColors.yellowDeep,
                                            ),
                                            const SizedBox(width: 2),
                                            Text(
                                              JeebliLocale.instance.t(item.rating),
                                              style: const TextStyle(
                                                fontFamily: 'Cairo',
                                                fontSize: 11,
                                                fontWeight: FontWeight.w800,
                                                color: JeebliColors.navyDark,
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Container(
                                              padding: const EdgeInsets.symmetric(
                                                horizontal: 7,
                                                vertical: 1,
                                              ),
                                              decoration: BoxDecoration(
                                                color: const Color(0xFFDCFCE7),
                                                borderRadius: BorderRadius.circular(8),
                                              ),
                                              child: Text(
                                                JeebliLocale.instance.t('التوصيل: ${item.deliveryFee}'),
                                                style: const TextStyle(
                                                  fontFamily: 'Cairo',
                                                  fontSize: 9.5,
                                                  fontWeight: FontWeight.w800,
                                                  color: Color(0xFF15803D),
                                                ),
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ],
                                  ),
                                ),

                                // Remove Heart Button
                                IconButton(
                                  onPressed: () {
                                    _favs.remove(item.id);
                                    _showSnack('تمت إزالة ${item.title} من المفضلة');
                                  },
                                  icon: const Icon(
                                    Icons.favorite_rounded,
                                    color: JeebliColors.badgeRed,
                                    size: 22,
                                  ),
                                  tooltip: JeebliLocale.instance.tn('إزالة من المفضلة'),
                                ),
                              ],
                            ),
                          ),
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
