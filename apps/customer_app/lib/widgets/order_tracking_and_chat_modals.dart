import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
// ============================================================================
// 1. نافذة مراسلة الكابتن المنبثقة (مثل دردشة AI + رسائل صوتية + بدون فقاعة)
// ============================================================================
class _CaptainMsg {
  final String id;
  final String text;
  final bool isUser;
  final bool isVoice;
  final int voiceSeconds;
  final String timeLabel;

  const _CaptainMsg({
    required this.id,
    required this.text,
    required this.isUser,
    this.isVoice = false,
    this.voiceSeconds = 0,
    required this.timeLabel,
  });
}

class CaptainChatPopupDialog extends StatefulWidget {
  final String captainName;
  final String orderId;
  final VoidCallback? onCallTap;

  const CaptainChatPopupDialog({
    super.key,
    this.captainName = 'الكابتن مصطفى كريم',
    this.orderId = '#JB-4829',
    this.onCallTap,
  });

  @override
  State<CaptainChatPopupDialog> createState() => _CaptainChatPopupDialogState();
}

class _CaptainChatPopupDialogState extends State<CaptainChatPopupDialog> {
  final TextEditingController _inputCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  final List<_CaptainMsg> _messages = [
    const _CaptainMsg(
      id: 'init_1',
      text: 'السلام عليكم، استلمت طلبك #JB-4829 من برغر لاند وأنا الآن في الطريق إليك إلى الكرادة، شارع 14.',
      isUser: false,
      timeLabel: 'الآن',
    ),
  ];

  bool _isRecording = false;
  int _recordSeconds = 0;
  Timer? _recordTimer;
  String? _playingVoiceId;
  Timer? _playTimer;

  static const List<String> _quickReplies = [
    'أنا بانتظارك عند الباب',
    'اتصل بي عند الوصول',
    'أين وصلت الآن؟',
    'شكراً لك كابتن',
  ];

  @override
  void dispose() {
    _recordTimer?.cancel();
    _playTimer?.cancel();
    _inputCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
        );
      }
    });
  }

  void _sendText([String? preset]) {
    final text = (preset ?? _inputCtrl.text).trim();
    if (text.isEmpty) return;
    if (preset == null) _inputCtrl.clear();

    setState(() {
      _messages.add(
        _CaptainMsg(
          id: 'u_${DateTime.now().microsecondsSinceEpoch}',
          text: text,
          isUser: true,
          timeLabel: 'الآن',
        ),
      );
    });
    _scrollToBottom();
    _triggerCaptainReply(text);
  }

  void _triggerCaptainReply(String userText) {
    String reply = 'تم الاستلام، سأكون عندك خلال دقائق إن شاء الله.';
    if (userText.contains('وين') || userText.contains('أين') || userText.contains('وصلت')) {
      reply = 'أنا الآن قريب من تقاطع الكرادة، باقي تقريباً 5 دقائق وأصل إليك.';
    } else if (userText.contains('الباب') || userText.contains('بانتظارك')) {
      reply = 'تمام ممتاز، لحظات وأصل عند الباب.';
    } else if (userText.contains('اتصل')) {
      reply = 'أكيد، أول ما أوصل للشارع راح أتصل بيك مباشرةً.';
    } else if (userText.contains('صوت')) {
      reply = 'سمعت رسالتك الصوتية، تمام ولا يهمك أنا قريب جداً منك.';
    }

    Future<void>.delayed(const Duration(milliseconds: 650), () {
      if (!mounted) return;
      setState(() {
        _messages.add(
          _CaptainMsg(
            id: 'c_${DateTime.now().microsecondsSinceEpoch}',
            text: reply,
            isUser: false,
            timeLabel: 'الآن',
          ),
        );
      });
      _scrollToBottom();
    });
  }

  void _startRecording() {
    _recordTimer?.cancel();
    setState(() {
      _isRecording = true;
      _recordSeconds = 1;
    });
    _recordTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_recordSeconds >= 15) {
        _sendVoice();
      } else {
        setState(() => _recordSeconds++);
      }
    });
  }

  void _cancelRecording() {
    _recordTimer?.cancel();
    setState(() {
      _isRecording = false;
      _recordSeconds = 0;
    });
  }

  void _sendVoice() {
    _recordTimer?.cancel();
    final sec = _recordSeconds < 1 ? 1 : _recordSeconds;
    setState(() {
      _isRecording = false;
      _recordSeconds = 0;
      _messages.add(
        _CaptainMsg(
          id: 'v_${DateTime.now().microsecondsSinceEpoch}',
          text: 'رسالة صوتية',
          isUser: true,
          isVoice: true,
          voiceSeconds: sec,
          timeLabel: 'الآن',
        ),
      );
    });
    _scrollToBottom();
    _triggerCaptainReply('رسالة صوتية');
  }

  void _togglePlayVoice(_CaptainMsg msg) {
    _playTimer?.cancel();
    if (_playingVoiceId == msg.id) {
      setState(() => _playingVoiceId = null);
      return;
    }
    setState(() => _playingVoiceId = msg.id);
    _playTimer = Timer(Duration(seconds: msg.voiceSeconds.clamp(2, 15)), () {
      if (mounted) setState(() => _playingVoiceId = null);
    });
  }

  String _fmtSec(int sec) => '00:${sec.toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final maxH = (media.size.height - media.padding.top - media.padding.bottom - media.viewInsets.bottom - 52)
        .clamp(340.0, 590.0);

    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 18),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: 440, maxHeight: maxH),
        child: Container(
          decoration: BoxDecoration(
            color: JeebliColors.pageBg,
            borderRadius: BorderRadius.circular(26),
            border: Border.all(
              color: JeebliColors.yellowBright.withValues(alpha: 0.7),
              width: 1.4,
            ),
            boxShadow: [
              BoxShadow(
                color: JeebliColors.navyDark.withValues(alpha: 0.30),
                blurRadius: 28,
                offset: const Offset(0, 12),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(25),
            child: Column(
              children: [
                // Branded Header with Captain Info + Close Button (NO minimize bubble!)
                Container(
                  padding: const EdgeInsets.fromLTRB(12, 12, 14, 12),
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                      begin: Alignment.topRight,
                      end: Alignment.bottomLeft,
                    ),
                  ),
                  child: Row(
                    children: [
                      Stack(
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            padding: const EdgeInsets.all(5),
                            decoration: BoxDecoration(
                              color: JeebliColors.yellowBright,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 1.5),
                            ),
                            child: Image.asset(
                              'assets/images/jeebli_bike.png',
                              fit: BoxFit.contain,
                            ),
                          ),
                          Positioned(
                            right: 0,
                            bottom: 0,
                            child: Container(
                              width: 11,
                              height: 11,
                              decoration: BoxDecoration(
                                color: const Color(0xFF10B981),
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 1.6),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              JeebliLocale.instance.t(widget.captainName),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 14.5,
                                fontWeight: FontWeight.w900,
                                color: Colors.white,
                                height: 1.15,
                              ),
                            ),
                            Text(
                              JeebliLocale.instance.t('متصل الآن • طلب ${widget.orderId}'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                color: JeebliColors.yellowLight,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (widget.onCallTap != null) ...[
                        GestureDetector(
                          onTap: widget.onCallTap,
                          child: Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: const Color(0xFF10B981),
                              borderRadius: BorderRadius.circular(11),
                            ),
                            child: const Icon(
                              Icons.call_rounded,
                              color: Colors.white,
                              size: 18,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                      ],
                      // Close Button
                      GestureDetector(
                        onTap: () => Navigator.of(context).pop(),
                        child: Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            color: JeebliColors.badgeRed.withValues(alpha: 0.90),
                            borderRadius: BorderRadius.circular(11),
                          ),
                          child: const Icon(
                            Icons.close_rounded,
                            color: Colors.white,
                            size: 19,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                // Quick Replies Strip
                Container(
                  height: 44,
                  color: Colors.white,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    itemCount: _quickReplies.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 6),
                    itemBuilder: (_, idx) {
                      final qr = _quickReplies[idx];
                      return GestureDetector(
                        onTap: () => _sendText(qr),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 11),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: JeebliColors.searchFieldBg,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: JeebliColors.cardBorder),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(qr),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyPrimary,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const Divider(height: 1, color: JeebliColors.cardBorder),

                // Messages List
                Expanded(
                  child: ListView.builder(
                    controller: _scrollCtrl,
                    physics: const BouncingScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(12, 12, 12, 10),
                    itemCount: _messages.length,
                    itemBuilder: (_, idx) {
                      final m = _messages[idx];
                      return Align(
                        alignment: m.isUser ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 9),
                          constraints: const BoxConstraints(maxWidth: 290),
                          padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
                          decoration: BoxDecoration(
                            color: m.isUser ? JeebliColors.navyDark : Colors.white,
                            borderRadius: BorderRadius.only(
                              topLeft: const Radius.circular(17),
                              topRight: const Radius.circular(17),
                              bottomLeft: Radius.circular(m.isUser ? 17 : 4),
                              bottomRight: Radius.circular(m.isUser ? 4 : 17),
                            ),
                            border: m.isUser ? null : Border.all(color: JeebliColors.cardBorder),
                          ),
                          child: m.isVoice
                              ? Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    GestureDetector(
                                      onTap: () => _togglePlayVoice(m),
                                      child: Container(
                                        width: 32,
                                        height: 32,
                                        decoration: const BoxDecoration(
                                          color: JeebliColors.yellowBright,
                                          shape: BoxShape.circle,
                                        ),
                                        child: Icon(
                                          _playingVoiceId == m.id
                                              ? Icons.pause_rounded
                                              : Icons.play_arrow_rounded,
                                          color: JeebliColors.navyDark,
                                          size: 20,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 9),
                                    Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: List.generate(
                                            10,
                                            (b) => Container(
                                              width: 3,
                                              height: (b % 3 == 0 ? 16 : (b % 2 == 0 ? 11 : 7)).toDouble(),
                                              margin: const EdgeInsets.symmetric(horizontal: 1.5),
                                              decoration: BoxDecoration(
                                                color: _playingVoiceId == m.id
                                                    ? JeebliColors.yellowBright
                                                    : Colors.white.withValues(alpha: 0.75),
                                                borderRadius: BorderRadius.circular(2),
                                              ),
                                            ),
                                          ),
                                        ),
                                        const SizedBox(height: 3),
                                        Text(
                                          JeebliLocale.instance.t('رسالة صوتية • ${_fmtSec(m.voiceSeconds)}'),
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 10,
                                            fontWeight: FontWeight.w700,
                                            color: JeebliColors.yellowLight,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                )
                              : Text(
                                  JeebliLocale.instance.t(m.text),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12.2,
                                    fontWeight: m.isUser ? FontWeight.w700 : FontWeight.w600,
                                    color: m.isUser ? Colors.white : JeebliColors.navyText,
                                    height: 1.45,
                                  ),
                                ),
                        ),
                      );
                    },
                  ),
                ),

                // Input Bar or Live Voice Recording Bar
                Container(
                  padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    border: Border(top: BorderSide(color: JeebliColors.cardBorder)),
                  ),
                  child: _isRecording
                      ? Row(
                          children: [
                            GestureDetector(
                              onTap: _cancelRecording,
                              child: Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: JeebliColors.badgeRed.withValues(alpha: 0.14),
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.delete_outline_rounded,
                                  color: JeebliColors.badgeRed,
                                  size: 20,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Container(
                              width: 10,
                              height: 10,
                              decoration: const BoxDecoration(
                                color: JeebliColors.badgeRed,
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                JeebliLocale.instance.t('جاري تسجيل صوتك... ${_fmtSec(_recordSeconds)} / 00:15'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                            ),
                            GestureDetector(
                              onTap: _sendVoice,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                                decoration: BoxDecoration(
                                  color: JeebliColors.yellowBright,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: Text(
                                  JeebliLocale.instance.t('إرسال'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyDark,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        )
                      : Row(
                          children: [
                            // Voice Record Button
                            GestureDetector(
                              onTap: _startRecording,
                              child: Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                  color: JeebliColors.navyDark,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.mic_rounded,
                                  color: JeebliColors.yellowBright,
                                  size: 20,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 12),
                                decoration: BoxDecoration(
                                  color: JeebliColors.searchFieldBg,
                                  borderRadius: BorderRadius.circular(20),
                                  border: Border.all(color: JeebliColors.cardBorder),
                                ),
                                child: TextField(
                                  controller: _inputCtrl,
                                  textInputAction: TextInputAction.send,
                                  onSubmitted: (_) => _sendText(),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: JeebliColors.navyText,
                                  ),
                                  decoration: InputDecoration(
                                    hintText: JeebliLocale.instance.tn('اكتب رسالة للكابتن...'),
                                    hintStyle: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      color: JeebliColors.mutedText,
                                    ),
                                    border: InputBorder.none,
                                    isDense: true,
                                    contentPadding: EdgeInsets.symmetric(vertical: 10),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            GestureDetector(
                              onTap: () => _sendText(),
                              child: Container(
                                width: 40,
                                height: 40,
                                decoration: const BoxDecoration(
                                  color: JeebliColors.yellowBright,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.send_rounded,
                                  color: JeebliColors.navyDark,
                                  size: 19,
                                ),
                              ),
                            ),
                          ],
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

// ============================================================================
// 2. نافذة تفاصيل الطلب بتصميم احترافي مطوّر
// ============================================================================
class EnhancedOrderDetailsSheet extends StatelessWidget {
  const EnhancedOrderDetailsSheet({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          physics: const BouncingScrollPhysics(),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Navy-Gold Branded Header
              Container(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 44,
                      height: 4,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.35),
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Container(
                          width: 46,
                          height: 46,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: JeebliColors.yellowBright, width: 1.8),
                          ),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(12),
                            child: Image.asset(
                              'assets/images/food_burger.png',
                              fit: BoxFit.cover,
                            ),
                          ),
                        ),
                        const SizedBox(width: 11),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                JeebliLocale.instance.t('تفاصيل الطلب #JB-4829'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 16,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                ),
                              ),
                              Text(
                                JeebliLocale.instance.t('برغر لاند • الكرادة، شارع 14'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                  color: JeebliColors.yellowLight,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFF10B981),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            JeebliLocale.instance.t('في الطريق'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),

              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Delivery & Payment Meta Chips
                    Row(
                      children: [
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: JeebliColors.pageBg,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: JeebliColors.cardBorder),
                            ),
                            child: Row(
                              children: [
                                Icon(Icons.payments_rounded, size: 18, color: JeebliColors.navyPrimary),
                                SizedBox(width: 7),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        JeebliLocale.instance.t('طريقة الدفع'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10,
                                          color: JeebliColors.mutedText,
                                        ),
                                      ),
                                      Text(
                                        JeebliLocale.instance.t('نقداً عند الاستلام'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w800,
                                          color: JeebliColors.navyText,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: JeebliColors.pageBg,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: JeebliColors.cardBorder),
                            ),
                            child: Row(
                              children: [
                                Icon(Icons.access_time_filled_rounded, size: 18, color: JeebliColors.yellowDeep),
                                SizedBox(width: 7),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        JeebliLocale.instance.t('الوقت المتوقع'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10,
                                          color: JeebliColors.mutedText,
                                        ),
                                      ),
                                      Text(
                                        JeebliLocale.instance.t('خلال 12 دقيقة'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w800,
                                          color: JeebliColors.navyText,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),

                    const SizedBox(height: 14),

                    // Itemized Receipt Card
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            JeebliLocale.instance.t('الأصناف المطلوبة'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 13,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.navyText,
                            ),
                          ),
                          SizedBox(height: 10),
                          _OrderDetailLine(
                            qty: '2×',
                            title: 'دبل تشيز برغر كلاسيك',
                            price: '12,000 د.ع',
                          ),
                          _OrderDetailLine(
                            qty: '1×',
                            title: 'بطاطا مقرمشة كبيرة',
                            price: '2,500 د.ع',
                          ),
                          _OrderDetailLine(
                            qty: '1×',
                            title: 'كولا باردة',
                            price: '1,000 د.ع',
                          ),
                          Divider(height: 18, color: JeebliColors.cardBorder),
                          _OrderDetailLine(
                            qty: '',
                            title: 'أجور التوصيل (الكرادة)',
                            price: '1,000 د.ع',
                            muted: true,
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Total Highlight Banner
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
                      decoration: BoxDecoration(
                        color: JeebliColors.navyDark,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            JeebliLocale.instance.t('الإجمالي للدفع'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t('16,500 د.ع'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 16.5,
                              fontWeight: FontWeight.w900,
                              color: JeebliColors.yellowBright,
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 12),
                    ElevatedButton(
                      onPressed: () => Navigator.of(context).pop(),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: JeebliColors.yellowBright,
                        foregroundColor: JeebliColors.navyDark,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: Text(
                        JeebliLocale.instance.t('إغلاق'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14,
                          fontWeight: FontWeight.w900,
                        ),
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

class _OrderDetailLine extends StatelessWidget {
  final String qty;
  final String title;
  final String price;
  final bool muted;

  const _OrderDetailLine({
    required this.qty,
    required this.title,
    required this.price,
    this.muted = false,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4.5),
      child: Row(
        children: [
          if (qty.isNotEmpty) ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
              decoration: BoxDecoration(
                color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                JeebliLocale.instance.t(qty),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 11,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyDark,
                ),
              ),
            ),
            const SizedBox(width: 8),
          ],
          Expanded(
            child: Text(
              JeebliLocale.instance.t(title),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 12.5,
                fontWeight: muted ? FontWeight.w600 : FontWeight.w800,
                color: muted ? JeebliColors.subText : JeebliColors.navyText,
              ),
            ),
          ),
          Text(
            JeebliLocale.instance.t(price),
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12.5,
              fontWeight: FontWeight.w900,
              color: muted ? JeebliColors.subText : JeebliColors.navyPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

// ============================================================================
// 3. صفحة تتبع المندوب المباشر والحي بملء الشاشة على خرائط كوكل بأيقونة دراجة جيبلي
// ============================================================================
class LiveCaptainTrackingSheet extends StatefulWidget {
  final VoidCallback onOpenChat;
  final VoidCallback? onCallCaptain;
  final VoidCallback? onOpenOrderDetails;

  const LiveCaptainTrackingSheet({
    super.key,
    required this.onOpenChat,
    this.onCallCaptain,
    this.onOpenOrderDetails,
  });

  @override
  State<LiveCaptainTrackingSheet> createState() => _LiveCaptainTrackingSheetState();
}

class _LiveCaptainTrackingSheetState extends State<LiveCaptainTrackingSheet> {
  final MapController _mapCtrl = MapController();

  // Real Baghdad Karrada road-following route (OSRM street geometry):
  // Burger Land -> Karrada main road -> Kahramana -> Arasat -> Street 14 Customer Home
  static const List<LatLng> _routePoints = [
    LatLng(33.308034, 44.421266),
    LatLng(33.308115, 44.420855),
    LatLng(33.308134, 44.420759),
    LatLng(33.308821, 44.420604),
    LatLng(33.309187, 44.420508),
    LatLng(33.309456, 44.420437),
    LatLng(33.309861, 44.42032),
    LatLng(33.310254, 44.420206),
    LatLng(33.310441, 44.42015),
    LatLng(33.310627, 44.420087),
    LatLng(33.310817, 44.420018),
    LatLng(33.31105, 44.421077),
    LatLng(33.311341, 44.422374),
    LatLng(33.311676, 44.423796),
    LatLng(33.311621, 44.423829),
    LatLng(33.31154, 44.423869),
    LatLng(33.311457, 44.423899),
    LatLng(33.311415, 44.423915),
    LatLng(33.311355, 44.423938),
    LatLng(33.311308, 44.423957),
    LatLng(33.311262, 44.423988),
    LatLng(33.311226, 44.424032),
    LatLng(33.311202, 44.424087),
    LatLng(33.31119, 44.424131),
    LatLng(33.311183, 44.424191),
    LatLng(33.311134, 44.424293),
    LatLng(33.311058, 44.424408),
    LatLng(33.310927, 44.424547),
    LatLng(33.310495, 44.424986),
    LatLng(33.309752, 44.425801),
    LatLng(33.308953, 44.426626),
    LatLng(33.308452, 44.427142),
    LatLng(33.308435, 44.427159),
    LatLng(33.308266, 44.427326),
    LatLng(33.308163, 44.427432),
    LatLng(33.308028, 44.427574),
    LatLng(33.307805, 44.427809),
    LatLng(33.307298, 44.428358),
    LatLng(33.307009, 44.428652),
    LatLng(33.306831, 44.428832),
    LatLng(33.306443, 44.429233),
    LatLng(33.30614, 44.429561),
    LatLng(33.305703, 44.430014),
    LatLng(33.305291, 44.430426),
    LatLng(33.304916, 44.430808),
    LatLng(33.304811, 44.430913),
    LatLng(33.304748, 44.430964),
    LatLng(33.30468, 44.431007),
    LatLng(33.304572, 44.43107),
    LatLng(33.304469, 44.431146),
    LatLng(33.304383, 44.431222),
    LatLng(33.304289, 44.431314),
    LatLng(33.304206, 44.431415),
    LatLng(33.304175, 44.431459),
    LatLng(33.30415, 44.431508),
    LatLng(33.304131, 44.431562),
    LatLng(33.304074, 44.43159),
    LatLng(33.303478, 44.431881),
    LatLng(33.303041, 44.432083),
    LatLng(33.302429, 44.432367),
    LatLng(33.301918, 44.432603),
    LatLng(33.301502, 44.432799),
    LatLng(33.301073, 44.432995),
    LatLng(33.299948, 44.433516),
    LatLng(33.299301, 44.433816),
    LatLng(33.299021, 44.433946),
    LatLng(33.298918, 44.433999),
    LatLng(33.298865, 44.434026),
    LatLng(33.298608, 44.434161),
    LatLng(33.298522, 44.43421),
    LatLng(33.296715, 44.435026),
    LatLng(33.296382, 44.434218),
    LatLng(33.296103, 44.433515),
    LatLng(33.297401, 44.432803),
  ];

  // Precomputed cumulative distances for constant-speed road following
  late final List<double> _cumDist = _buildCumDist();
  double get _totalDist => _cumDist.last;

  static List<double> _buildCumDist() {
    final res = <double>[0.0];
    double acc = 0.0;
    for (int i = 1; i < _routePoints.length; i++) {
      final dLat = _routePoints[i].latitude - _routePoints[i - 1].latitude;
      final dLng = _routePoints[i].longitude - _routePoints[i - 1].longitude;
      acc += math.sqrt(dLat * dLat + dLng * dLng);
      res.add(acc);
    }
    return res;
  }

  double _progress = 0.28; // 0.0 -> 1.0 along the real road
  double _zoom = 15.6;
  bool _followCaptain = true;
  Timer? _liveTimer;

  @override
  void initState() {
    super.initState();
    // Smooth live movement simulation along the real Google Maps streets
    _liveTimer = Timer.periodic(const Duration(milliseconds: 120), (_) {
      if (!mounted) return;
      setState(() {
        _progress += 0.0022;
        if (_progress >= 1.0) {
          _progress = 0.06;
        }
      });
      if (_followCaptain) {
        try {
          _mapCtrl.move(_currentCaptainLatLng, _zoom);
        } catch (_) {}
      }
    });
  }

  @override
  void dispose() {
    _liveTimer?.cancel();
    super.dispose();
  }

  (LatLng pos, int segIdx, bool facingLeft) _sampleRoute() {
    final targetDist = _progress.clamp(0.0, 1.0) * _totalDist;
    int idx = 0;
    for (int i = 0; i < _cumDist.length - 1; i++) {
      if (targetDist >= _cumDist[i] && targetDist <= _cumDist[i + 1]) {
        idx = i;
        break;
      }
    }
    final segLen = math.max(1e-9, _cumDist[idx + 1] - _cumDist[idx]);
    final t = ((targetDist - _cumDist[idx]) / segLen).clamp(0.0, 1.0);
    final p1 = _routePoints[idx];
    final p2 = _routePoints[idx + 1];
    final pos = LatLng(
      p1.latitude + (p2.latitude - p1.latitude) * t,
      p1.longitude + (p2.longitude - p1.longitude) * t,
    );
    final facingLeft = (p2.longitude - p1.longitude) < 0;
    return (pos, idx, facingLeft);
  }

  LatLng get _currentCaptainLatLng => _sampleRoute().$1;

  bool get _captainFacingLeft => _sampleRoute().$3;

  List<LatLng> get _completedPath {
    final sample = _sampleRoute();
    return [
      ..._routePoints.sublist(0, sample.$2 + 1),
      sample.$1,
    ];
  }

  double get _remainingKm => math.max(0.1, (1.0 - _progress) * 1.9);
  int get _etaMinutes => math.max(1, ((1.0 - _progress) * 14).ceil());

  void _zoomBy(double delta) {
    final next = (_zoom + delta).clamp(12.5, 18.0);
    setState(() => _zoom = next);
    try {
      _mapCtrl.move(_currentCaptainLatLng, _zoom);
    } catch (_) {}
  }

  void _centerOnCaptain() {
    setState(() => _followCaptain = true);
    try {
      _mapCtrl.move(_currentCaptainLatLng, _zoom);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final captainPos = _currentCaptainLatLng;
    final pct = (_progress.clamp(0.0, 1.0) * 100).round();

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // Branded Navy-Gold Full-Screen Top Header
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(24)),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 14),
                child: Row(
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
                        child: const Icon(
                          Icons.arrow_back_rounded,
                          size: 20,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Container(
                      width: 10,
                      height: 10,
                      decoration: const BoxDecoration(
                        color: Color(0xFF10B981),
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            loc.tr('تتبع المندوب مباشرة', 'Live Courier Tracking'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            loc.tr(
                              'طلب #JB-4829 • برغر لاند',
                              'Order #JB-4829 • Burger Land',
                            ),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.2,
                              color: Color(0xFFCBD5E1),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        JeebliLocale.instance.t('يصل خلال $_etaMinutes د'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyDark,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

            // Large Live Google Maps View
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(22),
                  child: Stack(
                    children: [
                      FlutterMap(
                        mapController: _mapCtrl,
                        options: MapOptions(
                          initialCenter: captainPos,
                          initialZoom: _zoom,
                          minZoom: 12.0,
                          maxZoom: 18.5,
                          onPositionChanged: (pos, hasGesture) {
                            if (hasGesture && _followCaptain) {
                              setState(() => _followCaptain = false);
                            }
                          },
                        ),
                        children: [
                          // Real Arabic Google Maps Tiles
                          TileLayer(
                            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                            userAgentPackageName: 'iq.jeebli.customer',
                            userAgentPackageName: 'com.jeebli.customer_app',
                          ),

                          // Full Remaining Route + Completed Golden Trail
                          PolylineLayer(
                            polylines: [
                              Polyline(
                                points: _routePoints,
                                strokeWidth: 6,
                                color: JeebliColors.navyPrimary.withValues(alpha: 0.78),
                              ),
                              Polyline(
                                points: _completedPath,
                                strokeWidth: 6,
                                color: JeebliColors.yellowBright,
                              ),
                            ],
                          ),

                          // Restaurant, Customer Home & Live Moving Jeebli Bike Markers
                          MarkerLayer(
                            markers: [
                              // Restaurant Start Pin
                              Marker(
                                point: _routePoints.first,
                                width: 108,
                                height: 42,
                                child: const _LiveMapBadge(
                                  icon: Icons.storefront_rounded,
                                  label: 'برغر لاند',
                                  bg: JeebliColors.navyDark,
                                  fg: JeebliColors.yellowBright,
                                ),
                              ),
                              // Customer Destination Pin
                              Marker(
                                point: _routePoints.last,
                                width: 122,
                                height: 42,
                                child: const _LiveMapBadge(
                                  icon: Icons.home_rounded,
                                  label: 'موقعك (الكرادة)',
                                  bg: Color(0xFF10B981),
                                  fg: Colors.white,
                                ),
                              ),
                              // Live Moving Jeebli Motorcycle Marker (compact, NO circle, faces road direction)
                              Marker(
                                point: captainPos,
                                width: 42,
                                height: 42,
                                child: Stack(
                                  alignment: Alignment.center,
                                  children: [
                                    // Subtle ground shadow under tires
                                    Positioned(
                                      bottom: 4,
                                      child: Container(
                                        width: 24,
                                        height: 6,
                                        decoration: BoxDecoration(
                                          color: Colors.black.withValues(alpha: 0.25),
                                          borderRadius: BorderRadius.circular(10),
                                        ),
                                      ),
                                    ),
                                    Transform(
                                      alignment: Alignment.center,
                                      transform: Matrix4.diagonal3Values(
                                        _captainFacingLeft ? -1.0 : 1.0,
                                        1.0,
                                        1.0,
                                      ),
                                      child: Image.asset(
                                        'assets/images/jeebli_bike.png',
                                        width: 34,
                                        height: 34,
                                        fit: BoxFit.contain,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),

                      // Top Live Status Pill over Map
                      Positioned(
                        top: 12,
                        right: 12,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
                          decoration: BoxDecoration(
                            color: JeebliColors.navyDark.withValues(alpha: 0.90),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: JeebliColors.yellowBright.withValues(alpha: 0.7),
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: const BoxDecoration(
                                  color: Color(0xFF10B981),
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                JeebliLocale.instance.t('تتبع حي • متبقي ${_remainingKm.toStringAsFixed(1)} كم'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                      // Map Controls (Zoom In, Zoom Out, Recenter on Captain)
                      Positioned(
                        left: 12,
                        bottom: 14,
                        child: Column(
                          children: [
                            _MapControlBtn(
                              icon: Icons.add_rounded,
                              onTap: () => _zoomBy(0.8),
                            ),
                            const SizedBox(height: 7),
                            _MapControlBtn(
                              icon: Icons.remove_rounded,
                              onTap: () => _zoomBy(-0.8),
                            ),
                            const SizedBox(height: 7),
                            _MapControlBtn(
                              icon: Icons.my_location_rounded,
                              active: _followCaptain,
                              onTap: _centerOnCaptain,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // Detailed Full-Page Tracking Panel (Progress + Captain + Route + Order Summary)
            SafeArea(
              top: false,
              child: Container(
                margin: const EdgeInsets.fromLTRB(12, 10, 12, 12),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: JeebliColors.cardBorder),
                  boxShadow: [
                    BoxShadow(
                      color: JeebliColors.navyDark.withValues(alpha: 0.08),
                      blurRadius: 16,
                      offset: const Offset(0, -2),
                    ),
                  ],
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // 1. Live Delivery Progress Strip
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          loc.tr('حالة التوصيل المباشرة', 'Live Delivery Status'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.mutedText,
                          ),
                        ),
                        Text(
                          loc.tr('تم قطع $pct% من المسار', '$pct% of route completed'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11.5,
                            fontWeight: FontWeight.w900,
                            color: Color(0xFF15803D),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: LinearProgressIndicator(
                        value: _progress.clamp(0.0, 1.0),
                        minHeight: 7,
                        backgroundColor: JeebliColors.searchFieldBg,
                        valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFF10B981)),
                      ),
                    ),
                    const SizedBox(height: 12),

                    // 2. Captain Details + Chat & Call Buttons
                    Container(
                      padding: const EdgeInsets.all(11),
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 46,
                            height: 46,
                            padding: const EdgeInsets.all(5),
                            decoration: BoxDecoration(
                              color: JeebliColors.yellowBright,
                              shape: BoxShape.circle,
                              border: Border.all(color: JeebliColors.navyDark, width: 1.8),
                            ),
                            child: Image.asset(
                              'assets/images/jeebli_bike.png',
                              fit: BoxFit.contain,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        JeebliLocale.instance.t('الكابتن مصطفى كريم'),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w900,
                                          color: JeebliColors.navyText,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 6,
                                        vertical: 1,
                                      ),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFFEF3C7),
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: const Text(
                                        '4.9 ★',
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w900,
                                          color: JeebliColors.navyDark,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                Text(
                                  JeebliLocale.instance.t(
                                    'على بُعد ${_remainingKm.toStringAsFixed(1)} كم من الكرادة، شارع 14',
                                  ),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: JeebliColors.subText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 6),
                          // Call Button
                          InkWell(
                            onTap: () {
                              if (widget.onCallCaptain != null) {
                                widget.onCallCaptain!();
                              } else {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                      JeebliLocale.instance.t(
                                        'جاري الاتصال بالكابتن مصطفى كريم...',
                                      ),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    backgroundColor: JeebliColors.navyDark,
                                    behavior: SnackBarBehavior.floating,
                                  ),
                                );
                              }
                            },
                            borderRadius: BorderRadius.circular(12),
                            child: Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                color: const Color(0xFFDCFCE7),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.call_rounded,
                                color: Color(0xFF15803D),
                                size: 19,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          // Chat Button
                          InkWell(
                            onTap: widget.onOpenChat,
                            borderRadius: BorderRadius.circular(12),
                            child: Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                color: JeebliColors.navyDark,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.chat_bubble_rounded,
                                color: JeebliColors.yellowBright,
                                size: 18,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),

                    // 3. Route & Order Meta Row
                    Row(
                      children: [
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: JeebliColors.cardBorder),
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.payments_rounded,
                                  size: 16,
                                  color: JeebliColors.navyPrimary,
                                ),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    loc.tr(
                                      '16,500 د.ع • نقداً',
                                      '16,500 IQD • Cash',
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        if (widget.onOpenOrderDetails != null)
                          OutlinedButton.icon(
                            onPressed: widget.onOpenOrderDetails,
                            icon: const Icon(Icons.receipt_long_rounded, size: 16),
                            label: Text(
                              loc.tr('تفاصيل الطلب', 'Order Details'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: JeebliColors.navyDark,
                              side: const BorderSide(color: JeebliColors.cardBorder),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 9,
                              ),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
    );
  }
}

class _LiveMapBadge extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color bg;
  final Color fg;

  const _LiveMapBadge({
    required this.icon,
    required this.label,
    required this.bg,
    required this.fg,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: Colors.white, width: 1.5),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.22),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 4),
            Text(
              JeebliLocale.instance.t(label),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 10,
                fontWeight: FontWeight.w800,
                color: fg,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MapControlBtn extends StatelessWidget {
  final IconData icon;
  final bool active;
  final VoidCallback onTap;

  const _MapControlBtn({
    required this.icon,
    this.active = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 38,
        height: 38,
        decoration: BoxDecoration(
          color: active ? JeebliColors.navyDark : Colors.white,
          shape: BoxShape.circle,
          border: Border.all(
            color: active ? JeebliColors.yellowBright : JeebliColors.cardBorder,
            width: 1.4,
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.16),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Icon(
          icon,
          size: 20,
          color: active ? JeebliColors.yellowBright : JeebliColors.navyDark,
        ),
      ),
    );
  }
}
