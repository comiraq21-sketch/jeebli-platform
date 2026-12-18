import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import '../../theme/jeebli_theme.dart';
import '../../widgets/jeebli_icons.dart';
import '../../widgets/jeebli_place_card.dart';
import '../auth_screens.dart';
import '../contests_screen.dart';
import '../invite_friends_screen.dart';
import '../jobs_list_screen.dart';
import '../membership_management_screen.dart';
import '../new_today_screen.dart';
import '../restaurant_detail_screen.dart';
import '../store_detail_screen.dart';

import '../../services/jeebli_backend_service.dart';
import '../../state/jeebli_locale.dart';
class HomeAllView extends StatefulWidget {
  final VoidCallback onSwitchToRestaurants;
  final VoidCallback onSwitchToMarkets;
  final VoidCallback onSwitchToCourier;
  final ValueChanged<Map<String, String>> onRestaurantTap;
  final ValueChanged<String> onSnack;
  final String searchQuery;
  final ScrollController? scrollController;
  final String? directoryFilter;
  final ValueChanged<String>? onDirectoryFilterChanged;

  const HomeAllView({
    super.key,
    required this.onSwitchToRestaurants,
    required this.onSwitchToMarkets,
    required this.onSwitchToCourier,
    required this.onRestaurantTap,
    required this.onSnack,
    this.searchQuery = '',
    this.scrollController,
    this.directoryFilter,
    this.onDirectoryFilterChanged,
  });

  @override
  State<HomeAllView> createState() => _HomeAllViewState();
}

class _HomeAllViewState extends State<HomeAllView> {
  final PageController _promoController = PageController();
  Timer? _promoAutoTimer;
  bool _userDraggingPromo = false;
  int _currentPromoPage = 0;
  String? _copiedCoupon;
  final bool _contestJoined = false;

  // Infinite-scroll directory state
  String _directoryFilter = 'الكل';
  int _visiblePlacesCount = 6;
  bool _isLoadingMore = false;

  final List<String> _directoryFilters = const [
    'الكل',
    'المطاعم',
    'متاجر والأسواق',
    'توصيل مجاني',
    'الأعلى تقييماً',
  ];

  final List<Map<String, dynamic>> _allDirectoryPlaces = const [];

  @override
  void initState() {
    super.initState();
    if (widget.directoryFilter != null) {
      _directoryFilter = widget.directoryFilter!;
    }
    widget.scrollController?.addListener(_onParentScroll);
    JeebliBackendService.instance.addListener(_onBackendUpdated);
    _startPromoAutoSlide();
  }

  void _onBackendUpdated() {
    if (!mounted) return;
    final count = JeebliBackendService.instance.promoSlides.length;
    if (count > 0 && _currentPromoPage >= count) {
      _currentPromoPage = 0;
    }
    setState(() {});
  }

  void _startPromoAutoSlide() {
    _promoAutoTimer?.cancel();
    final sec = JeebliBackendService.instance.slideshowAutoPlaySeconds;
    _promoAutoTimer = Timer.periodic(Duration(seconds: sec), (_) {
      if (!mounted || _userDraggingPromo || !_promoController.hasClients) return;
      final count = JeebliBackendService.instance.promoSlides.length;
      if (count <= 1) return;
      final nextPage = (_currentPromoPage + 1) % count;
      _promoController.animateToPage(
        nextPage,
        duration: const Duration(milliseconds: 650),
        curve: Curves.easeInOutCubic,
      );
    });
  }

  @override
  void didUpdateWidget(covariant HomeAllView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.scrollController != widget.scrollController) {
      oldWidget.scrollController?.removeListener(_onParentScroll);
      widget.scrollController?.addListener(_onParentScroll);
    }
    if (widget.directoryFilter != null &&
        widget.directoryFilter != _directoryFilter) {
      setState(() {
        _directoryFilter = widget.directoryFilter!;
        _visiblePlacesCount = 6;
      });
    }
  }

  void _onParentScroll() {
    final controller = widget.scrollController;
    if (controller == null || !controller.hasClients) return;
    final pos = controller.position;
    if (pos.pixels >= pos.maxScrollExtent - 280) {
      _loadMorePlaces();
    }
  }

  List<Map<String, dynamic>> get _filteredDirectoryPlaces {
    final backend = JeebliBackendService.instance;
    final List<Map<String, dynamic>> sourcePlaces = backend.isConnected
        ? backend.liveStores.map((st) {
            final isMarket = st.storeType.toUpperCase() != 'RESTAURANT';
            final fee = backend.defaultDeliveryFeeIqd;
            return <String, dynamic>{
              'id': st.id,
              'name': st.nameAr,
              'kind': isMarket ? 'متاجر وأسواق' : 'مطاعم',
              'category': st.descriptionAr.isNotEmpty
                  ? st.descriptionAr
                  : (isMarket ? 'متجر وسوبرماركت' : 'مطعم ومأكولات'),
              'rating': st.ratingAvg > 0 ? st.ratingAvg.toStringAsFixed(1) : '5.0',
              'time': '25 - 35 دقيقة',
              'fee': fee == 0 ? 'مجاني' : '$fee د.ع',
              'freeDelivery': fee == 0,
              'badge': st.isFeatured ? 'مميز' : 'جديد',
              if (st.coverUrl.isNotEmpty)
                'image': st.coverUrl
              else if (st.logoUrl.isNotEmpty)
                'image': st.logoUrl
              else
                'image': 'assets/images/food_iraqi_grill.png',
            };
          }).toList()
        : _allDirectoryPlaces;

    final q = widget.searchQuery.trim();
    return sourcePlaces.where((p) {
      if ((_directoryFilter == 'المطاعم' || _directoryFilter == 'مطاعم') &&
          p['kind'] != 'مطاعم') {
        return false;
      }
      if ((_directoryFilter == 'متاجر والأسواق' ||
              _directoryFilter == 'متاجر وأسواق') &&
          p['kind'] != 'متاجر وأسواق') {
        return false;
      }
      if (_directoryFilter == 'توصيل مجاني' && p['freeDelivery'] != true) return false;
      if (_directoryFilter == 'الأعلى تقييماً' && double.parse(p['rating'] as String) < 4.9) {
        return false;
      }
      if (q.isNotEmpty &&
          !(p['name'] as String).contains(q) &&
          !(p['category'] as String).contains(q)) {
        return false;
      }
      return true;
    }).toList();
  }

  void _loadMorePlaces() {
    final total = _filteredDirectoryPlaces.length;
    if (_isLoadingMore || _visiblePlacesCount >= total) return;
    setState(() => _isLoadingMore = true);
    Future.delayed(const Duration(milliseconds: 360), () {
      if (!mounted) return;
      setState(() {
        _visiblePlacesCount = (_visiblePlacesCount + 6).clamp(0, total);
        _isLoadingMore = false;
      });
    });
  }


  @override
  void dispose() {
    _promoAutoTimer?.cancel();
    JeebliBackendService.instance.removeListener(_onBackendUpdated);
    widget.scrollController?.removeListener(_onParentScroll);
    _promoController.dispose();
    super.dispose();
  }

  void _copyCode(String code) {
    requireLoginOrRun(context, () {
      Clipboard.setData(ClipboardData(text: code));
      setState(() => _copiedCoupon = code);
      widget.onSnack('تم نسخ الكود $code بنجاح!');
    });
  }

  void _openJobsPage() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const JobsListScreen(),
        ),
      );
    });
  }

  void _openNewTodayPage() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const NewTodayScreen(),
        ),
      );
    });
  }

  void _openContestSheet() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const ContestsScreen(),
        ),
      );
    });
  }

  void _openJeebliPlusSheet() {
    requireLoginOrRun(context, () {
      showJeebliPlusJoinSheet(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    final backend = JeebliBackendService.instance;
    final q = widget.searchQuery.trim();
    final List<Map<String, String>> liveRestList = backend.liveStores
        .where((s) => s.storeType.toUpperCase() == 'RESTAURANT')
        .take(3)
        .map(
          (s) => <String, String>{
            'name': s.nameAr,
            'category': s.descriptionAr.isNotEmpty ? s.descriptionAr : 'مطعم ومأكولات',
            'rating': s.ratingAvg > 0 ? s.ratingAvg.toStringAsFixed(1) : '5.0',
            'time': '25 - 35 دقيقة',
            'image': s.coverUrl.isNotEmpty
                ? s.coverUrl
                : (s.logoUrl.isNotEmpty ? s.logoUrl : 'assets/images/food_iraqi_grill.png'),
          },
        )
        .toList();
    final visibleRestaurants = q.isEmpty
        ? liveRestList
        : liveRestList
            .where((r) => r['name']!.contains(q) || r['category']!.contains(q))
            .toList();
    final liveMarketList = backend.liveStores
        .where((s) => s.storeType.toUpperCase() != 'RESTAURANT')
        .toList();

    final liveSlides = backend.promoSlides;
    final safeSlideIndex =
        liveSlides.isEmpty ? 0 : _currentPromoPage.clamp(0, liveSlides.length - 1);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // ==================== A. Live Auto-Playing Admin Slideshow ====================
        if (liveSlides.isNotEmpty) ...[
          SizedBox(
            height: 142,
            child: NotificationListener<UserScrollNotification>(
              onNotification: (notification) {
                if (notification.direction != ScrollDirection.idle) {
                  _userDraggingPromo = true;
                } else {
                  _userDraggingPromo = false;
                  _startPromoAutoSlide();
                }
                return false;
              },
              child: PageView.builder(
                controller: _promoController,
                itemCount: liveSlides.length,
                onPageChanged: (idx) => setState(() => _currentPromoPage = idx),
                itemBuilder: (context, index) {
                  final isActive = index == safeSlideIndex;
                  final slideData = liveSlides[index];
                  return AnimatedScale(
                    scale: isActive ? 1.0 : 0.96,
                    duration: const Duration(milliseconds: 350),
                    curve: Curves.easeOutCubic,
                    child: _LivePromoSlideCard(
                      slide: slideData,
                      onTap: () {
                        switch (slideData.actionType) {
                          case 'markets':
                            widget.onSwitchToMarkets();
                            break;
                          case 'jobs':
                            _openJobsPage();
                            break;
                          case 'contests':
                            _openContestSheet();
                            break;
                          default:
                            widget.onSnack(
                              slideData.titleAr.isNotEmpty
                                  ? slideData.titleAr
                                  : 'عرض جيبلي الحصري',
                            );
                        }
                      },
                    ),
                  );
                },
              ),
            ),
          ),
          if (liveSlides.length > 1) ...[
            const SizedBox(height: 8),
            Directionality(
              textDirection: TextDirection.ltr,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(liveSlides.length, (i) {
                  final active = safeSlideIndex == i;
                  return AnimatedContainer(
                    duration: const Duration(milliseconds: 220),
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
          const SizedBox(height: 12),
        ],

        // ==================== B. Dynamic Quick Highlights Strip (from Admin Dashboard) ====================
        if (backend.homeQuickHighlights.isNotEmpty) ...[
          SizedBox(
            height: 78,
            child: ListView(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              scrollDirection: Axis.horizontal,
              children: backend.homeQuickHighlights.map((hl) {
                return _HighlightRingItem(
                  label: hl.labelAr,
                  icon: resolveJeebliIconData(hl.iconKey),
                  ringColor: parseJeebliHexColor(hl.ringColorHex, JeebliColors.navyPrimary),
                  onTap: () {
                    switch (hl.actionType) {
                      case 'new_today':
                        _openNewTodayPage();
                        break;
                      case 'contests':
                        _openContestSheet();
                        break;
                      case 'jobs':
                        _openJobsPage();
                        break;
                      case 'coupons':
                        if (backend.activeCoupons.isNotEmpty) {
                          _copyCode(backend.activeCoupons.first.code);
                        } else {
                          widget.onSnack('لا توجد كوبونات مفعّلة حالياً');
                        }
                        break;
                      case 'courier':
                        widget.onSwitchToCourier();
                        break;
                      case 'markets':
                        widget.onSwitchToMarkets();
                        break;
                      case 'restaurants':
                      default:
                        widget.onSwitchToRestaurants();
                        break;
                    }
                  },
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 10),
        ],

        // ==================== C. Quick Discount Coupons Strip ====================
        // ==================== C. Ready Coupons ====================
        if (backend.activeCoupons.isNotEmpty) ...[
        _AllSectionHeader(
          icon: const Icon(Icons.confirmation_number_rounded, size: 19, color: JeebliColors.yellowDeep),
          title: 'كوبونات اليوم الجاهزة',
          actionLabel: 'نسخ السريع',
          onAction: () => _copyCode(backend.activeCoupons.first.code),
        ),
        const SizedBox(height: 7),
        SizedBox(
          height: 78,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            scrollDirection: Axis.horizontal,
            itemCount: backend.activeCoupons.length,
            separatorBuilder: (_, _) => const SizedBox(width: 9),
            itemBuilder: (context, idx) {
              final lc = backend.activeCoupons[idx];
              final c = <String, String>{
                'code': lc.code,
                'discount': lc.discountType == 'free_delivery'
                    ? 'توصيل مجاني'
                    : lc.discountType == 'percent'
                        ? 'خصم ${lc.discountValue}%'
                        : 'خصم ${lc.discountValue} د.ع',
                'desc': lc.titleAr,
              };
              final code = c['code']!;
              final copied = _copiedCoupon == code;
              return Container(
                width: 232,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(15),
                  border: Border.all(color: JeebliColors.yellowWave.withValues(alpha: 0.55)),
                  boxShadow: [
                    BoxShadow(
                      color: JeebliColors.navyDark.withValues(alpha: 0.045),
                      blurRadius: 8,
                      offset: const Offset(0, 3),
                    ),
                  ],
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Row(
                            children: [
                              Text(
                                JeebliLocale.instance.t(code),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  JeebliLocale.instance.t(c['discount']!),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.badgeRed,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          Text(
                            JeebliLocale.instance.t(c['desc']!),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 10.5,
                              color: JeebliColors.subText,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    GestureDetector(
                      onTap: () => _copyCode(code),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
                        decoration: BoxDecoration(
                          color: copied ? const Color(0xFF10B981) : JeebliColors.navyDark,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          JeebliLocale.instance.t(copied ? 'تم النسخ' : 'نسخ'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: copied ? Colors.white : JeebliColors.yellowBright,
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
        const SizedBox(height: 14),
        ],

        // ==================== D. New & Exclusive Showcase ("جديد وحصري") ====================
        if (backend.liveStores.isNotEmpty) ...[
        _AllSectionHeader(
          icon: const Icon(Icons.auto_awesome_rounded, size: 19, color: JeebliColors.navyPrimary),
          title: 'جديد وحصري',
          actionLabel: 'المزيد',
          onAction: _openNewTodayPage,
        ),
        const SizedBox(height: 7),
        SizedBox(
          height: 144,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            scrollDirection: Axis.horizontal,
            itemCount: backend.liveStores.take(6).length,
            separatorBuilder: (_, _) => const SizedBox(width: 10),
            itemBuilder: (context, idx) {
              final st = backend.liveStores[idx];
              final item = <String, dynamic>{
                'tag': st.isFeatured ? 'حصري' : 'جديد',
                'isNew': !st.isFeatured,
                'title': st.nameAr,
                'subtitle': st.descriptionAr.isNotEmpty ? st.descriptionAr : st.city,
                'price': backend.defaultDeliveryFeeIqd == 0
                    ? 'توصيل مجاني'
                    : 'توصيل ${backend.defaultDeliveryFeeIqd} د.ع',
                if (st.bestImageUrl.isNotEmpty) 'image': st.bestImageUrl,
              };
              final isNew = item['isNew'] as bool;
              final hasImg = item.containsKey('image');
              return GestureDetector(
                onTap: () {
                  if (st.storeType.toUpperCase() == 'RESTAURANT' || st.sectionKey.toUpperCase() == 'RESTAURANT') {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => RestaurantDetailScreen(
                          name: st.nameAr,
                          subtitle: st.descriptionAr.isNotEmpty ? st.descriptionAr : st.city,
                          rating: st.ratingAvg > 0 ? st.ratingAvg.toStringAsFixed(1) : '5.0',
                          deliveryTime: '25 - 35 دقيقة',
                          deliveryFee: backend.defaultDeliveryFeeIqd == 0 ? 'مجاني' : '${backend.defaultDeliveryFeeIqd} د.ع',
                          coverImage: st.bestImageUrl,
                          address: st.city,
                        ),
                      ),
                    );
                  } else {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => StoreDetailScreen(
                          name: st.nameAr,
                          category: 'متجر وسوبرماركت',
                          description: st.descriptionAr.isNotEmpty ? st.descriptionAr : st.city,
                          rating: st.ratingAvg > 0 ? st.ratingAvg.toStringAsFixed(1) : '5.0',
                          deliveryTime: '25 - 35 دقيقة',
                          deliveryFee: backend.defaultDeliveryFeeIqd == 0 ? 'مجاني' : '${backend.defaultDeliveryFeeIqd} د.ع',
                          coverImage: st.bestImageUrl,
                          address: st.city,
                        ),
                      ),
                    );
                  }
                },
                child: Container(
                  width: 156,
                  decoration: BoxDecoration(
                    color: Colors.white,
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
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      ClipRRect(
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(15)),
                        child: SizedBox(
                          height: 74,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              hasImg
                                  ? buildJeebliSmartImage(
                                      item['image'] as String,
                                      fit: BoxFit.cover,
                                    )
                                  : Container(
                                      color: JeebliColors.searchFieldBg,
                                      child: const Center(
                                        child: Icon(Icons.storefront_rounded, color: JeebliColors.navyPrimary, size: 34),
                                      ),
                                    ),
                              Positioned(
                                top: 6,
                                right: 6,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: isNew ? const Color(0xFF10B981) : JeebliColors.navyDark,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t(item['tag'] as String),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w800,
                                      color: isNew ? Colors.white : JeebliColors.yellowBright,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              JeebliLocale.instance.t(item['title'] as String),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyText,
                              ),
                            ),
                            Text(
                              JeebliLocale.instance.t(item['subtitle'] as String),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10,
                                color: JeebliColors.subText,
                              ),
                            ),
                            Text(
                              JeebliLocale.instance.t(item['price'] as String),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.yellowDeep,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 14),
        ],

        // ==================== E. Jobs & Contests ("فرص التوظيف ومسابقات جيبلي") ====================
        _AllSectionHeader(
          icon: const Icon(Icons.campaign_rounded, size: 20, color: JeebliColors.badgeRed),
          title: 'فرص التوظيف ومسابقات جيبلي',
        ),
        const SizedBox(height: 7),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            children: [
              // Jobs Card
              Expanded(
                child: GestureDetector(
                  onTap: _openJobsPage,
                  child: Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(18),
                      gradient: const LinearGradient(
                        colors: [JeebliColors.navyDark, Color(0xFF133673)],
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
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                JeebliLocale.instance.t('توظيف فوري'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyDark,
                                ),
                              ),
                            ),
                            const Icon(Icons.badge_rounded, color: JeebliColors.yellowBright, size: 20),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          JeebliLocale.instance.t('مطلوب موظفين'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                        Text(
                          JeebliLocale.instance.t('المطاعم والمتاجر'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10.5,
                            color: Color(0xFFCBD5E1),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            JeebliLocale.instance.t('قدّم الآن'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 9),

              // Contests Card
              Expanded(
                child: GestureDetector(
                  onTap: _openContestSheet,
                  child: Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(18),
                      gradient: const LinearGradient(
                        colors: [Color(0xFF1D4ED8), Color(0xFF0A2463)],
                        begin: Alignment.topRight,
                        end: Alignment.bottomLeft,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF1D4ED8).withValues(alpha: 0.22),
                          blurRadius: 10,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.20),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                JeebliLocale.instance.t('مسابقة كبرى'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                            const Icon(Icons.emoji_events_rounded, color: JeebliColors.yellowBright, size: 20),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          JeebliLocale.instance.t('سحب جيبلي الأسبوعي'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                        Text(
                          JeebliLocale.instance.t('اربح آيفون وجوائز نقدية'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10.5,
                            color: Color(0xFFDBEAFE),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(_contestJoined ? 'مشارك بالسحب' : 'ادخل السحب'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),

        const SizedBox(height: 14),

        // ==================== G. Newly Joined Markets & Stores Showcase ====================
        _AllSectionHeader(
          icon: const JeebliStoreHeaderIcon(size: 18),
          title: 'أسواق ومتاجر انضمت حديثاً',
          actionLabel: 'تصفح الكل',
          onAction: widget.onSwitchToMarkets,
        ),
        const SizedBox(height: 7),
        if (liveMarketList.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Text(
              JeebliLocale.instance.t('لا توجد متاجر أو أسواق مضافة بعد — أضفها من لوحة التحكم'),
              style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: JeebliColors.mutedText),
            ),
          )
        else
        SizedBox(
          height: 82,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            scrollDirection: Axis.horizontal,
            itemCount: liveMarketList.length,
            separatorBuilder: (_, _) => const SizedBox(width: 9),
            itemBuilder: (context, idx) {
              final st = liveMarketList[idx];
              final m = <String, dynamic>{
                'name': st.nameAr,
                'badge': st.isFeatured ? 'مميز' : 'جديد',
                'subtitle': st.descriptionAr.isNotEmpty ? st.descriptionAr : st.city,
                'iconType': st.storeType.toUpperCase() == 'PHARMACY' ? 'pharmacy' : 'family',
              };
              return GestureDetector(
                onTap: widget.onSwitchToMarkets,
                child: Container(
                  width: 174,
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: JeebliColors.cardBorder),
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.045),
                        blurRadius: 8,
                        offset: const Offset(0, 3),
                      ),
                    ],
                  ),
                  child: Row(
                    children: [
                      _buildMarketIcon(m['iconType'] as String),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                              decoration: BoxDecoration(
                                color: const Color(0xFFDCFCE7),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(
                                JeebliLocale.instance.t(m['badge'] as String),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 9,
                                  fontWeight: FontWeight.w800,
                                  color: Color(0xFF15803D),
                                ),
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              JeebliLocale.instance.t(m['name'] as String),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyText,
                              ),
                            ),
                            Text(
                              JeebliLocale.instance.t(m['subtitle'] as String),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 9.5,
                                color: JeebliColors.mutedText,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),

        const SizedBox(height: 14),

        // ==================== H. Value-Add Extras (Jeebli+ VIP & Referral) ====================
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: GestureDetector(
            onTap: _openJeebliPlusSheet,
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                gradient: const LinearGradient(
                  colors: [JeebliColors.navyDark, Color(0xFF0F2D66)],
                  begin: Alignment.centerRight,
                  end: Alignment.centerLeft,
                ),
                border: Border.all(color: JeebliColors.yellowBright.withValues(alpha: 0.55)),
              ),
              child: Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(
                      color: JeebliColors.yellowBright,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.workspace_premium_rounded, color: JeebliColors.navyDark, size: 24),
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          JeebliLocale.instance.t('بطاقة جيبلي بلس VIP'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.yellowBright,
                          ),
                        ),
                        Text(
                          JeebliLocale.instance.t('توصيل مجاني غير محدود ومضاعفة النقاط'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            color: Color(0xFFE2E8F0),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: JeebliColors.yellowBright,
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: Text(
                      JeebliLocale.instance.t('جرّب مجاناً'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyDark,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),

        const SizedBox(height: 10),

        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: InkWell(
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const InviteFriendsScreen(),
                ),
              );
            },
            borderRadius: BorderRadius.circular(16),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: JeebliColors.cardBorder),
              ),
              child: Row(
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: const Color(0xFFDCFCE7),
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: const Icon(
                      Icons.card_giftcard_rounded,
                      color: Color(0xFF15803D),
                      size: 21,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          JeebliLocale.instance.t('ادعُ صديقك واربح'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        Text(
                          JeebliLocale.instance.t('شارك كود الدعوة واربح توصيل مجاناً'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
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
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: JeebliColors.searchFieldBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      JeebliLocale.instance.t('مشاركة'),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyDark,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),

        const SizedBox(height: 18),

        // ==================== I. Infinite-Scroll Directory ("كافة المطاعم والمتاجر") ====================
        _buildAllDirectorySection(),
      ],
    );
  }

  Widget _buildAllDirectorySection() {
    final filtered = _filteredDirectoryPlaces;
    final shownCount = _visiblePlacesCount.clamp(0, filtered.length);
    final visibleList = filtered.take(shownCount).toList();
    final hasMore = shownCount < filtered.length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Icon(Icons.store_mall_directory_rounded, size: 20, color: JeebliColors.navyDark),
                  SizedBox(width: 6),
                  Text(
                    JeebliLocale.instance.t('كافة المطاعم والمتاجر'),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15.5,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyText,
                    ),
                  ),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
                decoration: BoxDecoration(
                  color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  JeebliLocale.instance.t('${filtered.length} مكان متاح'),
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
        ),
        const SizedBox(height: 8),

        // Quick Directory Filter Chips
        SizedBox(
          height: 36,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            scrollDirection: Axis.horizontal,
            itemCount: _directoryFilters.length,
            separatorBuilder: (_, _) => const SizedBox(width: 7),
            itemBuilder: (context, idx) {
              final f = _directoryFilters[idx];
              final sel = f == _directoryFilter;
              return GestureDetector(
                onTap: () {
                  setState(() {
                    _directoryFilter = f;
                    _visiblePlacesCount = 6;
                  });
                  widget.onDirectoryFilterChanged?.call(f);
                },
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(horizontal: 13),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: sel ? JeebliColors.navyDark : Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: sel ? JeebliColors.yellowBright : JeebliColors.cardBorder,
                      width: sel ? 1.5 : 1,
                    ),
                  ),
                  child: Text(
                    JeebliLocale.instance.t(f),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.5,
                      fontWeight: sel ? FontWeight.w800 : FontWeight.w700,
                      color: sel ? JeebliColors.yellowBright : JeebliColors.navyText,
                    ),
                  ),
                ),
              );
            },
          ),
        ),

        const SizedBox(height: 10),

        if (visibleList.isEmpty)
          Padding(
            padding: EdgeInsets.all(20),
            child: Center(
              child: Text(
                JeebliLocale.instance.t('لا توجد نتائج مطابقة للبحث أو الفلتر المحدد'),
                style: TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: JeebliColors.mutedText),
              ),
            ),
          )
        else
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Column(
              children: visibleList.map((place) {
                final isRest = place['kind'] == 'مطاعم';
                final hasImg = place.containsKey('image');
                final isFree = place['freeDelivery'] == true;
                final iconType = place['iconType'] as String?;
                final coverImg = hasImg
                    ? place['image'] as String
                    : ((iconType == 'pharmacy' || iconType == 'elec')
                        ? 'assets/images/store_pharmacy.png'
                        : 'assets/images/store_supermarket.png');

                return JeebliPlaceHeroCard(
                  name: place['name'] as String,
                  subtitle: place['category'] as String,
                  rating: place['rating'] as String,
                  deliveryTime: place['time'] as String,
                  deliveryFee: place['fee'] as String,
                  isFreeDelivery: isFree,
                  coverImage: coverImg,
                  logoWidget: !isRest && iconType != null
                      ? Container(
                          color: Colors.white,
                          child: Center(child: _buildMarketIcon(iconType)),
                        )
                      : null,
                  badgeText: place['badge'] as String,
                  badgeColor: isFree
                      ? const Color(0xFF10B981)
                      : (isRest ? JeebliColors.badgeRed : JeebliColors.navyDark),
                  typeTag: isRest ? 'مطعم' : 'متجر وسوق',
                  isMarket: !isRest,
                  onTap: () {
                    if (isRest) {
                      widget.onRestaurantTap({
                        'name': place['name'] as String,
                        'category': place['category'] as String,
                        'rating': place['rating'] as String,
                        'time': place['time'] as String,
                        'fee': place['fee'] as String,
                        'image': coverImg,
                      });
                    } else {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => StoreDetailScreen(
                            name: place['name'] as String,
                            category: 'متاجر وأسواق',
                            description:
                                '${place['category']}. يمكنك مراسلة المتجر مباشرة لإرسال صورة أو رسالة صوتية ومعرفة الأسعار والتكاليف قبل إرسال المندوب.',
                            rating: place['rating'] as String,
                            deliveryTime: place['time'] as String,
                            deliveryFee: place['fee'] as String,
                            coverImage: coverImg,
                            iconType: iconType,
                          ),
                        ),
                      );
                    }
                  },
                );
              }).toList(),
            ),
          ),

        // Progressive Infinite-Scroll Footer (Loading Spinner / Load More / End Badge)
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 4, 14, 8),
          child: _isLoadingMore
              ? Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.4,
                        valueColor: AlwaysStoppedAnimation<Color>(JeebliColors.yellowDeep),
                      ),
                    ),
                    SizedBox(width: 9),
                    Text(
                      JeebliLocale.instance.t('جارٍ تحميل المزيد من المطاعم والمتاجر...'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: JeebliColors.navyPrimary,
                      ),
                    ),
                  ],
                )
              : hasMore
                  ? Center(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: JeebliColors.navyDark,
                          backgroundColor: Colors.white,
                          side: const BorderSide(color: JeebliColors.yellowBright, width: 1.4),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                        ),
                        onPressed: _loadMorePlaces,
                        icon: const Icon(Icons.expand_more_rounded, size: 20),
                        label: Text(
                          JeebliLocale.instance.t('عرض المزيد (${filtered.length - shownCount} متبقي)'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    )
                  : filtered.isNotEmpty
                      ? Center(
                          child: Text(
                            JeebliLocale.instance.t('تم عرض جميع المطاعم والمتاجر المتاحة في منطقتك'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                              color: JeebliColors.mutedText,
                            ),
                          ),
                        )
                      : const SizedBox.shrink(),
        ),
      ],
    );
  }

  Widget _buildMarketIcon(String type) {
    switch (type) {
      case 'family':
        return const JeebliFamilyMarketIcon(size: 36);
      case 'carrefour':
        return const JeebliCarrefourIcon(size: 36);
      case 'pharmacy':
        return const JeebliPharmacyIcon(size: 36);
      default:
        return const JeebliElectronicsIcon(size: 36);
    }
  }
}

class _HighlightRingItem extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color ringColor;
  final VoidCallback onTap;

  const _HighlightRingItem({
    required this.label,
    required this.icon,
    required this.ringColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.only(left: 12),
        child: Column(
          children: [
            Container(
              width: 52,
              height: 52,
              padding: const EdgeInsets.all(2.5),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: ringColor, width: 2.2),
                color: Colors.white,
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: ringColor.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, color: JeebliColors.navyDark, size: 22),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              JeebliLocale.instance.t(label),
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 10.5,
                fontWeight: FontWeight.w700,
                color: JeebliColors.navyText,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AllSectionHeader extends StatelessWidget {
  final Widget icon;
  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  const _AllSectionHeader({
    required this.icon,
    required this.title,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              icon,
              const SizedBox(width: 6),
              Text(
                JeebliLocale.instance.t(title),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: JeebliColors.navyText,
                ),
              ),
            ],
          ),
          if (actionLabel != null && onAction != null)
            InkWell(
              onTap: onAction,
              borderRadius: BorderRadius.circular(12),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      JeebliLocale.instance.t(actionLabel!),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF1C2D4D),
                      ),
                    ),
                    const SizedBox(width: 2),
                    const Icon(Icons.chevron_right_rounded, size: 17, color: Color(0xFF1C2D4D)),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _MainPromoBannerCard extends StatelessWidget {
  final VoidCallback onOrderTap;

  const _MainPromoBannerCard({required this.onOrderTap});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: JeebliColors.navyDark.withValues(alpha: 0.20),
            blurRadius: 14,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(20),
        child: Stack(
          fit: StackFit.expand,
          children: [
            Image.asset(
              'assets/images/promo_food.png',
              fit: BoxFit.cover,
              alignment: Alignment.centerLeft,
            ),
            Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    const Color(0xFF031942),
                    const Color(0xFF041D4C).withValues(alpha: 0.92),
                    const Color(0xFF041D4C).withValues(alpha: 0.0),
                  ],
                  stops: const [0.0, 0.36, 0.64],
                  begin: Alignment.centerRight,
                  end: Alignment.centerLeft,
                ),
              ),
            ),
            CustomPaint(painter: _BannerRimPainter()),
            Positioned(
              left: 88,
              top: 7,
              child: Transform.rotate(
                angle: -0.18,
                child: CustomPaint(
                  size: const Size(26, 18),
                  painter: JeebliCrownPainter(),
                ),
              ),
            ),
            Positioned(
              right: 16,
              top: 10,
              bottom: 10,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.center,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    JeebliLocale.instance.t('خصومات تصل إلى'),
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15.5,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      height: 1.05,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Transform(
                    alignment: Alignment.center,
                    transform: Matrix4.skewX(-0.12),
                    child: const Text(
                      '50%',
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 38,
                        fontWeight: FontWeight.w900,
                        color: Color(0xFFFFD000),
                        height: 0.94,
                        shadows: [
                          Shadow(color: Color(0x88000000), blurRadius: 6, offset: Offset(0, 3)),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Material(
                    color: const Color(0xFFFAD31E),
                    borderRadius: BorderRadius.circular(20),
                    child: InkWell(
                      onTap: onOrderTap,
                      borderRadius: BorderRadius.circular(20),
                      child: Padding(
                        padding: EdgeInsets.symmetric(horizontal: 12, vertical: 3.5),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Directionality(
                              textDirection: TextDirection.ltr,
                              child: Icon(
                                Icons.chevron_right_rounded,
                                size: 16,
                                color: JeebliColors.navyDark,
                              ),
                            ),
                            SizedBox(width: 2),
                            Text(
                              JeebliLocale.instance.t('اطلب الآن'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyDark,
                                height: 1.15,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _BannerRimPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final yellowPaint = Paint()..color = const Color(0xFFFFCC00);

    final bottomLeft = Path()
      ..moveTo(0, h * 0.78)
      ..quadraticBezierTo(w * 0.08, h * 0.95, w * 0.34, h)
      ..lineTo(0, h)
      ..close();
    canvas.drawPath(bottomLeft, yellowPaint);

    final topRight = Path()
      ..moveTo(w * 0.93, 0)
      ..lineTo(w, 0)
      ..lineTo(w, h * 0.24)
      ..quadraticBezierTo(w * 0.96, h * 0.08, w * 0.93, 0)
      ..close();
    canvas.drawPath(topRight, yellowPaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _AdCarouselSlide extends StatelessWidget {
  final int index;
  final VoidCallback onTap;

  const _AdCarouselSlide({required this.index, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final configs = <int, Map<String, dynamic>>{
      1: {
        'badge': 'مسابقة جيبلي الكبرى',
        'title': 'اربح آيفون 16 برو ومليون دينار',
        'cta': 'شارك الآن',
        'icon': Icons.emoji_events_rounded,
        'colors': const [Color(0xFF0A2463), Color(0xFF1D4ED8)],
      },
      2: {
        'badge': 'إعلان توظيف',
        'title': 'مطلوب مندوبين توصيل بدخل مجزٍ',
        'cta': 'قدّم للعمل',
        'icon': Icons.delivery_dining_rounded,
        'colors': const [Color(0xFF041B46), Color(0xFF123678)],
      },
      3: {
        'badge': 'كوبونات خصم فورية',
        'title': 'استخدم كود JEEBLI50 لخصم 50%',
        'cta': 'نسخ الكود',
        'icon': Icons.confirmation_number_rounded,
        'colors': const [Color(0xFF1E293B), Color(0xFF0F172A)],
      },
      4: {
        'badge': 'جديد وحصري',
        'title': 'مطاعم وأسواق جديدة بتوصيل مجاني',
        'cta': 'اكتشف الجديد',
        'icon': Icons.storefront_rounded,
        'colors': const [Color(0xFF064E3B), Color(0xFF047857)],
      },
    };

    final cfg = configs[index]!;

    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 14),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: LinearGradient(
            colors: cfg['colors'] as List<Color>,
            begin: Alignment.topRight,
            end: Alignment.bottomLeft,
          ),
          boxShadow: [
            BoxShadow(
              color: JeebliColors.navyDark.withValues(alpha: 0.18),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
                    decoration: BoxDecoration(
                      color: JeebliColors.yellowBright,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      JeebliLocale.instance.t(cfg['badge'] as String),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyDark,
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    JeebliLocale.instance.t(cfg['title'] as String),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      JeebliLocale.instance.t(cfg['cta'] as String),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyDark,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            Container(
              width: 58,
              height: 58,
              decoration: BoxDecoration(
                color: JeebliColors.yellowBright.withValues(alpha: 0.18),
                shape: BoxShape.circle,
              ),
              child: Icon(cfg['icon'] as IconData, size: 32, color: JeebliColors.yellowBright),
            ),
          ],
        ),
      ),
    );
  }
}

class _RestaurantMiniCard extends StatelessWidget {
  final Map<String, String> data;
  final VoidCallback onTap;

  const _RestaurantMiniCard({required this.data, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: JeebliColors.cardWhite,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: JeebliColors.cardBorder, width: 1),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF0A1F47).withValues(alpha: 0.055),
                blurRadius: 10,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ClipRRect(
                borderRadius: const BorderRadius.vertical(top: Radius.circular(15)),
                child: SizedBox(
                  height: 68,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      buildJeebliSmartImage(data['image']!, fit: BoxFit.cover),
                      Positioned(
                        left: 6,
                        bottom: 6,
                        child: Directionality(
                          textDirection: TextDirection.ltr,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: JeebliColors.yellowBright,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.star_rounded, size: 12, color: JeebliColors.navyDark),
                                const SizedBox(width: 2),
                                Text(
                                  JeebliLocale.instance.t(data['rating']!),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w800,
                                    color: JeebliColors.navyDark,
                                    height: 1.1,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(5, 6, 5, 8),
                child: Column(
                  children: [
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        JeebliLocale.instance.t(data['name']!),
                        maxLines: 1,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: JeebliColors.navyText,
                          height: 1.2,
                        ),
                      ),
                    ),
                    const SizedBox(height: 2),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.access_time_rounded, size: 11.5, color: Color(0xFF334155)),
                          const SizedBox(width: 3),
                          Text(
                            JeebliLocale.instance.t(data['time']!),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 9.5,
                              fontWeight: FontWeight.w600,
                              color: JeebliColors.subText,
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
    );
  }
}


class _LivePromoSlideCard extends StatelessWidget {
  final LivePromoSlide slide;
  final VoidCallback onTap;

  const _LivePromoSlideCard({
    required this.slide,
    required this.onTap,
  });

  Color _parseAccent(String hex) {
    final clean = hex.replaceAll('#', '').trim();
    if (clean.length == 6) {
      final parsed = int.tryParse('FF$clean', radix: 16);
      if (parsed != null) return Color(parsed);
    }
    return JeebliColors.yellowBright;
  }

  @override
  Widget build(BuildContext context) {
    final accent = _parseAccent(slide.accentColorHex);
    final hasImage = slide.imageUrl.trim().isNotEmpty;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: const LinearGradient(
              colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
              begin: Alignment.topRight,
              end: Alignment.bottomLeft,
            ),
            boxShadow: [
              BoxShadow(
                color: JeebliColors.navyDark.withValues(alpha: 0.16),
                blurRadius: 12,
                offset: const Offset(0, 5),
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (hasImage)
                Image.network(
                  slide.imageUrl,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                ),
              // Readable gradient overlay
              Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: hasImage
                        ? [
                            JeebliColors.navyDark.withValues(alpha: 0.84),
                            JeebliColors.navyDark.withValues(alpha: 0.45),
                            JeebliColors.navyDark.withValues(alpha: 0.18),
                          ]
                        : [
                            JeebliColors.navyDark.withValues(alpha: 0.96),
                            JeebliColors.navyPrimary.withValues(alpha: 0.9),
                          ],
                    begin: Alignment.centerRight,
                    end: Alignment.centerLeft,
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (slide.badgeAr.trim().isNotEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                        decoration: BoxDecoration(
                          color: accent,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          slide.badgeAr,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 10.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyDark,
                          ),
                        ),
                      ),
                    if (slide.badgeAr.trim().isNotEmpty) const SizedBox(height: 6),
                    if (slide.titleAr.trim().isNotEmpty)
                      Text(
                        slide.titleAr,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 16.5,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                          height: 1.2,
                        ),
                      ),
                    if (slide.subtitleAr.trim().isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        slide.subtitleAr,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: Colors.white.withValues(alpha: 0.9),
                          height: 1.25,
                        ),
                      ),
                    ],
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
