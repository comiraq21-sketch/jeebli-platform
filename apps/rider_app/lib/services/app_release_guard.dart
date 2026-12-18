/// Version gate (min_supported_version / force_update) and privacy-safe crash redaction.
class AppReleaseGuard {
  static const String currentVersion = '1.0.0';

  /// Returns true when [current] is strictly older than [minSupported] (semver X.Y.Z).
  static bool isUpdateRequired({
    required String minSupported,
    String current = currentVersion,
    bool forceFlag = false,
  }) {
    if (forceFlag) return true;
    final cur = _parseSemver(current);
    final min = _parseSemver(minSupported);
    for (var i = 0; i < 3; i++) {
      if (cur[i] < min[i]) return true;
      if (cur[i] > min[i]) return false;
    }
    return false;
  }

  static List<int> _parseSemver(String v) {
    final clean = v.split('+').first.split('-').first.trim();
    final parts = clean.split('.');
    return List<int>.generate(
      3,
      (i) => i < parts.length ? (int.tryParse(parts[i]) ?? 0) : 0,
    );
  }

  static final RegExp _bearerRe = RegExp(r'(Bearer\s+)[A-Za-z0-9._\-]+', caseSensitive: false);
  static final RegExp _phoneRe = RegExp(r'(?:\+?964|00964|0)7\d{9}\b');
  static final RegExp _gpsRe = RegExp(r'\b3[0-7]\.\d{4,}\s*,\s*(?:3[8-9]|4[0-9])\.\d{4,}\b');
  static final RegExp _secretKvRe = RegExp(
    r'(password|secret|token|api_key|otp|authorization)\s*[:=]\s*[^\s,\}]+',
    caseSensitive: false,
  );

  /// Strips bearer tokens, secret values, Iraqi phone numbers, and exact GPS pairs from crash text.
  static String sanitizeCrashReport(String raw) {
    return raw
        .replaceAllMapped(_bearerRe, (m) => '${m.group(1)}[REDACTED]')
        .replaceAllMapped(_secretKvRe, (m) => '${m.group(1)}=[REDACTED]')
        .replaceAll(_phoneRe, '[REDACTED_PHONE]')
        .replaceAll(_gpsRe, '[REDACTED_GPS]');
  }
}
