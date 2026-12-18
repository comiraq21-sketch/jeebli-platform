import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

/// Branded Jeebli Pull-to-Refresh wrapper with a custom animated Navy-Gold
/// floating loading badge (rotating golden ring + Jeebli bike icon) and
/// crisp haptic feedback on completion.
class JeebliPullToRefresh extends StatefulWidget {
  final Widget child;
  final Future<void> Function()? onRefresh;

  const JeebliPullToRefresh({
    super.key,
    required this.child,
    this.onRefresh,
  });

  @override
  State<JeebliPullToRefresh> createState() => _JeebliPullToRefreshState();
}

class _JeebliPullToRefreshState extends State<JeebliPullToRefresh>
    with SingleTickerProviderStateMixin {
  late final AnimationController _spinCtrl;
  bool _isRefreshing = false;
  bool _showDone = false;

  @override
  void initState() {
    super.initState();
    _spinCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 950),
    );
  }

  @override
  void dispose() {
    _spinCtrl.dispose();
    super.dispose();
  }

  Future<void> _handleRefresh() async {
    if (_isRefreshing) return;
    HapticFeedback.lightImpact();
    setState(() {
      _isRefreshing = true;
      _showDone = false;
    });
    _spinCtrl.repeat();

    try {
      await JeebliBackendService.instance.syncFromBackend();
      if (widget.onRefresh != null) {
        await widget.onRefresh!();
      }
    } finally {
      if (mounted) {
        _spinCtrl.stop();
        HapticFeedback.selectionClick();
        setState(() {
          _showDone = true;
        });
        await Future<void>.delayed(const Duration(milliseconds: 520));
        if (mounted) {
          setState(() {
            _isRefreshing = false;
            _showDone = false;
          });
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final loc = JeebliLocale.instance;

    return Stack(
      children: [
        RefreshIndicator(
          onRefresh: _handleRefresh,
          color: JeebliColors.yellowBright,
          backgroundColor: JeebliColors.navyDark,
          strokeWidth: 3.0,
          displacement: 52,
          edgeOffset: topPad + 8,
          child: widget.child,
        ),

        // Floating Branded Jeebli Loading Pill (appears smoothly during refresh)
        Positioned(
          top: topPad + 12,
          left: 0,
          right: 0,
          child: IgnorePointer(
            child: AnimatedSlide(
              offset: _isRefreshing ? Offset.zero : const Offset(0, -1.6),
              duration: const Duration(milliseconds: 280),
              curve: Curves.easeOutCubic,
              child: AnimatedOpacity(
                opacity: _isRefreshing ? 1.0 : 0.0,
                duration: const Duration(milliseconds: 220),
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                        begin: Alignment.topRight,
                        end: Alignment.bottomLeft,
                      ),
                      borderRadius: BorderRadius.circular(28),
                      border: Border.all(
                        color: _showDone
                            ? const Color(0xFF10B981)
                            : JeebliColors.yellowBright.withValues(alpha: 0.8),
                        width: 1.5,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: JeebliColors.navyDark.withValues(alpha: 0.28),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_showDone)
                          Container(
                            width: 26,
                            height: 26,
                            decoration: const BoxDecoration(
                              color: Color(0xFF10B981),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.check_rounded,
                              color: Colors.white,
                              size: 16,
                            ),
                          )
                        else
                          SizedBox(
                            width: 28,
                            height: 28,
                            child: Stack(
                              alignment: Alignment.center,
                              children: [
                                AnimatedBuilder(
                                  animation: _spinCtrl,
                                  builder: (_, _) => CustomPaint(
                                    size: const Size(28, 28),
                                    painter: _JeebliLoaderRingPainter(
                                      progress: _spinCtrl.value,
                                    ),
                                  ),
                                ),
                                const Icon(
                                  Icons.delivery_dining_rounded,
                                  size: 15,
                                  color: JeebliColors.yellowBright,
                                ),
                              ],
                            ),
                          ),
                        const SizedBox(width: 9),
                        Text(
                          _showDone
                              ? loc.tr('تم التحديث ✓', 'Updated ✓')
                              : loc.tr('جاري تحديث الصفحة...', 'Refreshing page...'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ],
                    ),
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

class _JeebliLoaderRingPainter extends CustomPainter {
  final double progress;
  const _JeebliLoaderRingPainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width / 2) - 2;
    final rect = Rect.fromCircle(center: center, radius: radius);

    // Subtle track ring
    final trackPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.16)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4;
    canvas.drawCircle(center, radius, trackPaint);

    // Rotating bright golden arcs
    final arcPaint = Paint()
      ..color = JeebliColors.yellowBright
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;

    final start = progress * 2 * math.pi;
    canvas.drawArc(rect, start, math.pi * 0.72, false, arcPaint);
    canvas.drawArc(
      rect,
      start + math.pi,
      math.pi * 0.42,
      false,
      arcPaint..color = JeebliColors.yellowLight.withValues(alpha: 0.75),
    );
  }

  @override
  bool shouldRepaint(covariant _JeebliLoaderRingPainter oldDelegate) =>
      oldDelegate.progress != progress;
}
