import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import 'restaurant_detail_screen.dart';

/// Global Search backed exclusively by live backend stores & products (zero hardcoded mock items).
class GlobalSearchScreen extends StatefulWidget {
  final String initialQuery;

  const GlobalSearchScreen({super.key, this.initialQuery = ''});

  @override
  State<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends State<GlobalSearchScreen> {
  late final TextEditingController _searchCtrl;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _query = widget.initialQuery;
    _searchCtrl = TextEditingController(text: widget.initialQuery);
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    return ListenableBuilder(
      listenable: JeebliBackendService.instance,
      builder: (context, _) {
        final stores = JeebliBackendService.instance.liveStores;
        final q = _query.trim().toLowerCase();
        final matchedStores = q.isEmpty
            ? stores
            : stores
                .where(
                  (s) =>
                      s.nameAr.toLowerCase().contains(q) ||
                      s.nameEn.toLowerCase().contains(q) ||
                      s.products.any((p) => p.nameAr.toLowerCase().contains(q)),
                )
                .toList();

        return Scaffold(
          backgroundColor: JeebliColors.pageBg,
          appBar: AppBar(
            backgroundColor: JeebliColors.navyDark,
            foregroundColor: Colors.white,
            title: TextField(
              controller: _searchCtrl,
              autofocus: true,
              style: const TextStyle(color: Colors.white, fontFamily: 'Cairo'),
              decoration: InputDecoration(
                hintText: loc.tr('ابحث في المطاعم والمتاجر والمنتجات...', 'Search live stores & products...'),
                hintStyle: const TextStyle(color: Colors.white70, fontFamily: 'Cairo'),
                border: InputBorder.none,
              ),
              onChanged: (v) => setState(() => _query = v),
            ),
          ),
          body: matchedStores.isEmpty
              ? Center(
                  child: Text(
                    loc.tr('لا توجد نتائج مطابقة في المتاجر المتاحة حالياً.', 'No matching live stores found.'),
                    style: const TextStyle(fontFamily: 'Cairo', color: JeebliColors.subText),
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(14),
                  itemCount: matchedStores.length,
                  itemBuilder: (context, i) {
                    final st = matchedStores[i];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      child: ListTile(
                        title: Text(st.nameAr, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
                        subtitle: Text('${st.city} • ${st.products.length} منتج', style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5)),
                        trailing: const Icon(Icons.chevron_left_rounded),
                        onTap: () {
                          Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => RestaurantDetailScreen(
                                name: st.nameAr,
                                subtitle: st.descriptionAr.isNotEmpty ? st.descriptionAr : st.storeType,
                                rating: st.ratingAvg.toStringAsFixed(1),
                                deliveryTime: '25 - 35 د',
                                deliveryFee: 'حسب العنوان',
                                coverImage: st.bestImageUrl,
                                address: st.city,
                              ),
                            ),
                          );
                        },
                      ),
                    );
                  },
                ),
        );
      },
    );
  }
}
