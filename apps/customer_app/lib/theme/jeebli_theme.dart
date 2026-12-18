import 'package:flutter/material.dart';

/// Exact brand and UI color palette matched to the Jeebli Customer design.
class JeebliColors {
  JeebliColors._();

  static const Color navyDark = Color(0xFF041B46);
  static const Color navyPrimary = Color(0xFF0A1F47);
  static const Color navyText = Color(0xFF0C2047);

  static const Color yellowBright = Color(0xFFFFC700);
  static const Color yellowWave = Color(0xFFFEC506);
  static const Color yellowDeep = Color(0xFFF5B400);
  static const Color yellowLight = Color(0xFFFFD21E);

  static const Color pageBg = Color(0xFFF5F7FC);
  static const Color cardWhite = Color(0xFFFFFFFF);
  static const Color searchFieldBg = Color(0xFFF2F4FA);
  static const Color cardBorder = Color(0xFFEEF1F8);

  static const Color mutedText = Color(0xFF7B8599);
  static const Color subText = Color(0xFF475569);

  static const Color badgeRed = Color(0xFFD52F39);
  static const Color elecRed = Color(0xFFD9282F);
  static const Color pharmGreen = Color(0xFF169249);
  static const Color carrefourBlue = Color(0xFF124891);
  static const Color dotInactive = Color(0xFFC2C6D6);
}

class JeebliTheme {
  JeebliTheme._();

  static ThemeData get lightTheme {
    const baseText = TextStyle(
      fontFamily: 'Cairo',
      color: JeebliColors.navyText,
    );

    return ThemeData(
      useMaterial3: true,
      fontFamily: 'Cairo',
      colorScheme: ColorScheme.fromSeed(
        seedColor: JeebliColors.yellowBright,
        primary: JeebliColors.yellowBright,
        secondary: JeebliColors.navyPrimary,
        surface: JeebliColors.cardWhite,
        brightness: Brightness.light,
      ),
      scaffoldBackgroundColor: JeebliColors.pageBg,
      textTheme: TextTheme(
        displayLarge: baseText.copyWith(fontWeight: FontWeight.w900),
        headlineMedium: baseText.copyWith(fontWeight: FontWeight.w800),
        titleLarge: baseText.copyWith(fontWeight: FontWeight.w800),
        titleMedium: baseText.copyWith(fontWeight: FontWeight.w700),
        bodyLarge: baseText.copyWith(fontWeight: FontWeight.w600),
        bodyMedium: baseText.copyWith(fontWeight: FontWeight.w500),
        bodySmall: baseText.copyWith(fontWeight: FontWeight.w400),
      ),
    );
  }
}
