import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

/// Frequently Asked Questions screen backed exclusively by the live CMS content-bundle API.
class FaqScreen extends StatefulWidget {
  const FaqScreen({super.key});

  @override
  State<FaqScreen> createState() => _FaqScreenState();
}

class _FaqScreenState extends State<FaqScreen> {
  final TextEditingController _searchCtrl = TextEditingController();
  String _query = '';
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _loadFaqs();
  }

  Future<void> _loadFaqs() async {
    setState(() => _loading = true);
    try {
      await JeebliBackendService.instance.fetchContentBundle();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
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
        final faqs = JeebliBackendService.instance.cmsFaqs;
        final q = _query.trim().toLowerCase();
        final filtered = q.isEmpty
            ? faqs
            : faqs
                .where(
                  (f) =>
                      f.questionAr.toLowerCase().contains(q) ||
                      f.answerAr.toLowerCase().contains(q) ||
                      f.categoryAr.toLowerCase().contains(q),
                )
                .toList();

        return Scaffold(
          backgroundColor: JeebliColors.pageBg,
          appBar: AppBar(
            backgroundColor: JeebliColors.navyDark,
            foregroundColor: Colors.white,
            title: Text(
              loc.tr('الأسئلة الشائعة', 'FAQ'),
              style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
            ),
            actions: [
              IconButton(
                onPressed: _loadFaqs,
                icon: const Icon(Icons.refresh_rounded),
              ),
            ],
          ),
          body: Column(
            children: [
              Padding(
                padding: const EdgeInsets.all(14),
                child: TextField(
                  controller: _searchCtrl,
                  onChanged: (v) => setState(() => _query = v),
                  decoration: InputDecoration(
                    hintText: loc.tr('ابحث في الأسئلة الشائعة...', 'Search FAQs...'),
                    prefixIcon: const Icon(Icons.search_rounded),
                    filled: true,
                    fillColor: Colors.white,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                ),
              ),
              Expanded(
                child: _loading && faqs.isEmpty
                    ? const Center(child: CircularProgressIndicator())
                    : filtered.isEmpty
                        ? Center(
                            child: Text(
                              loc.tr(
                                'لا توجد أسئلة منشورة حالياً في مركز المحتوى.',
                                'No published FAQs available right now.',
                              ),
                              style: const TextStyle(fontFamily: 'Cairo', color: JeebliColors.subText),
                            ),
                          )
                        : RefreshIndicator(
                            onRefresh: _loadFaqs,
                            child: ListView.builder(
                              padding: const EdgeInsets.fromLTRB(14, 0, 14, 24),
                              itemCount: filtered.length,
                              itemBuilder: (context, i) {
                                final item = filtered[i];
                                return Card(
                                  margin: const EdgeInsets.only(bottom: 10),
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                  child: ExpansionTile(
                                    title: Text(
                                      item.questionAr,
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontWeight: FontWeight.w800,
                                        fontSize: 13.5,
                                      ),
                                    ),
                                    subtitle: Text(
                                      item.categoryAr,
                                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5),
                                    ),
                                    children: [
                                      Padding(
                                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                                        child: Align(
                                          alignment: AlignmentDirectional.centerStart,
                                          child: Text(
                                            item.answerAr,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 13,
                                              height: 1.6,
                                              color: JeebliColors.subText,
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
              ),
            ],
          ),
        );
      },
    );
  }
}
