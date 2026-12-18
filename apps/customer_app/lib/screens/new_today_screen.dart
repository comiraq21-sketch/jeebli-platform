import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_icons.dart';
import '../widgets/jeebli_place_card.dart';
import '../widgets/jeebli_waves.dart';
import 'restaurant_detail_screen.dart';
import 'store_detail_screen.dart';

import '../state/jeebli_locale.dart';
class NewTodayPlace {
  final String name;
  final String kind; // 'مطاعم' | 'متاجر وأسواق'
  final String subtitle;
  final String rating;
  final String deliveryTime;
  final String deliveryFee;
  final bool isFreeDelivery;
  final String coverImage;
  final String? iconType;
  final String addedTime;
  final String offerBadge;
  final String address;

  const NewTodayPlace({
    required this.name,
    required this.kind,
    required this.subtitle,
    required this.rating,
    required this.deliveryTime,
    required this.deliveryFee,
    required this.isFreeDelivery,
    required this.coverImage,
    this.iconType,
    required this.addedTime,
    required this.offerBadge,
    required this.address,
  });
}

class NewTodayScreen extends StatefulWidget {
  const NewTodayScreen({super.key});

  @override
  State<NewTodayScreen> createState() => _NewTodayScreenState();
}

class _NewTodayScreenState extends State<NewTodayScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  String _selectedFilter = 'الكل';
  String _searchQuery = '';

  final List<String> _filters = const [
    'الكل',
    'مطاعم',
    'متاجر وأسواق',
    'توصيل مجاني',
  ];

  List<NewTodayPlace> get _places {
    final backend = JeebliBackendService.instance;
    final fee = backend.defaultDeliveryFeeIqd;
    return backend.liveStores.map((st) {
      final isRest =
          st.sectionKey.toUpperCase() == 'RESTAURANT' ||
          st.storeType.toUpperCase() == 'RESTAURANT';
      return NewTodayPlace(
        name: st.nameAr,
        kind: isRest ? 'مطاعم' : 'متاجر وأسواق',
        subtitle: st.descriptionAr.isNotEmpty ? st.descriptionAr : st.city,
        rating: st.ratingAvg > 0 ? st.ratingAvg.toStringAsFixed(1) : '5.0',
        deliveryTime: '25 - 35 دقيقة',
        deliveryFee: fee == 0 ? 'مجاني' : '$fee د.ع',
        isFreeDelivery: fee == 0,
        coverImage: st.bestImageUrl,
        addedTime: 'مضاف حديثاً',
        offerBadge: st.isFeatured ? 'مميز' : 'جديد',
        address: st.city,
      );
    }).toList();
  }

  List<NewTodayPlace> get _filteredPlaces {
    final q = _searchQuery.trim();
    return _places.where((p) {
      if (_selectedFilter == 'مطاعم' && p.kind != 'مطاعم') return false;
      if (_selectedFilter == 'متاجر وأسواق' && p.kind != 'متاجر وأسواق') return false;
      if (_selectedFilter == 'توصيل مجاني' && !p.isFreeDelivery) return false;
      if (q.isNotEmpty &&
          !p.name.contains(q) &&
          !p.subtitle.contains(q) &&
          !p.address.contains(q)) {
        return false;
      }
      return true;
    }).toList();
  }

  Widget? _buildLogoWidget(String? iconType) {
    switch (iconType) {
      case 'family':
        return const JeebliFamilyMarketIcon(size: 30);
      case 'carrefour':
        return const JeebliCarrefourIcon(size: 30);
      case 'pharmacy':
        return const JeebliPharmacyIcon(size: 30);
      case 'elec':
        return const JeebliElectronicsIcon(size: 30);
      default:
        return null;
    }
  }

  void _openPlace(NewTodayPlace place) {
    if (place.kind == 'متاجر وأسواق') {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => StoreDetailScreen(
            name: place.name,
            category: place.kind,
            description:
                '${place.subtitle}. يمكنك مراسلة المتجر مباشرة لإرسال صورة أو رسالة صوتية ومعرفة الأسعار والتكاليف قبل إرسال المندوب.',
            rating: place.rating,
            deliveryTime: place.deliveryTime,
            deliveryFee: place.deliveryFee,
            address: place.address,
            coverImage: place.coverImage,
            iconType: place.iconType,
          ),
        ),
      );
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => RestaurantDetailScreen(
          name: place.name,
          subtitle: place.subtitle,
          rating: place.rating,
          deliveryTime: place.deliveryTime,
          deliveryFee: place.deliveryFee,
          coverImage: place.coverImage,
          address: place.address,
        ),
      ),
    );
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final filtered = _filteredPlaces;
    final restaurantsCount = _places.where((p) => p.kind == 'مطاعم').length;
    final marketsCount = _places.where((p) => p.kind == 'متاجر وأسواق').length;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== 1. Curved Navy + Gold Header ====================
          Stack(
            clipBehavior: Clip.none,
            children: [
              CustomPaint(
                size: Size(MediaQuery.of(context).size.width, topPad + 114),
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
                            JeebliLocale.instance.t('جديدنا اليوم'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 20,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              height: 1.15,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t('المطاعم والمتاجر المضافة اليوم في جيبلي'),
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
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: const Color(0xFF10B981),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        JeebliLocale.instance.t('${_places.length} جديد'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),

          // ==================== 2. Floating Search Bar ====================
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 2, 14, 10),
            child: Container(
              height: 46,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(23),
                boxShadow: [
                  BoxShadow(
                    color: JeebliColors.navyDark.withValues(alpha: 0.07),
                    blurRadius: 12,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: TextField(
                controller: _searchCtrl,
                onChanged: (v) => setState(() => _searchQuery = v),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13,
                  color: JeebliColors.navyText,
                ),
                decoration: InputDecoration(
                  hintText: JeebliLocale.instance.tn('ابحث في المطاعم والمتاجر المضافة اليوم...'),
                  hintStyle: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 12.5,
                    color: JeebliColors.subText,
                  ),
                  prefixIcon: const Icon(
                    Icons.search_rounded,
                    color: JeebliColors.navyText,
                    size: 21,
                  ),
                  suffixIcon: _searchQuery.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.close_rounded, size: 18),
                          onPressed: () {
                            _searchCtrl.clear();
                            setState(() => _searchQuery = '');
                          },
                        )
                      : null,
                  border: InputBorder.none,
                  contentPadding: const EdgeInsets.symmetric(vertical: 12),
                ),
              ),
            ),
          ),

          // ==================== 3. Category Filter Chips ====================
          SizedBox(
            height: 36,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              scrollDirection: Axis.horizontal,
              itemCount: _filters.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (context, i) {
                final f = _filters[i];
                final active = f == _selectedFilter;
                return GestureDetector(
                  onTap: () => setState(() => _selectedFilter = f),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: active ? JeebliColors.navyDark : Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color: active
                            ? JeebliColors.yellowBright
                            : JeebliColors.cardBorder,
                        width: active ? 1.5 : 1,
                      ),
                    ),
                    child: Text(
                      JeebliLocale.instance.t(f),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: active
                            ? JeebliColors.yellowBright
                            : JeebliColors.navyText,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),

          const SizedBox(height: 10),

          // ==================== 4. Newly Added Places List ====================
          Expanded(
            child: filtered.isEmpty
                ? Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.storefront_outlined,
                          size: 46,
                          color: JeebliColors.subText.withValues(alpha: 0.45),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          JeebliLocale.instance.t('لا توجد مطاعم أو متاجر مطابقة للبحث'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            color: JeebliColors.subText,
                          ),
                        ),
                      ],
                    ),
                  )
                : ListView.builder(
                    padding: const EdgeInsets.fromLTRB(14, 2, 14, 24),
                    itemCount: filtered.length + 1,
                    itemBuilder: (context, index) {
                      if (index == 0) {
                        return _TodaySummaryBanner(
                          restaurantsCount: restaurantsCount,
                          marketsCount: marketsCount,
                        );
                      }
                      final place = filtered[index - 1];
                      final isMarket = place.kind == 'متاجر وأسواق';
                      return JeebliPlaceHeroCard(
                        name: place.name,
                        subtitle: '${place.subtitle} • ${place.addedTime}',
                        rating: place.rating,
                        deliveryTime: place.deliveryTime,
                        deliveryFee: place.deliveryFee,
                        isFreeDelivery: place.isFreeDelivery,
                        coverImage: place.coverImage,
                        logoWidget: _buildLogoWidget(place.iconType),
                        badgeText: place.offerBadge,
                        badgeColor: place.isFreeDelivery
                            ? const Color(0xFF10B981)
                            : JeebliColors.navyDark,
                        typeTag: place.addedTime,
                        isMarket: isMarket,
                        onTap: () => _openPlace(place),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _TodaySummaryBanner extends StatelessWidget {
  final int restaurantsCount;
  final int marketsCount;

  const _TodaySummaryBanner({
    required this.restaurantsCount,
    required this.marketsCount,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF0A244D), Color(0xFF123C7A)],
          begin: Alignment.topRight,
          end: Alignment.bottomLeft,
        ),
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: JeebliColors.navyDark.withValues(alpha: 0.14),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: const Color(0xFF10B981).withValues(alpha: 0.2),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(
                color: const Color(0xFF10B981).withValues(alpha: 0.5),
              ),
            ),
            child: const Icon(
              Icons.fiber_new_rounded,
              color: Color(0xFF34D399),
              size: 26,
            ),
          ),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  JeebliLocale.instance.t('انضمت اليوم إلى عائلة جيبلي'),
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 13.5,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  JeebliLocale.instance.t('$restaurantsCount مطاعم جديدة و $marketsCount متاجر وأسواق بعروض افتتاح حصرية'),
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFFD6E2F5),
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
