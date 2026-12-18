import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_cart.dart';
import '../state/jeebli_favorites.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/restaurant_sheets.dart';
import 'cart_screen.dart';

import '../state/jeebli_locale.dart';
class RestaurantMenuItem {
  final String id;
  final String name;
  final String description;
  final int price;
  final int? oldPrice;
  final String category;
  final String image;
  final bool isPopular;
  final String? badge;

  const RestaurantMenuItem({
    required this.id,
    required this.name,
    required this.description,
    required this.price,
    this.oldPrice,
    required this.category,
    required this.image,
    this.isPopular = false,
    this.badge,
  });
}

class RestaurantDetailScreen extends StatefulWidget {
  final String name;
  final String subtitle;
  final String rating;
  final String reviewCount;
  final String deliveryTime;
  final String deliveryFee;
  final String coverImage;
  final String address;

  const RestaurantDetailScreen({
    super.key,
    this.name = 'مطعم النخيل العراقي',
    this.subtitle = 'مشويات عراقية أصيلة • مسكوف • قوزي لحم',
    this.rating = '4.9',
    this.reviewCount = '0',
    this.deliveryTime = '25 - 35 دقيقة',
    this.deliveryFee = 'مجاني',
    this.coverImage = 'assets/images/food_iraqi_grill.png',
    this.address = 'بغداد، الكرادة، شارع 14',
  });

  @override
  State<RestaurantDetailScreen> createState() => _RestaurantDetailScreenState();
}

class _RestaurantDetailScreenState extends State<RestaurantDetailScreen> {
  final PageController _adController = PageController();
  final TextEditingController _searchCtrl = TextEditingController();

  bool _isFavorite = false;
  bool _showSearchBar = false;
  String _searchQuery = '';
  String _selectedCategory = 'الكل';
  int _currentAdIndex = 0;

  // Map of itemId -> quantity
  final Map<String, int> _cart = {};
  final Set<String> _favoriteItemIds = {};

  List<RestaurantMenuItem> get _menuItems {
    final stores = JeebliBackendService.instance.liveStores;
    final matched = stores.where((s) => s.nameAr == widget.name).toList();
    if (matched.isEmpty) return const [];
    final st = matched.first;
    return st.products
        .map(
          (p) => RestaurantMenuItem(
            id: p.id,
            name: p.nameAr,
            description: p.descriptionAr,
            price: p.priceIqd,
            category: p.categoryAr.isNotEmpty ? p.categoryAr : 'عام',
            image: p.imageUrl,
          ),
        )
        .toList();
  }

  List<String> get _categories {
    final cats = <String>{'الكل'};
    for (final m in _menuItems) {
      if (m.category.trim().isNotEmpty) cats.add(m.category);
    }
    return cats.toList();
  }

  @override
  void initState() {
    super.initState();
    _isFavorite = JeebliFavorites.instance.contains('rest_${widget.name}');
    JeebliBackendService.instance.addListener(_onBackendSync);
  }

  void _onBackendSync() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    JeebliBackendService.instance.removeListener(_onBackendSync);
    _adController.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  String _formatIqd(int amount) {
    final s = amount.toString();
    final reg = RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))');
    return '${s.replaceAllMapped(reg, (m) => '${m[1]},')} د.ع';
  }

  int get _cartCount => _cart.values.fold(0, (sum, q) => sum + q);

  int get _cartTotal {
    int total = 0;
    for (final entry in _cart.entries) {
      final item = _menuItems.firstWhere((e) => e.id == entry.key);
      total += item.price * entry.value;
    }
    return total;
  }

  void _addItem(RestaurantMenuItem item) {
    setState(() {
      _cart[item.id] = (_cart[item.id] ?? 0) + 1;
    });
    JeebliCart.instance.addItem(
      restaurant: widget.name,
      id: item.id,
      name: item.name,
      image: item.image,
      unitPrice: item.price,
      quantity: 1,
    );
  }

  void _removeItem(RestaurantMenuItem item) {
    final current = _cart[item.id] ?? 0;
    if (current <= 1) {
      setState(() => _cart.remove(item.id));
    } else {
      setState(() => _cart[item.id] = current - 1);
    }
    JeebliCart.instance.decrement(item.id);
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
      builder: (ctx) => RestaurantReviewsSheet(
        restaurantName: widget.name,
        rating: widget.rating,
        reviewCount: widget.reviewCount,
      ),
    );
  }

  void _openDishSheet(RestaurantMenuItem item) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ProductDetailSheet(
        item: item,
        initialFavorite: _favoriteItemIds.contains(item.id),
        onFavoriteChanged: (fav) {
          setState(() {
            if (fav) {
              _favoriteItemIds.add(item.id);
            } else {
              _favoriteItemIds.remove(item.id);
            }
          });
          JeebliFavorites.instance.setFavorite(
            FavoriteEntry(
              id: 'dish_${item.id}',
              kind: FavoriteKind.dish,
              title: item.name,
              subtitle: item.description,
              image: item.image,
              priceIqd: item.price,
              parentName: widget.name,
              rating: widget.rating,
            ),
            fav,
          );
          _showSnack(fav ? 'تمت إضافة ${item.name} إلى المفضلة' : 'تمت الإزالة من المفضلة');
        },
        onAddToCart: ({
          required int quantity,
          required List<String> addons,
          required List<String> removals,
          required String notes,
          required int unitPriceWithAddons,
        }) {
          setState(() => _cart[item.id] = (_cart[item.id] ?? 0) + quantity);
          final extras = <String>[
            if (addons.isNotEmpty) '+${addons.length} إضافات',
            if (removals.isNotEmpty) '${removals.length} إزالات',
            if (notes.isNotEmpty) 'مع ملاحظة',
          ].join(' • ');
          JeebliCart.instance.addItem(
            restaurant: widget.name,
            id: item.id,
            name: item.name,
            image: item.image,
            unitPrice: unitPriceWithAddons,
            quantity: quantity,
            notes: extras.isNotEmpty ? extras : (notes.isNotEmpty ? notes : null),
          );
          _showSnack(
            extras.isEmpty
                ? 'تمت إضافة $quantity× ${item.name} للسلة'
                : 'تمت إضافة $quantity× ${item.name} ($extras)',
          );
        },
      ),
    );
  }

  void _openCartPage() {
    final cart = JeebliCart.instance;
    cart.restaurantName = widget.name;
    cart.restaurantImage = widget.coverImage;
    cart.clear();
    for (final entry in _cart.entries) {
      final item = _menuItems.firstWhere(
        (m) => m.id == entry.key,
        orElse: () => _menuItems.first,
      );
      cart.addItem(
        restaurant: widget.name,
        id: item.id,
        name: item.name,
        image: item.image,
        unitPrice: item.price,
        quantity: entry.value,
      );
    }

    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => const CartScreen(),
      ),
    );
  }

  String _normalizeAr(String s) {
    return s
        .trim()
        .toLowerCase()
        .replaceAll('أ', 'ا')
        .replaceAll('إ', 'ا')
        .replaceAll('آ', 'ا')
        .replaceAll('ة', 'ه')
        .replaceAll('ى', 'ي');
  }

  List<RestaurantMenuItem> get _searchDropdownResults {
    final q = _normalizeAr(_searchQuery);
    if (q.isEmpty) return _menuItems;
    return _menuItems.where((item) {
      return _normalizeAr(item.name).contains(q) ||
          _normalizeAr(item.description).contains(q) ||
          _normalizeAr(item.category).contains(q);
    }).toList();
  }

  List<RestaurantMenuItem> _matchingItemsForCategory(String cat) {
    final q = _normalizeAr(_searchQuery);
    return _menuItems.where((item) {
      if (item.category != cat) return false;
      if (q.isNotEmpty &&
          !_normalizeAr(item.name).contains(q) &&
          !_normalizeAr(item.description).contains(q) &&
          !_normalizeAr(item.category).contains(q)) {
        return false;
      }
      return true;
    }).toList();
  }

  Widget _buildDynamicSearchSection() {
    final results = _searchDropdownResults;
    const quickTags = ['كباب', 'قوزي', 'مشاوي', 'برياني', 'مقبلات', 'بقلاوة'];

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Elevated Search Bar
          Container(
            height: 48,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: JeebliColors.yellowBright, width: 1.8),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.08),
                  blurRadius: 14,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Row(
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: JeebliColors.yellowBright.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(
                    Icons.search_rounded,
                    size: 18,
                    color: JeebliColors.navyDark,
                  ),
                ),
                const SizedBox(width: 9),
                Expanded(
                  child: TextField(
                    controller: _searchCtrl,
                    autofocus: true,
                    onChanged: (v) => setState(() => _searchQuery = v),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: JeebliColors.navyText,
                    ),
                    decoration: InputDecoration(
                      hintText: JeebliLocale.instance.tn('ابحث داخل قائمة المطعم (كباب، قوزي، مقبلات...)'),
                      hintStyle: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: JeebliColors.mutedText,
                      ),
                      border: InputBorder.none,
                      isDense: true,
                    ),
                  ),
                ),
                if (_searchQuery.isNotEmpty)
                  GestureDetector(
                    onTap: () {
                      _searchCtrl.clear();
                      setState(() => _searchQuery = '');
                    },
                    child: Container(
                      width: 26,
                      height: 26,
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.close_rounded,
                        size: 15,
                        color: JeebliColors.navyText,
                      ),
                    ),
                  ),
              ],
            ),
          ),

          const SizedBox(height: 8),

          // Professional Dynamic Dropdown Card
          AnimatedSize(
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOutCubic,
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: JeebliColors.cardBorder, width: 1.2),
                boxShadow: [
                  BoxShadow(
                    color: JeebliColors.navyDark.withValues(alpha: 0.12),
                    blurRadius: 22,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  // Dropdown Header (Result count + Quick tags)
                  Container(
                    padding: const EdgeInsets.fromLTRB(14, 11, 14, 10),
                    decoration: BoxDecoration(
                      color: JeebliColors.pageBg.withValues(alpha: 0.75),
                      borderRadius: const BorderRadius.vertical(top: Radius.circular(19)),
                      border: const Border(
                        bottom: BorderSide(color: JeebliColors.cardBorder),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                const Icon(
                                  Icons.restaurant_menu_rounded,
                                  size: 15,
                                  color: JeebliColors.navyPrimary,
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  JeebliLocale.instance.t(_searchQuery.trim().isEmpty
                                      ? 'منتجات ${widget.name}'
                                      : 'نتائج البحث (${results.length})'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                              ],
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright.withValues(alpha: 0.24),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                JeebliLocale.instance.t('${results.length} صنف'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          height: 28,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: quickTags.length,
                            separatorBuilder: (_, _) => const SizedBox(width: 6),
                            itemBuilder: (_, idx) {
                              final tag = quickTags[idx];
                              final selected = _normalizeAr(_searchQuery) == _normalizeAr(tag);
                              return GestureDetector(
                                onTap: () {
                                  if (selected) {
                                    _searchCtrl.clear();
                                    setState(() => _searchQuery = '');
                                  } else {
                                    _searchCtrl.text = tag;
                                    _searchCtrl.selection = TextSelection.fromPosition(
                                      TextPosition(offset: tag.length),
                                    );
                                    setState(() => _searchQuery = tag);
                                  }
                                },
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 160),
                                  padding: const EdgeInsets.symmetric(horizontal: 10),
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: selected ? JeebliColors.navyDark : Colors.white,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(
                                      color: selected
                                          ? JeebliColors.yellowBright
                                          : JeebliColors.cardBorder,
                                    ),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t(tag),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                      color: selected
                                          ? JeebliColors.yellowBright
                                          : JeebliColors.navyText,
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

                  // Results List or Empty State
                  if (results.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 22),
                      child: Column(
                        children: [
                          Container(
                            width: 46,
                            height: 46,
                            decoration: BoxDecoration(
                              color: JeebliColors.pageBg,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.search_off_rounded,
                              size: 24,
                              color: JeebliColors.mutedText,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            JeebliLocale.instance.t('لا توجد منتجات مطابقة لـ "$_searchQuery"'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyText,
                            ),
                          ),
                          const SizedBox(height: 8),
                          GestureDetector(
                            onTap: () {
                              _searchCtrl.clear();
                              setState(() => _searchQuery = '');
                            },
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Text(
                                JeebliLocale.instance.t('عرض جميع المنتجات'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    )
                  else
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 330),
                      child: ListView.separated(
                        shrinkWrap: true,
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        physics: const BouncingScrollPhysics(),
                        itemCount: results.length,
                        separatorBuilder: (_, _) => const Divider(
                          height: 1,
                          indent: 14,
                          endIndent: 14,
                          color: JeebliColors.cardBorder,
                        ),
                        itemBuilder: (_, idx) => _buildDropdownProductTile(results[idx]),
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

  Widget _buildDropdownProductTile(RestaurantMenuItem item) {
    final qty = _cart[item.id] ?? 0;

    return InkWell(
      onTap: () => _openDishSheet(item),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        child: Row(
          children: [
            // Product Image
            Stack(
              children: [
                Container(
                  width: 60,
                  height: 60,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: JeebliColors.cardBorder),
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.06),
                        blurRadius: 6,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(13),
                    child: buildJeebliSmartImage(
                      item.image,
                      fit: BoxFit.cover,
                    ),
                  ),
                ),
                if (item.badge != null)
                  Positioned(
                    top: 3,
                    right: 3,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                      decoration: BoxDecoration(
                        color: JeebliColors.navyDark.withValues(alpha: 0.88),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        JeebliLocale.instance.t(item.badge!),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 7.5,
                          fontWeight: FontWeight.w800,
                          color: JeebliColors.yellowBright,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(width: 11),

            // Product Name, Category & Price
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    JeebliLocale.instance.t(item.name),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                      height: 1.2,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    JeebliLocale.instance.t(item.category),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                      color: JeebliColors.mutedText,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Text(
                        JeebliLocale.instance.t(_formatIqd(item.price)),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyPrimary,
                        ),
                      ),
                      if (item.oldPrice != null) ...[
                        const SizedBox(width: 6),
                        Text(
                          JeebliLocale.instance.t(_formatIqd(item.oldPrice!)),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: JeebliColors.mutedText,
                            decoration: TextDecoration.lineThrough,
                          ),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),

            // Add Button or Live Quantity Stepper
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 180),
              child: qty == 0
                  ? GestureDetector(
                      key: const ValueKey('add_btn'),
                      onTap: () {
                        _addItem(item);
                        _showSnack('تمت إضافة ${item.name} إلى السلة');
                      },
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
                        decoration: BoxDecoration(
                          color: JeebliColors.yellowBright,
                          borderRadius: BorderRadius.circular(12),
                          boxShadow: [
                            BoxShadow(
                              color: JeebliColors.yellowDeep.withValues(alpha: 0.25),
                              blurRadius: 6,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              JeebliLocale.instance.t('أضف'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.5,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                            SizedBox(width: 3),
                            Icon(
                              Icons.add_rounded,
                              size: 15,
                              color: JeebliColors.navyDark,
                            ),
                          ],
                        ),
                      ),
                    )
                  : Container(
                      key: const ValueKey('stepper'),
                      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
                      decoration: BoxDecoration(
                        color: JeebliColors.navyDark,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          GestureDetector(
                            onTap: () => _removeItem(item),
                            child: const Padding(
                              padding: EdgeInsets.all(4),
                              child: Icon(
                                Icons.remove_rounded,
                                size: 15,
                                color: JeebliColors.yellowBright,
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            child: Text(
                              JeebliLocale.instance.t('$qty'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                fontWeight: FontWeight.w900,
                                color: Colors.white,
                              ),
                            ),
                          ),
                          GestureDetector(
                            onTap: () => _addItem(item),
                            child: const Padding(
                              padding: EdgeInsets.all(4),
                              child: Icon(
                                Icons.add_rounded,
                                size: 15,
                                color: JeebliColors.yellowBright,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final topPad = media.padding.top;
    final bottomPad = media.padding.bottom;

    final popularItems = _menuItems.where((m) => m.isPopular).toList();
    final activeCategories = _selectedCategory == 'الكل'
        ? _categories.where((c) => c != 'الكل').toList()
        : [_selectedCategory];

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Stack(
        children: [
          SingleChildScrollView(
            physics: const BouncingScrollPhysics(),
            padding: EdgeInsets.only(bottom: (_cartCount > 0 ? 96 : 32) + bottomPad),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // ==================== 1. Top Hero Cover + Floating Buttons + Identity Card ====================
                SizedBox(
                  height: 256 + topPad,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      // Hero Restaurant Cover Photo
                      Positioned(
                        top: 0,
                        left: 0,
                        right: 0,
                        height: 186 + topPad,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            buildJeebliSmartImage(
                              widget.coverImage,
                              fit: BoxFit.cover,
                            ),
                            Container(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  colors: [
                                    JeebliColors.navyDark.withValues(alpha: 0.60),
                                    Colors.transparent,
                                    JeebliColors.navyDark.withValues(alpha: 0.72),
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

                      // Top Action Bar (Back + Search + Favorite + Share)
                      Positioned(
                        top: topPad + 8,
                        left: 14,
                        right: 14,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            _GlassCircleBtn(
                              icon: Icons.arrow_back_rounded,
                              tooltip: JeebliLocale.instance.t('رجوع'),
                              onTap: () => Navigator.of(context).pop(),
                            ),
                            Row(
                              children: [
                                _GlassCircleBtn(
                                  icon: _showSearchBar ? Icons.close_rounded : Icons.search_rounded,
                                  tooltip: JeebliLocale.instance.t('بحث'),
                                  active: _showSearchBar,
                                  onTap: () {
                                    setState(() {
                                      _showSearchBar = !_showSearchBar;
                                      if (!_showSearchBar) {
                                        _searchCtrl.clear();
                                        _searchQuery = '';
                                      }
                                    });
                                  },
                                ),
                                const SizedBox(width: 8),
                                _GlassCircleBtn(
                                  icon: _isFavorite ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                                  tooltip: JeebliLocale.instance.t('مفضلة'),
                                  iconColor: _isFavorite ? const Color(0xFFFF4D5A) : Colors.white,
                                  onTap: () {
                                    setState(() => _isFavorite = !_isFavorite);
                                    JeebliFavorites.instance.setFavorite(
                                      FavoriteEntry(
                                        id: 'rest_${widget.name}',
                                        kind: FavoriteKind.restaurant,
                                        title: widget.name,
                                        subtitle: widget.subtitle,
                                        image: widget.coverImage,
                                        rating: widget.rating,
                                        deliveryTime: widget.deliveryTime,
                                        deliveryFee: widget.deliveryFee,
                                      ),
                                      _isFavorite,
                                    );
                                    _showSnack(
                                      _isFavorite
                                          ? 'تمت إضافة ${widget.name} إلى المفضلة'
                                          : 'تمت الإزالة من المفضلة',
                                    );
                                  },
                                ),
                                const SizedBox(width: 8),
                                _GlassCircleBtn(
                                  icon: Icons.share_rounded,
                                  tooltip: JeebliLocale.instance.t('مشاركة'),
                                  onTap: () {
                                    Clipboard.setData(
                                      ClipboardData(text: 'اطلب من ${widget.name} عبر تطبيق جيبلي!'),
                                    );
                                    _showSnack('تم نسخ رابط ${widget.name} للمشاركة');
                                  },
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),

                      // Floating Restaurant Identity Card (Logo + Name + Status + Cuisine)
                      Positioned(
                        left: 14,
                        right: 14,
                        bottom: 0,
                        child: Container(
                          padding: const EdgeInsets.all(13),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: JeebliColors.cardBorder),
                            boxShadow: [
                              BoxShadow(
                                color: JeebliColors.navyDark.withValues(alpha: 0.10),
                                blurRadius: 16,
                                offset: const Offset(0, 5),
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              // Professional Restaurant Emblem / Logo
                              Stack(
                                clipBehavior: Clip.none,
                                children: [
                                  Container(
                                    width: 64,
                                    height: 64,
                                    padding: const EdgeInsets.all(2.5),
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(18),
                                      gradient: const LinearGradient(
                                        colors: [JeebliColors.yellowLight, JeebliColors.yellowDeep],
                                        begin: Alignment.topLeft,
                                        end: Alignment.bottomRight,
                                      ),
                                    ),
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(15),
                                      child: Stack(
                                        fit: StackFit.expand,
                                        children: [
                                          buildJeebliSmartImage(widget.coverImage, fit: BoxFit.cover),
                                          Container(
                                            color: JeebliColors.navyDark.withValues(alpha: 0.48),
                                            child: const Center(
                                              child: Icon(
                                                Icons.restaurant_rounded,
                                                color: JeebliColors.yellowBright,
                                                size: 28,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  Positioned(
                                    left: -3,
                                    bottom: -3,
                                    child: Container(
                                      width: 20,
                                      height: 20,
                                      decoration: BoxDecoration(
                                        color: const Color(0xFF10B981),
                                        shape: BoxShape.circle,
                                        border: Border.all(color: Colors.white, width: 2),
                                      ),
                                      child: const Icon(Icons.verified_rounded, size: 11, color: Colors.white),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Flexible(
                                          child: Text(
                                            JeebliLocale.instance.t(widget.name),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 16.5,
                                              fontWeight: FontWeight.w900,
                                              color: JeebliColors.navyText,
                                              height: 1.15,
                                            ),
                                          ),
                                        ),
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                          decoration: BoxDecoration(
                                            color: const Color(0xFFDCFCE7),
                                            borderRadius: BorderRadius.circular(10),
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
                                    const SizedBox(height: 3),
                                    Row(
                                      children: [
                                        const Icon(Icons.location_on_rounded, size: 13, color: JeebliColors.yellowDeep),
                                        const SizedBox(width: 3),
                                        Flexible(
                                          child: Text(
                                            JeebliLocale.instance.t(widget.address),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 10.5,
                                              color: JeebliColors.mutedText,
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
                      ),
                    ],
                  ),
                ),

                // Dynamic Search Bar + Professional Dropdown Products List
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 220),
                  switchInCurve: Curves.easeOutCubic,
                  switchOutCurve: Curves.easeInCubic,
                  transitionBuilder: (child, anim) => SizeTransition(
                    sizeFactor: anim,
                    axisAlignment: -1,
                    child: FadeTransition(opacity: anim, child: child),
                  ),
                  child: _showSearchBar
                      ? Padding(
                          key: const ValueKey('restaurant_search_dropdown'),
                          padding: const EdgeInsets.only(top: 10),
                          child: _buildDynamicSearchSection(),
                        )
                      : const SizedBox.shrink(key: ValueKey('restaurant_search_closed')),
                ),

                const SizedBox(height: 12),

                // ==================== 2. Three Info Cards (وقت التوصيل | كلفة التوصيل | التقييمات) ====================
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: Row(
                    children: [
                      _MetricInfoCard(
                        icon: Icons.access_time_filled_rounded,
                        iconBg: const Color(0xFFFEF3C7),
                        iconColor: JeebliColors.navyDark,
                        title: 'وقت التوصيل',
                        value: widget.deliveryTime,
                      ),
                      const SizedBox(width: 9),
                      _MetricInfoCard(
                        icon: Icons.delivery_dining_rounded,
                        iconBg: const Color(0xFFDCFCE7),
                        iconColor: const Color(0xFF15803D),
                        title: 'كلفة التوصيل',
                        value: widget.deliveryFee,
                        valueColor: widget.deliveryFee == 'مجاني'
                            ? const Color(0xFF15803D)
                            : JeebliColors.navyDark,
                      ),
                      const SizedBox(width: 9),
                      _MetricInfoCard(
                        icon: Icons.star_rounded,
                        iconBg: const Color(0xFFFFF7D6),
                        iconColor: JeebliColors.yellowDeep,
                        title: 'التقييمات',
                        value: '${widget.rating} (${widget.reviewCount})',
                        onTap: _openReviewsSheet,
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),

                // ==================== 3. Live Restaurant Slideshow (from Restaurant Portal) ====================
                Builder(
                  builder: (context) {
                    final matched = JeebliBackendService.instance.liveStores
                        .where((s) => s.nameAr == widget.name)
                        .toList();
                    final liveSlides = matched.isNotEmpty ? matched.first.slides : const <LivePromoSlide>[];
                    if (liveSlides.isEmpty) return const SizedBox.shrink();
                    final safeIdx = _currentAdIndex.clamp(0, liveSlides.length - 1);
                    return Column(
                      children: [
                        SizedBox(
                          height: 118,
                          child: PageView.builder(
                            controller: _adController,
                            itemCount: liveSlides.length,
                            onPageChanged: (i) => setState(() => _currentAdIndex = i),
                            itemBuilder: (_, idx) {
                              final sl = liveSlides[idx];
                              return _RestaurantAdBanner(
                                badge: sl.badgeAr.isNotEmpty ? sl.badgeAr : 'عرض خاص',
                                title: sl.titleAr,
                                subtitle: sl.subtitleAr,
                                image: sl.imageUrl,
                                colors: const [JeebliColors.navyDark, Color(0xFF123678)],
                                onTap: () => _showSnack(sl.titleAr),
                              );
                            },
                          ),
                        ),
                        if (liveSlides.length > 1) ...[
                          const SizedBox(height: 7),
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: List.generate(liveSlides.length, (i) {
                                final active = safeIdx == i;
                                return AnimatedContainer(
                                  duration: const Duration(milliseconds: 200),
                                  margin: const EdgeInsets.symmetric(horizontal: 3.5),
                                  width: active ? 18 : 6,
                                  height: 6,
                                  decoration: BoxDecoration(
                                    color: active ? JeebliColors.yellowWave : JeebliColors.dotInactive,
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                );
                              }),
                            ),
                          ),
                        ],
                        const SizedBox(height: 14),
                      ],
                    );
                  },
                ),

                // ==================== 4. Popular Orders ("الطلبات الشائعة") ====================
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.local_fire_department_rounded, color: JeebliColors.badgeRed, size: 21),
                          SizedBox(width: 5),
                          Text(
                            JeebliLocale.instance.t('الطلبات الشائعة'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15.5,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyText,
                            ),
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          JeebliLocale.instance.t('الأكثر طلباً'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyDark,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 192,
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    scrollDirection: Axis.horizontal,
                    itemCount: popularItems.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 10),
                    itemBuilder: (context, idx) {
                      final item = popularItems[idx];
                      final qty = _cart[item.id] ?? 0;
                      return _PopularDishCard(
                        item: item,
                        qty: qty,
                        formattedPrice: _formatIqd(item.price),
                        onTap: () => _openDishSheet(item),
                        onAdd: () => _addItem(item),
                        onRemove: () => _removeItem(item),
                      );
                    },
                  ),
                ),

                const SizedBox(height: 16),

                // ==================== 5. Categorized Menu ("الأصناف حسب التصنيف") ====================
                Padding(
                  padding: EdgeInsets.symmetric(horizontal: 14),
                  child: Row(
                    children: [
                      Icon(Icons.restaurant_menu_rounded, color: JeebliColors.navyPrimary, size: 19),
                      SizedBox(width: 6),
                      Text(
                        JeebliLocale.instance.t('الأصناف حسب التصنيف'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 15.5,
                          fontWeight: FontWeight.w800,
                          color: JeebliColors.navyText,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),

                // Category Filter Chips Bar
                SizedBox(
                  height: 38,
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    scrollDirection: Axis.horizontal,
                    itemCount: _categories.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (context, idx) {
                      final c = _categories[idx];
                      final sel = c == _selectedCategory;
                      return GestureDetector(
                        onTap: () => setState(() => _selectedCategory = c),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: sel ? JeebliColors.navyDark : Colors.white,
                            borderRadius: BorderRadius.circular(19),
                            border: Border.all(
                              color: sel ? JeebliColors.yellowBright : JeebliColors.cardBorder,
                              width: sel ? 1.5 : 1,
                            ),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(c),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12,
                              fontWeight: sel ? FontWeight.w800 : FontWeight.w700,
                              color: sel ? JeebliColors.yellowBright : JeebliColors.navyText,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),

                const SizedBox(height: 12),

                // Grouped Categories & Menu Item Cards
                ...activeCategories.map((cat) {
                  final items = _matchingItemsForCategory(cat);
                  if (items.isEmpty) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              JeebliLocale.instance.t(cat),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 14.5,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1),
                              decoration: BoxDecoration(
                                color: JeebliColors.searchFieldBg,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                JeebliLocale.instance.t('${items.length} أصناف'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: JeebliColors.mutedText,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        ...items.map((item) {
                          final qty = _cart[item.id] ?? 0;
                          return _MenuItemRowCard(
                            item: item,
                            qty: qty,
                            formattedPrice: _formatIqd(item.price),
                            formattedOldPrice: item.oldPrice != null ? _formatIqd(item.oldPrice!) : null,
                            onTap: () => _openDishSheet(item),
                            onAdd: () => _addItem(item),
                            onRemove: () => _removeItem(item),
                          );
                        }),
                      ],
                    ),
                  );
                }),
              ],
            ),
          ),

          // ==================== Floating Bottom Cart Summary Bar ====================
          if (_cartCount > 0)
            Positioned(
              left: 14,
              right: 14,
              bottom: bottomPad + 12,
              child: Material(
                color: JeebliColors.navyDark,
                borderRadius: BorderRadius.circular(18),
                elevation: 8,
                child: InkWell(
                  onTap: _openCartPage,
                  borderRadius: BorderRadius.circular(18),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    child: Row(
                      children: [
                        Container(
                          width: 32,
                          height: 32,
                          decoration: const BoxDecoration(
                            color: JeebliColors.yellowBright,
                            shape: BoxShape.circle,
                          ),
                          child: Center(
                            child: Text(
                              JeebliLocale.instance.t('$_cartCount'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 14,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            JeebliLocale.instance.t('عرض السلة وإتمام الطلب'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        Text(
                          JeebliLocale.instance.t(_formatIqd(_cartTotal)),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.yellowBright,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _GlassCircleBtn extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final Color iconColor;
  final bool active;

  const _GlassCircleBtn({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.iconColor = Colors.white,
    this.active = false,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: active ? JeebliColors.yellowBright : Colors.black.withValues(alpha: 0.42),
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white.withValues(alpha: 0.35), width: 1.2),
          ),
          child: Icon(
            icon,
            size: 20,
            color: active ? JeebliColors.navyDark : iconColor,
          ),
        ),
      ),
    );
  }
}

class _MetricInfoCard extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String value;
  final Color? valueColor;
  final VoidCallback? onTap;

  const _MetricInfoCard({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.value,
    this.valueColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(16),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: JeebliColors.cardBorder),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.05),
                  blurRadius: 9,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: Column(
              children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
                  child: Icon(icon, size: 18, color: iconColor),
                ),
                const SizedBox(height: 5),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    JeebliLocale.instance.t(value),
                    maxLines: 1,
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12,
                      fontWeight: FontWeight.w900,
                      color: valueColor ?? JeebliColors.navyDark,
                      height: 1.15,
                    ),
                  ),
                ),
                Text(
                  JeebliLocale.instance.t(title),
                  maxLines: 1,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: JeebliColors.mutedText,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _RestaurantAdBanner extends StatelessWidget {
  final String badge;
  final String title;
  final String subtitle;
  final String image;
  final List<Color> colors;
  final VoidCallback onTap;

  const _RestaurantAdBanner({
    required this.badge,
    required this.title,
    required this.subtitle,
    required this.image,
    required this.colors,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          gradient: LinearGradient(
            colors: colors,
            begin: Alignment.topRight,
            end: Alignment.bottomLeft,
          ),
          boxShadow: [
            BoxShadow(
              color: JeebliColors.navyDark.withValues(alpha: 0.16),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: Row(
            children: [
              Expanded(
                flex: 3,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(8, 11, 14, 11),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: JeebliColors.yellowBright,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          JeebliLocale.instance.t(badge),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 9.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyDark,
                          ),
                        ),
                      ),
                      const SizedBox(height: 5),
                      Text(
                        JeebliLocale.instance.t(title),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      Text(
                        JeebliLocale.instance.t(subtitle),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 10.5,
                          color: Color(0xFFCBD5E1),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Expanded(
                flex: 2,
                child: buildJeebliSmartImage(image, fit: BoxFit.cover),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PopularDishCard extends StatelessWidget {
  final RestaurantMenuItem item;
  final int qty;
  final String formattedPrice;
  final VoidCallback onTap;
  final VoidCallback onAdd;
  final VoidCallback onRemove;

  const _PopularDishCard({
    required this.item,
    required this.qty,
    required this.formattedPrice,
    required this.onTap,
    required this.onAdd,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 168,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: JeebliColors.cardBorder),
          boxShadow: [
            BoxShadow(
              color: JeebliColors.navyDark.withValues(alpha: 0.055),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ClipRRect(
              borderRadius: const BorderRadius.vertical(top: Radius.circular(17)),
              child: SizedBox(
                height: 98,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    buildJeebliSmartImage(item.image, fit: BoxFit.cover),
                    if (item.badge != null)
                      Positioned(
                        top: 6,
                        right: 6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: JeebliColors.navyDark.withValues(alpha: 0.88),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(item.badge!),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 9.5,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.yellowBright,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(9, 7, 9, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      JeebliLocale.instance.t(item.name),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyText,
                        height: 1.2,
                      ),
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          JeebliLocale.instance.t(formattedPrice),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyDark,
                          ),
                        ),
                        if (qty == 0)
                          GestureDetector(
                            onTap: onAdd,
                            child: Container(
                              width: 28,
                              height: 28,
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright,
                                borderRadius: BorderRadius.circular(9),
                              ),
                              child: const Icon(Icons.add_rounded, size: 18, color: JeebliColors.navyDark),
                            ),
                          )
                        else
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                            decoration: BoxDecoration(
                              color: JeebliColors.navyDark,
                              borderRadius: BorderRadius.circular(9),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                GestureDetector(
                                  onTap: onRemove,
                                  child: const Icon(Icons.remove_rounded, size: 15, color: Colors.white),
                                ),
                                Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 5),
                                  child: Text(
                                    JeebliLocale.instance.t('$qty'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.yellowBright,
                                    ),
                                  ),
                                ),
                                GestureDetector(
                                  onTap: onAdd,
                                  child: const Icon(Icons.add_rounded, size: 15, color: JeebliColors.yellowBright),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MenuItemRowCard extends StatelessWidget {
  final RestaurantMenuItem item;
  final int qty;
  final String formattedPrice;
  final String? formattedOldPrice;
  final VoidCallback onTap;
  final VoidCallback onAdd;
  final VoidCallback onRemove;

  const _MenuItemRowCard({
    required this.item,
    required this.qty,
    required this.formattedPrice,
    required this.formattedOldPrice,
    required this.onTap,
    required this.onAdd,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: JeebliColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: JeebliColors.navyDark.withValues(alpha: 0.045),
            blurRadius: 9,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(13),
                child: SizedBox(
                  width: 82,
                  height: 82,
                  child: buildJeebliSmartImage(
                    item.image,
                    fit: BoxFit.cover,
                  ),
                ),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      JeebliLocale.instance.t(item.name),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyText,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      JeebliLocale.instance.t(item.description),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11,
                        color: JeebliColors.subText,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Text(
                              JeebliLocale.instance.t(formattedPrice),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 13,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                            if (formattedOldPrice != null) ...[
                              const SizedBox(width: 6),
                              Text(
                                JeebliLocale.instance.t(formattedOldPrice!),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  decoration: TextDecoration.lineThrough,
                                  color: JeebliColors.mutedText,
                                ),
                              ),
                            ],
                          ],
                        ),
                        if (qty == 0)
                          GestureDetector(
                            onTap: onAdd,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                JeebliLocale.instance.t('أضف +'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                            ),
                          )
                        else
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                            decoration: BoxDecoration(
                              color: JeebliColors.navyDark,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                GestureDetector(
                                  onTap: onRemove,
                                  child: const Icon(Icons.remove_rounded, size: 16, color: Colors.white),
                                ),
                                Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 7),
                                  child: Text(
                                    JeebliLocale.instance.t('$qty'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.yellowBright,
                                    ),
                                  ),
                                ),
                                GestureDetector(
                                  onTap: onAdd,
                                  child: const Icon(Icons.add_rounded, size: 16, color: JeebliColors.yellowBright),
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
        ),
      ),
    );
  }
}
