import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../screens/restaurant_detail_screen.dart';
import '../services/jeebli_ai_assistant.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
class JeebliAiChatOverlay extends StatefulWidget {
  const JeebliAiChatOverlay({super.key});

  @override
  State<JeebliAiChatOverlay> createState() => _JeebliAiChatOverlayState();
}

class _JeebliAiChatOverlayState extends State<JeebliAiChatOverlay> {
  final JeebliAiController _ai = JeebliAiController.instance;
  final TextEditingController _inputCtrl = TextEditingController();
  final ScrollController _msgScrollCtrl = ScrollController();

  // High-speed 1:1 finger tracking via ValueNotifier (zero full-tree rebuilds while dragging!)
  final ValueNotifier<Offset?> _bubblePos = ValueNotifier<Offset?>(null);
  final ValueNotifier<bool> _isDragging = ValueNotifier<bool>(false);
  final ValueNotifier<bool> _isOverCloseZone = ValueNotifier<bool>(false);

  int _lastMsgCount = 0;

  @override
  void initState() {
    super.initState();
    _ai.addListener(_onAiChanged);
    _lastMsgCount = _ai.messages.length;
  }

  @override
  void dispose() {
    _ai.removeListener(_onAiChanged);
    _inputCtrl.dispose();
    _msgScrollCtrl.dispose();
    _bubblePos.dispose();
    _isDragging.dispose();
    _isOverCloseZone.dispose();
    super.dispose();
  }

  void _onAiChanged() {
    if (!mounted) return;
    // Reset floating bubble position whenever closed so next open starts at right-middle
    if (_ai.viewState == JeebliAiViewState.closed) {
      _bubblePos.value = null;
      _isDragging.value = false;
      _isOverCloseZone.value = false;
    }
    setState(() {});
    if (_ai.viewState == JeebliAiViewState.expanded &&
        _ai.messages.length != _lastMsgCount) {
      _lastMsgCount = _ai.messages.length;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_msgScrollCtrl.hasClients) {
          _msgScrollCtrl.animateTo(
            _msgScrollCtrl.position.maxScrollExtent,
            duration: const Duration(milliseconds: 240),
            curve: Curves.easeOutCubic,
          );
        }
      });
    }
  }

  void _send([String? preset]) {
    final text = (preset ?? _inputCtrl.text).trim();
    if (text.isEmpty) return;
    if (preset == null) _inputCtrl.clear();
    _ai.sendMessage(text);
  }

  void _openRecommendedRestaurant(AiRecommendationCard rec) {
    _ai.minimizeChat();
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => RestaurantDetailScreen(
          name: rec.name,
          subtitle: rec.subtitle,
          rating: rec.rating,
          deliveryTime: rec.deliveryTime,
          deliveryFee: rec.deliveryFee,
          coverImage: rec.image,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = _ai.viewState;
    if (state == JeebliAiViewState.closed) {
      return const SizedBox.shrink();
    }

    final media = MediaQuery.of(context);
    final size = media.size;
    final topPad = media.padding.top;
    final bottomPad = media.padding.bottom;
    final keyboardInset = media.viewInsets.bottom;

    // ==================== MINIMIZED FAST-DRAG FLOATING BUBBLE ====================
    if (state == JeebliAiViewState.minimized) {
      const double bubbleSize = 54;
      const double closeTargetSize = 58;

      final minX = 8.0;
      final maxX = math.max(minX, size.width - bubbleSize - 8.0);
      final minY = topPad + 10.0;
      final maxY = math.max(minY, size.height - bottomPad - bubbleSize - 16.0);

      // Default starting position: right-middle of the screen
      _bubblePos.value ??= Offset(
        maxX - 4,
        ((size.height - bubbleSize) * 0.46).clamp(minY, maxY),
      );

      // Bottom-center close target center point
      final closeCenter = Offset(
        size.width / 2,
        size.height - bottomPad - 58,
      );

      return Positioned.fill(
        child: Stack(
          children: [
            // 1. Bottom-Center Close Drop Zone (visible while dragging the bubble)
            ValueListenableBuilder<bool>(
              valueListenable: _isDragging,
              builder: (_, dragging, _) {
                return ValueListenableBuilder<bool>(
                  valueListenable: _isOverCloseZone,
                  builder: (_, overClose, _) {
                    return Positioned(
                      left: 0,
                      right: 0,
                      bottom: bottomPad + 24,
                      child: IgnorePointer(
                        child: AnimatedOpacity(
                          duration: const Duration(milliseconds: 140),
                          opacity: dragging ? 1.0 : 0.0,
                          child: AnimatedSlide(
                            duration: const Duration(milliseconds: 160),
                            curve: Curves.easeOutCubic,
                            offset: dragging ? Offset.zero : const Offset(0, 0.8),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                AnimatedScale(
                                  duration: const Duration(milliseconds: 130),
                                  scale: overClose ? 1.22 : 1.0,
                                  child: Container(
                                    width: closeTargetSize,
                                    height: closeTargetSize,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: overClose
                                          ? JeebliColors.badgeRed
                                          : JeebliColors.navyDark.withValues(alpha: 0.88),
                                      border: Border.all(
                                        color: overClose
                                            ? Colors.white
                                            : Colors.white.withValues(alpha: 0.75),
                                        width: 2.2,
                                      ),
                                      boxShadow: [
                                        BoxShadow(
                                          color: (overClose
                                                  ? JeebliColors.badgeRed
                                                  : JeebliColors.navyDark)
                                              .withValues(alpha: 0.42),
                                          blurRadius: overClose ? 20 : 12,
                                          offset: const Offset(0, 4),
                                        ),
                                      ],
                                    ),
                                    child: const Icon(
                                      Icons.close_rounded,
                                      color: Colors.white,
                                      size: 28,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 3,
                                  ),
                                  decoration: BoxDecoration(
                                    color: JeebliColors.navyDark.withValues(alpha: 0.82),
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t(overClose ? 'اترك للإغلاق' : 'اسحب هنا للإغلاق'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                );
              },
            ),

            // 2. Ultra-Responsive 1:1 Draggable AI Bubble
            ValueListenableBuilder<Offset?>(
              valueListenable: _bubblePos,
              builder: (_, pos, _) {
                final current = pos ?? Offset(maxX - 6, minY + 120);
                final clampedX = current.dx.clamp(minX, maxX);
                final clampedY = current.dy.clamp(minY, maxY);

                return Positioned(
                  left: clampedX,
                  top: clampedY,
                  child: Material(
                    color: Colors.transparent,
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: _ai.openChat,
                      onPanStart: (_) {
                        _isDragging.value = true;
                        _isOverCloseZone.value = false;
                      },
                      onPanUpdate: (details) {
                        // Direct 1:1 instant tracking with zero animation lag
                        final nextX = (details.globalPosition.dx - bubbleSize / 2)
                            .clamp(minX, maxX);
                        final nextY = (details.globalPosition.dy - bubbleSize / 2)
                            .clamp(minY, maxY);
                        _bubblePos.value = Offset(nextX, nextY);

                        final bubbleCenter = Offset(
                          nextX + bubbleSize / 2,
                          nextY + bubbleSize / 2,
                        );
                        final dist = (bubbleCenter - closeCenter).distance;
                        final nearClose = dist < 74;
                        if (nearClose != _isOverCloseZone.value) {
                          _isOverCloseZone.value = nearClose;
                          if (nearClose) {
                            HapticFeedback.mediumImpact();
                          }
                        }
                      },
                      onPanEnd: (_) {
                        final shouldClose = _isOverCloseZone.value;
                        _isDragging.value = false;
                        _isOverCloseZone.value = false;
                        if (shouldClose) {
                          _bubblePos.value = null;
                          _ai.closePermanently();
                        }
                      },
                      onPanCancel: () {
                        _isDragging.value = false;
                        _isOverCloseZone.value = false;
                      },
                      child: ValueListenableBuilder<bool>(
                        valueListenable: _isOverCloseZone,
                        builder: (_, overClose, _) {
                          return AnimatedScale(
                            duration: const Duration(milliseconds: 110),
                            scale: overClose ? 0.86 : 1.0,
                            child: Container(
                              width: bubbleSize,
                              height: bubbleSize,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                gradient: LinearGradient(
                                  colors: overClose
                                      ? const [JeebliColors.badgeRed, Color(0xFFB91C1C)]
                                      : const [JeebliColors.navyPrimary, JeebliColors.navyDark],
                                  begin: Alignment.topLeft,
                                  end: Alignment.bottomRight,
                                ),
                                border: Border.all(
                                  color: overClose ? Colors.white : JeebliColors.yellowBright,
                                  width: 2.2,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: JeebliColors.navyDark.withValues(alpha: 0.36),
                                    blurRadius: 14,
                                    offset: const Offset(0, 5),
                                  ),
                                ],
                              ),
                              child: Center(
                                child: Text(
                                  'AI',
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 18,
                                    fontWeight: FontWeight.w900,
                                    letterSpacing: 0.8,
                                    color: overClose ? Colors.white : JeebliColors.yellowBright,
                                    height: 1.0,
                                  ),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      );
    }

    // ==================== EXPANDED POPUP CHAT WINDOW ====================
    final popupMaxHeight = (size.height - topPad - bottomPad - keyboardInset - 44)
        .clamp(320.0, 600.0);

    return Positioned.fill(
      child: Material(
        color: Colors.transparent,
        child: Stack(
          children: [
            // Tap outside backdrop -> minimizes to floating bubble
            Positioned.fill(
              child: GestureDetector(
                onTap: _ai.minimizeChat,
                child: Container(
                  color: JeebliColors.navyDark.withValues(alpha: 0.48),
                ),
              ),
            ),

            // Floating Popup Card
            Align(
              alignment: Alignment.center,
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  14,
                  topPad + 16,
                  14,
                  (keyboardInset > 0 ? keyboardInset : bottomPad) + 16,
                ),
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: 440,
                    maxHeight: popupMaxHeight,
                  ),
                  child: Container(
                    decoration: BoxDecoration(
                      color: JeebliColors.pageBg,
                      borderRadius: BorderRadius.circular(26),
                      border: Border.all(
                        color: JeebliColors.yellowBright.withValues(alpha: 0.6),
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
                          // 1. Popup Header (AI Badge + Title + Minimize + Close)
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
                                Container(
                                  width: 38,
                                  height: 38,
                                  decoration: BoxDecoration(
                                    color: JeebliColors.yellowBright,
                                    shape: BoxShape.circle,
                                    boxShadow: [
                                      BoxShadow(
                                        color: JeebliColors.yellowBright.withValues(alpha: 0.35),
                                        blurRadius: 10,
                                      ),
                                    ],
                                  ),
                                  child: const Center(
                                    child: Text(
                                      'AI',
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 14.5,
                                        fontWeight: FontWeight.w900,
                                        color: JeebliColors.navyDark,
                                        height: 1.0,
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        JeebliLocale.instance.t('مساعد جيبلي الذكي'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 15,
                                          fontWeight: FontWeight.w900,
                                          color: Colors.white,
                                          height: 1.15,
                                        ),
                                      ),
                                      Text(
                                        JeebliLocale.instance.t('دليلك للمطاعم، الأسعار، ومميزات التطبيق'),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w600,
                                          color: JeebliColors.yellowLight,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                // Minimize to draggable floating bubble
                                Tooltip(
                                  message: 'تصغير إلى فقاعة عائمة',
                                  child: GestureDetector(
                                    onTap: _ai.minimizeChat,
                                    child: Container(
                                      width: 34,
                                      height: 34,
                                      decoration: BoxDecoration(
                                        color: Colors.white.withValues(alpha: 0.14),
                                        borderRadius: BorderRadius.circular(11),
                                      ),
                                      child: const Icon(
                                        Icons.remove_rounded,
                                        color: Colors.white,
                                        size: 20,
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 6),
                                // Close permanently
                                Tooltip(
                                  message: 'إغلاق نهائي',
                                  child: GestureDetector(
                                    onTap: _ai.closePermanently,
                                    child: Container(
                                      width: 34,
                                      height: 34,
                                      decoration: BoxDecoration(
                                        color: JeebliColors.badgeRed.withValues(alpha: 0.85),
                                        borderRadius: BorderRadius.circular(11),
                                      ),
                                      child: const Icon(
                                        Icons.close_rounded,
                                        color: Colors.white,
                                        size: 19,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),

                          // 2. Chat Messages List
                          Expanded(
                            child: ListView.builder(
                              controller: _msgScrollCtrl,
                              physics: const BouncingScrollPhysics(),
                              padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
                              itemCount: _ai.messages.length + (_ai.isTyping ? 1 : 0),
                              itemBuilder: (_, idx) {
                                if (idx == _ai.messages.length) {
                                  return _buildTypingBubble();
                                }
                                final msg = _ai.messages[idx];
                                final isLatest = idx == _ai.messages.length - 1;
                                return _buildMessageBubble(msg, showQuickReplies: isLatest);
                              },
                            ),
                          ),

                          // 3. Input Bar
                          Container(
                            padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                            decoration: const BoxDecoration(
                              color: Colors.white,
                              border: Border(
                                top: BorderSide(color: JeebliColors.cardBorder),
                              ),
                            ),
                            child: Row(
                              children: [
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
                                      onSubmitted: (_) => _send(),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w700,
                                        color: JeebliColors.navyText,
                                      ),
                                      decoration: InputDecoration(
                                        hintText: JeebliLocale.instance.tn('اسأل عن أكلة، مطعم، سعر، أو ميزة...'),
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
                                  onTap: () => _send(),
                                  child: Container(
                                    width: 42,
                                    height: 42,
                                    decoration: BoxDecoration(
                                      color: JeebliColors.yellowBright,
                                      shape: BoxShape.circle,
                                      boxShadow: [
                                        BoxShadow(
                                          color: JeebliColors.yellowDeep.withValues(alpha: 0.30),
                                          blurRadius: 8,
                                          offset: const Offset(0, 2),
                                        ),
                                      ],
                                    ),
                                    child: const Icon(
                                      Icons.send_rounded,
                                      color: JeebliColors.navyDark,
                                      size: 20,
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
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTypingBubble() {
    return Align(
      alignment: Alignment.centerRight,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: JeebliColors.cardBorder),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 14,
              height: 14,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: JeebliColors.navyPrimary,
              ),
            ),
            SizedBox(width: 8),
            Text(
              JeebliLocale.instance.t('مساعد جيبلي يكتب...'),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: JeebliColors.subText,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMessageBubble(AiChatMessage msg, {required bool showQuickReplies}) {
    final isUser = msg.isUser;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: isUser ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          Container(
            constraints: const BoxConstraints(maxWidth: 320),
            padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
            decoration: BoxDecoration(
              color: isUser ? JeebliColors.navyDark : Colors.white,
              borderRadius: BorderRadius.only(
                topLeft: const Radius.circular(18),
                topRight: const Radius.circular(18),
                bottomLeft: Radius.circular(isUser ? 18 : 4),
                bottomRight: Radius.circular(isUser ? 4 : 18),
              ),
              border: isUser ? null : Border.all(color: JeebliColors.cardBorder),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.05),
                  blurRadius: 8,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Text(
              JeebliLocale.instance.t(msg.text),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 12.2,
                fontWeight: isUser ? FontWeight.w700 : FontWeight.w600,
                color: isUser ? Colors.white : JeebliColors.navyText,
                height: 1.48,
              ),
            ),
          ),

          // Interactive Restaurant Recommendation Cards
          if (msg.recommendations.isNotEmpty) ...[
            const SizedBox(height: 8),
            ...msg.recommendations.map(
              (rec) => GestureDetector(
                onTap: () => _openRecommendedRestaurant(rec),
                child: Container(
                  margin: const EdgeInsets.only(bottom: 7),
                  padding: const EdgeInsets.all(9),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: JeebliColors.yellowBright.withValues(alpha: 0.7),
                      width: 1.2,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.06),
                        blurRadius: 8,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(11),
                        child: Image.asset(
                          rec.image,
                          width: 52,
                          height: 52,
                          fit: BoxFit.cover,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    JeebliLocale.instance.t(rec.productName ?? rec.name),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                                if (rec.productPrice != null) ...[
                                  const SizedBox(width: 4),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 6,
                                      vertical: 1,
                                    ),
                                    decoration: BoxDecoration(
                                      color: JeebliColors.yellowBright.withValues(alpha: 0.28),
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Text(
                                      JeebliLocale.instance.t(rec.productPrice!),
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 10.5,
                                        fontWeight: FontWeight.w900,
                                        color: JeebliColors.navyDark,
                                      ),
                                    ),
                                  ),
                                ] else ...[
                                  const Icon(
                                    Icons.star_rounded,
                                    size: 14,
                                    color: JeebliColors.yellowDeep,
                                  ),
                                  const SizedBox(width: 2),
                                  Text(
                                    JeebliLocale.instance.t(rec.rating),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.navyDark,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            if (rec.productName != null)
                              Text(
                                JeebliLocale.instance.t('${rec.name}${rec.distanceText != null ? ' • ${rec.distanceText}' : ''}'),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: JeebliColors.navyPrimary,
                                ),
                              ),
                            Text(
                              JeebliLocale.instance.t(rec.highlight),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 10.2,
                                fontWeight: FontWeight.w600,
                                color: JeebliColors.subText,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFDCFCE7),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t('التوصيل: ${rec.deliveryFee}'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w800,
                                      color: Color(0xFF15803D),
                                    ),
                                  ),
                                ),
                                const Spacer(),
                                Text(
                                  JeebliLocale.instance.t('افتح المطعم'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyPrimary,
                                  ),
                                ),
                                const Icon(
                                  Icons.arrow_forward_ios_rounded,
                                  size: 11,
                                  color: JeebliColors.navyPrimary,
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],

          // Quick Reply Suggestion Chips
          if (!isUser && showQuickReplies && msg.quickReplies.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: msg.quickReplies
                  .map(
                    (qr) => GestureDetector(
                      onTap: () => _send(qr),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: JeebliColors.navyPrimary.withValues(alpha: 0.22),
                          ),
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
                    ),
                  )
                  .toList(),
            ),
          ],
        ],
      ),
    );
  }
}
