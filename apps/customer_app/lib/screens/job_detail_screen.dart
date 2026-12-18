import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import '../theme/jeebli_theme.dart';
import 'jobs_list_screen.dart';

import '../state/jeebli_locale.dart';
class JobDetailScreen extends StatefulWidget {
  final JobListing job;

  const JobDetailScreen({super.key, required this.job});

  @override
  State<JobDetailScreen> createState() => _JobDetailScreenState();
}

class _JobDetailScreenState extends State<JobDetailScreen> {
  final TextEditingController _fullNameCtrl = TextEditingController();
  final TextEditingController _addressCtrl = TextEditingController();
  final TextEditingController _phoneCtrl = TextEditingController();
  final TextEditingController _notesCtrl = TextEditingController();

  final ImagePicker _imagePicker = ImagePicker();

  bool _isSaved = false;
  String? _attachedFileName;
  String? _attachedFileType; // 'PDF' or 'صورة'
  String? _attachedFilePath;
  String? _attachedFileSize;

  @override
  void dispose() {
    _fullNameCtrl.dispose();
    _addressCtrl.dispose();
    _phoneCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  void _showSnack(String msg, {bool isError = false}) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: isError ? JeebliColors.badgeRed : JeebliColors.navyPrimary,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Text(
          JeebliLocale.instance.t(msg),
          style: const TextStyle(
            fontFamily: 'Cairo',
            fontWeight: FontWeight.w700,
            color: Colors.white,
          ),
        ),
        duration: const Duration(seconds: 2),
      ),
    );
  }

  String _formatFileSize(int bytes) {
    if (bytes < 1024) return '$bytes B';
    if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB';
  }

  Future<void> _pickPdfFromDevice() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: const ['pdf'],
        allowMultiple: false,
      );
      if (!mounted || result == null || result.files.isEmpty) return;
      final file = result.files.first;
      setState(() {
        _attachedFileName = file.name;
        _attachedFileType = 'PDF';
        _attachedFilePath = file.path;
        _attachedFileSize = _formatFileSize(file.size);
      });
      _showSnack('تم إرفاق ملف PDF بنجاح: ${file.name}');
    } catch (_) {
      if (!mounted) return;
      _showSnack('تعذر فتح ملفات الجهاز، يرجى التحقق من الصلاحيات', isError: true);
    }
  }

  Future<void> _pickImageFromDevice(ImageSource source) async {
    try {
      final XFile? file = await _imagePicker.pickImage(
        source: source,
        imageQuality: 85,
      );
      if (!mounted || file == null) return;
      final len = await file.length();
      if (!mounted) return;
      setState(() {
        _attachedFileName = file.name;
        _attachedFileType = 'صورة';
        _attachedFilePath = file.path;
        _attachedFileSize = _formatFileSize(len);
      });
      _showSnack('تم إرفاق الصورة بنجاح');
    } catch (_) {
      if (!mounted) return;
      _showSnack('تعذر فتح المعرض أو الكاميرا، يرجى التحقق من الصلاحيات', isError: true);
    }
  }

  void _openAttachmentPickerSheet() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          14,
          20,
          MediaQuery.of(ctx).padding.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 44,
                height: 4,
                decoration: BoxDecoration(
                  color: const Color(0xFFDDE3EE),
                  borderRadius: BorderRadius.circular(4),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text(
              JeebliLocale.instance.t('إرفاق السيرة الذاتية أو صورة'),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 16.5,
                fontWeight: FontWeight.w800,
                color: JeebliColors.navyText,
              ),
            ),
            const SizedBox(height: 12),
            _AttachmentOptionTile(
              icon: Icons.picture_as_pdf_rounded,
              iconBg: const Color(0xFFFEE2E2),
              iconColor: JeebliColors.badgeRed,
              title: 'إرفاق ملف PDF (السيرة الذاتية)',
              subtitle: 'فتح ملفات الجهاز لاختيار ملف PDF',
              onTap: () async {
                Navigator.pop(ctx);
                await _pickPdfFromDevice();
              },
            ),
            const SizedBox(height: 8),
            _AttachmentOptionTile(
              icon: Icons.photo_library_rounded,
              iconBg: const Color(0xFFE0F2FE),
              iconColor: const Color(0xFF0284C7),
              title: 'اختيار صورة من المعرض',
              subtitle: 'فتح معرض الصور لإرفاق السيرة الذاتية أو الهوية',
              onTap: () async {
                Navigator.pop(ctx);
                await _pickImageFromDevice(ImageSource.gallery);
              },
            ),
            const SizedBox(height: 8),
            _AttachmentOptionTile(
              icon: Icons.photo_camera_rounded,
              iconBg: const Color(0xFFFEF3C7),
              iconColor: JeebliColors.navyDark,
              title: 'تصوير صورة بالكاميرا',
              subtitle: 'التقاط صورة مباشرة وإرفاقها بالطلب',
              onTap: () async {
                Navigator.pop(ctx);
                await _pickImageFromDevice(ImageSource.camera);
              },
            ),
          ],
        ),
      ),
    );
  }

  void _submitApplication() {
    final name = _fullNameCtrl.text.trim();
    final address = _addressCtrl.text.trim();
    final phone = _phoneCtrl.text.trim();

    if (name.isEmpty) {
      _showSnack('يرجى كتابة الاسم الثلاثي أولاً', isError: true);
      return;
    }
    if (address.isEmpty) {
      _showSnack('يرجى كتابة عنوان السكن', isError: true);
      return;
    }
    if (phone.isEmpty) {
      _showSnack('يرجى إدخال رقم الهاتف للتواصل', isError: true);
      return;
    }

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 30),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 44,
              height: 4,
              decoration: BoxDecoration(
                color: const Color(0xFFDDE3EE),
                borderRadius: BorderRadius.circular(4),
              ),
            ),
            const SizedBox(height: 16),
            Container(
              width: 68,
              height: 68,
              decoration: const BoxDecoration(
                color: Color(0xFFDCFCE7),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle_rounded, size: 42, color: Color(0xFF15803D)),
            ),
            const SizedBox(height: 12),
            Text(
              JeebliLocale.instance.t('تم إرسال طلب التوظيف بنجاح!'),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 18,
                fontWeight: FontWeight.w900,
                color: JeebliColors.navyText,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              JeebliLocale.instance.t('سيتم مراجعة طلبك من قبل ${widget.job.employerName} والتواصل معك عبر الرقم $phone'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 12.5,
                color: JeebliColors.subText,
              ),
            ),
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: JeebliColors.searchFieldBg,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(JeebliLocale.instance.t('المتقدم: $name'), style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, fontWeight: FontWeight.w700)),
                  Text(JeebliLocale.instance.t('الوظيفة: ${widget.job.jobTitle}'), style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: JeebliColors.subText)),
                  Text(JeebliLocale.instance.t('العنوان: $address'), style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: JeebliColors.subText)),
                  if (_attachedFileName != null)
                    Text(JeebliLocale.instance.t('المرفق: $_attachedFileName'), style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF15803D))),
                ],
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              height: 46,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: JeebliColors.yellowBright,
                  foregroundColor: JeebliColors.navyDark,
                  elevation: 0,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                onPressed: () {
                  Navigator.pop(ctx);
                  Navigator.pop(context);
                },
                child: Text(
                  JeebliLocale.instance.t('العودة إلى فرص التوظيف'),
                  style: TextStyle(fontFamily: 'Cairo', fontSize: 14.5, fontWeight: FontWeight.w800),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final topPad = media.padding.top;
    final bottomPad = media.padding.bottom;
    final job = widget.job;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: SingleChildScrollView(
        physics: const BouncingScrollPhysics(),
        padding: EdgeInsets.only(bottom: 36 + bottomPad),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // ==================== 1. Hero Cover + Floating Actions + Employer Card ====================
            SizedBox(
              height: 258 + topPad,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned(
                    top: 0,
                    left: 0,
                    right: 0,
                    height: 186 + topPad,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        Image.asset(job.coverImage, fit: BoxFit.cover),
                        Container(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors: [
                                JeebliColors.navyDark.withValues(alpha: 0.62),
                                Colors.transparent,
                                JeebliColors.navyDark.withValues(alpha: 0.78),
                              ],
                              stops: const [0.0, 0.45, 1.0],
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                  // Top Action Bar (Back + Save + Share)
                  Positioned(
                    top: topPad + 8,
                    left: 14,
                    right: 14,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _JobGlassBtn(
                          icon: Icons.arrow_back_rounded,
                          onTap: () => Navigator.of(context).pop(),
                        ),
                        Row(
                          children: [
                            _JobGlassBtn(
                              icon: _isSaved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
                              iconColor: _isSaved ? JeebliColors.yellowBright : Colors.white,
                              onTap: () {
                                setState(() => _isSaved = !_isSaved);
                                _showSnack(_isSaved ? 'تم حفظ الإعلان الوظيفي' : 'تمت الإزالة من المحفوظات');
                              },
                            ),
                            const SizedBox(width: 8),
                            _JobGlassBtn(
                              icon: Icons.share_rounded,
                              onTap: () {
                                Clipboard.setData(
                                  ClipboardData(text: '${job.jobTitle} في ${job.employerName} عبر جيبلي'),
                                );
                                _showSnack('تم نسخ تفاصيل الوظيفة للمشاركة');
                              },
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  // Floating Employer & Job Identity Card
                  Positioned(
                    left: 14,
                    right: 14,
                    bottom: 0,
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: JeebliColors.cardBorder),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.navyDark.withValues(alpha: 0.10),
                            blurRadius: 16,
                            offset: const Offset(0, 5),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 60,
                            height: 60,
                            decoration: BoxDecoration(
                              color: JeebliColors.navyDark,
                              borderRadius: BorderRadius.circular(17),
                              border: Border.all(color: JeebliColors.yellowBright, width: 2.2),
                            ),
                            child: const Icon(
                              Icons.work_rounded,
                              color: JeebliColors.yellowBright,
                              size: 28,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Flexible(
                                      child: Text(
                                        JeebliLocale.instance.t(job.employerName),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w800,
                                          color: JeebliColors.yellowDeep,
                                        ),
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFDCFCE7),
                                        borderRadius: BorderRadius.circular(9),
                                      ),
                                      child: Text(
                                        JeebliLocale.instance.t('تقديم مفتوح'),
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10,
                                          fontWeight: FontWeight.w800,
                                          color: Color(0xFF15803D),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  JeebliLocale.instance.t(job.jobTitle),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 15,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyText,
                                    height: 1.2,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Row(
                                  children: [
                                    const Icon(Icons.location_on_rounded, size: 13, color: JeebliColors.mutedText),
                                    const SizedBox(width: 3),
                                    Flexible(
                                      child: Text(
                                        JeebliLocale.instance.t('${job.location} • ${job.postedTime}'),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10.5,
                                          color: JeebliColors.mutedText,
                                        ),
                                      ),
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
                ],
              ),
            ),

            const SizedBox(height: 12),

            // ==================== 2. Three Job Info Cards (الراتب | نوع الدوام | الخبرة) ====================
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Row(
                children: [
                  _JobMetricCard(
                    icon: Icons.payments_rounded,
                    iconBg: const Color(0xFFDCFCE7),
                    iconColor: const Color(0xFF15803D),
                    title: 'الراتب الشهري',
                    value: job.salary,
                    valueColor: const Color(0xFF15803D),
                  ),
                  const SizedBox(width: 9),
                  _JobMetricCard(
                    icon: Icons.schedule_rounded,
                    iconBg: const Color(0xFFFEF3C7),
                    iconColor: JeebliColors.navyDark,
                    title: 'نوع الدوام',
                    value: job.workType,
                  ),
                  const SizedBox(width: 9),
                  _JobMetricCard(
                    icon: Icons.workspace_premium_rounded,
                    iconBg: const Color(0xFFE0F2FE),
                    iconColor: const Color(0xFF0369A1),
                    title: 'الخبرة المطلوبة',
                    value: job.experience,
                  ),
                ],
              ),
            ),

            const SizedBox(height: 14),

            // ==================== 3. Full Job Details Card ====================
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Container(
                padding: const EdgeInsets.all(15),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: JeebliColors.cardBorder),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.article_rounded, size: 19, color: JeebliColors.navyPrimary),
                        SizedBox(width: 6),
                        Text(
                          JeebliLocale.instance.t('تفاصيل الإعلان الوظيفي'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      JeebliLocale.instance.t(job.description),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12.5,
                        height: 1.55,
                        color: JeebliColors.subText,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      JeebliLocale.instance.t('المتطلبات والشروط:'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyText,
                      ),
                    ),
                    const SizedBox(height: 6),
                    ...job.requirements.map(
                      (req) => Padding(
                        padding: const EdgeInsets.only(bottom: 5),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Padding(
                              padding: EdgeInsets.only(top: 3),
                              child: Icon(Icons.check_circle_rounded, size: 15, color: JeebliColors.yellowDeep),
                            ),
                            const SizedBox(width: 7),
                            Expanded(
                              child: Text(
                                JeebliLocale.instance.t(req),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 12,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      JeebliLocale.instance.t('المميزات:'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyText,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: job.benefits.map((b) {
                        return Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: JeebliColors.yellowBright.withValues(alpha: 0.22),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(b),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyDark,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 14),

            // ==================== 4. Application Form (4 Fields + PDF/Image Upload + Submit CTA) ====================
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: JeebliColors.yellowBright.withValues(alpha: 0.65), width: 1.4),
                  boxShadow: [
                    BoxShadow(
                      color: JeebliColors.navyDark.withValues(alpha: 0.06),
                      blurRadius: 14,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.assignment_ind_rounded, color: JeebliColors.navyDark, size: 22),
                        SizedBox(width: 7),
                        Text(
                          JeebliLocale.instance.t('نموذج التقديم على الوظيفة'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    // Field 1: الاسم الثلاثي
                    const _FormFieldLabel(label: 'الاسم الثلاثي'),
                    TextField(
                      controller: _fullNameCtrl,
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 13),
                      decoration: _fieldDecoration(
                        hint: 'اكتب اسمك الثلاثي الكامل',
                        icon: Icons.person_outline_rounded,
                      ),
                    ),
                    const SizedBox(height: 10),

                    // Field 2: عنوان السكن
                    const _FormFieldLabel(label: 'عنوان السكن'),
                    TextField(
                      controller: _addressCtrl,
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 13),
                      decoration: _fieldDecoration(
                        hint: 'مثال: بغداد، الكرادة، قرب ساحة كهرمانة',
                        icon: Icons.location_on_outlined,
                      ),
                    ),
                    const SizedBox(height: 10),

                    // Field 3: رقم الهاتف
                    const _FormFieldLabel(label: 'رقم الهاتف'),
                    TextField(
                      controller: _phoneCtrl,
                      keyboardType: TextInputType.phone,
                      textDirection: TextDirection.ltr,
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 13),
                      decoration: _fieldDecoration(
                        hint: '077X XXX XXXX',
                        icon: Icons.phone_outlined,
                      ),
                    ),
                    const SizedBox(height: 10),

                    // Field 4: الملاحظات أو وصف
                    const _FormFieldLabel(label: 'الملاحظات أو الوصف'),
                    TextField(
                      controller: _notesCtrl,
                      maxLines: 3,
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5),
                      decoration: InputDecoration(
                        hintText: JeebliLocale.instance.tn('اكتب نبذة مختصرة عن خبرتك أو أي ملاحظات إضافية...'),
                        hintStyle: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          color: JeebliColors.mutedText,
                        ),
                        filled: true,
                        fillColor: JeebliColors.searchFieldBg,
                        contentPadding: const EdgeInsets.all(12),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide.none,
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(color: JeebliColors.yellowBright, width: 1.5),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),

                    // Button 5: إضافة ملف PDF أو صورة
                    InkWell(
                      onTap: _openAttachmentPickerSheet,
                      borderRadius: BorderRadius.circular(14),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                        decoration: BoxDecoration(
                          color: _attachedFileName != null
                              ? const Color(0xFFECFDF5)
                              : JeebliColors.searchFieldBg,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: _attachedFileName != null
                                ? const Color(0xFF10B981)
                                : const Color(0xFFCBD5E1),
                            width: 1.3,
                          ),
                        ),
                        child: Row(
                          children: [
                            if (_attachedFileType == 'صورة' &&
                                _attachedFilePath != null)
                              ClipRRect(
                                borderRadius: BorderRadius.circular(10),
                                child: Image.file(
                                  File(_attachedFilePath!),
                                  width: 44,
                                  height: 44,
                                  fit: BoxFit.cover,
                                ),
                              )
                            else
                              Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: _attachedFileName != null
                                      ? const Color(0xFF10B981)
                                      : JeebliColors.navyDark,
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: Icon(
                                  _attachedFileType == 'PDF'
                                      ? Icons.picture_as_pdf_rounded
                                      : (_attachedFileType == 'صورة'
                                          ? Icons.image_rounded
                                          : Icons.upload_file_rounded),
                                  color: _attachedFileName != null
                                      ? Colors.white
                                      : JeebliColors.yellowBright,
                                  size: 20,
                                ),
                              ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t(_attachedFileName ?? 'إضافة ملف PDF أو صورة'),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t(_attachedFileName != null
                                        ? 'تم الإرفاق ($_attachedFileType${_attachedFileSize != null ? ' • $_attachedFileSize' : ''})'
                                        : 'اضغط لرفع السيرة الذاتية PDF أو صورة'),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10.5,
                                      color: JeebliColors.mutedText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (_attachedFileName != null)
                              GestureDetector(
                                onTap: () => setState(() {
                                  _attachedFileName = null;
                                  _attachedFileType = null;
                                  _attachedFilePath = null;
                                  _attachedFileSize = null;
                                }),
                                child: const Icon(Icons.close_rounded, size: 19, color: JeebliColors.badgeRed),
                              )
                            else
                              const Icon(Icons.attach_file_rounded, size: 20, color: JeebliColors.navyPrimary),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 16),

                    // Button 6: إرسال طلب التوظيف
                    SizedBox(
                      height: 50,
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: JeebliColors.yellowBright,
                          foregroundColor: JeebliColors.navyDark,
                          elevation: 0,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15)),
                        ),
                        onPressed: _submitApplication,
                        icon: const Icon(Icons.send_rounded, size: 20),
                        label: Text(
                          JeebliLocale.instance.t('إرسال طلب التوظيف'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  InputDecoration _fieldDecoration({required String hint, required IconData icon}) {
    return InputDecoration(
      prefixIcon: Icon(icon, size: 19, color: JeebliColors.navyPrimary),
      hintText: JeebliLocale.instance.tn(hint),
      hintStyle: const TextStyle(
        fontFamily: 'Cairo',
        fontSize: 12,
        color: JeebliColors.mutedText,
      ),
      filled: true,
      fillColor: JeebliColors.searchFieldBg,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide.none,
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: JeebliColors.yellowBright, width: 1.5),
      ),
    );
  }
}

class _JobGlassBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final Color iconColor;

  const _JobGlassBtn({
    required this.icon,
    required this.onTap,
    this.iconColor = Colors.white,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(
          color: Colors.black.withValues(alpha: 0.42),
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white.withValues(alpha: 0.35), width: 1.2),
        ),
        child: Icon(icon, size: 20, color: iconColor),
      ),
    );
  }
}

class _JobMetricCard extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String value;
  final Color? valueColor;

  const _JobMetricCard({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.value,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: JeebliColors.cardBorder),
          boxShadow: [
            BoxShadow(
              color: JeebliColors.navyDark.withValues(alpha: 0.05),
              blurRadius: 9,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
              child: Icon(icon, size: 18, color: iconColor),
            ),
            const SizedBox(height: 5),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                JeebliLocale.instance.t(value),
                maxLines: 1,
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 11.5,
                  fontWeight: FontWeight.w900,
                  color: valueColor ?? JeebliColors.navyDark,
                ),
              ),
            ),
            Text(
              JeebliLocale.instance.t(title),
              maxLines: 1,
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 10,
                fontWeight: FontWeight.w600,
                color: JeebliColors.mutedText,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FormFieldLabel extends StatelessWidget {
  final String label;
  const _FormFieldLabel({required this.label});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 5, right: 2),
      child: Text(
        JeebliLocale.instance.t(label),
        style: const TextStyle(
          fontFamily: 'Cairo',
          fontSize: 12.5,
          fontWeight: FontWeight.w800,
          color: JeebliColors.navyText,
        ),
      ),
    );
  }
}

class _AttachmentOptionTile extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _AttachmentOptionTile({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: JeebliColors.searchFieldBg,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(color: iconBg, borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, color: iconColor, size: 22),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    JeebliLocale.instance.t(title),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      color: JeebliColors.navyText,
                    ),
                  ),
                  Text(
                    JeebliLocale.instance.t(subtitle),
                    style: const TextStyle(fontFamily: 'Cairo', fontSize: 11, color: JeebliColors.mutedText),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, color: JeebliColors.mutedText),
          ],
        ),
      ),
    );
  }
}
