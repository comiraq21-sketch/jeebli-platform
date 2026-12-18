import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';
import 'courier_map_picker_screen.dart';

import '../state/jeebli_locale.dart';
class AddressDetailResult {
  final SavedCourierAddress? updated;
  final String? deletedId;

  const AddressDetailResult({this.updated, this.deletedId});
}

class _CountryDialCode {
  final String name;
  final String iso;
  final String code;

  const _CountryDialCode({
    required this.name,
    required this.iso,
    required this.code,
  });
}

class AddressDetailScreen extends StatefulWidget {
  final SavedCourierAddress address;
  final bool isPickup;

  const AddressDetailScreen({
    super.key,
    required this.address,
    required this.isPickup,
  });

  @override
  State<AddressDetailScreen> createState() => _AddressDetailScreenState();
}

class _AddressDetailScreenState extends State<AddressDetailScreen> {
  final MapController _previewMapCtrl = MapController();
  final ImagePicker _imagePicker = ImagePicker();

  late final TextEditingController _labelCtrl;
  late final TextEditingController _areaStreetCtrl;
  late final TextEditingController _buildingCtrl;
  late final TextEditingController _floorCtrl;
  late final TextEditingController _phoneCtrl;
  late final TextEditingController _landmarkCtrl;

  late double _lat;
  late double _lng;
  late String _addressType;
  late String _countryCode;
  String? _photoPath;

  static const List<String> _addressTypeOptions = [
    'الشقة',
    'منزل',
    'المجمع السكني',
    'المكتب',
    'الفندق',
    'أخرى',
  ];

  static const List<String> _placeTypeChips = [
    'بيت',
    'محل',
    'شقة',
    'عمل',
  ];

  static const List<_CountryDialCode> _countries = [
    // Arab Countries (Prioritized at top)
    _CountryDialCode(name: 'العراق', iso: 'IQ', code: '+964'),
    _CountryDialCode(name: 'الإمارات العربية المتحدة', iso: 'AE', code: '+971'),
    _CountryDialCode(name: 'المملكة العربية السعودية', iso: 'SA', code: '+966'),
    _CountryDialCode(name: 'الأردن', iso: 'JO', code: '+962'),
    _CountryDialCode(name: 'الكويت', iso: 'KW', code: '+965'),
    _CountryDialCode(name: 'قطر', iso: 'QA', code: '+974'),
    _CountryDialCode(name: 'البحرين', iso: 'BH', code: '+973'),
    _CountryDialCode(name: 'سلطنة عمان', iso: 'OM', code: '+968'),
    _CountryDialCode(name: 'مصر', iso: 'EG', code: '+20'),
    _CountryDialCode(name: 'لبنان', iso: 'LB', code: '+961'),
    _CountryDialCode(name: 'سوريا', iso: 'SY', code: '+963'),
    _CountryDialCode(name: 'فلسطين', iso: 'PS', code: '+970'),
    _CountryDialCode(name: 'اليمن', iso: 'YE', code: '+967'),
    _CountryDialCode(name: 'المغرب', iso: 'MA', code: '+212'),
    _CountryDialCode(name: 'الجزائر', iso: 'DZ', code: '+213'),
    _CountryDialCode(name: 'تونس', iso: 'TN', code: '+216'),
    _CountryDialCode(name: 'ليبيا', iso: 'LY', code: '+218'),
    _CountryDialCode(name: 'السودان', iso: 'SD', code: '+249'),
    _CountryDialCode(name: 'موريتانيا', iso: 'MR', code: '+222'),
    _CountryDialCode(name: 'الصومال', iso: 'SO', code: '+252'),
    _CountryDialCode(name: 'جيبوتي', iso: 'DJ', code: '+253'),
    _CountryDialCode(name: 'جزر القمر', iso: 'KM', code: '+269'),
    // Regional & International Countries
    _CountryDialCode(name: 'تركيا', iso: 'TR', code: '+90'),
    _CountryDialCode(name: 'إيران', iso: 'IR', code: '+98'),
    _CountryDialCode(name: 'الولايات المتحدة', iso: 'US', code: '+1'),
    _CountryDialCode(name: 'كندا', iso: 'CA', code: '+1'),
    _CountryDialCode(name: 'المملكة المتحدة', iso: 'GB', code: '+44'),
    _CountryDialCode(name: 'ألمانيا', iso: 'DE', code: '+49'),
    _CountryDialCode(name: 'فرنسا', iso: 'FR', code: '+33'),
    _CountryDialCode(name: 'إيطاليا', iso: 'IT', code: '+39'),
    _CountryDialCode(name: 'إسبانيا', iso: 'ES', code: '+34'),
    _CountryDialCode(name: 'هولندا', iso: 'NL', code: '+31'),
    _CountryDialCode(name: 'بلجيكا', iso: 'BE', code: '+32'),
    _CountryDialCode(name: 'السويد', iso: 'SE', code: '+46'),
    _CountryDialCode(name: 'النرويج', iso: 'NO', code: '+47'),
    _CountryDialCode(name: 'الدنمارك', iso: 'DK', code: '+45'),
    _CountryDialCode(name: 'فنلندا', iso: 'FI', code: '+358'),
    _CountryDialCode(name: 'سويسرا', iso: 'CH', code: '+41'),
    _CountryDialCode(name: 'النمسا', iso: 'AT', code: '+43'),
    _CountryDialCode(name: 'اليونان', iso: 'GR', code: '+30'),
    _CountryDialCode(name: 'البرتغال', iso: 'PT', code: '+351'),
    _CountryDialCode(name: 'بولندا', iso: 'PL', code: '+48'),
    _CountryDialCode(name: 'رومانيا', iso: 'RO', code: '+40'),
    _CountryDialCode(name: 'أوكرانيا', iso: 'UA', code: '+380'),
    _CountryDialCode(name: 'روسيا', iso: 'RU', code: '+7'),
    _CountryDialCode(name: 'أذربيجان', iso: 'AZ', code: '+994'),
    _CountryDialCode(name: 'جورجيا', iso: 'GE', code: '+995'),
    _CountryDialCode(name: 'أرمينيا', iso: 'AM', code: '+374'),
    _CountryDialCode(name: 'قبرص', iso: 'CY', code: '+357'),
    _CountryDialCode(name: 'الصين', iso: 'CN', code: '+86'),
    _CountryDialCode(name: 'اليابان', iso: 'JP', code: '+81'),
    _CountryDialCode(name: 'كوريا الجنوبية', iso: 'KR', code: '+82'),
    _CountryDialCode(name: 'الهند', iso: 'IN', code: '+91'),
    _CountryDialCode(name: 'باكستان', iso: 'PK', code: '+92'),
    _CountryDialCode(name: 'بنغلاديش', iso: 'BD', code: '+880'),
    _CountryDialCode(name: 'أفغانستان', iso: 'AF', code: '+93'),
    _CountryDialCode(name: 'ماليزيا', iso: 'MY', code: '+60'),
    _CountryDialCode(name: 'إندونيسيا', iso: 'ID', code: '+62'),
    _CountryDialCode(name: 'تايلاند', iso: 'TH', code: '+66'),
    _CountryDialCode(name: 'سنغافورة', iso: 'SG', code: '+65'),
    _CountryDialCode(name: 'الفلبين', iso: 'PH', code: '+63'),
    _CountryDialCode(name: 'فيتنام', iso: 'VN', code: '+84'),
    _CountryDialCode(name: 'أستراليا', iso: 'AU', code: '+61'),
    _CountryDialCode(name: 'نيوزيلندا', iso: 'NZ', code: '+64'),
    _CountryDialCode(name: 'البرازيل', iso: 'BR', code: '+55'),
    _CountryDialCode(name: 'الأرجنتين', iso: 'AR', code: '+54'),
    _CountryDialCode(name: 'المكسيك', iso: 'MX', code: '+52'),
    _CountryDialCode(name: 'جنوب أفريقيا', iso: 'ZA', code: '+27'),
    _CountryDialCode(name: 'نيجيريا', iso: 'NG', code: '+234'),
    _CountryDialCode(name: 'كينيا', iso: 'KE', code: '+254'),
    _CountryDialCode(name: 'إثيوبيا', iso: 'ET', code: '+251'),
  ];

  @override
  void initState() {
    super.initState();
    _labelCtrl = TextEditingController(text: widget.address.label);
    _areaStreetCtrl = TextEditingController(text: widget.address.address);
    _buildingCtrl = TextEditingController(text: widget.address.buildingName);
    _floorCtrl = TextEditingController(text: widget.address.floorNumber);
    _phoneCtrl = TextEditingController(text: widget.address.phoneNumber);
    _landmarkCtrl = TextEditingController(text: widget.address.landmarkNotes);
    _lat = widget.address.lat;
    _lng = widget.address.lng;
    _addressType = _addressTypeOptions.contains(widget.address.addressType)
        ? widget.address.addressType
        : 'منزل';
    _countryCode = widget.address.countryCode.isNotEmpty
        ? widget.address.countryCode
        : '+964';
    _photoPath = widget.address.photoPath;
  }

  @override
  void dispose() {
    _previewMapCtrl.dispose();
    _labelCtrl.dispose();
    _areaStreetCtrl.dispose();
    _buildingCtrl.dispose();
    _floorCtrl.dispose();
    _phoneCtrl.dispose();
    _landmarkCtrl.dispose();
    super.dispose();
  }

  _CountryDialCode get _selectedCountry {
    for (final c in _countries) {
      if (c.code == _countryCode) return c;
    }
    return _countries.first;
  }

  Future<void> _editPinOnMap() async {
    final currentDraft = widget.address.copyWith(
      label: _labelCtrl.text.trim().isNotEmpty
          ? _labelCtrl.text.trim()
          : widget.address.label,
      address: _areaStreetCtrl.text.trim().isNotEmpty
          ? _areaStreetCtrl.text.trim()
          : widget.address.address,
      lat: _lat,
      lng: _lng,
    );

    final picked = await Navigator.of(context).push<SavedCourierAddress>(
      MaterialPageRoute<SavedCourierAddress>(
        builder: (_) => CourierMapPickerScreen(
          isPickup: widget.isPickup,
          initialAddress: currentDraft,
        ),
      ),
    );
    if (!mounted || picked == null) return;
    setState(() {
      _lat = picked.lat;
      _lng = picked.lng;
      _areaStreetCtrl.text = picked.address;
    });
    _previewMapCtrl.move(LatLng(_lat, _lng), 16.5);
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
                  // Drag handle + Title + Close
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
                            Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                color: JeebliColors.navyDark.withValues(alpha: 0.08),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.public_rounded,
                                color: JeebliColors.navyPrimary,
                                size: 21,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('اختر رمز الدولة'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 17,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                      height: 1.15,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t('جميع الدول العربية والعالمية'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11,
                                      color: JeebliColors.subText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            GestureDetector(
                              onTap: () => Navigator.pop(ctx),
                              child: Container(
                                width: 34,
                                height: 34,
                                decoration: const BoxDecoration(
                                  color: JeebliColors.searchFieldBg,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.close_rounded,
                                  size: 19,
                                  color: JeebliColors.navyText,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  // Pro Live Search Bar
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                    child: TextField(
                      controller: searchCtrl,
                      onChanged: (v) => setModal(() => query = v),
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13,
                        color: JeebliColors.navyText,
                      ),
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
                          size: 21,
                        ),
                        suffixIcon: query.isNotEmpty
                            ? IconButton(
                                icon: const Icon(Icons.close_rounded, size: 18),
                                onPressed: () {
                                  searchCtrl.clear();
                                  setModal(() => query = '');
                                },
                              )
                            : null,
                        filled: true,
                        fillColor: JeebliColors.searchFieldBg,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(16),
                          borderSide: BorderSide.none,
                        ),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                      ),
                    ),
                  ),

                  // Scrollable Countries List (Zero Overflow)
                  Expanded(
                    child: filtered.isEmpty
                        ? Center(
                            child: Text(
                              JeebliLocale.instance.t('لا توجد دولة مطابقة للبحث'),
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: JeebliColors.subText,
                              ),
                            ),
                          )
                        : ListView.separated(
                            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                            itemCount: filtered.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: 8),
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
                                          borderRadius:
                                              BorderRadius.circular(10),
                                          border: active
                                              ? null
                                              : Border.all(
                                                  color:
                                                      JeebliColors.cardBorder,
                                                ),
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
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 13.5,
                                            fontWeight: FontWeight.w800,
                                            color: JeebliColors.navyText,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 9,
                                          vertical: 3,
                                        ),
                                        decoration: BoxDecoration(
                                          color: active
                                              ? const Color(0xFFDCFCE7)
                                              : Colors.white,
                                          borderRadius:
                                              BorderRadius.circular(9),
                                        ),
                                        child: Text(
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
                                      ),
                                      if (active) ...[
                                        const SizedBox(width: 6),
                                        const Icon(
                                          Icons.check_circle_rounded,
                                          color: Color(0xFF15803D),
                                          size: 19,
                                        ),
                                      ],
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

            // Button 1: فتح الكاميرا
            InkWell(
              onTap: () async {
                Navigator.pop(ctx);
                await _pickAddressPhoto(ImageSource.camera);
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
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.photo_camera_rounded,
                        color: JeebliColors.navyDark,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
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
                    const Icon(
                      Icons.chevron_right_rounded,
                      color: JeebliColors.yellowBright,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),

            // Button 2: فتح المعرض
            InkWell(
              onTap: () async {
                Navigator.pop(ctx);
                await _pickAddressPhoto(ImageSource.gallery);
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
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: const Color(0xFFE0F2FE),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.photo_library_rounded,
                        color: Color(0xFF0284C7),
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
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
                    const Icon(
                      Icons.chevron_right_rounded,
                      color: JeebliColors.navyPrimary,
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

  Future<void> _pickAddressPhoto(ImageSource source) async {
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
            JeebliLocale.instance.t('تعذر الوصول إلى الكاميرا أو المعرض'),
            style: TextStyle(fontFamily: 'Cairo'),
          ),
        ),
      );
    }
  }

  void _updateAddress() {
    final label = _labelCtrl.text.trim().isNotEmpty
        ? _labelCtrl.text.trim()
        : widget.address.label;
    final areaStreet = _areaStreetCtrl.text.trim().isNotEmpty
        ? _areaStreetCtrl.text.trim()
        : widget.address.address;

    final updated = widget.address.copyWith(
      label: label,
      addressType: _addressType,
      address: areaStreet,
      lat: _lat,
      lng: _lng,
      buildingName: _buildingCtrl.text.trim(),
      floorNumber: _floorCtrl.text.trim(),
      countryCode: _countryCode,
      phoneNumber: _phoneCtrl.text.trim(),
      landmarkNotes: _landmarkCtrl.text.trim(),
      photoPath: _photoPath,
      clearPhoto: _photoPath == null,
    );

    Navigator.of(context).pop(AddressDetailResult(updated: updated));
  }

  void _deleteAddress() {
    Navigator.of(context).pop(AddressDetailResult(deletedId: widget.address.id));
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;
    final selectedC = _selectedCountry;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== 1. Curved Navy + Gold Header ====================
          Stack(
            children: [
              CustomPaint(
                size: Size(MediaQuery.of(context).size.width, topPad + 106),
                painter: SubpageWaveHeaderPainter(),
              ),
              Positioned(
                top: topPad + 10,
                left: 14,
                right: 14,
                child: Row(
                  children: [
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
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
                            JeebliLocale.instance.t('تفاصيل العنوان'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 19.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              height: 1.15,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t(widget.isPickup
                                ? 'تعديل عنوان استلام طلبك'
                                : 'تعديل عنوان تسليم طلبك'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              color: Color(0xFFD6E2F5),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),

          // ==================== 2. Scrollable Content ====================
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Mini-Map Preview + تعديل الدبوس على الخريطة
                  Container(
                    height: 158,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: JeebliColors.cardBorder),
                      boxShadow: [
                        BoxShadow(
                          color: JeebliColors.navyDark.withValues(alpha: 0.08),
                          blurRadius: 12,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(19),
                      child: Stack(
                        children: [
                          IgnorePointer(
                            child: FlutterMap(
                              mapController: _previewMapCtrl,
                              options: MapOptions(
                                initialCenter: LatLng(_lat, _lng),
                                initialZoom: 16.2,
                              ),
                              children: [
                                TileLayer(
                                  urlTemplate:
                                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                                  userAgentPackageName:
                                      'com.jeebli.customer_app',
                                ),
                              ],
                            ),
                          ),
                          Center(
                            child: Padding(
                              padding: const EdgeInsets.only(bottom: 18),
                              child: Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: widget.isPickup
                                      ? JeebliColors.yellowBright
                                      : const Color(0xFF10B981),
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: Colors.white,
                                    width: 3,
                                  ),
                                ),
                                child: Icon(
                                  Icons.location_on_rounded,
                                  color: widget.isPickup
                                      ? JeebliColors.navyDark
                                      : Colors.white,
                                  size: 20,
                                ),
                              ),
                            ),
                          ),
                          Positioned(
                            left: 10,
                            right: 10,
                            bottom: 10,
                            child: GestureDetector(
                              onTap: _editPinOnMap,
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 8,
                                ),
                                decoration: BoxDecoration(
                                  color: JeebliColors.navyDark,
                                  borderRadius: BorderRadius.circular(13),
                                  border: Border.all(
                                    color: JeebliColors.yellowBright,
                                    width: 1.2,
                                  ),
                                ),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(
                                      Icons.edit_location_alt_rounded,
                                      color: JeebliColors.yellowBright,
                                      size: 18,
                                    ),
                                    SizedBox(width: 6),
                                    Text(
                                      JeebliLocale.instance.t('تعديل الدبوس على الخريطة'),
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w800,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 12),

                  // Main Address Fields Card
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
                        // Dropdown Field: نوع عنوانك
                        const _FieldTitle('نوع عنوانك'),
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
                              items: _addressTypeOptions.map((type) {
                                final icon = switch (type) {
                                  'الشقة' => Icons.apartment_rounded,
                                  'منزل' => Icons.home_rounded,
                                  'المجمع السكني' => Icons.domain_rounded,
                                  'المكتب' => Icons.business_center_rounded,
                                  'الفندق' => Icons.hotel_rounded,
                                  _ => Icons.location_city_rounded,
                                };
                                return DropdownMenuItem<String>(
                                  value: type,
                                  child: Row(
                                    children: [
                                      Icon(
                                        icon,
                                        size: 18,
                                        color: JeebliColors.navyPrimary,
                                      ),
                                      const SizedBox(width: 9),
                                      Text(JeebliLocale.instance.t(type)),
                                    ],
                                  ),
                                );
                              }).toList(),
                              onChanged: (val) {
                                if (val != null) {
                                  setState(() => _addressType = val);
                                }
                              },
                            ),
                          ),
                        ),

                        const SizedBox(height: 12),

                        // Field 1: بيت / محل / شقة
                        const _FieldTitle('نوع / اسم العنوان (بيت، محل، شقة)'),
                        const SizedBox(height: 6),
                        SizedBox(
                          height: 32,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: _placeTypeChips.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(width: 7),
                            itemBuilder: (_, i) {
                              final t = _placeTypeChips[i];
                              final sel = _labelCtrl.text.trim() == t;
                              return GestureDetector(
                                onTap: () =>
                                    setState(() => _labelCtrl.text = t),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 13,
                                  ),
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

                        // Field 2: المنطقة / الشارع
                        const _FieldTitle('المنطقة / الشارع'),
                        const SizedBox(height: 6),
                        _buildInput(
                          controller: _areaStreetCtrl,
                          hint: 'مثال: بغداد، الكرادة، شارع 14',
                          icon: Icons.map_outlined,
                        ),

                        const SizedBox(height: 12),

                        // Field 3: اسم أو رقم المبنى
                        const _FieldTitle('اسم أو رقم المبنى'),
                        const SizedBox(height: 6),
                        _buildInput(
                          controller: _buildingCtrl,
                          hint: 'مثال: بناية النور أو دار رقم 24',
                          icon: Icons.apartment_rounded,
                        ),

                        const SizedBox(height: 12),

                        // Field 4: رقم الطابق أو العنوان
                        const _FieldTitle('رقم الطابق أو العنوان'),
                        const SizedBox(height: 6),
                        _buildInput(
                          controller: _floorCtrl,
                          hint: 'مثال: الطابق الثاني، شقة 5',
                          icon: Icons.layers_outlined,
                        ),

                        const SizedBox(height: 12),

                        // Field 5: رقم الهاتف + رمز الدولة
                        const _FieldTitle('رقم الهاتف'),
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            // Phone number field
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
                            // Country Code Selector
                            GestureDetector(
                              onTap: _openCountryCodeSheet,
                              child: Container(
                                height: 48,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 11,
                                ),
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

                  // ==================== 3. بطاقة «ساعد المندوب بالوصول» ====================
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
                            hintText:
                                JeebliLocale.instance.tn('معالم قريبة أو نقطة دالة أو ملاحظات التوصيل...'),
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

                        // Attached Photo Preview (if any)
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
                                  onTap: () =>
                                      setState(() => _photoPath = null),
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

                        // زر إضافة صورة (فتح الكاميرا / فتح المعرض)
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
                          icon: const Icon(
                            Icons.add_a_photo_rounded,
                            size: 20,
                          ),
                          label: Text(
                            JeebliLocale.instance.t(_photoPath == null
                                ? 'إضافة صورة'
                                : 'تغيير الصورة المرفقة'),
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
            ),
          ),

          // ==================== 4. Bottom Action Buttons (تحديث العنوان + حذف العنوان) ====================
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
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  height: 48,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: JeebliColors.yellowBright,
                      foregroundColor: JeebliColors.navyDark,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: _updateAddress,
                    icon: const Icon(Icons.check_circle_rounded, size: 20),
                    label: Text(
                      JeebliLocale.instance.t('تحديث العنوان'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 14.5,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 44,
                  child: TextButton.icon(
                    style: TextButton.styleFrom(
                      backgroundColor: const Color(0xFFFEF2F2),
                      foregroundColor: JeebliColors.badgeRed,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: _deleteAddress,
                    icon: const Icon(Icons.delete_outline_rounded, size: 19),
                    label: Text(
                      JeebliLocale.instance.t('حذف العنوان'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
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

class _FieldTitle extends StatelessWidget {
  final String text;
  const _FieldTitle(this.text);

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
