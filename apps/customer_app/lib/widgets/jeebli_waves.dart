import 'package:flutter/material.dart';
import '../theme/jeebli_theme.dart';

/// Draws the sweeping golden-yellow curved ribbon behind the floating search pill
/// with a smooth page-background arch rising beneath it, matching the top hero transition.
class HeroWaveBackdropPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    // Subtle soft shadow under the yellow ribbon edges
    final yellowPath = Path()
      ..moveTo(0, h * 0.04)
      ..quadraticBezierTo(w * 0.12, h * 0.36, w * 0.5, h * 0.28)
      ..quadraticBezierTo(w * 0.88, h * 0.20, w, h * 0.04)
      ..lineTo(w, h)
      ..lineTo(0, h)
      ..close();

    final yellowPaint = Paint()
      ..shader = const LinearGradient(
        colors: [
          Color(0xFFFFCA08),
          JeebliColors.yellowWave,
          Color(0xFFFBB804),
        ],
        begin: Alignment.centerLeft,
        end: Alignment.centerRight,
      ).createShader(Rect.fromLTWH(0, 0, w, h));

    canvas.drawPath(yellowPath, yellowPaint);

    // Light page-background curved arch carving upwards under the search pill
    final pageArch = Path()
      ..moveTo(0, h * 0.72)
      ..quadraticBezierTo(w * 0.18, h * 0.90, w * 0.5, h * 0.86)
      ..quadraticBezierTo(w * 0.82, h * 0.82, w, h * 0.72)
      ..lineTo(w, h + 2)
      ..lineTo(0, h + 2)
      ..close();

    final pagePaint = Paint()..color = JeebliColors.pageBg;
    canvas.drawPath(pageArch, pagePaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Draws the signature asymmetric yellow (left) & deep navy (right) swooping waves
/// behind the floating white bottom navigation dock.
class BottomDockBackdropPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    // 1. Bright golden-yellow swooping wave rising on the LEFT side
    final leftYellowWave = Path()
      ..moveTo(0, h * 0.16)
      ..cubicTo(
        w * 0.20,
        h * 0.26,
        w * 0.35,
        h * 0.44,
        w * 0.56,
        h * 0.48,
      )
      ..lineTo(w * 0.56, h)
      ..lineTo(0, h)
      ..close();

    final yellowPaint = Paint()
      ..shader = const LinearGradient(
        colors: [
          Color(0xFFFFCD05),
          Color(0xFFFEC304),
        ],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ).createShader(Rect.fromLTWH(0, 0, w * 0.6, h));

    canvas.drawPath(leftYellowWave, yellowPaint);

    // 2. Deep royal navy base & rising wave on the RIGHT side
    final navyWave = Path()
      ..moveTo(0, h * 0.68)
      ..lineTo(w * 0.28, h * 0.68)
      ..cubicTo(
        w * 0.62,
        h * 0.68,
        w * 0.84,
        h * 0.36,
        w,
        h * 0.16,
      )
      ..lineTo(w, h)
      ..lineTo(0, h)
      ..close();

    final navyPaint = Paint()..color = JeebliColors.navyDark;
    canvas.drawPath(navyWave, navyPaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Reusable royal-navy curved wave header with a sweeping golden-yellow ribbon
/// and #F5F7FC page arch for subpages (العروض، طلباتي، حسابي).
class SubpageWaveHeaderPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    // 1. Golden-yellow ribbon peaking behind the bottom curve
    final yellowWave = Path()
      ..moveTo(0, 0)
      ..lineTo(w, 0)
      ..lineTo(w, h * 0.80)
      ..quadraticBezierTo(w * 0.72, h * 0.96, w * 0.50, h * 0.93)
      ..quadraticBezierTo(w * 0.25, h * 0.90, 0, h * 0.84)
      ..close();

    final yellowPaint = Paint()
      ..shader = const LinearGradient(
        colors: [
          Color(0xFFFFCA08),
          JeebliColors.yellowWave,
          Color(0xFFFBB804),
        ],
        begin: Alignment.centerLeft,
        end: Alignment.centerRight,
      ).createShader(Rect.fromLTWH(0, 0, w, h));

    canvas.drawPath(yellowWave, yellowPaint);

    // 2. Deep royal navy main header body curving smoothly above the yellow ribbon
    final navyPath = Path()
      ..moveTo(0, 0)
      ..lineTo(w, 0)
      ..lineTo(w, h * 0.68)
      ..quadraticBezierTo(w * 0.78, h * 0.84, w * 0.50, h * 0.81)
      ..quadraticBezierTo(w * 0.22, h * 0.78, 0, h * 0.70)
      ..close();

    final navyPaint = Paint()
      ..shader = const LinearGradient(
        colors: [
          Color(0xFF03173D),
          JeebliColors.navyDark,
          Color(0xFF0D2B61),
        ],
        begin: Alignment.topRight,
        end: Alignment.bottomLeft,
      ).createShader(Rect.fromLTWH(0, 0, w, h));

    canvas.drawPath(navyPath, navyPaint);

    // Subtle decorative ambient glows inside the navy header
    canvas.save();
    canvas.clipPath(navyPath);
    canvas.drawCircle(
      Offset(w * 0.12, h * 0.22),
      w * 0.26,
      Paint()..color = JeebliColors.yellowBright.withValues(alpha: 0.08),
    );
    canvas.drawCircle(
      Offset(w * 0.90, h * 0.14),
      w * 0.22,
      Paint()..color = const Color(0xFF38BDF8).withValues(alpha: 0.08),
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
