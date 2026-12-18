import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../services/jeebli_backend_service.dart';
import '../../theme/jeebli_theme.dart';
import '../../widgets/jeebli_icons.dart';
import '../../widgets/jeebli_place_card.dart';
import '../store_detail_screen.dart';

import '../../state/jeebli_locale.dart';
class HomeMarketsView extends StatefulWidget {
  final ValueChanged<String> onSnack;
  final String searchQuery;

  const HomeMarketsView({
    super.key,
    required this.onSnack,
    this.searchQuery = '',
  });

  @override
  State<HomeMarketsView> createState() => _HomeMarketsViewState();
}

class _HomeMarketsViewState extends State<HomeMarketsView> {
  String _selectedType = 'الكل';

  final List<String> _types = const [
    'الكل',
    'سوبرماركت',
    'صيدليات',
    'مكتبات وطباعة',
    'غسل وكوي',
    'بقالة وخضار',
    'إلكترونيات',
    'مخابز وألبان',
  ];

  List<Map<String, dynamic>> get _markets {
    final backend = JeebliBackendService.instance;
    final fee = backend.defaultDeliveryFeeIqd;
    return backend.liveStores
        .where((s) {
          final sk = s.sectionKey.toUpperCase();
          final st = s.storeType.toUpperCase();
          return sk == 'SUPERMARKET' ||
              sk == 'MARKET' ||
              sk == 'GROCERY' ||
              (sk.isEmpty && st != 'RESTAURANT');
        })
        .map((s) => <String, dynamic>{
              'name': s.nameAr,
              'type': 'سوبرماركت',
              'desc': s.descriptionAr.isNotEmpty ? s.descriptionAr : s.city,
              'rating': s.ratingAvg > 0 ? s.ratingAvg.toStringAsFixed(1) : '5.0',
              'time': '20 - 35 دقيقة',
              'fee': fee == 0 ? 'مجاني' : '$fee د.ع',
              'address': s.city,
              'badge': s.isFeatured ? 'مميز' : 'جديد',
              'iconType': 'family',
              'image': s.bestImageUrl,
            })
        .toList();
  }

  void _openStorePage(Map<String, dynamic> market) {
    final iconType = market['iconType'] as String;
    final liveImg = (market['image'] as String?)?.trim() ?? '';
    final coverImg = liveImg.isNotEmpty
        ? liveImg
        : 'assets/images/store_supermarket.png';

    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StoreDetailScreen(
          name: market['name'] as String,
          category: market['type'] as String,
          description:
              '${market['desc']}. يمكنك مراسلة المتجر مباشرة لإرسال صورة أو رسالة صوتية ومعرفة الأسعار والتكاليف قبل إرسال المندوب.',
          rating: market['rating'] as String,
          deliveryTime: market['time'] as String,
          deliveryFee: (market['fee'] as String?) ?? '1,000 د.ع',
          address: (market['address'] as String?) ?? 'بغداد، الكرادة، الشارع العام',
          coverImage: coverImg,
          iconType: iconType,
        ),
      ),
    );
  }

  Widget _iconFor(String type, double sz) {
    switch (type) {
      case 'carrefour':
        return JeebliCarrefourIcon(size: sz);
      case 'pharmacy':
        return JeebliPharmacyIcon(size: sz);
      case 'elec':
        return JeebliElectronicsIcon(size: sz);
      case 'print':
        return Icon(Icons.print_rounded, size: sz * 0.82, color: JeebliColors.navyPrimary);
      case 'laundry':
        return Icon(Icons.local_laundry_service_rounded, size: sz * 0.82, color: const Color(0xFF0284C7));
      default:
        return JeebliFamilyMarketIcon(size: sz);
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = widget.searchQuery.trim();
    final filtered = _markets.where((m) {
      if (_selectedType != 'الكل' && m['type'] != _selectedType) return false;
      if (q.isNotEmpty &&
          !(m['name'] as String).contains(q) &&
          !(m['desc'] as String).contains(q)) {
        return false;
      }
      return true;
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Market Categories Filter Strip
        SizedBox(
          height: 38,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            scrollDirection: Axis.horizontal,
            itemCount: _types.length,
            separatorBuilder: (_, _) => const SizedBox(width: 8),
            itemBuilder: (context, idx) {
              final t = _types[idx];
              final sel = t == _selectedType;
              return GestureDetector(
                onTap: () => setState(() => _selectedType = t),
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
                    JeebliLocale.instance.t(t),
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

        const SizedBox(height: 11),

        // Express Grocery Banner
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: GestureDetector(
            onTap: () {
              Clipboard.setData(const ClipboardData(text: 'MARKET25'));
              widget.onSnack('تم نسخ كود الأسواق MARKET25!');
            },
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                gradient: const LinearGradient(
                  colors: [Color(0xFF064E3B), Color(0xFF047857)],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          JeebliLocale.instance.t('توصيل الأسواق الطازجة خلال 20 دقيقة'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                        SizedBox(height: 2),
                        Text(
                          JeebliLocale.instance.t('اضغط هنا لنسخ كود MARKET25 لخصم 25%'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            color: Color(0xFFD1FAE5),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: JeebliColors.yellowBright,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.shopping_basket_rounded, color: JeebliColors.navyDark, size: 22),
                  ),
                ],
              ),
            ),
          ),
        ),

        const SizedBox(height: 12),

        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  JeebliStoreHeaderIcon(size: 18),
                  SizedBox(width: 6),
                  Text(
                    JeebliLocale.instance.t('الأسواق والمتاجر'),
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
                JeebliLocale.instance.t('${filtered.length} متجر'),
                style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: JeebliColors.mutedText),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),

        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Column(
            children: filtered.map((m) {
              final iconType = m['iconType'] as String;
              final isPharmOrElec = iconType == 'pharmacy' || iconType == 'elec';
              final coverImg = isPharmOrElec
                  ? 'assets/images/store_pharmacy.png'
                  : 'assets/images/store_supermarket.png';
              final badge = m['badge'] as String;
              final isFree = badge == 'توصيل مجاني';

              return JeebliPlaceHeroCard(
                name: m['name'] as String,
                subtitle: m['desc'] as String,
                rating: m['rating'] as String,
                deliveryTime: m['time'] as String,
                deliveryFee: (m['fee'] as String?) ?? (isFree ? 'مجاني' : '1,000 د.ع'),
                isFreeDelivery: isFree,
                coverImage: coverImg,
                logoWidget: Container(
                  color: Colors.white,
                  child: Center(child: _iconFor(iconType, 38)),
                ),
                badgeText: badge,
                badgeColor: isFree ? const Color(0xFF10B981) : JeebliColors.navyDark,
                typeTag: m['type'] as String,
                isMarket: true,
                onTap: () => _openStorePage(m),
              );
            }).toList(),
          ),
        ),
      ],
    );
  }
}
