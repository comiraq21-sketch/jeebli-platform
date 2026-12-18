import 'dart:math' as math;
import 'package:flutter/material.dart';

const Color _kBikeNavy = Color(0xFF0A2351);
const Color _kBikeYellow = Color(0xFFFFC700);

/// Custom top-down JEEBLI delivery motorcycle map marker derived from JEEBLI brand identity
/// (navy #0A2351 & yellow #FFC700). Anchored strictly at center with soft drop shadow,
/// forward headlight cone, handlebars, rider helmet, and yellow delivery box on the rear rack.
class JeebliBikeMarker extends StatelessWidget {
  final double headingDegrees;
  final double size;

  const JeebliBikeMarker({
    super.key,
    required this.headingDegrees,
    this.size = 54,
  });

  @override
  Widget build(BuildContext context) {
    return Transform.rotate(
      angle: headingDegrees * math.pi / 180.0,
      child: SizedBox(
        width: size,
        height: size,
        child: CustomPaint(
          painter: _JeebliTopDownBikePainter(),
        ),
      ),
    );
  }
}

class _JeebliTopDownBikePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height / 2;
    final s = size.width / 56.0;

    // 1. Subtle ground shadow halo
    canvas.drawCircle(
      Offset(cx, cy + 2 * s),
      21 * s,
      Paint()
        ..color = Colors.black.withValues(alpha: 0.22)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
    );

    // 2. Soft white circular map badge base for high contrast over any road/tile color
    canvas.drawCircle(
      Offset(cx, cy),
      20 * s,
      Paint()..color = Colors.white.withValues(alpha: 0.94),
    );
    canvas.drawCircle(
      Offset(cx, cy),
      20 * s,
      Paint()
        ..color = _kBikeNavy
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.2 * s,
    );

    // 3. Forward headlight direction cone (points UP = 0 deg North)
    final conePath = Path()
      ..moveTo(cx, cy - 14 * s)
      ..lineTo(cx - 8 * s, cy - 26 * s)
      ..lineTo(cx + 8 * s, cy - 26 * s)
      ..close();
    canvas.drawPath(
      conePath,
      Paint()..color = _kBikeYellow.withValues(alpha: 0.72),
    );

    // 4. Front wheel (top)
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(center: Offset(cx, cy - 13 * s), width: 4.5 * s, height: 9 * s),
        Radius.circular(2.2 * s),
      ),
      Paint()..color = const Color(0xFF1E293B),
    );

    // 5. Handlebars (navy)
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(center: Offset(cx, cy - 8.5 * s), width: 18 * s, height: 3.4 * s),
        Radius.circular(1.7 * s),
      ),
      Paint()..color = _kBikeNavy,
    );

    // 6. Motorcycle body / fairing (navy with yellow headlight dot)
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(center: Offset(cx, cy - 2 * s), width: 10.5 * s, height: 15 * s),
        Radius.circular(5 * s),
      ),
      Paint()..color = _kBikeNavy,
    );
    canvas.drawCircle(
      Offset(cx, cy - 11 * s),
      2.3 * s,
      Paint()..color = _kBikeYellow,
    );

    // 7. Rear JEEBLI yellow delivery box
    final boxRect = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(cx, cy + 8.5 * s), width: 14 * s, height: 11.5 * s),
      Radius.circular(3.2 * s),
    );
    canvas.drawRRect(boxRect, Paint()..color = _kBikeYellow);
    canvas.drawRRect(
      boxRect,
      Paint()
        ..color = _kBikeNavy
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6 * s,
    );

    // 8. Rider helmet (navy with yellow racing stripe)
    canvas.drawCircle(Offset(cx, cy - 1.5 * s), 5.4 * s, Paint()..color = _kBikeNavy);
    canvas.drawCircle(
      Offset(cx, cy - 1.5 * s),
      5.4 * s,
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2 * s,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(center: Offset(cx, cy - 1.5 * s), width: 2.0 * s, height: 7.5 * s),
        Radius.circular(1 * s),
      ),
      Paint()..color = _kBikeYellow,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
