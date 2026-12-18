import 'package:flutter/foundation.dart';
import 'jeebli_backend_service.dart';

enum JeebliAiViewState {
  closed,
  expanded,
  minimized,
}

class AiRecommendationCard {
  final String name;
  final String subtitle;
  final String rating;
  final String deliveryTime;
  final String deliveryFee;
  final String image;
  final String highlight;
  final String? productName;
  final String? productPrice;
  final String? distanceText;

  const AiRecommendationCard({
    required this.name,
    required this.subtitle,
    required this.rating,
    required this.deliveryTime,
    required this.deliveryFee,
    required this.image,
    required this.highlight,
    this.productName,
    this.productPrice,
    this.distanceText,
  });
}

class AiChatMessage {
  final String id;
  final String text;
  final bool isUser;
  final DateTime timestamp;
  final List<AiRecommendationCard> recommendations;
  final List<String> quickReplies;

  const AiChatMessage({
    required this.id,
    required this.text,
    required this.isUser,
    required this.timestamp,
    this.recommendations = const [],
    this.quickReplies = const [],
  });
}

/// AI Assistant Controller backed strictly by backend AI proxy (`/api/v1/support/public/ai-assistant/`)
/// and live backend stores / CMS FAQs (zero hardcoded mock restaurants, prices, or jobs).
class JeebliAiController extends ChangeNotifier {
  JeebliAiController._() {
    _seedWelcome();
  }

  static final JeebliAiController instance =
      JeebliAiController._();

  JeebliAiViewState _viewState = JeebliAiViewState.minimized;
  bool _isTyping = false;
  final List<AiChatMessage> _messages = [];

  JeebliAiViewState get viewState => _viewState;
  bool get isTyping => _isTyping;
  List<AiChatMessage> get messages => List.unmodifiable(_messages);

  static const List<String> defaultSuggestions = [
    'ما المتاجر المتوفرة الآن؟',
    'هل توجد كوبونات خصم؟',
    'كيف أتابع طلبي؟',
  ];

  void _seedWelcome() {
    _messages.add(
      AiChatMessage(
        id: 'welcome_0',
        text:
            'مرحباً بك في مساعد جيبلي الذكي! أساعدك في البحث ضمن المتاجر الحقيقية المتوفرة حالياً والكوبونات والأسئلة الشائعة.',
        isUser: false,
        timestamp: DateTime.now(),
        quickReplies: defaultSuggestions,
      ),
    );
  }

  void openChat() {
    _viewState = JeebliAiViewState.expanded;
    notifyListeners();
  }

  void minimizeChat() {
    _viewState = JeebliAiViewState.minimized;
    notifyListeners();
  }

  void closePermanently() {
    _viewState = JeebliAiViewState.closed;
    notifyListeners();
  }

  Future<void> sendMessage(String rawText) async {
    final text = rawText.trim();
    if (text.isEmpty || _isTyping) return;

    _messages.add(
      AiChatMessage(
        id: 'u_${DateTime.now().microsecondsSinceEpoch}',
        text: text,
        isUser: true,
        timestamp: DateTime.now(),
      ),
    );
    _isTyping = true;
    notifyListeners();

    final backend = JeebliBackendService.instance;
    final liveRecs = _matchLiveStores(text, backend.liveStores);

    // 1. Try server-side AI proxy first
    final proxyReply = await backend.askAiAssistantProxy(text);
    if (proxyReply != null && proxyReply.trim().isNotEmpty) {
      _messages.add(
        AiChatMessage(
          id: 'a_${DateTime.now().microsecondsSinceEpoch}',
          text: proxyReply.trim(),
          isUser: false,
          timestamp: DateTime.now(),
          recommendations: liveRecs,
          quickReplies: defaultSuggestions,
        ),
      );
      _isTyping = false;
      notifyListeners();
      return;
    }

    // 2. Live API/CMS-only fallback (no static mock stores/prices/jobs)
    final replyText = _buildLiveFallbackReply(text, backend, liveRecs);
    _messages.add(
      AiChatMessage(
        id: 'a_${DateTime.now().microsecondsSinceEpoch}',
        text: replyText,
        isUser: false,
        timestamp: DateTime.now(),
        recommendations: liveRecs,
        quickReplies: defaultSuggestions,
      ),
    );
    _isTyping = false;
    notifyListeners();
  }

  List<AiRecommendationCard> _matchLiveStores(
    String query,
    List<LiveStoreSummary> stores,
  ) {
    final q = query.toLowerCase();
    final matched = stores.where((s) {
      if (q.contains('متاجر') || q.contains('مطاعم') || q.contains('متوفرة')) {
        return true;
      }
      return s.nameAr.toLowerCase().contains(q) ||
          s.nameEn.toLowerCase().contains(q) ||
          s.products.any((p) => p.nameAr.toLowerCase().contains(q));
    }).take(4);

    return matched
        .map(
          (s) => AiRecommendationCard(
            name: s.nameAr,
            subtitle: s.descriptionAr.isNotEmpty ? s.descriptionAr : s.city,
            rating: s.ratingAvg.toStringAsFixed(1),
            deliveryTime: '25 - 35 د',
            deliveryFee: 'حسب العنوان',
            image: s.bestImageUrl,
            highlight: '${s.products.length} منتج متاح',
          ),
        )
        .toList();
  }

  String _buildLiveFallbackReply(
    String query,
    JeebliBackendService backend,
    List<AiRecommendationCard> recs,
  ) {
    final q = query.toLowerCase();
    if (q.contains('كوبون') || q.contains('خصم') || q.contains('عرض')) {
      final coupons = backend.cmsCoupons;
      if (coupons.isEmpty) {
        return 'لا توجد كوبونات خصم نشطة حالياً في مركز العروض (CMS).';
      }
      final list = coupons.take(5).map((c) => '${c.code} (${c.discountValue}${c.discountType == 'PERCENT' ? '%' : ' د.ع'})').join(' • ');
      return 'الكوبونات النشطة حالياً من النظام:\n$list';
    }
    for (final faq in backend.cmsFaqs) {
      if (faq.questionAr.toLowerCase().contains(q) ||
          q.split(' ').any((w) => w.length > 3 && faq.questionAr.toLowerCase().contains(w))) {
        return '${faq.questionAr}\n${faq.answerAr}';
      }
    }
    if (recs.isNotEmpty) {
      return 'هذه المتاجر المتوفرة حالياً من الخادم والمطابقة لبحثك:';
    }
    return 'يمكنك تصفح المتاجر الحقيقية المتوفرة حالياً من الرئيسية أو متابعة طلباتك من تبويب «طلباتي»، أو التواصل مع الدعم عبر ${backend.hotlineNumber}.';
  }
}
