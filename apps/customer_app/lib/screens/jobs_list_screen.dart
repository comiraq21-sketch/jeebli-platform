import 'package:flutter/material.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

class JobListing {
  final String id;
  final String jobTitle;
  final String employerName;
  final String category;
  final String salary;
  final String workType;
  final String experience;
  final String location;
  final String coverImage;
  final String? iconType;
  final String postedTime;
  final String description;
  final List<String> requirements;
  final List<String> benefits;

  const JobListing({
    required this.id,
    required this.jobTitle,
    required this.employerName,
    required this.category,
    required this.salary,
    required this.workType,
    required this.experience,
    required this.location,
    required this.coverImage,
    this.iconType,
    required this.postedTime,
    required this.description,
    required this.requirements,
    required this.benefits,
  });
}

/// Jobs feature is disabled until backed by a real server API (no static mock listings).
class JobsListScreen extends StatelessWidget {
  const JobsListScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: Text(
          loc.tr('الوظائف', 'Jobs'),
          style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
        ),
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.work_outline_rounded, size: 56, color: JeebliColors.mutedText),
              const SizedBox(height: 12),
              Text(
                loc.tr('قسم الوظائف غير متاح حالياً', 'Jobs section is currently unavailable'),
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
                  'سيتم تفعيل عرض الوظائف الحقيقية فور ربطها بالخادم.',
                  'Live job listings will be enabled once connected to the backend API.',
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
