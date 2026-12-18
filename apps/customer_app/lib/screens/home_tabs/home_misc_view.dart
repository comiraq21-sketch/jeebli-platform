import 'package:flutter/material.dart';
import '../../services/jeebli_backend_service.dart';
import '../../state/jeebli_locale.dart';
import '../../theme/jeebli_theme.dart';
import '../../widgets/jeebli_place_card.dart';
import '../store_detail_screen.dart';

class HomeMiscView extends StatefulWidget {
  final ValueChanged<String> onSnack;

  const HomeMiscView({super.key, required this.onSnack});

  @override
  State<HomeMiscView> createState() => _HomeMiscViewState();
}

class _HomeMiscViewState extends State<HomeMiscView> {
  @override
  void initState() {
    super.initState();
    JeebliBackendService.instance.addListener(_onBackendSync);
  }

  void _onBackendSync() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    JeebliBackendService.instance.removeListener(_onBackendSync);
    super.dispose();
  }

  void _openSectionStores(LiveMiscServiceItem service) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => _MiscSectionStoresScreen(service: service),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = JeebliBackendService.instance.miscServices;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            JeebliLocale.instance.t('خدمات متنوعة وخاصة'),
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: JeebliColors.navyText,
            ),
          ),
          const SizedBox(height: 10),
          if (services.isEmpty)
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: JeebliColors.cardBorder),
              ),
              child: Text(
                JeebliLocale.instance.t('لا توجد أقسام مفعّلة حالياً'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13,
                  color: JeebliColors.subText,
                ),
              ),
            )
          else
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: services.length,
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 3,
                crossAxisSpacing: 9,
                mainAxisSpacing: 9,
                childAspectRatio: 1.04,
              ),
              itemBuilder: (context, idx) {
                final s = services[idx];
                final color = parseJeebliHexColor(s.colorHex, JeebliColors.navyPrimary);
                return Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    onTap: () => _openSectionStores(s),
                    borderRadius: BorderRadius.circular(16),
                    child: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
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
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: color.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
                            ),
                            child: Icon(resolveJeebliIconData(s.iconKey), color: color, size: 22),
                          ),
                          const SizedBox(height: 7),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(
                              JeebliLocale.instance.t(s.titleAr),
                              maxLines: 1,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.8,
                                fontWeight: FontWeight.w800,
                                color: JeebliColors.navyText,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          const SizedBox(height: 24),
        ],
      ),
    );
  }
}

/// Dedicated section stores page (styled just like الأسواق والمتاجر)
/// displaying real stores from Django assigned to this section (e.g. ورود وهدايا, صيدلية ووصفات, etc.).
class _MiscSectionStoresScreen extends StatefulWidget {
  final LiveMiscServiceItem service;

  const _MiscSectionStoresScreen({required this.service});

  @override
  State<_MiscSectionStoresScreen> createState() => _MiscSectionStoresScreenState();
}

class _MiscSectionStoresScreenState extends State<_MiscSectionStoresScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  String _query = '';

  @override
  void initState() {
    super.initState();
    JeebliBackendService.instance.addListener(_onSync);
  }

  void _onSync() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    JeebliBackendService.instance.removeListener(_onSync);
    _searchCtrl.dispose();
    super.dispose();
  }

  List<LiveStoreSummary> get _sectionStores {
    final all = JeebliBackendService.instance.liveStores;
    final key = widget.service.id.trim().toLowerCase();
    final title = widget.service.titleAr.trim().toLowerCase();
    final q = _query.trim().toLowerCase();

    return all.where((s) {
      final sk = s.sectionKey.trim().toLowerCase();
      final matchesSection = sk == key || sk == title;
      if (!matchesSection) return false;
      if (q.isEmpty) return true;
      return s.nameAr.toLowerCase().contains(q) ||
          s.descriptionAr.toLowerCase().contains(q) ||
          s.city.toLowerCase().contains(q);
    }).toList();
  }

  void _openStore(LiveStoreSummary st) {
    final fee = JeebliBackendService.instance.defaultDeliveryFeeIqd;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StoreDetailScreen(
          name: st.nameAr,
          category: widget.service.titleAr,
          description: st.descriptionAr.isNotEmpty
              ? st.descriptionAr
              : 'يمكنك مراسلة المتجر مباشرة أو طلب مندوب لتوصيل مشترياتك بسرعة وأمان.',
          rating: st.ratingAvg > 0 ? st.ratingAvg.toStringAsFixed(1) : '5.0',
          deliveryTime: '20 - 35 دقيقة',
          deliveryFee: fee == 0 ? 'مجاني' : '$fee د.ع',
          address: st.city,
          coverImage: st.bestImageUrl,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final color = parseJeebliHexColor(widget.service.colorHex, JeebliColors.navyPrimary);
    final stores = _sectionStores;
    final fee = JeebliBackendService.instance.defaultDeliveryFeeIqd;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(26)),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 18),
                child: Column(
                  children: [
                    Row(
                      children: [
                        InkWell(
                          onTap: () => Navigator.of(context).pop(),
                          borderRadius: BorderRadius.circular(20),
                          child: Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.14),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(Icons.arrow_back_rounded, color: Colors.white, size: 20),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            color: color.withValues(alpha: 0.25),
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white.withValues(alpha: 0.3)),
                          ),
                          child: Icon(
                            resolveJeebliIconData(widget.service.iconKey),
                            color: JeebliColors.yellowBright,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                widget.service.titleAr,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 17.5,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                '${stores.length} متجر متاح في هذا القسم',
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  color: Color(0xFFCBD5E1),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Container(
                      height: 44,
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: TextField(
                        controller: _searchCtrl,
                        onChanged: (v) => setState(() => _query = v),
                        style: const TextStyle(fontFamily: 'Cairo', fontSize: 13),
                        decoration: InputDecoration(
                          hintText: 'ابحث داخل ${widget.service.titleAr}...',
                          hintStyle: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: JeebliColors.mutedText),
                          prefixIcon: const Icon(Icons.search_rounded, color: JeebliColors.navyPrimary, size: 20),
                          border: InputBorder.none,
                          contentPadding: const EdgeInsets.symmetric(vertical: 11),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => JeebliBackendService.instance.syncFromBackend(),
              child: stores.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(32),
                      children: [
                        const SizedBox(height: 48),
                        Icon(
                          resolveJeebliIconData(widget.service.iconKey),
                          size: 56,
                          color: JeebliColors.mutedText.withValues(alpha: 0.6),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          'لا توجد متاجر مضافة في قسم «${widget.service.titleAr}» حالياً',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'بمجرد إضافة متجر لهذا القسم من لوحة الإدارة سيظهر هنا تلقائياً',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12.5,
                            color: JeebliColors.subText,
                          ),
                        ),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(14, 14, 14, 24),
                      itemCount: stores.length,
                      itemBuilder: (_, idx) {
                        final st = stores[idx];
                        return JeebliPlaceHeroCard(
                          name: st.nameAr,
                          subtitle: st.descriptionAr.isNotEmpty ? st.descriptionAr : st.city,
                          rating: st.ratingAvg > 0 ? st.ratingAvg.toStringAsFixed(1) : '5.0',
                          deliveryTime: '20 - 35 دقيقة',
                          deliveryFee: fee == 0 ? 'مجاني' : '$fee د.ع',
                          isFreeDelivery: fee == 0,
                          coverImage: st.bestImageUrl,
                          badgeText: st.isFeatured ? 'مميز' : widget.service.titleAr,
                          badgeColor: color,
                          typeTag: widget.service.titleAr,
                          isMarket: true,
                          onTap: () => _openStore(st),
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
