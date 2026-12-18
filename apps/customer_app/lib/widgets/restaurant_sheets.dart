import 'package:flutter/material.dart';
import '../screens/restaurant_detail_screen.dart';
import '../services/jeebli_backend_service.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
/// ==================== 1. نافذة التقييمات والتعليقات الاحترافية ====================
class RestaurantReviewsSheet extends StatefulWidget {
  final String restaurantName;
  final String rating;
  final String reviewCount;

  const RestaurantReviewsSheet({
    super.key,
    required this.restaurantName,
    required this.rating,
    required this.reviewCount,
  });

  @override
  State<RestaurantReviewsSheet> createState() => _RestaurantReviewsSheetState();
}

class _RestaurantReviewsSheetState extends State<RestaurantReviewsSheet> {
  String _selectedFilter = 'الكل';
  bool _showWriteForm = false;
  int _newRatingStars = 5;
  final TextEditingController _commentCtrl = TextEditingController();
  final Set<int> _helpfulIndices = {};

  final List<Map<String, dynamic>> _reviews = [];

  List<Map<String, dynamic>> get _breakdown {
    final total = _reviews.length;
    return [5, 4, 3, 2, 1].map((star) {
      final count = _reviews.where((r) => r['stars'] == star).length;
      final ratio = total == 0 ? 0.0 : count / total;
      return {'star': star, 'ratio': ratio, 'percent': '${(ratio * 100).round()}%'};
    }).toList();
  }

  @override
  void dispose() {
    _commentCtrl.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _filteredReviews {
    if (_selectedFilter == '5 نجوم') {
      return _reviews.where((r) => r['stars'] == 5).toList();
    }
    if (_selectedFilter == '4 نجوم') {
      return _reviews.where((r) => r['stars'] == 4).toList();
    }
    return _reviews;
  }

  void _submitNewReview() {
    final text = _commentCtrl.text.trim();
    if (text.isEmpty) return;
    final authorName =
        JeebliBackendService.instance.currentUser?.fullName.trim().isNotEmpty == true
            ? JeebliBackendService.instance.currentUser!.fullName
            : 'عميل جيبلي';
    setState(() {
      _reviews.insert(0, {
        'author': authorName,
        'time': 'الآن',
        'stars': _newRatingStars,
        'dish': 'طلب حديث من ${widget.restaurantName}',
        'comment': text,
        'helpful': 0,
        'verified': true,
      });
      _commentCtrl.clear();
      _showWriteForm = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final maxH = MediaQuery.of(context).size.height * 0.86;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      constraints: BoxConstraints(maxHeight: maxH),
      decoration: const BoxDecoration(
        color: JeebliColors.pageBg,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Drag handle + Top Bar
          Container(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            child: Column(
              children: [
                Container(
                  width: 44,
                  height: 4,
                  decoration: BoxDecoration(
                    color: const Color(0xFFDDE3EE),
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.star_rounded, color: JeebliColors.yellowDeep, size: 20),
                          ),
                          const SizedBox(width: 8),
                          Flexible(
                            child: Text(
                              JeebliLocale.instance.t('تقييمات ${widget.restaurantName}'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 16,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.navyText,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    GestureDetector(
                      onTap: () => Navigator.pop(context),
                      child: Container(
                        width: 34,
                        height: 34,
                        decoration: const BoxDecoration(
                          color: JeebliColors.searchFieldBg,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.close_rounded, size: 19, color: JeebliColors.navyDark),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // Scrollable Content
          Flexible(
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: EdgeInsets.fromLTRB(14, 12, 14, bottomInset + 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Hero Rating Breakdown Card (Navy + Gold)
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(22),
                      gradient: const LinearGradient(
                        colors: [JeebliColors.navyDark, Color(0xFF102E68)],
                        begin: Alignment.topRight,
                        end: Alignment.bottomLeft,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: JeebliColors.navyDark.withValues(alpha: 0.22),
                          blurRadius: 14,
                          offset: const Offset(0, 5),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        // Overall Score Column
                        SizedBox(
                          width: 112,
                          child: Column(
                            children: [
                              Text(
                                JeebliLocale.instance.t(widget.rating),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 38,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.yellowBright,
                                  height: 1.0,
                                ),
                              ),
                              const SizedBox(height: 4),
                              const Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(Icons.star_rounded, size: 15, color: JeebliColors.yellowBright),
                                  Icon(Icons.star_rounded, size: 15, color: JeebliColors.yellowBright),
                                  Icon(Icons.star_rounded, size: 15, color: JeebliColors.yellowBright),
                                  Icon(Icons.star_rounded, size: 15, color: JeebliColors.yellowBright),
                                  Icon(Icons.star_rounded, size: 15, color: JeebliColors.yellowBright),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                JeebliLocale.instance.t('${widget.reviewCount} تقييم موثق'),
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFFCBD5E1),
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          width: 1,
                          height: 86,
                          margin: const EdgeInsets.symmetric(horizontal: 12),
                          color: Colors.white.withValues(alpha: 0.16),
                        ),
                        // 5-Star Distribution Bars
                        Expanded(
                          child: Column(
                            children: _breakdown.map((row) {
                              return Padding(
                                padding: const EdgeInsets.symmetric(vertical: 2.5),
                                child: Row(
                                  children: [
                                    Text(
                                      JeebliLocale.instance.t('${row['star']}'),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 11,
                                        fontWeight: FontWeight.w800,
                                        color: Colors.white,
                                      ),
                                    ),
                                    const SizedBox(width: 2),
                                    const Icon(Icons.star_rounded, size: 11, color: JeebliColors.yellowBright),
                                    const SizedBox(width: 6),
                                    Expanded(
                                      child: ClipRRect(
                                        borderRadius: BorderRadius.circular(6),
                                        child: LinearProgressIndicator(
                                          value: row['ratio'] as double,
                                          minHeight: 7,
                                          backgroundColor: Colors.white.withValues(alpha: 0.16),
                                          valueColor: const AlwaysStoppedAnimation<Color>(
                                            JeebliColors.yellowBright,
                                          ),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 7),
                                    SizedBox(
                                      width: 28,
                                      child: Text(
                                        JeebliLocale.instance.t(row['percent'] as String),
                                        textAlign: TextAlign.left,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10,
                                          fontWeight: FontWeight.w700,
                                          color: Color(0xFFCBD5E1),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            }).toList(),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // Filter Chips + Write Review Toggle Button
                  Row(
                    children: [
                      Expanded(
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: ['الكل', '5 نجوم', '4 نجوم'].map((f) {
                              final sel = f == _selectedFilter;
                              return Padding(
                                padding: const EdgeInsets.only(left: 7),
                                child: GestureDetector(
                                  onTap: () => setState(() => _selectedFilter = f),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 6),
                                    decoration: BoxDecoration(
                                      color: sel ? JeebliColors.navyDark : Colors.white,
                                      borderRadius: BorderRadius.circular(16),
                                      border: Border.all(
                                        color: sel ? JeebliColors.yellowBright : JeebliColors.cardBorder,
                                      ),
                                    ),
                                    child: Text(
                                      JeebliLocale.instance.t(f),
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w800,
                                        color: sel ? JeebliColors.yellowBright : JeebliColors.navyText,
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      GestureDetector(
                        onTap: () => setState(() => _showWriteForm = !_showWriteForm),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                _showWriteForm ? Icons.close_rounded : Icons.rate_review_rounded,
                                size: 15,
                                color: JeebliColors.navyDark,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                JeebliLocale.instance.t(_showWriteForm ? 'إلغاء' : 'أضف تقييمك'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),

                  // Optional Inline Add-Review Composer
                  if (_showWriteForm) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: JeebliColors.yellowBright, width: 1.5),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: List.generate(5, (i) {
                              final s = i + 1;
                              return IconButton(
                                padding: const EdgeInsets.symmetric(horizontal: 2),
                                constraints: const BoxConstraints(),
                                onPressed: () => setState(() => _newRatingStars = s),
                                icon: Icon(
                                  s <= _newRatingStars ? Icons.star_rounded : Icons.star_border_rounded,
                                  size: 32,
                                  color: JeebliColors.yellowBright,
                                ),
                              );
                            }),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _commentCtrl,
                            maxLines: 2,
                            style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5),
                            decoration: InputDecoration(
                              hintText: JeebliLocale.instance.tn('شارك تجربتك مع الطعام وسرعة التوصيل...'),
                              hintStyle: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5),
                              filled: true,
                              fillColor: JeebliColors.searchFieldBg,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                                borderSide: BorderSide.none,
                              ),
                            ),
                          ),
                          const SizedBox(height: 8),
                          SizedBox(
                            height: 40,
                            child: ElevatedButton(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: JeebliColors.navyDark,
                                foregroundColor: JeebliColors.yellowBright,
                                elevation: 0,
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                              ),
                              onPressed: _submitNewReview,
                              child: Text(
                                JeebliLocale.instance.t('نشر التقييم الآن'),
                                style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],

                  const SizedBox(height: 12),

                  // Reviews List
                  ...List.generate(_filteredReviews.length, (idx) {
                    final r = _filteredReviews[idx];
                    final stars = r['stars'] as int;
                    final isHelpful = _helpfulIndices.contains(idx);
                    final helpfulCount = (r['helpful'] as int) + (isHelpful ? 1 : 0);

                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: JeebliColors.cardBorder),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.navyDark.withValues(alpha: 0.045),
                            blurRadius: 9,
                            offset: const Offset(0, 3),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              CircleAvatar(
                                radius: 19,
                                backgroundColor: JeebliColors.navyDark,
                                child: Text(
                                  JeebliLocale.instance.t((r['author'] as String).substring(0, 1)),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 14,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.yellowBright,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 9),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Text(
                                          JeebliLocale.instance.t(r['author'] as String),
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 13,
                                            fontWeight: FontWeight.w800,
                                            color: JeebliColors.navyText,
                                          ),
                                        ),
                                        const SizedBox(width: 5),
                                        if (r['verified'] == true)
                                          const Icon(Icons.verified_rounded, size: 14, color: Color(0xFF10B981)),
                                      ],
                                    ),
                                    Text(
                                      JeebliLocale.instance.t(r['time'] as String),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 10.5,
                                        color: JeebliColors.mutedText,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: JeebliColors.yellowBright.withValues(alpha: 0.24),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: List.generate(
                                    5,
                                    (s) => Icon(
                                      s < stars ? Icons.star_rounded : Icons.star_outline_rounded,
                                      size: 12.5,
                                      color: JeebliColors.yellowDeep,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            JeebliLocale.instance.t(r['comment'] as String),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12.5,
                              height: 1.45,
                              color: JeebliColors.navyText,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Flexible(
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: JeebliColors.searchFieldBg,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t('الطلب: ${r['dish']}'),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w700,
                                      color: JeebliColors.subText,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              GestureDetector(
                                onTap: () {
                                  setState(() {
                                    if (isHelpful) {
                                      _helpfulIndices.remove(idx);
                                    } else {
                                      _helpfulIndices.add(idx);
                                    }
                                  });
                                },
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      isHelpful ? Icons.thumb_up_rounded : Icons.thumb_up_outlined,
                                      size: 14,
                                      color: isHelpful ? JeebliColors.navyDark : JeebliColors.mutedText,
                                    ),
                                    const SizedBox(width: 4),
                                    Text(
                                      JeebliLocale.instance.t('مفيد ($helpfulCount)'),
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 10.5,
                                        fontWeight: FontWeight.w700,
                                        color: isHelpful ? JeebliColors.navyDark : JeebliColors.mutedText,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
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

/// ==================== 2. نافذة تفاصيل وتخصيص المنتج الاحترافية ====================
class ProductDetailSheet extends StatefulWidget {
  final RestaurantMenuItem item;
  final bool initialFavorite;
  final ValueChanged<bool> onFavoriteChanged;
  final void Function({
    required int quantity,
    required List<String> addons,
    required List<String> removals,
    required String notes,
    required int unitPriceWithAddons,
  }) onAddToCart;

  const ProductDetailSheet({
    super.key,
    required this.item,
    required this.initialFavorite,
    required this.onFavoriteChanged,
    required this.onAddToCart,
  });

  @override
  State<ProductDetailSheet> createState() => _ProductDetailSheetState();
}

class _ProductDetailSheetState extends State<ProductDetailSheet> {
  late bool _isFavorite;
  int _quantity = 1;
  final Set<String> _selectedAddons = {};
  final Set<String> _selectedRemovals = {};
  final TextEditingController _notesCtrl = TextEditingController();

  final List<Map<String, dynamic>> _addonOptions = const [
    {'name': 'خبز تنور حار إضافي', 'price': 1000},
    {'name': 'صوص ثومية أو طحينة إضافي', 'price': 1000},
    {'name': 'بطاطا مقرمشة جانبية', 'price': 2500},
    {'name': 'سماق وبصل مشوي إضافي', 'price': 1500},
  ];

  final List<String> _removalOptions = const [
    'إزالة الخس',
    'إزالة الطماطة',
    'إزالة البصل',
    'إزالة الطرشي والمخلل',
    'إزالة السماق',
    'بدون صوص أو ثومية',
  ];

  @override
  void initState() {
    super.initState();
    _isFavorite = widget.initialFavorite;
  }

  @override
  void dispose() {
    _notesCtrl.dispose();
    super.dispose();
  }

  String _formatIqd(int amount) {
    final s = amount.toString();
    final reg = RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))');
    return '${s.replaceAllMapped(reg, (m) => '${m[1]},')} د.ع';
  }

  int get _addonsTotal {
    int sum = 0;
    for (final a in _addonOptions) {
      if (_selectedAddons.contains(a['name'])) {
        sum += a['price'] as int;
      }
    }
    return sum;
  }

  int get _unitPrice => widget.item.price + _addonsTotal;
  int get _grandTotal => _unitPrice * _quantity;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final maxH = media.size.height * 0.90;
    final bottomPad = media.padding.bottom;
    final keyboardInset = media.viewInsets.bottom;

    return Container(
      constraints: BoxConstraints(maxHeight: maxH),
      decoration: const BoxDecoration(
        color: JeebliColors.pageBg,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: Column(
        children: [
          // ==================== 1. Pinned Hero Dish Photo + Close & Favorite Buttons ====================
          ClipRRect(
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
            child: SizedBox(
              height: 175,
              width: double.infinity,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  buildJeebliSmartImage(widget.item.image, fit: BoxFit.cover),
                  Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          Colors.black.withValues(alpha: 0.48),
                          Colors.transparent,
                          Colors.black.withValues(alpha: 0.55),
                        ],
                        stops: const [0.0, 0.45, 1.0],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                      ),
                    ),
                  ),
                  // Top drag pill
                  Positioned(
                    top: 8,
                    left: 0,
                    right: 0,
                    child: Center(
                      child: Container(
                        width: 42,
                        height: 4,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.8),
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                    ),
                  ),
                  // Top Right (Close) & Top Left (Favorite)
                  Positioned(
                    top: 14,
                    left: 14,
                    right: 14,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _SheetCircleBtn(
                          icon: Icons.close_rounded,
                          onTap: () => Navigator.pop(context),
                        ),
                        _SheetCircleBtn(
                          icon: _isFavorite ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                          iconColor: _isFavorite ? const Color(0xFFFF4D5A) : Colors.white,
                          onTap: () {
                            setState(() => _isFavorite = !_isFavorite);
                            widget.onFavoriteChanged(_isFavorite);
                          },
                        ),
                      ],
                    ),
                  ),
                  // Bottom Badge + Prep Time Pill
                  Positioned(
                    bottom: 10,
                    left: 14,
                    right: 14,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(widget.item.badge ?? widget.item.category),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                          decoration: BoxDecoration(
                            color: JeebliColors.navyDark.withValues(alpha: 0.82),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.access_time_rounded, size: 13, color: JeebliColors.yellowBright),
                              SizedBox(width: 4),
                              Text(
                                JeebliLocale.instance.t('تحضير 15 - 20 د'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: Colors.white,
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

          // Scrollable Customizations + Notes
          Expanded(
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: EdgeInsets.only(bottom: keyboardInset + 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [

                  // ==================== 2. Dish Title, Price & Description ====================
                  Container(
                    color: Colors.white,
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                JeebliLocale.instance.t(widget.item.name),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 17.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyText,
                                  height: 1.2,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Text(
                                  JeebliLocale.instance.t(_formatIqd(widget.item.price)),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 16.5,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyDark,
                                  ),
                                ),
                                if (widget.item.oldPrice != null)
                                  Text(
                                    JeebliLocale.instance.t(_formatIqd(widget.item.oldPrice!)),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      decoration: TextDecoration.lineThrough,
                                      color: JeebliColors.mutedText,
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          JeebliLocale.instance.t(widget.item.description),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12.5,
                            color: JeebliColors.subText,
                            height: 1.4,
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 10),

                  // ==================== 3. الإضافات الاختيارية ====================
                  _SectionBox(
                    title: 'الإضافات',
                    badgeText: 'اختياري',
                    child: Column(
                      children: _addonOptions.map((addon) {
                        final name = addon['name'] as String;
                        final price = addon['price'] as int;
                        final checked = _selectedAddons.contains(name);
                        return InkWell(
                          onTap: () {
                            setState(() {
                              if (checked) {
                                _selectedAddons.remove(name);
                              } else {
                                _selectedAddons.add(name);
                              }
                            });
                          },
                          borderRadius: BorderRadius.circular(12),
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 7),
                            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
                            decoration: BoxDecoration(
                              color: checked
                                  ? JeebliColors.yellowBright.withValues(alpha: 0.16)
                                  : JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: checked ? JeebliColors.yellowBright : Colors.transparent,
                                width: 1.3,
                              ),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  checked ? Icons.check_box_rounded : Icons.check_box_outline_blank_rounded,
                                  size: 20,
                                  color: checked ? JeebliColors.navyDark : JeebliColors.mutedText,
                                ),
                                const SizedBox(width: 9),
                                Expanded(
                                  child: Text(
                                    JeebliLocale.instance.t(name),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w700,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t('+ ${_formatIqd(price)}'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.navyDark,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),

                  const SizedBox(height: 10),

                  // ==================== 5. إزالة مكونات غير مرغوبة ====================
                  _SectionBox(
                    title: 'إزالة مكونات من المنتج',
                    badgeText: 'بدون تكلفة',
                    child: Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: _removalOptions.map((rem) {
                        final active = _selectedRemovals.contains(rem);
                        return GestureDetector(
                          onTap: () {
                            setState(() {
                              if (active) {
                                _selectedRemovals.remove(rem);
                              } else {
                                _selectedRemovals.add(rem);
                              }
                            });
                          },
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 160),
                            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
                            decoration: BoxDecoration(
                              color: active ? const Color(0xFFFEE2E2) : JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: active ? JeebliColors.badgeRed : Colors.transparent,
                                width: 1.3,
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  active
                                      ? Icons.remove_circle_rounded
                                      : Icons.remove_circle_outline_rounded,
                                  size: 15,
                                  color: active ? JeebliColors.badgeRed : JeebliColors.subText,
                                ),
                                const SizedBox(width: 5),
                                Text(
                                  JeebliLocale.instance.t(rem),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: active ? JeebliColors.badgeRed : JeebliColors.navyText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),

                  const SizedBox(height: 10),

                  // ==================== 6. ملاحظات على المنتج ====================
                  _SectionBox(
                    title: 'ملاحظات على المنتج',
                    badgeText: 'اختياري',
                    child: TextField(
                      controller: _notesCtrl,
                      maxLines: 3,
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5),
                      decoration: InputDecoration(
                        hintText: JeebliLocale.instance.tn('اكتب أي ملاحظات إضافية للمطبخ (مثال: استواء كامل، تغليف منفصل...)'),
                        hintStyle: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          color: JeebliColors.mutedText,
                        ),
                        filled: true,
                        fillColor: JeebliColors.searchFieldBg,
                        contentPadding: const EdgeInsets.all(12),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide.none,
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(color: JeebliColors.yellowBright, width: 1.5),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // ==================== 7. Sticky Bottom Quantity Stepper & Add to Cart Bar ====================
          Container(
            padding: EdgeInsets.fromLTRB(14, 10, 14, bottomPad + 12),
            decoration: BoxDecoration(
              color: Colors.white,
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.10),
                  blurRadius: 14,
                  offset: const Offset(0, -4),
                ),
              ],
            ),
            child: Row(
              children: [
                // Quantity Stepper (- 1 +)
                Container(
                  height: 48,
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  decoration: BoxDecoration(
                    color: JeebliColors.searchFieldBg,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: JeebliColors.cardBorder),
                  ),
                  child: Row(
                    children: [
                      _QtyCircleBtn(
                        icon: Icons.remove_rounded,
                        enabled: _quantity > 1,
                        onTap: () {
                          if (_quantity > 1) setState(() => _quantity--);
                        },
                      ),
                      SizedBox(
                        width: 30,
                        child: Text(
                          JeebliLocale.instance.t('$_quantity'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 16,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyDark,
                          ),
                        ),
                      ),
                      _QtyCircleBtn(
                        icon: Icons.add_rounded,
                        enabled: true,
                        onTap: () => setState(() => _quantity++),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                // Add to Cart CTA Button
                Expanded(
                  child: SizedBox(
                    height: 48,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: JeebliColors.yellowBright,
                        foregroundColor: JeebliColors.navyDark,
                        elevation: 0,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      onPressed: () {
                        widget.onAddToCart(
                          quantity: _quantity,
                          addons: _selectedAddons.toList(),
                          removals: _selectedRemovals.toList(),
                          notes: _notesCtrl.text.trim(),
                          unitPriceWithAddons: _unitPrice,
                        );
                        Navigator.pop(context);
                      },
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          JeebliLocale.instance.t('إضافة للسلة  •  ${_formatIqd(_grandTotal)}'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w900,
                          ),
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

class _SheetCircleBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final Color iconColor;

  const _SheetCircleBtn({
    required this.icon,
    required this.onTap,
    this.iconColor = Colors.white,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(
          color: Colors.black.withValues(alpha: 0.45),
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white.withValues(alpha: 0.35), width: 1.2),
        ),
        child: Icon(icon, size: 20, color: iconColor),
      ),
    );
  }
}

class _SectionBox extends StatelessWidget {
  final String title;
  final String badgeText;
  final Widget child;

  const _SectionBox({
    required this.title,
    required this.badgeText,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: JeebliColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                JeebliLocale.instance.t(title),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 14,
                  fontWeight: FontWeight.w800,
                  color: JeebliColors.navyText,
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: JeebliColors.searchFieldBg,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  JeebliLocale.instance.t(badgeText),
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: JeebliColors.mutedText,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}

class _QtyCircleBtn extends StatelessWidget {
  final IconData icon;
  final bool enabled;
  final VoidCallback onTap;

  const _QtyCircleBtn({
    required this.icon,
    required this.enabled,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: enabled ? onTap : null,
      child: Container(
        width: 32,
        height: 32,
        decoration: BoxDecoration(
          color: enabled ? JeebliColors.navyDark : const Color(0xFFE2E8F0),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(
          icon,
          size: 18,
          color: enabled ? JeebliColors.yellowBright : const Color(0xFF94A3B8),
        ),
      ),
    );
  }
}
