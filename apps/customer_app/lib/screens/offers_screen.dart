import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';

/// Live Offers & Coupons screen backed exclusively by CMS content-bundle API.
class OffersScreen extends StatefulWidget {
  const OffersScreen({super.key});

  @override
  State<OffersScreen> createState() => _OffersScreenState();
}

class _OffersScreenState extends State<OffersScreen> {
  @override
  void initState() {
    super.initState();
    JeebliBackendService.instance.fetchContentBundle();
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final topPad = MediaQuery.of(context).padding.top;
    return ListenableBuilder(
      listenable: JeebliBackendService.instance,
      builder: (context, _) {
        final backend = JeebliBackendService.instance;
        final coupons = backend.cmsCoupons;
        final slides = backend.promoSlides;

        return Scaffold(
          backgroundColor: JeebliColors.pageBg,
          body: Column(
            children: [
              Stack(
                children: [
                  CustomPaint(
                    size: Size(MediaQuery.of(context).size.width, topPad + 92),
                    painter: SubpageWaveHeaderPainter(),
                  ),
                  Positioned(
                    top: topPad + 16,
                    left: 16,
                    right: 16,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          loc.tr('العروض والكوبونات', 'Offers & Coupons'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 19,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                          ),
                        ),
                        IconButton(
                          onPressed: () => backend.fetchContentBundle(),
                          icon: const Icon(Icons.refresh_rounded, color: JeebliColors.yellowBright),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              Expanded(
                child: coupons.isEmpty && slides.isEmpty
                    ? Center(
                        child: Text(
                          loc.tr('لا توجد عروض أو كوبونات نشطة حالياً.', 'No active offers or coupons right now.'),
                          style: const TextStyle(fontFamily: 'Cairo', color: JeebliColors.subText),
                        ),
                      )
                    : ListView(
                        padding: const EdgeInsets.fromLTRB(16, 10, 16, 90),
                        children: [
                          if (coupons.isNotEmpty) ...[
                            Text(
                              loc.tr('أكواد الخصم النشطة', 'Active Promo Codes'),
                              style: const TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w900),
                            ),
                            const SizedBox(height: 8),
                            ...coupons.map(
                              (c) => Card(
                                margin: const EdgeInsets.only(bottom: 10),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                child: ListTile(
                                  title: Text(c.code, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900)),
                                  subtitle: Text(
                                    c.discountType == 'PERCENT'
                                        ? 'خصم ${c.discountValue}% (أدنى طلب: ${c.minOrderIqd} د.ع)'
                                        : 'خصم ${c.discountValue} د.ع (أدنى طلب: ${c.minOrderIqd} د.ع)',
                                    style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5),
                                  ),
                                  trailing: TextButton(
                                    onPressed: () {
                                      Clipboard.setData(ClipboardData(text: c.code));
                                      ScaffoldMessenger.of(context).showSnackBar(
                                        SnackBar(content: Text('تم نسخ الكود ${c.code}')),
                                      );
                                    },
                                    child: const Text('نسخ', style: TextStyle(fontFamily: 'Cairo')),
                                  ),
                                ),
                              ),
                            ),
                          ],
                          if (slides.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            Text(
                              loc.tr('العروض الترويجية', 'Promotions'),
                              style: const TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w900),
                            ),
                            const SizedBox(height: 8),
                            ...slides.map(
                              (s) => Card(
                                margin: const EdgeInsets.only(bottom: 10),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                child: ListTile(
                                  title: Text(s.titleAr.isNotEmpty ? s.titleAr : 'عرض جيبلي', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
                                  subtitle: s.subtitleAr.isNotEmpty ? Text(s.subtitleAr, style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5)) : null,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
              ),
            ],
          ),
        );
      },
    );
  }
}
