import 'package:flutter/material.dart';
import '../../services/jeebli_backend_service.dart';
import '../../theme/jeebli_theme.dart';
import '../../widgets/jeebli_icons.dart';
import '../../widgets/jeebli_place_card.dart';
import '../restaurant_detail_screen.dart';

import '../../state/jeebli_locale.dart';
class HomeRestaurantsView extends StatefulWidget {
  final ValueChanged<String> onSnack;
  final String searchQuery;

  const HomeRestaurantsView({
    super.key,
    required this.onSnack,
    this.searchQuery = '',
  });

  @override
  State<HomeRestaurantsView> createState() => _HomeRestaurantsViewState();
}

class _HomeRestaurantsViewState extends State<HomeRestaurantsView> {
  String _selectedCuisine = 'الكل';
  bool _onlyFreeDelivery = false;
  bool _onlyDiscounts = false;

  final List<String> _cuisines = const [
    'الكل',
    'برغر',
    'بيتزا',
    'سوشي',
    'مشويات وعراقي',
    'وجبات سريعة',
  ];

  List<Map<String, dynamic>> get _allRestaurants {
    final backend = JeebliBackendService.instance;
    final fee = backend.defaultDeliveryFeeIqd;
    return backend.liveStores
        .where((s) =>
            s.sectionKey.toUpperCase() == 'RESTAURANT' ||
            (s.sectionKey.isEmpty && s.storeType.toUpperCase() == 'RESTAURANT'))
        .map((s) => <String, dynamic>{
              'name': s.nameAr,
              'cuisine': 'الكل',
              'desc': s.descriptionAr.isNotEmpty ? s.descriptionAr : s.city,
              'rating': s.ratingAvg > 0 ? s.ratingAvg.toStringAsFixed(1) : '5.0',
              'time': '25 - 35 دقيقة',
              'fee': fee == 0 ? 'مجاني' : '$fee د.ع',
              'freeDelivery': fee == 0,
              'discount': s.isFeatured ? 'مميز' : '',
              'image': s.bestImageUrl,
            })
        .toList();
  }

  void _openRestaurantPage(Map<String, dynamic> rest) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => RestaurantDetailScreen(
          name: rest['name'] as String,
          subtitle: rest['desc'] as String,
          rating: rest['rating'] as String,
          deliveryTime: rest['time'] as String,
          deliveryFee: rest['fee'] as String,
          coverImage: rest['image'] as String,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final q = widget.searchQuery.trim();
    final filtered = _allRestaurants.where((r) {
      if (_selectedCuisine != 'الكل' && r['cuisine'] != _selectedCuisine) return false;
      if (_onlyFreeDelivery && r['freeDelivery'] != true) return false;
      if (_onlyDiscounts && (r['discount'] as String).isEmpty) return false;
      if (q.isNotEmpty &&
          !(r['name'] as String).contains(q) &&
          !(r['desc'] as String).contains(q)) {
        return false;
      }
      return true;
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Cuisine Horizontal Chips
        SizedBox(
          height: 38,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            scrollDirection: Axis.horizontal,
            itemCount: _cuisines.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, idx) {
              final c = _cuisines[idx];
              final sel = c == _selectedCuisine;
              return GestureDetector(
                onTap: () => setState(() => _selectedCuisine = c),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: sel ? JeebliColors.navyDark : Colors.white,
                    borderRadius: BorderRadius.circular(19),
                    border: Border.all(
                      color: sel ? JeebliColors.yellowBright : JeebliColors.cardBorder,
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

        const SizedBox(height: 8),

        // Quick Toggle Pills
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            children: [
              FilterChip(
                label: Text(JeebliLocale.instance.t('توصيل مجاني'), style: TextStyle(fontFamily: 'Cairo', fontSize: 11)),
                selected: _onlyFreeDelivery,
                selectedColor: JeebliColors.yellowBright,
                backgroundColor: Colors.white,
                side: const BorderSide(color: JeebliColors.cardBorder),
                onSelected: (v) => setState(() => _onlyFreeDelivery = v),
              ),
              const SizedBox(width: 8),
              FilterChip(
                label: Text(JeebliLocale.instance.t('عروض وخصومات'), style: TextStyle(fontFamily: 'Cairo', fontSize: 11)),
                selected: _onlyDiscounts,
                selectedColor: JeebliColors.yellowBright,
                backgroundColor: Colors.white,
                side: const BorderSide(color: JeebliColors.cardBorder),
                onSelected: (v) => setState(() => _onlyDiscounts = v),
              ),
            ],
          ),
        ),

        const SizedBox(height: 10),

        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  JeebliCutleryHeaderIcon(size: 18),
                  SizedBox(width: 6),
                  Text(
                    JeebliLocale.instance.t('جميع المطاعم'),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15.5,
                      fontWeight: FontWeight.w800,
                      color: JeebliColors.navyText,
                    ),
                  ),
                ],
              ),
              Text(
                JeebliLocale.instance.t('${filtered.length} مطعم'),
                style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: JeebliColors.mutedText),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),

        if (filtered.isEmpty)
          Padding(
            padding: EdgeInsets.all(24),
            child: Center(
              child: Text(
                JeebliLocale.instance.t('لا توجد مطاعم مطابقة للتصفية الحالية'),
                style: TextStyle(fontFamily: 'Cairo', fontSize: 13, color: JeebliColors.mutedText),
              ),
            ),
          )
        else
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Column(
              children: filtered.map((r) {
                final discount = r['discount'] as String;
                final isFree = r['freeDelivery'] == true;
                return JeebliPlaceHeroCard(
                  name: r['name'] as String,
                  subtitle: r['desc'] as String,
                  rating: r['rating'] as String,
                  deliveryTime: r['time'] as String,
                  deliveryFee: r['fee'] as String,
                  isFreeDelivery: isFree,
                  coverImage: r['image'] as String,
                  badgeText: discount.isEmpty ? null : discount,
                  typeTag: r['cuisine'] as String,
                  onTap: () => _openRestaurantPage(r),
                );
              }).toList(),
            ),
          ),
      ],
    );
  }
}
