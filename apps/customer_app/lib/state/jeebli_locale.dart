import 'package:flutter/material.dart';
import 'jeebli_translations.dart';

/// Shared live app language controller (Arabic RTL <-> English LTR).
class JeebliLocale extends ChangeNotifier {
  JeebliLocale._();

  static final JeebliLocale instance = JeebliLocale._();

  String _languageCode = 'ar'; // 'ar' or 'en'

  String get languageCode => _languageCode;
  bool get isArabic => _languageCode == 'ar';
  bool get isEnglish => _languageCode == 'en';
  TextDirection get textDirection => isArabic ? TextDirection.rtl : TextDirection.ltr;

  String tr(String ar, String en) => isArabic ? ar : en;

  /// Translates any Arabic UI string into English when English is active,
  /// or returns the original Arabic string untouched when Arabic is active.
  String t(String ar) => isArabic ? ar : translateJeebliArToEn(ar);

  /// Nullable variant for optional text properties (hintText, labelText, tooltip, TextSpan.text).
  String? tn(String? ar) => ar == null ? null : t(ar);

  void setLanguage(String code) {
    if (code != 'ar' && code != 'en') return;
    if (_languageCode == code) return;
    _languageCode = code;
    notifyListeners();
  }
}

extension JeebliTranslateExt on String {
  /// Live UI translation getter: Arabic when AR is active, English when EN is active.
  String get tr => JeebliLocale.instance.t(this);
}
