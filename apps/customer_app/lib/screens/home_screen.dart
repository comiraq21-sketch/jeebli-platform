import 'dart:async';
import 'package:flutter/material.dart';
import '../services/jeebli_ai_assistant.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/delivery_location_sheet.dart';
import '../widgets/jeebli_icons.dart';
import '../widgets/jeebli_promo_popup.dart';
import '../widgets/jeebli_waves.dart';
import 'auth_screens.dart';
import 'courier_map_picker_screen.dart';
import 'global_search_screen.dart';
import 'home_tabs/home_all_view.dart';
import 'home_tabs/home_courier_view.dart';
import 'home_tabs/home_markets_view.dart';
import 'home_tabs/home_misc_view.dart';
import 'home_tabs/home_restaurants_view.dart';
import 'membership_rewards_screen.dart';
import 'notifications_screen.dart';
import 'restaurant_detail_screen.dart';

enum HomeCategoryTab {
  all,
  courier,
  restaurants,
  markets,
  misc,
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final ScrollController _scrollController = ScrollController();
  HomeCategoryTab _activeTab = HomeCategoryTab.all;
  String _selectedCity = 'بغداد';
  final int _membershipPoints = 1650; // automatic tier by order points

  // Animated flipping search bar hints
  static const List<String> _searchHintTerms = [
    '"مطعم"',
    '"صيدلية"',
    '"سوبر ماركت"',
    '"بقالة"',
    '"أسواق"',
    '"متجر"',
  ];
  int _hintIndex = 0;
  Timer? _hintTimer;
  Timer? _promoPopupTimer;
  static bool _promoPopupShownThisSession = false;
  bool _showStickyBar = false;
  String _directoryFilter = 'الكل';

  static const List<String> _stickyFilters = [
    'الكل',
    'المطاعم',
    'متاجر والأسواق',
    'توصيل مجاني',
    'الأعلى تقييماً',
  ];

  final List<String> _cities = const [
    'بغداد',
    'الفلوجة',
    'الأنبار',
    'أربيل',
    'البصرة',
    'النجف الأشرف',
    'كربلاء المقدسة',
    'الموصل',
    'السليمانية',
  ];

  final List<SavedCourierAddress> _savedAddresses = [];
  String? _selectedAddressId;

  static const List<String> _searchHintTermsEn = [
    '"Restaurant"',
    '"Pharmacy"',
    '"Supermarket"',
    '"Grocery"',
    '"Markets"',
    '"Store"',
  ];

  String _stickyFilterLabel(String key) {
    final loc = JeebliLocale.instance;
    if (loc.isArabic) return key;
    return switch (key) {
      'الكل' => 'All',
      'المطاعم' => 'Restaurants',
      'متاجر والأسواق' => 'Stores & Markets',
      'توصيل مجاني' => 'Free Delivery',
      'الأعلى تقييماً' => 'Top Rated',
      _ => key,
    };
  }

  @override
  void initState() {
    super.initState();
    final initialDetected = JeebliBackendService.instance.detectedLocationLabel.value;
    if (initialDetected != null && initialDetected.isNotEmpty) {
      _selectedCity = initialDetected;
    }
    JeebliBackendService.instance.detectedLocationLabel.addListener(_onGpsLocationDetected);
    JeebliBackendService.instance.addListener(_onBackendChanged);
    _scrollController.addListener(_onHomeScroll);
    _hintTimer = Timer.periodic(const Duration(milliseconds: 2200), (_) {
      if (!mounted || _showStickyBar) return;
      setState(() {
        _hintIndex = (_hintIndex + 1) % _searchHintTerms.length;
      });
    });
    if (!_promoPopupShownThisSession) {
      final backend = JeebliBackendService.instance;
      final delayMs = (backend.promoPopupDelaySeconds * 1000).round();
      _promoPopupTimer = Timer(Duration(milliseconds: delayMs), () {
        if (!mounted || _promoPopupShownThisSession) return;
        final livePopup = backend.livePromoPopup;
        if (livePopup == null) {
          _promoPopupShownThisSession = true;
          return;
        }
        final popupToShow = livePopup;
        _promoPopupShownThisSession = true;
        showJeebliPromoPopup(
          context,
          data: popupToShow,
          onClaimed: () {
            if (!mounted) return;
            final isAr = JeebliLocale.instance.isArabic;
            final code = popupToShow.promoCode ?? 'JEEBLI25';
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                behavior: SnackBarBehavior.floating,
                backgroundColor: JeebliColors.navyPrimary,
                content: Text(
                  isAr
                      ? 'تم نسخ كود الخصم $code بنجاح — استخدمه عند إتمام الشراء!'
                      : 'Promo code $code copied — apply it at checkout!',
                ),
              ),
            );
          },
        );
      });
    }
  }

  void _onHomeScroll() {
    if (!_scrollController.hasClients) return;
    final shouldShow = _scrollController.offset > 145;
    if (shouldShow != _showStickyBar) {
      setState(() => _showStickyBar = shouldShow);
    }
  }

  void _onGpsLocationDetected() {
    final label = JeebliBackendService.instance.detectedLocationLabel.value;
    if (mounted && label != null && label.isNotEmpty && label != _selectedCity) {
      setState(() => _selectedCity = label);
    }
  }

  void _onBackendChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    JeebliBackendService.instance.detectedLocationLabel.removeListener(_onGpsLocationDetected);
    JeebliBackendService.instance.removeListener(_onBackendChanged);
    _scrollController.removeListener(_onHomeScroll);
    _hintTimer?.cancel();
    _promoPopupTimer?.cancel();
    _scrollController.dispose();
    super.dispose();
  }

  void _openGlobalSearch() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const GlobalSearchScreen(),
        ),
      );
    });
  }

  void _selectTab(HomeCategoryTab tab) {
    if (_activeTab == tab) return;
    if (tab == HomeCategoryTab.courier || tab == HomeCategoryTab.misc) {
      requireLoginOrRun(context, () {
        setState(() => _activeTab = tab);
      });
      return;
    }
    setState(() => _activeTab = tab);
  }

  void _showCitySelector() {
    requireLoginOrRun(context, () {
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => DeliveryLocationSheet(
          selectedCity: _selectedCity,
          savedAddresses: _savedAddresses,
          cities: _cities,
          selectedAddressId: _selectedAddressId,
          onLocationSelected: (displayLabel, address) {
            setState(() {
              _selectedCity = displayLabel;
              _selectedAddressId = address?.id;
            });
            _showSnackInfo('تم تحديد موقع التوصيل: $displayLabel');
          },
          onAddAddress: (addr) {
            setState(() => _savedAddresses.insert(0, addr));
          },
          onUpdateAddress: (addr) {
            setState(() {
              final idx = _savedAddresses.indexWhere((a) => a.id == addr.id);
              if (idx != -1) _savedAddresses[idx] = addr;
            });
          },
          onDeleteAddress: (id) {
            setState(() {
              _savedAddresses.removeWhere((a) => a.id == id);
              if (_selectedAddressId == id) _selectedAddressId = null;
            });
          },
        ),
      );
    });
  }

  void _openNotificationsPage() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const NotificationsScreen(),
        ),
      );
    });
  }

  void _openMembershipRewardsPage() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => MembershipRewardsScreen(
            initialPoints: JeebliBackendService.instance.currentUser?.loyaltyPoints ?? 0,
          ),
        ),
      );
    });
  }

  void _showSnackInfo(String title) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: JeebliColors.navyPrimary,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text(
          JeebliLocale.instance.t(title),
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

  void _showRestaurantSheet(Map<String, String> rest) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => RestaurantDetailScreen(
          name: rest['name']!,
          subtitle: rest['category']!,
          rating: rest['rating']!,
          deliveryTime: rest['time']!,
          deliveryFee: rest['fee']!,
          coverImage: rest['image']!,
        ),
      ),
    );
  }

  Widget _buildActiveTabBody() {
    switch (_activeTab) {
      case HomeCategoryTab.all:
        return KeyedSubtree(
          key: const ValueKey('tab_all'),
          child: HomeAllView(
            searchQuery: '',
            scrollController: _scrollController,
            directoryFilter: _directoryFilter,
            onDirectoryFilterChanged: (f) => setState(() => _directoryFilter = f),
            onSwitchToRestaurants: () => _selectTab(HomeCategoryTab.restaurants),
            onSwitchToMarkets: () => _selectTab(HomeCategoryTab.markets),
            onSwitchToCourier: () => _selectTab(HomeCategoryTab.courier),
            onRestaurantTap: _showRestaurantSheet,
            onSnack: _showSnackInfo,
          ),
        );
      case HomeCategoryTab.courier:
        return KeyedSubtree(
          key: const ValueKey('tab_courier'),
          child: HomeCourierView(onSnack: _showSnackInfo),
        );
      case HomeCategoryTab.restaurants:
        return KeyedSubtree(
          key: const ValueKey('tab_restaurants'),
          child: HomeRestaurantsView(
            searchQuery: '',
            onSnack: _showSnackInfo,
          ),
        );
      case HomeCategoryTab.markets:
        return KeyedSubtree(
          key: const ValueKey('tab_markets'),
          child: HomeMarketsView(
            searchQuery: '',
            onSnack: _showSnackInfo,
          ),
        );
      case HomeCategoryTab.misc:
        return KeyedSubtree(
          key: const ValueKey('tab_misc'),
          child: HomeMiscView(onSnack: _showSnackInfo),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final media = MediaQuery.of(context);
    final topPad = media.padding.top;
    final bottomPad = media.padding.bottom;

    return Stack(
      children: [
        SingleChildScrollView(
          controller: _scrollController,
          physics: const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
          padding: EdgeInsets.only(bottom: 108 + bottomPad),
          child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // ==================== 1. Hero Header + Yellow Wave + Search Pill ====================
          SizedBox(
            height: 202 + topPad,
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 170 + topPad,
                  child: Image.asset(
                    'assets/images/hero_bg.png',
                    fit: BoxFit.cover,
                    alignment: Alignment.center,
                  ),
                ),
                Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  height: topPad + 22,
                  child: Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          const Color(0xFF0A2E5C).withValues(alpha: 0.35),
                          Colors.transparent,
                        ],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                      ),
                    ),
                  ),
                ),

                // AI Smart Assistant Button (Top-Right, compact like Notifications Bell, crisp "AI" badge)
                Positioned(
                  right: 12,
                  top: topPad + 7,
                  child: GestureDetector(
                    onTap: () => JeebliAiController.instance.openChat(),
                    child: Container(
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: const LinearGradient(
                          colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        border: Border.all(
                          color: JeebliColors.yellowBright,
                          width: 1.8,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.navyDark.withValues(alpha: 0.40),
                            blurRadius: 8,
                            offset: const Offset(0, 2),
                          ),
                        ],
                      ),
                      child: const Center(
                        child: Text(
                          'AI',
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w900,
                            letterSpacing: 0.6,
                            color: JeebliColors.yellowBright,
                            height: 1.0,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),

                // Notification Bell (Top-Left) + Membership Rewards Tier Button directly below it
                Positioned(
                  left: 12,
                  top: topPad + 6,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      // 1. Notifications Button -> Opens full NotificationsScreen
                      GestureDetector(
                        onTap: _openNotificationsPage,
                        child: SizedBox(
                          width: 36,
                          height: 36,
                          child: Stack(
                            clipBehavior: Clip.none,
                            children: [
                              const Center(
                                child: Icon(
                                  Icons.notifications_none_rounded,
                                  color: Colors.white,
                                  size: 28,
                                  shadows: [
                                    Shadow(color: Color(0x55000000), blurRadius: 8),
                                  ],
                                ),
                              ),
                              if (JeebliBackendService.instance.unreadNotificationsCount > 0)
                                Positioned(
                                  top: -2,
                                  right: -2,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                    decoration: BoxDecoration(
                                      color: JeebliColors.badgeRed,
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(color: Colors.white, width: 1.2),
                                    ),
                                    child: Text(
                                      JeebliBackendService.instance.unreadNotificationsCount > 99
                                          ? '99+'
                                          : '${JeebliBackendService.instance.unreadNotificationsCount}',
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w900,
                                        color: Colors.white,
                                        height: 1.1,
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      // 2. Membership Tier / Rewards Upgrade Button (Color changes by tier!)
                      Builder(
                        builder: (_) {
                          final tier = MembershipTier.forPoints(_membershipPoints);
                          return GestureDetector(
                            onTap: _openMembershipRewardsPage,
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 36,
                                  height: 36,
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: 0.94),
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: tier.iconColor,
                                      width: 2.2,
                                    ),
                                    boxShadow: [
                                      BoxShadow(
                                        color: tier.iconColor.withValues(alpha: 0.4),
                                        blurRadius: 8,
                                        offset: const Offset(0, 2),
                                      ),
                                    ],
                                  ),
                                  child: Icon(
                                    tier.icon,
                                    color: tier.iconColor,
                                    size: 21,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 6,
                                    vertical: 1,
                                  ),
                                  decoration: BoxDecoration(
                                    color: tier.iconColor,
                                    borderRadius: BorderRadius.circular(7),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t(tier.name),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 8.5,
                                      fontWeight: FontWeight.w900,
                                      color: Colors.white,
                                      height: 1.1,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ],
                  ),
                ),

                // Center Jeebli Logo + Tagline
                Positioned(
                  top: topPad,
                  left: 0,
                  right: 0,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Image.asset(
                        'assets/images/jeebli_logo.png',
                        width: 162,
                        height: 98,
                        fit: BoxFit.contain,
                      ),
                      Transform.translate(
                        offset: const Offset(0, -4),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 1),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(12),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.white.withValues(alpha: 0.72),
                                blurRadius: 12,
                                spreadRadius: 2,
                              ),
                            ],
                          ),
                          child: Text(
                            loc.tr('كل ما تحتاجه .. نوصله إليك', 'Everything you need .. delivered to you'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14.5,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyPrimary,
                              height: 1.1,
                              shadows: [
                                Shadow(color: Colors.white, blurRadius: 8),
                                Shadow(color: Colors.white, blurRadius: 3),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                // Sweeping Golden-Yellow Wave Ribbon behind Search Pill
                Positioned(
                  top: 132 + topPad,
                  left: 0,
                  right: 0,
                  height: 70,
                  child: CustomPaint(painter: HeroWaveBackdropPainter()),
                ),

                // Floating White Search Pill + City Selector
                Positioned(
                  top: 144 + topPad,
                  left: 14,
                  right: 14,
                  child: Container(
                    height: 46,
                    padding: const EdgeInsets.all(4.5),
                    decoration: BoxDecoration(
                      color: JeebliColors.cardWhite,
                      borderRadius: BorderRadius.circular(26),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF041B46).withValues(alpha: 0.10),
                          blurRadius: 14,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: InkWell(
                            onTap: _openGlobalSearch,
                            borderRadius: BorderRadius.circular(22),
                            child: Container(
                              height: 37,
                              padding: const EdgeInsets.symmetric(horizontal: 11),
                              decoration: BoxDecoration(
                                color: JeebliColors.searchFieldBg,
                                borderRadius: BorderRadius.circular(22),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.search_rounded,
                                    color: Color(0xFF1A2844),
                                    size: 20,
                                  ),
                                  const SizedBox(width: 7),
                                  Text(
                                    loc.tr('ابحث عن ', 'Search for '),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFF6B768B),
                                    ),
                                  ),
                                  Expanded(
                                    child: ClipRect(
                                      child: AnimatedSwitcher(
                                        duration: const Duration(milliseconds: 380),
                                        switchInCurve: Curves.easeOutCubic,
                                        switchOutCurve: Curves.easeInCubic,
                                        transitionBuilder: (child, anim) {
                                          final slideIn = Tween<Offset>(
                                            begin: const Offset(0, 0.85),
                                            end: Offset.zero,
                                          ).animate(anim);
                                          return SlideTransition(
                                            position: slideIn,
                                            child: FadeTransition(
                                              opacity: anim,
                                              child: child,
                                            ),
                                          );
                                        },
                                        layoutBuilder: (currentChild, previousChildren) {
                                          return Stack(
                                            alignment: Alignment.centerRight,
                                            children: [
                                              ...previousChildren,
                                              ?currentChild,
                                            ],
                                          );
                                        },
                                        child: Text(
                                          JeebliLocale.instance.t(loc.isArabic
                                              ? _searchHintTerms[_hintIndex]
                                              : _searchHintTermsEn[_hintIndex]),
                                          key: ValueKey<String>('${loc.languageCode}_$_hintIndex'),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w800,
                                            color: JeebliColors.navyPrimary,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        InkWell(
                          onTap: _showCitySelector,
                          borderRadius: BorderRadius.circular(22),
                          child: Container(
                            height: 37,
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            decoration: BoxDecoration(
                              color: JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(22),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.keyboard_arrow_down_rounded, size: 16, color: JeebliColors.navyText),
                                const SizedBox(width: 3),
                                Text(
                                  JeebliLocale.instance.t(_selectedCity),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: JeebliColors.navyText,
                                  ),
                                ),
                                const SizedBox(width: 4),
                                const Icon(Icons.location_on, size: 16, color: JeebliColors.navyText),
                              ],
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

          // ==================== 2. Dynamic Service Selector Buttons (controlled from Admin Dashboard) ====================
          Builder(
            builder: (context) {
              final buttons = JeebliBackendService.instance.homeCategoryButtons;
              if (buttons.isEmpty) return const SizedBox.shrink();

              Widget buildBtnIcon(String iconKey) {
                switch (iconKey) {
                  case 'all':
                    return const JeebliAllIcon(size: 32);
                  case 'courier':
                    return const JeebliScooterIcon(size: 34);
                  case 'restaurants':
                    return const JeebliClocheIcon(size: 34);
                  case 'markets':
                    return const JeebliCartIcon(size: 32);
                  case 'misc':
                    return const JeebliBoxIcon(size: 32);
                  default:
                    return Icon(
                      resolveJeebliIconData(iconKey),
                      size: 28,
                      color: JeebliColors.navyPrimary,
                    );
                }
              }

              bool isBtnSelected(LiveHomeCategoryButton b) {
                if (b.actionType == 'all' && _activeTab == HomeCategoryTab.all) return true;
                if (b.actionType == 'courier' && _activeTab == HomeCategoryTab.courier) return true;
                if (b.actionType == 'restaurants' && _activeTab == HomeCategoryTab.restaurants) return true;
                if (b.actionType == 'markets' && _activeTab == HomeCategoryTab.markets) return true;
                if (b.actionType == 'misc' && _activeTab == HomeCategoryTab.misc) return true;
                return false;
              }

              void handleBtnTap(LiveHomeCategoryButton b) {
                switch (b.actionType) {
                  case 'all':
                    _selectTab(HomeCategoryTab.all);
                    break;
                  case 'courier':
                    _selectTab(HomeCategoryTab.courier);
                    break;
                  case 'restaurants':
                    _selectTab(HomeCategoryTab.restaurants);
                    break;
                  case 'markets':
                    _selectTab(HomeCategoryTab.markets);
                    break;
                  case 'misc':
                    _selectTab(HomeCategoryTab.misc);
                    break;
                  default:
                    _selectTab(HomeCategoryTab.all);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        behavior: SnackBarBehavior.floating,
                        backgroundColor: JeebliColors.navyPrimary,
                        content: Text(b.labelAr),
                      ),
                    );
                    break;
                }
              }

              if (buttons.length <= 5) {
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  child: Row(
                    children: [
                      for (int i = 0; i < buttons.length; i++) ...[
                        if (i > 0) const SizedBox(width: 6),
                        _CategorySwitchCard(
                          label: loc.isArabic ? buttons[i].labelAr : buttons[i].labelEn,
                          icon: buildBtnIcon(buttons[i].iconKey),
                          twoLines: buttons[i].labelAr.contains('\n') || buttons[i].labelAr.length > 8,
                          selected: isBtnSelected(buttons[i]),
                          onTap: () => handleBtnTap(buttons[i]),
                        ),
                      ],
                    ],
                  ),
                );
              }

              return SizedBox(
                height: 82,
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  scrollDirection: Axis.horizontal,
                  itemCount: buttons.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (_, i) {
                    final b = buttons[i];
                    return SizedBox(
                      width: 74,
                      child: Row(
                        children: [
                          _CategorySwitchCard(
                            label: loc.isArabic ? b.labelAr : b.labelEn,
                            icon: buildBtnIcon(b.iconKey),
                            twoLines: b.labelAr.contains('\n') || b.labelAr.length > 8,
                            selected: isBtnSelected(b),
                            onTap: () => handleBtnTap(b),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              );
            },
          ),

          const SizedBox(height: 12),

          // ==================== 3. Dynamic Tab Content Area ====================
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 240),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            child: _buildActiveTabBody(),
          ),
        ],
      ),
        ),

        // ==================== 4. Sticky Search Bar + Filter Strip on Scroll ====================
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: IgnorePointer(
            ignoring: !_showStickyBar,
            child: AnimatedSlide(
              duration: const Duration(milliseconds: 220),
              curve: Curves.easeOutCubic,
              offset: _showStickyBar ? Offset.zero : const Offset(0, -1),
              child: AnimatedOpacity(
                duration: const Duration(milliseconds: 200),
                opacity: _showStickyBar ? 1.0 : 0.0,
                child: Container(
                  padding: EdgeInsets.fromLTRB(0, topPad + 8, 0, 10),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.10),
                        blurRadius: 14,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      // Search Bar ONLY (static text when scrolled)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        child: InkWell(
                          onTap: _openGlobalSearch,
                          borderRadius: BorderRadius.circular(22),
                          child: Container(
                            height: 42,
                            padding: const EdgeInsets.symmetric(horizontal: 13),
                            decoration: BoxDecoration(
                              color: JeebliColors.searchFieldBg,
                              borderRadius: BorderRadius.circular(22),
                              border: Border.all(
                                color: JeebliColors.cardBorder,
                                width: 1,
                              ),
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.search_rounded,
                                  color: JeebliColors.navyPrimary,
                                  size: 21,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    loc.tr(
                                      'ابحث عن مطعم او متجر او عصير..',
                                      'Search restaurants, stores, or juices..',
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFF6B768B),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 9),
                      // Filter Pills directly under Sticky Search Bar
                      SizedBox(
                        height: 34,
                        child: ListView.separated(
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                          scrollDirection: Axis.horizontal,
                          itemCount: _stickyFilters.length,
                          separatorBuilder: (_, _) => const SizedBox(width: 7),
                          itemBuilder: (_, i) {
                            final f = _stickyFilters[i];
                            final sel = f == _directoryFilter;
                            return GestureDetector(
                              onTap: () {
                                setState(() {
                                  _directoryFilter = f;
                                  if (_activeTab != HomeCategoryTab.all) {
                                    _activeTab = HomeCategoryTab.all;
                                  }
                                });
                              },
                              child: AnimatedContainer(
                                duration: const Duration(milliseconds: 180),
                                padding: const EdgeInsets.symmetric(horizontal: 14),
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: sel ? JeebliColors.navyDark : Colors.white,
                                  borderRadius: BorderRadius.circular(17),
                                  border: Border.all(
                                    color: sel
                                        ? JeebliColors.yellowBright
                                        : JeebliColors.cardBorder,
                                    width: sel ? 1.5 : 1,
                                  ),
                                ),
                                child: Text(
                                  JeebliLocale.instance.t(_stickyFilterLabel(f)),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.5,
                                    fontWeight: sel ? FontWeight.w800 : FontWeight.w700,
                                    color: sel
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
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _CategorySwitchCard extends StatelessWidget {
  final String label;
  final Widget icon;
  final bool twoLines;
  final bool selected;
  final VoidCallback onTap;

  const _CategorySwitchCard({
    required this.label,
    required this.icon,
    this.twoLines = false,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Material(
        color: selected ? const Color(0xFFFFFBEB) : JeebliColors.cardWhite,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(16),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            height: 82,
            padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 5),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: selected ? JeebliColors.yellowBright : JeebliColors.cardBorder,
                width: selected ? 2.0 : 1.0,
              ),
              boxShadow: [
                BoxShadow(
                  color: selected
                      ? JeebliColors.yellowDeep.withValues(alpha: 0.22)
                      : const Color(0xFF0A1F47).withValues(alpha: 0.055),
                  blurRadius: 9,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                SizedBox(height: 34, child: Center(child: icon)),
                const SizedBox(height: 3),
                if (twoLines)
                  Flexible(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        JeebliLocale.instance.t(label),
                        textAlign: TextAlign.center,
                        maxLines: 2,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 10,
                          fontWeight: selected ? FontWeight.w900 : FontWeight.w800,
                          color: JeebliColors.navyText,
                          height: 1.08,
                        ),
                      ),
                    ),
                  )
                else
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      JeebliLocale.instance.t(label),
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11,
                        fontWeight: selected ? FontWeight.w900 : FontWeight.w800,
                        color: JeebliColors.navyText,
                        height: 1.15,
                      ),
                    ),
                  ),
                const SizedBox(height: 2),
                AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  width: selected ? 22 : 0,
                  height: 3,
                  decoration: BoxDecoration(
                    color: JeebliColors.yellowBright,
                    borderRadius: BorderRadius.circular(2),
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
