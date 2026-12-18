import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';
import 'courier_map_picker_screen.dart';

import '../state/jeebli_locale.dart';
class _WizardCountryDialCode {
  final String name;
  final String iso;
  final String code;

  const _WizardCountryDialCode({
    required this.name,
    required this.iso,
    required this.code,
  });
}

/// Guided Steps 2 & 3 after confirming a point on the map:
/// - Step 2 (index 0): «حدد نوع عنوانك» (الشقة، منزل، المجمع السكني، المكتب، الفندق، أخرى)
/// - Step 3 (index 1): «إكمال تفاصيل العنوان» (all address fields + Back to Step 2 + Save)
class AddAddressStepsScreen extends StatefulWidget {
  final bool isPickup;
  final SavedCourierAddress draftAddress;

  const AddAddressStepsScreen({
    super.key,
    required this.isPickup,
    required this.draftAddress,
  });

  @override
  State<AddAddressStepsScreen> createState() => _AddAddressStepsScreenState();
}

class _AddAddressStepsScreenState extends State<AddAddressStepsScreen> {
  final ImagePicker _imagePicker = ImagePicker();

  /// 0 = «حدد نوع عنوانك» (Tab 2)
  /// 1 = «إكمال تفاصيل العنوان» (Tab 3)
  int _currentTab = 0;

  late String _addressType;
  late final TextEditingController _labelCtrl;
  late final TextEditingController _areaStreetCtrl;
  late final TextEditingController _buildingCtrl;
  late final TextEditingController _floorCtrl;
  late final TextEditingController _phoneCtrl;
  late final TextEditingController _landmarkCtrl;

  String _countryCode = '+964';
  String? _photoPath;

  static const List<({String title, String subtitle, IconData icon})>
      _addressTypes = [
    (
      title: 'الشقة',
      subtitle: 'شقة سكنية داخل عمارة أو بناية',
      icon: Icons.apartment_rounded,
    ),
    (
      title: 'منزل',
      subtitle: 'دار أو منزل مستقل',
      icon: Icons.home_rounded,
    ),
    (
      title: 'المجمع السكني',
      subtitle: 'مجمع سكني مغلق أو أبراج سكنية',
      icon: Icons.domain_rounded,
    ),
    (
      title: 'المكتب',
      subtitle: 'مقر عمل، شركة، أو مكتب تجاري',
      icon: Icons.business_center_rounded,
    ),
    (
      title: 'الفندق',
      subtitle: 'فندق أو شقق فندقية',
      icon: Icons.hotel_rounded,
    ),
    (
      title: 'أخرى',
      subtitle: 'محل، مستشفى، جامعة، أو موقع آخر',
      icon: Icons.location_city_rounded,
    ),
  ];

  static const List<String> _placeTypeChips = [
    'بيت',
    'محل',
    'شقة',
    'عمل',
  ];

  static const List<_WizardCountryDialCode> _countries = [
    _WizardCountryDialCode(name: 'العراق', iso: 'IQ', code: '+964'),
    _WizardCountryDialCode(name: 'الإمارات العربية المتحدة', iso: 'AE', code: '+971'),
    _WizardCountryDialCode(name: 'المملكة العربية السعودية', iso: 'SA', code: '+966'),
    _WizardCountryDialCode(name: 'الأردن', iso: 'JO', code: '+962'),
    _WizardCountryDialCode(name: 'الكويت', iso: 'KW', code: '+965'),
    _WizardCountryDialCode(name: 'قطر', iso: 'QA', code: '+974'),
    _WizardCountryDialCode(name: 'البحرين', iso: 'BH', code: '+973'),
    _WizardCountryDialCode(name: 'سلطنة عمان', iso: 'OM', code: '+968'),
    _WizardCountryDialCode(name: 'مصر', iso: 'EG', code: '+20'),
    _WizardCountryDialCode(name: 'لبنان', iso: 'LB', code: '+961'),
    _WizardCountryDialCode(name: 'سوريا', iso: 'SY', code: '+963'),
    _WizardCountryDialCode(name: 'فلسطين', iso: 'PS', code: '+970'),
    _WizardCountryDialCode(name: 'اليمن', iso: 'YE', code: '+967'),
    _WizardCountryDialCode(name: 'المغرب', iso: 'MA', code: '+212'),
    _WizardCountryDialCode(name: 'الجزائر', iso: 'DZ', code: '+213'),
    _WizardCountryDialCode(name: 'تونس', iso: 'TN', code: '+216'),
    _WizardCountryDialCode(name: 'ليبيا', iso: 'LY', code: '+218'),
    _WizardCountryDialCode(name: 'السودان', iso: 'SD', code: '+249'),
    _WizardCountryDialCode(name: 'موريتانيا', iso: 'MR', code: '+222'),
    _WizardCountryDialCode(name: 'الصومال', iso: 'SO', code: '+252'),
    _WizardCountryDialCode(name: 'جيبوتي', iso: 'DJ', code: '+253'),
    _WizardCountryDialCode(name: 'جزر القمر', iso: 'KM', code: '+269'),
    _WizardCountryDialCode(name: 'تركيا', iso: 'TR', code: '+90'),
    _WizardCountryDialCode(name: 'إيران', iso: 'IR', code: '+98'),
    _WizardCountryDialCode(name: 'الولايات المتحدة', iso: 'US', code: '+1'),
    _WizardCountryDialCode(name: 'كندا', iso: 'CA', code: '+1'),
    _WizardCountryDialCode(name: 'المملكة المتحدة', iso: 'GB', code: '+44'),
    _WizardCountryDialCode(name: 'ألمانيا', iso: 'DE', code: '+49'),
    _WizardCountryDialCode(name: 'فرنسا', iso: 'FR', code: '+33'),
    _WizardCountryDialCode(name: 'إيطاليا', iso: 'IT', code: '+39'),
    _WizardCountryDialCode(name: 'إسبانيا', iso: 'ES', code: '+34'),
    _WizardCountryDialCode(name: 'هولندا', iso: 'NL', code: '+31'),
    _WizardCountryDialCode(name: 'السويد', iso: 'SE', code: '+46'),
    _WizardCountryDialCode(name: 'النرويج', iso: 'NO', code: '+47'),
    _WizardCountryDialCode(name: 'سويسرا', iso: 'CH', code: '+41'),
    _WizardCountryDialCode(name: 'روسيا', iso: 'RU', code: '+7'),
    _WizardCountryDialCode(name: 'الصين', iso: 'CN', code: '+86'),
    _WizardCountryDialCode(name: 'اليابان', iso: 'JP', code: '+81'),
    _WizardCountryDialCode(name: 'الهند', iso: 'IN', code: '+91'),
    _WizardCountryDialCode(name: 'باكستان', iso: 'PK', code: '+92'),
    _WizardCountryDialCode(name: 'ماليزيا', iso: 'MY', code: '+60'),
    _WizardCountryDialCode(name: 'أستراليا', iso: 'AU', code: '+61'),
  ];

  @override
  void initState() {
    super.initState();
    _addressType = widget.draftAddress.addressType;
    _labelCtrl = TextEditingController(text: widget.draftAddress.label);
    _areaStreetCtrl = TextEditingController(text: widget.draftAddress.address);
    _buildingCtrl = TextEditingController(text: widget.draftAddress.buildingName);
    _floorCtrl = TextEditingController(text: widget.draftAddress.floorNumber);
    _phoneCtrl = TextEditingController(text: widget.draftAddress.phoneNumber);
    _landmarkCtrl = TextEditingController(text: widget.draftAddress.landmarkNotes);
    _countryCode = widget.draftAddress.countryCode.isNotEmpty
        ? widget.draftAddress.countryCode
        : '+964';
    _photoPath = widget.draftAddress.photoPath;
  }

  @override
  void dispose() {
    _labelCtrl.dispose();
    _areaStreetCtrl.dispose();
    _buildingCtrl.dispose();
    _floorCtrl.dispose();
    _phoneCtrl.dispose();
    _landmarkCtrl.dispose();
    super.dispose();
  }

  _WizardCountryDialCode get _selectedCountry {
    for (final c in _countries) {
      if (c.code == _countryCode) return c;
    }
    return _countries.first;
  }

  void _selectTypeAndAdvance(String typeTitle) {
    setState(() {
      _addressType = typeTitle;
      if (_labelCtrl.text.trim().isEmpty || _labelCtrl.text.trim() == 'المنزل') {
        _labelCtrl.text = typeTitle;
      }
      _currentTab = 1;
    });
  }

  void _goBack() {
    if (_currentTab == 1) {
      setState(() => _currentTab = 0);
    } else {
      Navigator.of(context).pop();
    }
  }

  void _saveAddress() {
    final label = _labelCtrl.text.trim().isNotEmpty
        ? _labelCtrl.text.trim()
        : _addressType;
    final areaStreet = _areaStreetCtrl.text.trim().isNotEmpty
        ? _areaStreetCtrl.text.trim()
        : widget.draftAddress.address;

    final saved = widget.draftAddress.copyWith(
      label: label,
      addressType: _addressType,
      address: areaStreet,
      buildingName: _buildingCtrl.text.trim(),
      floorNumber: _floorCtrl.text.trim(),
      countryCode: _countryCode,
      phoneNumber: _phoneCtrl.text.trim(),
      landmarkNotes: _landmarkCtrl.text.trim(),
      photoPath: _photoPath,
      clearPhoto: _photoPath == null,
    );

    Navigator.of(context).pop(saved);
  }

  void _openCountryCodeSheet() {
    final searchCtrl = TextEditingController();
    String query = '';

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModal) {
          final q = query.trim().toLowerCase();
          final filtered = _countries.where((c) {
            if (q.isEmpty) return true;
            return c.name.toLowerCase().contains(q) ||
                c.iso.toLowerCase().contains(q) ||
                c.code.contains(q) ||
                c.code.replaceAll('+', '').contains(q);
          }).toList();

          return Container(
            height: MediaQuery.of(ctx).size.height * 0.78,
            decoration: const BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            child: SafeArea(
              top: false,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
                    child: Column(
                      children: [
                        Container(
                          width: 46,
                          height: 4.5,
                          decoration: BoxDecoration(
                            color: const Color(0xFFDDE3EE),
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            const Icon(
                              Icons.public_rounded,
                              color: JeebliColors.navyPrimary,
                              size: 22,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                JeebliLocale.instance.t('اختر رمز الدولة'),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 17,
                                  fontWeight: FontWeight.w900,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                            ),
                            IconButton(
                              onPressed: () => Navigator.pop(ctx),
                              icon: const Icon(Icons.close_rounded, size: 20),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
                    child: TextField(
                      controller: searchCtrl,
                      onChanged: (v) => setModal(() => query = v),
                      style: const TextStyle(fontFamily: 'Cairo', fontSize: 13),
                      decoration: InputDecoration(
                        hintText: JeebliLocale.instance.tn('ابحث باسم الدولة أو الرمز (مثل: العراق أو 964)...'),
                        hintStyle: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          color: JeebliColors.subText,
                        ),
                        prefixIcon: const Icon(
                          Icons.search_rounded,
                          color: JeebliColors.navyPrimary,
                        ),
                        filled: true,
                        fillColor: JeebliColors.searchFieldBg,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(16),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                      itemCount: filtered.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final c = filtered[i];
                        final active = c.code == _countryCode &&
                            c.iso == _selectedCountry.iso;
                        return InkWell(
                          onTap: () {
                            setState(() => _countryCode = c.code);
                            Navigator.pop(ctx);
                          },
                          borderRadius: BorderRadius.circular(15),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 10,
                            ),
                            decoration: BoxDecoration(
                              color: active
                                  ? const Color(0xFFFFFBEB)
                                  : JeebliColors.pageBg,
                              borderRadius: BorderRadius.circular(15),
                              border: Border.all(
                                color: active
                                    ? JeebliColors.yellowBright
                                    : JeebliColors.cardBorder,
                                width: active ? 1.6 : 1,
                              ),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 34,
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: active
                                        ? JeebliColors.navyDark
                                        : Colors.white,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t(c.iso),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      fontWeight: FontWeight.w900,
                                      color: active
                                          ? JeebliColors.yellowBright
                                          : JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 11),
                                Expanded(
                                  child: Text(
                                    JeebliLocale.instance.t(c.name),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t(c.code),
                                  textDirection: TextDirection.ltr,
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w900,
                                    color: active
                                        ? const Color(0xFF15803D)
                                        : JeebliColors.navyPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  void _openAddPhotoSheet() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          18,
          14,
          18,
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
              JeebliLocale.instance.t('إضافة صورة للموقع أو المبنى'),
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 16,
                fontWeight: FontWeight.w900,
                color: JeebliColors.navyText,
              ),
            ),
            const SizedBox(height: 12),
            InkWell(
              onTap: () async {
                Navigator.pop(ctx);
                await _pickPhoto(ImageSource.camera);
              },
              borderRadius: BorderRadius.circular(15),
              child: Container(
                padding: const EdgeInsets.all(13),
                decoration: BoxDecoration(
                  color: JeebliColors.navyDark,
                  borderRadius: BorderRadius.circular(15),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.photo_camera_rounded,
                      color: JeebliColors.yellowBright,
                      size: 24,
                    ),
                    SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        JeebliLocale.instance.t('فتح الكاميرا'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14.5,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            InkWell(
              onTap: () async {
                Navigator.pop(ctx);
                await _pickPhoto(ImageSource.gallery);
              },
              borderRadius: BorderRadius.circular(15),
              child: Container(
                padding: const EdgeInsets.all(13),
                decoration: BoxDecoration(
                  color: JeebliColors.pageBg,
                  borderRadius: BorderRadius.circular(15),
                  border: Border.all(color: JeebliColors.cardBorder),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.photo_library_rounded,
                      color: Color(0xFF0284C7),
                      size: 24,
                    ),
                    SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        JeebliLocale.instance.t('فتح المعرض'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyText,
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

  Future<void> _pickPhoto(ImageSource source) async {
    try {
      final XFile? file = await _imagePicker.pickImage(
        source: source,
        imageQuality: 85,
      );
      if (!mounted || file == null) return;
      setState(() => _photoPath = file.path);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            JeebliLocale.instance.t('تعذر فتح الكاميرا أو المعرض'),
            style: TextStyle(fontFamily: 'Cairo'),
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;
    final headerTitle =
        _currentTab == 0 ? 'حدد نوع عنوانك' : 'إكمال تفاصيل العنوان';
    final headerSub = widget.isPickup
        ? 'إضافة عنوان استلام جديد'
        : 'إضافة عنوان تسليم جديد';

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== 1. Curved Header + 3-Step Indicator ====================
          Stack(
            children: [
              CustomPaint(
                size: Size(MediaQuery.of(context).size.width, topPad + 114),
                painter: SubpageWaveHeaderPainter(),
              ),
              Positioned(
                top: topPad + 10,
                left: 14,
                right: 14,
                child: Row(
                  children: [
                    GestureDetector(
                      onTap: _goBack,
                      child: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.14),
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.25),
                          ),
                        ),
                        child: const Icon(
                          Icons.arrow_back_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            JeebliLocale.instance.t(headerTitle),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 19.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              height: 1.15,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t(headerSub),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              color: Color(0xFFD6E2F5),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        JeebliLocale.instance.t(_currentTab == 0 ? '2 / 3' : '3 / 3'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyDark,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),

          // Step Progress Pills
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 2, 14, 10),
            child: Row(
              children: [
                const _StepBadge(num: '1', label: 'الموقع', done: true, active: false),
                const Expanded(child: Divider(color: Color(0xFF10B981), thickness: 2)),
                _StepBadge(
                  num: '2',
                  label: 'نوع العنوان',
                  done: _currentTab > 0,
                  active: _currentTab == 0,
                ),
                Expanded(
                  child: Divider(
                    color: _currentTab > 0
                        ? const Color(0xFF10B981)
                        : const Color(0xFFDDE3EE),
                    thickness: 2,
                  ),
                ),
                _StepBadge(
                  num: '3',
                  label: 'التفاصيل',
                  done: false,
                  active: _currentTab == 1,
                ),
              ],
            ),
          ),

          // ==================== 2. Step Body ====================
          Expanded(
            child: _currentTab == 0
                ? _buildSelectTypeStep()
                : _buildCompleteDetailsStep(),
          ),

          // ==================== 3. Bottom Bar for Step 3 (رجوع + حفظ) ====================
          if (_currentTab == 1)
            Container(
              padding: EdgeInsets.fromLTRB(14, 12, 14, bottomPad + 12),
              decoration: const BoxDecoration(
                color: Colors.white,
                boxShadow: [
                  BoxShadow(
                    color: Color(0x180A244D),
                    blurRadius: 16,
                    offset: Offset(0, -4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  // زر الرجوع -> التبويب السابق (حدد نوع عنوانك)
                  Expanded(
                    flex: 4,
                    child: SizedBox(
                      height: 50,
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: JeebliColors.navyDark,
                          side: const BorderSide(
                            color: JeebliColors.navyPrimary,
                            width: 1.4,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        onPressed: _goBack,
                        icon: const Icon(Icons.arrow_forward_rounded, size: 19),
                        label: Text(
                          JeebliLocale.instance.t('رجوع'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  // زر الحفظ
                  Expanded(
                    flex: 6,
                    child: SizedBox(
                      height: 50,
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: JeebliColors.yellowBright,
                          foregroundColor: JeebliColors.navyDark,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        onPressed: _saveAddress,
                        icon: const Icon(Icons.check_circle_rounded, size: 20),
                        label: Text(
                          JeebliLocale.instance.t('حفظ'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  /// Step 2 (Tab 2): Vertical sequential list of address types
  Widget _buildSelectTypeStep() {
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
      itemCount: _addressTypes.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final item = _addressTypes[index];
        final selected = _addressType == item.title;

        return InkWell(
          onTap: () => _selectTypeAndAdvance(item.title),
          borderRadius: BorderRadius.circular(18),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: selected
                    ? JeebliColors.yellowBright
                    : JeebliColors.cardBorder,
                width: selected ? 1.8 : 1,
              ),
              boxShadow: [
                BoxShadow(
                  color: JeebliColors.navyDark.withValues(alpha: 0.05),
                  blurRadius: 10,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: Row(
              children: [
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(
                    color: selected
                        ? JeebliColors.navyDark
                        : JeebliColors.searchFieldBg,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Icon(
                    item.icon,
                    color: selected
                        ? JeebliColors.yellowBright
                        : JeebliColors.navyPrimary,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        JeebliLocale.instance.t(item.title),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 15,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyText,
                        ),
                      ),
                      Text(
                        JeebliLocale.instance.t(item.subtitle),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11.5,
                          color: JeebliColors.subText,
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(
                  Icons.chevron_right_rounded,
                  color: JeebliColors.navyPrimary,
                  size: 24,
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  /// Step 3 (Tab 3): Complete address details form
  Widget _buildCompleteDetailsStep() {
    final selectedC = _selectedCountry;

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: JeebliColors.cardBorder),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // 1. نوع عنوانك (Dropdown)
                const _WizardFieldLabel('نوع عنوانك'),
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  decoration: BoxDecoration(
                    color: JeebliColors.searchFieldBg,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: DropdownButtonHideUnderline(
                    child: DropdownButton<String>(
                      value: _addressType,
                      isExpanded: true,
                      borderRadius: BorderRadius.circular(16),
                      dropdownColor: Colors.white,
                      icon: const Icon(
                        Icons.keyboard_arrow_down_rounded,
                        color: JeebliColors.navyPrimary,
                      ),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: JeebliColors.navyText,
                      ),
                      items: _addressTypes.map((t) {
                        return DropdownMenuItem<String>(
                          value: t.title,
                          child: Row(
                            children: [
                              Icon(t.icon, size: 18, color: JeebliColors.navyPrimary),
                              const SizedBox(width: 9),
                              Text(JeebliLocale.instance.t(t.title)),
                            ],
                          ),
                        );
                      }).toList(),
                      onChanged: (val) {
                        if (val != null) setState(() => _addressType = val);
                      },
                    ),
                  ),
                ),

                const SizedBox(height: 12),

                // 2. نوع / اسم العنوان
                const _WizardFieldLabel('نوع / اسم العنوان'),
                const SizedBox(height: 6),
                SizedBox(
                  height: 32,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _placeTypeChips.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 7),
                    itemBuilder: (_, i) {
                      final t = _placeTypeChips[i];
                      final sel = _labelCtrl.text.trim() == t;
                      return GestureDetector(
                        onTap: () => setState(() => _labelCtrl.text = t),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 13),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: sel
                                ? JeebliColors.navyDark
                                : JeebliColors.searchFieldBg,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Text(
                            JeebliLocale.instance.t(t),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: sel
                                  ? JeebliColors.yellowBright
                                  : JeebliColors.navyText,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 8),
                _buildInput(
                  controller: _labelCtrl,
                  hint: 'مثال: بيت، محل، شقة...',
                  icon: Icons.home_work_outlined,
                ),

                const SizedBox(height: 12),

                // 3. المنطقة / الشارع
                const _WizardFieldLabel('المنطقة / الشارع'),
                const SizedBox(height: 6),
                _buildInput(
                  controller: _areaStreetCtrl,
                  hint: 'المنطقة والشارع',
                  icon: Icons.map_outlined,
                ),

                const SizedBox(height: 12),

                // 4. اسم أو رقم المبنى
                const _WizardFieldLabel('اسم أو رقم المبنى'),
                const SizedBox(height: 6),
                _buildInput(
                  controller: _buildingCtrl,
                  hint: 'مثال: بناية النور أو دار رقم 24',
                  icon: Icons.apartment_rounded,
                ),

                const SizedBox(height: 12),

                // 5. رقم الطابق أو العنوان
                const _WizardFieldLabel('رقم الطابق أو العنوان'),
                const SizedBox(height: 6),
                _buildInput(
                  controller: _floorCtrl,
                  hint: 'مثال: الطابق الثاني، شقة 5',
                  icon: Icons.layers_outlined,
                ),

                const SizedBox(height: 12),

                // 6. رقم الهاتف + رمز الدولة
                const _WizardFieldLabel('رقم الهاتف'),
                const SizedBox(height: 6),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                        textDirection: TextDirection.ltr,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: InputDecoration(
                          hintText: '77X XXX XXXX',
                          hintStyle: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12.5,
                            color: JeebliColors.subText,
                          ),
                          filled: true,
                          fillColor: JeebliColors.searchFieldBg,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: BorderSide.none,
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 13,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    GestureDetector(
                      onTap: _openCountryCodeSheet,
                      child: Container(
                        height: 48,
                        padding: const EdgeInsets.symmetric(horizontal: 11),
                        decoration: BoxDecoration(
                          color: JeebliColors.navyDark,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              JeebliLocale.instance.t('${selectedC.iso} ${selectedC.code}'),
                              textDirection: TextDirection.ltr,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12.5,
                                fontWeight: FontWeight.w900,
                                color: JeebliColors.yellowBright,
                              ),
                            ),
                            const SizedBox(width: 3),
                            const Icon(
                              Icons.keyboard_arrow_down_rounded,
                              color: Colors.white,
                              size: 18,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // 7. بطاقة ساعد المندوب بالوصول
          Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: JeebliColors.yellowBright,
                width: 1.3,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.assistant_navigation,
                      color: JeebliColors.navyPrimary,
                      size: 20,
                    ),
                    SizedBox(width: 7),
                    Text(
                      JeebliLocale.instance.t('ساعد المندوب بالوصول'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: JeebliColors.navyText,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _landmarkCtrl,
                  minLines: 3,
                  maxLines: 5,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 13,
                    color: JeebliColors.navyText,
                  ),
                  decoration: InputDecoration(
                    hintText: JeebliLocale.instance.tn('معالم قريبة أو نقطة دالة أو ملاحظات التوصيل...'),
                    hintStyle: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12,
                      color: JeebliColors.subText,
                    ),
                    filled: true,
                    fillColor: JeebliColors.searchFieldBg,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide.none,
                    ),
                    contentPadding: const EdgeInsets.all(13),
                  ),
                ),
                const SizedBox(height: 10),
                if (_photoPath != null) ...[
                  Stack(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: Image.file(
                          File(_photoPath!),
                          height: 135,
                          width: double.infinity,
                          fit: BoxFit.cover,
                        ),
                      ),
                      Positioned(
                        top: 8,
                        left: 8,
                        child: GestureDetector(
                          onTap: () => setState(() => _photoPath = null),
                          child: Container(
                            width: 30,
                            height: 30,
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.65),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.close_rounded,
                              color: Colors.white,
                              size: 18,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                ],
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    foregroundColor: JeebliColors.navyDark,
                    side: const BorderSide(
                      color: JeebliColors.navyPrimary,
                      width: 1.2,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  onPressed: _openAddPhotoSheet,
                  icon: const Icon(Icons.add_a_photo_rounded, size: 20),
                  label: Text(
                    JeebliLocale.instance.t(_photoPath == null ? 'إضافة صورة' : 'تغيير الصورة المرفقة'),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildInput({
    required TextEditingController controller,
    required String hint,
    required IconData icon,
  }) {
    return TextField(
      controller: controller,
      style: const TextStyle(
        fontFamily: 'Cairo',
        fontSize: 13,
        color: JeebliColors.navyText,
      ),
      decoration: InputDecoration(
        hintText: JeebliLocale.instance.tn(hint),
        hintStyle: const TextStyle(
          fontFamily: 'Cairo',
          fontSize: 12,
          color: JeebliColors.subText,
        ),
        prefixIcon: Icon(icon, size: 19, color: JeebliColors.navyPrimary),
        filled: true,
        fillColor: JeebliColors.searchFieldBg,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide.none,
        ),
      ),
    );
  }
}

class _WizardFieldLabel extends StatelessWidget {
  final String text;
  const _WizardFieldLabel(this.text);

  @override
  Widget build(BuildContext context) {
    return Text(
      JeebliLocale.instance.t(text),
      style: const TextStyle(
        fontFamily: 'Cairo',
        fontSize: 12.5,
        fontWeight: FontWeight.w800,
        color: JeebliColors.navyText,
      ),
    );
  }
}

class _StepBadge extends StatelessWidget {
  final String num;
  final String label;
  final bool done;
  final bool active;

  const _StepBadge({
    required this.num,
    required this.label,
    required this.done,
    required this.active,
  });

  @override
  Widget build(BuildContext context) {
    final bg = done
        ? const Color(0xFF10B981)
        : (active ? JeebliColors.navyDark : Colors.white);
    final fg = done
        ? Colors.white
        : (active ? JeebliColors.yellowBright : JeebliColors.subText);

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 24,
          height: 24,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: bg,
            shape: BoxShape.circle,
            border: Border.all(
              color: done
                  ? const Color(0xFF10B981)
                  : (active ? JeebliColors.yellowBright : JeebliColors.cardBorder),
              width: 1.4,
            ),
          ),
          child: done
              ? const Icon(Icons.check_rounded, size: 14, color: Colors.white)
              : Text(
                  JeebliLocale.instance.t(num),
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 11,
                    fontWeight: FontWeight.w900,
                    color: fg,
                  ),
                ),
        ),
        const SizedBox(width: 5),
        Text(
          JeebliLocale.instance.t(label),
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 11,
            fontWeight: active || done ? FontWeight.w800 : FontWeight.w600,
            color: active || done ? JeebliColors.navyText : JeebliColors.subText,
          ),
        ),
      ],
    );
  }
}
