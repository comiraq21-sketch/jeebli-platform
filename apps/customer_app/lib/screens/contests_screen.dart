import 'package:flutter/material.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

/// Contests feature is explicitly disabled until backed by a real server API.
class ContestsScreen extends StatelessWidget {
  const ContestsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: Text(
          loc.tr('المسابقات والجوائز', 'Contests & Prizes'),
          style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
        ),
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.emoji_events_outlined, size: 56, color: JeebliColors.mutedText),
              const SizedBox(height: 12),
              Text(
                loc.tr('المسابقات غير متاحة حالياً', 'Contests are currently unavailable'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.w900,
                  color: JeebliColors.navyText,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                loc.tr(
                  'سيتم الإعلان عن المسابقات الرسمية فور تفعيلها من الخادم.',
                  'Official contests will appear here once activated on the backend.',
                ),
                textAlign: TextAlign.center,
                style: const TextStyle(fontFamily: 'Cairo', fontSize: 13, color: JeebliColors.subText),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
