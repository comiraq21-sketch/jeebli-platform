import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme/jeebli_theme.dart';

/// 1) Yellow & Navy Delivery Scooter Icon (طلب مندوب)
class JeebliScooterIcon extends StatelessWidget {
  final double size;
  const JeebliScooterIcon({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _ScooterPainter(),
    );
  }
}

class _ScooterPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final navy = Paint()..color = JeebliColors.navyPrimary;
    final yellow = Paint()..color = const Color(0xFFFFCA08);
    final yellowHighlight = Paint()..color = const Color(0xFFFFE169);

    // Shadow under wheels
    canvas.drawOval(
      Rect.fromCenter(center: Offset(w * 0.5, h * 0.87), width: w * 0.74, height: h * 0.08),
      Paint()..color = Colors.black.withValues(alpha: 0.12),
    );

    // Rear & Front Wheels
    final rearWheel = Offset(w * 0.25, h * 0.74);
    final frontWheel = Offset(w * 0.76, h * 0.74);
    canvas.drawCircle(rearWheel, w * 0.135, navy);
    canvas.drawCircle(frontWheel, w * 0.135, navy);
    canvas.drawCircle(rearWheel, w * 0.06, Paint()..color = const Color(0xFFE2E8F0));
    canvas.drawCircle(frontWheel, w * 0.06, Paint()..color = const Color(0xFFE2E8F0));

    // Delivery Box on rear rack
    final boxRect = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.11, h * 0.30, w * 0.22, h * 0.21),
      const Radius.circular(3),
    );
    canvas.drawRRect(boxRect, yellow);
    canvas.drawRRect(
      boxRect,
      Paint()
        ..color = JeebliColors.navyPrimary
        ..style = PaintingStyle.stroke
        ..strokeWidth = w * 0.025,
    );

    // Scooter body curve (rear mudguard + floorboard + front shield)
    final bodyPath = Path()
      ..moveTo(w * 0.14, h * 0.65)
      ..quadraticBezierTo(w * 0.20, h * 0.51, w * 0.42, h * 0.54)
      ..lineTo(w * 0.52, h * 0.67)
      ..lineTo(w * 0.63, h * 0.67)
      ..quadraticBezierTo(w * 0.65, h * 0.44, w * 0.62, h * 0.30)
      ..lineTo(w * 0.72, h * 0.30)
      ..quadraticBezierTo(w * 0.78, h * 0.52, w * 0.84, h * 0.66)
      ..lineTo(w * 0.67, h * 0.73)
      ..lineTo(w * 0.37, h * 0.73)
      ..close();
    canvas.drawPath(bodyPath, yellow);

    // Dark navy seat
    final seatPath = Path()
      ..moveTo(w * 0.32, h * 0.48)
      ..quadraticBezierTo(w * 0.43, h * 0.45, w * 0.50, h * 0.52)
      ..lineTo(w * 0.33, h * 0.54)
      ..close();
    canvas.drawPath(seatPath, navy);

    // Handlebar & windscreen visor
    canvas.drawLine(
      Offset(w * 0.64, h * 0.30),
      Offset(w * 0.58, h * 0.22),
      Paint()
        ..color = JeebliColors.navyPrimary
        ..strokeWidth = w * 0.055
        ..strokeCap = StrokeCap.round,
    );
    canvas.drawCircle(Offset(w * 0.73, h * 0.36), w * 0.045, yellowHighlight);

    // Front mudguard
    final fender = Path()
      ..addArc(
        Rect.fromCircle(center: frontWheel, radius: w * 0.175),
        math.pi * 1.05,
        math.pi * 0.75,
      );
    canvas.drawPath(
      fender,
      Paint()
        ..color = const Color(0xFFFFCA08)
        ..style = PaintingStyle.stroke
        ..strokeWidth = w * 0.06
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// 2) Navy & Gold Restaurant Cloche Icon (المطاعم)
class JeebliClocheIcon extends StatelessWidget {
  final double size;
  const JeebliClocheIcon({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _ClochePainter(),
    );
  }
}

class _ClochePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final navy = Paint()..color = JeebliColors.navyPrimary;
    final gold = Paint()..color = const Color(0xFFFFCA08);

    // Subtle soft shadow
    canvas.drawOval(
      Rect.fromCenter(center: Offset(w * 0.5, h * 0.79), width: w * 0.80, height: h * 0.10),
      Paint()..color = Colors.black.withValues(alpha: 0.10),
    );

    // Top knob
    canvas.drawCircle(Offset(w * 0.5, h * 0.27), w * 0.075, gold);
    canvas.drawCircle(
      Offset(w * 0.5, h * 0.27),
      w * 0.075,
      Paint()
        ..color = JeebliColors.navyPrimary
        ..style = PaintingStyle.stroke
        ..strokeWidth = w * 0.02,
    );

    // Cloche dome
    final domeRect = Rect.fromLTWH(w * 0.16, h * 0.33, w * 0.68, h * 0.66);
    canvas.drawArc(domeRect, math.pi, math.pi, true, navy);

    // Curved shine highlight on dome
    final shinePaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.28)
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.045
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromLTWH(w * 0.24, h * 0.40, w * 0.52, h * 0.52),
      math.pi * 1.15,
      math.pi * 0.30,
      false,
      shinePaint,
    );

    // Gold base tray rim
    final tray = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.09, h * 0.66, w * 0.82, h * 0.10),
      const Radius.circular(6),
    );
    canvas.drawRRect(tray, gold);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// 3) Navy & Gold Shopping Cart Icon (الأسواق والمتاجر)
class JeebliCartIcon extends StatelessWidget {
  final double size;
  const JeebliCartIcon({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _CartPainter(),
    );
  }
}

class _CartPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final navyStroke = Paint()
      ..color = JeebliColors.navyPrimary
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.075
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final navyFill = Paint()..color = JeebliColors.navyPrimary;
    final goldFill = Paint()..color = const Color(0xFFFFCA08);

    // Handle & frame
    final frame = Path()
      ..moveTo(w * 0.10, h * 0.25)
      ..lineTo(w * 0.24, h * 0.25)
      ..lineTo(w * 0.36, h * 0.66)
      ..lineTo(w * 0.80, h * 0.66);
    canvas.drawPath(frame, navyStroke);

    // Basket body
    final basket = Path()
      ..moveTo(w * 0.26, h * 0.34)
      ..lineTo(w * 0.88, h * 0.34)
      ..lineTo(w * 0.78, h * 0.60)
      ..lineTo(w * 0.34, h * 0.60)
      ..close();
    canvas.drawPath(basket, navyFill);

    // Golden-yellow top strip & bars accent
    final goldTop = Path()
      ..moveTo(w * 0.28, h * 0.34)
      ..lineTo(w * 0.87, h * 0.34)
      ..lineTo(w * 0.84, h * 0.43)
      ..lineTo(w * 0.30, h * 0.43)
      ..close();
    canvas.drawPath(goldTop, goldFill);

    // Subtle basket grid lines
    final gridPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.28)
      ..strokeWidth = w * 0.025
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(w * 0.46, h * 0.46), Offset(w * 0.48, h * 0.56), gridPaint);
    canvas.drawLine(Offset(w * 0.59, h * 0.46), Offset(w * 0.59, h * 0.56), gridPaint);
    canvas.drawLine(Offset(w * 0.72, h * 0.46), Offset(w * 0.70, h * 0.56), gridPaint);

    // Golden-yellow wheels with navy center
    canvas.drawCircle(Offset(w * 0.40, h * 0.78), w * 0.08, goldFill);
    canvas.drawCircle(Offset(w * 0.74, h * 0.78), w * 0.08, goldFill);
    canvas.drawCircle(Offset(w * 0.40, h * 0.78), w * 0.032, navyFill);
    canvas.drawCircle(Offset(w * 0.74, h * 0.78), w * 0.032, navyFill);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// 4) Navy & Gold 3D Isometric Delivery Box Icon (طلبات متنوعة)
class JeebliBoxIcon extends StatelessWidget {
  final double size;
  const JeebliBoxIcon({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _BoxPainter(),
    );
  }
}

class _BoxPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final topColor = Paint()..color = const Color(0xFF193668);
    final leftColor = Paint()..color = JeebliColors.navyPrimary;
    final rightColor = Paint()..color = const Color(0xFF041434);
    final gold = Paint()..color = const Color(0xFFFFCA08);
    final goldDark = Paint()..color = const Color(0xFFF2B200);

    // Shadow
    canvas.drawOval(
      Rect.fromCenter(center: Offset(w * 0.5, h * 0.85), width: w * 0.56, height: h * 0.10),
      Paint()..color = Colors.black.withValues(alpha: 0.12),
    );

    final topCenter = Offset(w * 0.50, h * 0.18);
    final midCenter = Offset(w * 0.50, h * 0.46);
    final botCenter = Offset(w * 0.50, h * 0.80);
    final topLeft = Offset(w * 0.22, h * 0.32);
    final topRight = Offset(w * 0.78, h * 0.32);
    final botLeft = Offset(w * 0.22, h * 0.66);
    final botRight = Offset(w * 0.78, h * 0.66);

    // Top face
    canvas.drawPath(
      Path()
        ..moveTo(topCenter.dx, topCenter.dy)
        ..lineTo(topRight.dx, topRight.dy)
        ..lineTo(midCenter.dx, midCenter.dy)
        ..lineTo(topLeft.dx, topLeft.dy)
        ..close(),
      topColor,
    );

    // Left face
    canvas.drawPath(
      Path()
        ..moveTo(topLeft.dx, topLeft.dy)
        ..lineTo(midCenter.dx, midCenter.dy)
        ..lineTo(botCenter.dx, botCenter.dy)
        ..lineTo(botLeft.dx, botLeft.dy)
        ..close(),
      leftColor,
    );

    // Right face
    canvas.drawPath(
      Path()
        ..moveTo(midCenter.dx, midCenter.dy)
        ..lineTo(topRight.dx, topRight.dy)
        ..lineTo(botRight.dx, botRight.dy)
        ..lineTo(botCenter.dx, botCenter.dy)
        ..close(),
      rightColor,
    );

    // Gold ribbon stripe going from top-right edge across top face & down left face
    final ribbonTop1 = Path()
      ..moveTo(w * 0.33, h * 0.265)
      ..lineTo(w * 0.41, h * 0.225)
      ..lineTo(w * 0.69, h * 0.365)
      ..lineTo(w * 0.61, h * 0.405)
      ..close();
    canvas.drawPath(ribbonTop1, gold);

    final ribbonRight = Path()
      ..moveTo(w * 0.61, h * 0.405)
      ..lineTo(w * 0.69, h * 0.365)
      ..lineTo(w * 0.69, h * 0.705)
      ..lineTo(w * 0.61, h * 0.745)
      ..close();
    canvas.drawPath(ribbonRight, goldDark);

    // Crossing gold ribbon on top & down left face
    final ribbonTop2 = Path()
      ..moveTo(w * 0.60, h * 0.23)
      ..lineTo(w * 0.67, h * 0.265)
      ..lineTo(w * 0.39, h * 0.405)
      ..lineTo(w * 0.32, h * 0.37)
      ..close();
    canvas.drawPath(ribbonTop2, gold);

    final ribbonLeft = Path()
      ..moveTo(w * 0.32, h * 0.37)
      ..lineTo(w * 0.39, h * 0.405)
      ..lineTo(w * 0.39, h * 0.745)
      ..lineTo(w * 0.32, h * 0.71)
      ..close();
    canvas.drawPath(ribbonLeft, gold);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Small yellow & navy fork + knife header badge (المطاعم القريبة)
class JeebliCutleryHeaderIcon extends StatelessWidget {
  final double size;
  const JeebliCutleryHeaderIcon({super.key, this.size = 20});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _CutleryPainter(),
    );
  }
}

class _CutleryPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final yellowStroke = Paint()
      ..color = const Color(0xFFFFC107)
      ..strokeWidth = w * 0.13
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    // Fork on right (visually)
    canvas.drawLine(Offset(w * 0.72, h * 0.46), Offset(w * 0.72, h * 0.90), yellowStroke);
    canvas.drawLine(Offset(w * 0.60, h * 0.14), Offset(w * 0.60, h * 0.38), yellowStroke);
    canvas.drawLine(Offset(w * 0.72, h * 0.14), Offset(w * 0.72, h * 0.44), yellowStroke);
    canvas.drawLine(Offset(w * 0.84, h * 0.14), Offset(w * 0.84, h * 0.38), yellowStroke);
    canvas.drawArc(
      Rect.fromLTRB(w * 0.60, h * 0.28, w * 0.84, h * 0.48),
      0,
      math.pi,
      false,
      yellowStroke,
    );

    // Knife on left (navy handle + yellow blade)
    final knifeBlade = Path()
      ..moveTo(w * 0.30, h * 0.12)
      ..quadraticBezierTo(w * 0.16, h * 0.25, w * 0.22, h * 0.56)
      ..lineTo(w * 0.34, h * 0.56)
      ..close();
    canvas.drawPath(knifeBlade, Paint()..color = const Color(0xFFFFC107));
    canvas.drawLine(
      Offset(w * 0.28, h * 0.56),
      Offset(w * 0.28, h * 0.90),
      Paint()
        ..color = JeebliColors.navyPrimary
        ..strokeWidth = w * 0.14
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Small yellow & navy storefront awning header badge (المتاجر والأسواق)
class JeebliStoreHeaderIcon extends StatelessWidget {
  final double size;
  const JeebliStoreHeaderIcon({super.key, this.size = 20});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _StoreHeaderPainter(),
    );
  }
}

class _StoreHeaderPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    // Shop base in yellow
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(w * 0.14, h * 0.44, w * 0.72, h * 0.44),
        const Radius.circular(3),
      ),
      Paint()..color = const Color(0xFFFFC107),
    );
    // Door cutout in navy
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(w * 0.38, h * 0.56, w * 0.24, h * 0.32),
        const Radius.circular(2),
      ),
      Paint()..color = JeebliColors.navyPrimary,
    );
    // Awning roof in navy
    final roof = Path()
      ..moveTo(w * 0.16, h * 0.16)
      ..lineTo(w * 0.84, h * 0.16)
      ..lineTo(w * 0.92, h * 0.42)
      ..lineTo(w * 0.08, h * 0.42)
      ..close();
    canvas.drawPath(roof, Paint()..color = JeebliColors.navyPrimary);
    // Small awning yellow stripes
    canvas.drawRect(Rect.fromLTWH(w * 0.27, h * 0.18, w * 0.11, h * 0.22), Paint()..color = const Color(0xFFFFC107));
    canvas.drawRect(Rect.fromLTWH(w * 0.62, h * 0.18, w * 0.11, h * 0.22), Paint()..color = const Color(0xFFFFC107));
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Red Electronics Emblem (الالكترونيات)
class JeebliElectronicsIcon extends StatelessWidget {
  final double size;
  const JeebliElectronicsIcon({super.key, this.size = 38});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(size: Size(size, size), painter: _ElectronicsPainter());
  }
}

class _ElectronicsPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final red = Paint()..color = JeebliColors.elecRed;

    // Outer rounded red badge
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.12, h * 0.16, w * 0.76, h * 0.62), const Radius.circular(8)),
      red,
    );
    // Inner white screen & mini electronics grid detail
    final whiteStroke = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.055;
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.24, h * 0.28, w * 0.52, h * 0.34), const Radius.circular(4)),
      whiteStroke,
    );
    canvas.drawRect(Rect.fromLTWH(w * 0.34, h * 0.38, w * 0.12, h * 0.14), Paint()..color = Colors.white);
    canvas.drawRect(Rect.fromLTWH(w * 0.52, h * 0.38, w * 0.14, h * 0.14), Paint()..color = Colors.white);
    // Stand base
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.32, h * 0.80, w * 0.36, h * 0.08), const Radius.circular(3)),
      red,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Green Pharmacy Mortar & Pestle Icon (صيدليات)
class JeebliPharmacyIcon extends StatelessWidget {
  final double size;
  const JeebliPharmacyIcon({super.key, this.size = 38});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(size: Size(size, size), painter: _PharmacyPainter());
  }
}

class _PharmacyPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final green = Paint()..color = JeebliColors.pharmGreen;

    // Angled pestle sticking out top right
    canvas.drawLine(
      Offset(w * 0.48, h * 0.44),
      Offset(w * 0.78, h * 0.16),
      Paint()
        ..color = JeebliColors.pharmGreen
        ..strokeWidth = w * 0.11
        ..strokeCap = StrokeCap.round,
    );

    // Rim lip
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.14, h * 0.40, w * 0.72, h * 0.11), const Radius.circular(5)),
      green,
    );

    // Mortar bowl
    final bowl = Path()
      ..moveTo(w * 0.18, h * 0.49)
      ..quadraticBezierTo(w * 0.22, h * 0.77, w * 0.40, h * 0.78)
      ..lineTo(w * 0.60, h * 0.78)
      ..quadraticBezierTo(w * 0.78, h * 0.77, w * 0.82, h * 0.49)
      ..close();
    canvas.drawPath(bowl, green);

    // Foot base
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(w * 0.30, h * 0.78, w * 0.40, h * 0.09), const Radius.circular(4)),
      green,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Crisp Red Outline Cart Icon (أسواق العائلة)
class JeebliFamilyMarketIcon extends StatelessWidget {
  final double size;
  const JeebliFamilyMarketIcon({super.key, this.size = 38});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(size: Size(size, size), painter: _FamilyMarketPainter());
  }
}

class _FamilyMarketPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final stroke = Paint()
      ..color = JeebliColors.elecRed
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.07
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final path = Path()
      ..moveTo(w * 0.10, h * 0.24)
      ..lineTo(w * 0.24, h * 0.24)
      ..lineTo(w * 0.36, h * 0.66)
      ..lineTo(w * 0.80, h * 0.66);
    canvas.drawPath(path, stroke);

    final basket = Path()
      ..moveTo(w * 0.27, h * 0.34)
      ..lineTo(w * 0.88, h * 0.34)
      ..lineTo(w * 0.80, h * 0.58)
      ..lineTo(w * 0.34, h * 0.58);
    canvas.drawPath(basket, stroke);

    // Inner horizontal & vertical bars
    canvas.drawLine(Offset(w * 0.31, h * 0.46), Offset(w * 0.83, h * 0.46), stroke..strokeWidth = w * 0.05);
    canvas.drawLine(Offset(w * 0.48, h * 0.35), Offset(w * 0.50, h * 0.57), stroke);
    canvas.drawLine(Offset(w * 0.66, h * 0.35), Offset(w * 0.64, h * 0.57), stroke);

    // Wheels
    final fillRed = Paint()..color = JeebliColors.elecRed;
    canvas.drawCircle(Offset(w * 0.42, h * 0.79), w * 0.065, fillRed);
    canvas.drawCircle(Offset(w * 0.73, h * 0.79), w * 0.065, fillRed);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Red & Blue Stylized Carrefour-inspired Emblem (كارفور)
class JeebliCarrefourIcon extends StatelessWidget {
  final double size;
  const JeebliCarrefourIcon({super.key, this.size = 38});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(size: Size(size, size), painter: _CarrefourPainter());
  }
}

class _CarrefourPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final red = Paint()..color = JeebliColors.elecRed;
    final blue = Paint()..color = JeebliColors.carrefourBlue;

    // Left red crescent wing
    final leftArc = Path()
      ..moveTo(w * 0.14, h * 0.50)
      ..quadraticBezierTo(w * 0.14, h * 0.22, w * 0.44, h * 0.20)
      ..lineTo(w * 0.38, h * 0.38)
      ..quadraticBezierTo(w * 0.26, h * 0.42, w * 0.28, h * 0.54)
      ..lineTo(w * 0.38, h * 0.64)
      ..lineTo(w * 0.44, h * 0.80)
      ..quadraticBezierTo(w * 0.14, h * 0.78, w * 0.14, h * 0.50)
      ..close();
    canvas.drawPath(leftArc, red);

    // Center-right bold blue C-chevron
    final rightArc = Path()
      ..moveTo(w * 0.48, h * 0.18)
      ..quadraticBezierTo(w * 0.86, h * 0.18, w * 0.86, h * 0.50)
      ..quadraticBezierTo(w * 0.86, h * 0.82, w * 0.48, h * 0.82)
      ..lineTo(w * 0.58, h * 0.64)
      ..quadraticBezierTo(w * 0.72, h * 0.62, w * 0.72, h * 0.50)
      ..quadraticBezierTo(w * 0.72, h * 0.38, w * 0.58, h * 0.36)
      ..close();
    canvas.drawPath(rightArc, blue);

    // Center diamond accent
    final centerDiamond = Path()
      ..moveTo(w * 0.50, h * 0.41)
      ..lineTo(w * 0.60, h * 0.50)
      ..lineTo(w * 0.50, h * 0.59)
      ..lineTo(w * 0.40, h * 0.50)
      ..close();
    canvas.drawPath(centerDiamond, blue);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Delicate golden crown outline drawn over the burger in the 50% promo banner
class JeebliCrownPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final stroke = Paint()
      ..color = const Color(0xFFFFD426)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.0
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final crown = Path()
      ..moveTo(w * 0.14, h * 0.82)
      ..lineTo(w * 0.08, h * 0.34)
      ..lineTo(w * 0.34, h * 0.58)
      ..lineTo(w * 0.50, h * 0.22)
      ..lineTo(w * 0.66, h * 0.58)
      ..lineTo(w * 0.92, h * 0.34)
      ..lineTo(w * 0.86, h * 0.82)
      ..close();

    canvas.drawPath(crown, stroke);

    // Tiny golden dots above crown tips
    final dotPaint = Paint()..color = const Color(0xFFFFD426);
    canvas.drawCircle(Offset(w * 0.08, h * 0.22), 2.0, dotPaint);
    canvas.drawCircle(Offset(w * 0.50, h * 0.11), 2.3, dotPaint);
    canvas.drawCircle(Offset(w * 0.92, h * 0.22), 2.0, dotPaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// 5) Super-App All-Categories Grid Hub Icon (الكل)
class JeebliAllIcon extends StatelessWidget {
  final double size;
  const JeebliAllIcon({super.key, this.size = 40});

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size(size, size),
      painter: _AllGridPainter(),
    );
  }
}

class _AllGridPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final navy = Paint()..color = JeebliColors.navyPrimary;
    final gold = Paint()..color = const Color(0xFFFFCA08);
    final shine = Paint()..color = Colors.white.withValues(alpha: 0.45);

    final cellW = w * 0.30;
    final cellH = h * 0.30;
    final r = Radius.circular(w * 0.09);

    // Top-right golden highlighted tile (super-app star accent)
    final topRight = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.54, h * 0.16, cellW, cellH),
      r,
    );
    canvas.drawRRect(topRight, gold);
    canvas.drawCircle(Offset(w * 0.69, h * 0.31), w * 0.055, navy);

    // Top-left navy tile
    final topLeft = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.16, h * 0.16, cellW, cellH),
      r,
    );
    canvas.drawRRect(topLeft, navy);
    canvas.drawCircle(Offset(w * 0.27, h * 0.26), w * 0.032, shine);

    // Bottom-left navy tile
    final botLeft = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.16, h * 0.54, cellW, cellH),
      r,
    );
    canvas.drawRRect(botLeft, navy);

    // Bottom-right navy tile with golden inner accent
    final botRight = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.54, h * 0.54, cellW, cellH),
      r,
    );
    canvas.drawRRect(botRight, navy);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(w * 0.62, h * 0.62, cellW * 0.46, cellH * 0.46),
        Radius.circular(w * 0.04),
      ),
      gold,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
