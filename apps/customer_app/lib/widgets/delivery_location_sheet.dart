import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../screens/add_address_steps_screen.dart';
import '../screens/address_detail_screen.dart';
import '../screens/courier_map_picker_screen.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
class DeliveryLocationSheet extends StatefulWidget {
  final String selectedCity;
  final List<SavedCourierAddress> savedAddresses;
  final List<String> cities;
  final String? selectedAddressId;
  final void Function(String displayLabel, SavedCourierAddress? address) onLocationSelected;
  final ValueChanged<SavedCourierAddress> onAddAddress;
  final ValueChanged<SavedCourierAddress> onUpdateAddress;
  final ValueChanged<String> onDeleteAddress;

  const DeliveryLocationSheet({
    super.key,
    required this.selectedCity,
    required this.savedAddresses,
    required this.cities,
    this.selectedAddressId,
    required this.onLocationSelected,
    required this.onAddAddress,
    required this.onUpdateAddress,
    required this.onDeleteAddress,
  });

  @override
  State<DeliveryLocationSheet> createState() => _DeliveryLocationSheetState();
}

class _DeliveryLocationSheetState extends State<DeliveryLocationSheet> {
  late List<SavedCourierAddress> _localSaved;
  bool _locationServiceEnabled = false;
  bool _hasLocationPermission = false;
  bool _locatingCurrent = false;
  bool _showOtherLocationPicker = false;

  bool get _isGpsReady => _locationServiceEnabled && _hasLocationPermission;

  @override
  void initState() {
    super.initState();
    _localSaved = List<SavedCourierAddress>.from(widget.savedAddresses);
    _checkLocationStatus();
  }

  Future<void> _checkLocationStatus() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      final permission = await Geolocator.checkPermission();
      final granted = permission == LocationPermission.always ||
          permission == LocationPermission.whileInUse;
      if (!mounted) return;
      setState(() {
        _locationServiceEnabled = serviceEnabled;
        _hasLocationPermission = granted;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _locationServiceEnabled = false;
        _hasLocationPermission = false;
      });
    }
  }

  String _extractShortLabel(String fullAddress) {
    final parts = fullAddress.split(RegExp(r'[،,]'));
    final first = parts.first.trim();
    if (first.isNotEmpty && first.length <= 16) return first;
    return fullAddress.length > 16 ? fullAddress.substring(0, 16) : fullAddress;
  }

  Future<void> _useCurrentLocation() async {
    if (!_isGpsReady) {
      await _showEnableLocationPopup();
      return;
    }

    setState(() => _locatingCurrent = true);
    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 10),
        ),
      );
      final resolved = await IraqMapSearchService.reverseGeocode(
        pos.latitude,
        pos.longitude,
      );
      if (!mounted) return;
      final shortName = _extractShortLabel(resolved);
      widget.onLocationSelected(shortName, null);
      Navigator.of(context).pop();
    } catch (_) {
      if (!mounted) return;
      setState(() => _locatingCurrent = false);
      await _showEnableLocationPopup();
    }
  }

  Future<void> _showEnableLocationPopup() async {
    await showDialog<void>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.transparent,
        insetPadding: const EdgeInsets.symmetric(horizontal: 22),
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(26),
            border: Border.all(
              color: JeebliColors.yellowBright.withValues(alpha: 0.7),
              width: 1.4,
            ),
            boxShadow: [
              BoxShadow(
                color: JeebliColors.navyDark.withValues(alpha: 0.25),
                blurRadius: 26,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Top Navy + Gold Header
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(20, 22, 20, 18),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 62,
                      height: 62,
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        shape: BoxShape.circle,
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.yellowBright.withValues(alpha: 0.40),
                            blurRadius: 16,
                          ),
                        ],
                      ),
                      child: const Icon(
                        Icons.location_on_rounded,
                        color: JeebliColors.navyDark,
                        size: 34,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      JeebliLocale.instance.t('تفعيل موقع الجهاز'),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      JeebliLocale.instance.t('لخدمة توصيل أسرع وأكثر دقة من جيبلي'),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: JeebliColors.yellowLight,
                      ),
                    ),
                  ],
                ),
              ),

              // Professional Instructions Body
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      JeebliLocale.instance.t('يحتاج تطبيق جيبلي إلى الوصول إلى موقعك الجغرافي لعرض أقرب المطاعم والمتاجر المتاحة حولك، وحساب وقت وتكلفة التوصيل بدقة، ومساعدة المندوب في الوصول إليك بأسرع وقت.'),
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12.2,
                        fontWeight: FontWeight.w600,
                        color: JeebliColors.navyText,
                        height: 1.55,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: const Column(
                        children: [
                          _LocationBenefitRow(
                            icon: Icons.storefront_rounded,
                            text: 'إظهار أقرب المطاعم والأسواق والصيدليات لموقعك تلقائياً',
                          ),
                          SizedBox(height: 8),
                          _LocationBenefitRow(
                            icon: Icons.delivery_dining_rounded,
                            text: 'توجيه المندوب بدقة إلى باب منزلك دون تأخير',
                          ),
                          SizedBox(height: 8),
                          _LocationBenefitRow(
                            icon: Icons.verified_user_rounded,
                            text: 'خصوصيتك محمية بالكامل ويُستخدم موقعك للتوصيل فقط',
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    // Primary Activate Button
                    ElevatedButton.icon(
                      onPressed: () async {
                        Navigator.of(ctx).pop();
                        await _activateLocationNow();
                      },
                      icon: const Icon(Icons.my_location_rounded, size: 19),
                      label: Text(
                        JeebliLocale.instance.t('تفعيل الموقع الآن'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: JeebliColors.yellowBright,
                        foregroundColor: JeebliColors.navyDark,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: () => Navigator.of(ctx).pop(),
                      child: Text(
                        JeebliLocale.instance.t('ليس الآن'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.mutedText,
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
    );
  }

  Future<void> _activateLocationNow() async {
    try {
      var serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        await Geolocator.openLocationSettings();
        serviceEnabled = await Geolocator.isLocationServiceEnabled();
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      } else if (permission == LocationPermission.deniedForever) {
        await Geolocator.openAppSettings();
      }
      final granted = permission == LocationPermission.always ||
          permission == LocationPermission.whileInUse;
      if (!mounted) return;
      setState(() {
        _locationServiceEnabled = serviceEnabled;
        _hasLocationPermission = granted;
      });
      if (serviceEnabled && granted) {
        await _useCurrentLocation();
      }
    } catch (_) {
      // Ignore in test environments without platform GPS plugin
    }
  }

  Future<void> _pickOtherLocationOnMap() async {
    final picked = await Navigator.of(context).push<SavedCourierAddress>(
      MaterialPageRoute<SavedCourierAddress>(
        builder: (_) => const CourierMapPickerScreen(isPickup: false),
      ),
    );
    if (!mounted || picked == null) return;
    widget.onLocationSelected(_extractShortLabel(picked.address), picked);
    Navigator.of(context).pop();
  }

  Future<void> _openAddNewAddressSteps() async {
    SavedCourierAddress? draft;
    while (mounted) {
      final picked = await Navigator.of(context).push<SavedCourierAddress>(
        MaterialPageRoute<SavedCourierAddress>(
          builder: (_) => CourierMapPickerScreen(
            isPickup: false,
            initialAddress: draft,
          ),
        ),
      );
      if (!mounted || picked == null) return;
      draft = picked;

      final completed = await Navigator.of(context).push<SavedCourierAddress>(
        MaterialPageRoute<SavedCourierAddress>(
          builder: (_) => AddAddressStepsScreen(
            isPickup: false,
            draftAddress: picked,
          ),
        ),
      );
      if (!mounted) return;
      if (completed != null) {
        setState(() => _localSaved.insert(0, completed));
        widget.onAddAddress(completed);
        widget.onLocationSelected(
          completed.label.isNotEmpty
              ? completed.label
              : _extractShortLabel(completed.address),
          completed,
        );
        Navigator.of(context).pop();
        return;
      }
    }
  }

  Future<void> _editSavedAddress(SavedCourierAddress addr) async {
    final result = await Navigator.of(context).push<AddressDetailResult>(
      MaterialPageRoute<AddressDetailResult>(
        builder: (_) => AddressDetailScreen(
          address: addr,
          isPickup: false,
        ),
      ),
    );
    if (!mounted || result == null) return;
    if (result.deletedId != null) {
      setState(() => _localSaved.removeWhere((a) => a.id == result.deletedId));
      widget.onDeleteAddress(result.deletedId!);
      return;
    }
    if (result.updated != null) {
      final updated = result.updated!;
      setState(() {
        final idx = _localSaved.indexWhere((a) => a.id == updated.id);
        if (idx != -1) _localSaved[idx] = updated;
      });
      widget.onUpdateAddress(updated);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final maxHeight = media.size.height * 0.84;

    return Container(
      constraints: BoxConstraints(maxHeight: maxHeight),
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Drag Handle
            const SizedBox(height: 10),
            Container(
              width: 44,
              height: 4.5,
              decoration: BoxDecoration(
                color: const Color(0xFFDDE3EE),
                borderRadius: BorderRadius.circular(4),
              ),
            ),

            // Sheet Header: إلى أين يجب توصيل طلبك
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
              child: Row(
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: JeebliColors.yellowBright.withValues(alpha: 0.22),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.location_on_rounded,
                      color: JeebliColors.navyDark,
                      size: 22,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      JeebliLocale.instance.t('إلى أين يجب توصيل طلبك'),
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 16.5,
                        fontWeight: FontWeight.w900,
                        color: JeebliColors.navyText,
                      ),
                    ),
                  ),
                  GestureDetector(
                    onTap: () => Navigator.of(context).pop(),
                    child: Container(
                      width: 32,
                      height: 32,
                      decoration: BoxDecoration(
                        color: JeebliColors.pageBg,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.close_rounded,
                        size: 18,
                        color: JeebliColors.navyText,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            const Divider(height: 1, color: JeebliColors.cardBorder),

            Flexible(
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // ==================== 1. استخدام الموقع الحالي (+ زر تفعيل عند الإغلاق) ====================
                    InkWell(
                      onTap: _locatingCurrent ? null : _useCurrentLocation,
                      borderRadius: BorderRadius.circular(16),
                      child: Container(
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          color: _isGpsReady
                              ? const Color(0xFFECFDF5)
                              : const Color(0xFFFFFBEB),
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: _isGpsReady
                                ? const Color(0xFF10B981).withValues(alpha: 0.45)
                                : JeebliColors.yellowBright,
                            width: 1.3,
                          ),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: _isGpsReady
                                    ? const Color(0xFF10B981)
                                    : JeebliColors.navyDark,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: _locatingCurrent
                                  ? const Padding(
                                      padding: EdgeInsets.all(10),
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Icon(
                                      Icons.my_location_rounded,
                                      color: Colors.white,
                                      size: 21,
                                    ),
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('استخدام الموقع الحالي'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t(_isGpsReady
                                        ? 'تحديد موقعك تلقائياً عبر GPS'
                                        : 'خدمات الموقع مغلقة على جهازك'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: _isGpsReady
                                          ? const Color(0xFF047857)
                                          : JeebliColors.subText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (!_isGpsReady) ...[
                              const SizedBox(width: 8),
                              GestureDetector(
                                onTap: _showEnableLocationPopup,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 7,
                                  ),
                                  decoration: BoxDecoration(
                                    color: JeebliColors.yellowBright,
                                    borderRadius: BorderRadius.circular(12),
                                    boxShadow: [
                                      BoxShadow(
                                        color: JeebliColors.yellowDeep.withValues(alpha: 0.25),
                                        blurRadius: 6,
                                        offset: const Offset(0, 2),
                                      ),
                                    ],
                                  ),
                                  child: Text(
                                    JeebliLocale.instance.t('تفعيل'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyDark,
                                    ),
                                  ),
                                ),
                              ),
                            ] else if (_isGpsReady)
                              const Icon(
                                Icons.arrow_forward_ios_rounded,
                                size: 15,
                                color: Color(0xFF047857),
                              ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 10),

                    // ==================== 2. توصيل طلبك لمكان ثاني ====================
                    InkWell(
                      onTap: () => setState(
                        () => _showOtherLocationPicker = !_showOtherLocationPicker,
                      ),
                      borderRadius: BorderRadius.circular(16),
                      child: Container(
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          color: JeebliColors.pageBg,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: _showOtherLocationPicker
                                ? JeebliColors.navyPrimary
                                : JeebliColors.cardBorder,
                          ),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: JeebliColors.navyPrimary.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.wrong_location_rounded,
                                color: JeebliColors.navyPrimary,
                                size: 22,
                              ),
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('توصيل طلبك لمكان ثاني'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t('اختر مدينة أخرى أو حدد موقعاً آخر على الخريطة'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: JeebliColors.mutedText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Icon(
                              _showOtherLocationPicker
                                  ? Icons.keyboard_arrow_up_rounded
                                  : Icons.keyboard_arrow_down_rounded,
                              color: JeebliColors.navyPrimary,
                              size: 22,
                            ),
                          ],
                        ),
                      ),
                    ),

                    // Expandable Other Location Panel (Cities + Pick on Map)
                    AnimatedSize(
                      duration: const Duration(milliseconds: 200),
                      curve: Curves.easeOutCubic,
                      child: _showOtherLocationPicker
                          ? Container(
                              margin: const EdgeInsets.only(top: 8),
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: JeebliColors.cardBorder),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('اختر المحافظة أو المدينة'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 7,
                                    runSpacing: 7,
                                    children: widget.cities.map((city) {
                                      final sel = city == widget.selectedCity;
                                      return ChoiceChip(
                                        label: Text(
                                          JeebliLocale.instance.t(city),
                                          style: TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w800,
                                            color: sel
                                                ? JeebliColors.navyDark
                                                : JeebliColors.subText,
                                          ),
                                        ),
                                        selected: sel,
                                        selectedColor: JeebliColors.yellowBright,
                                        backgroundColor: JeebliColors.searchFieldBg,
                                        side: BorderSide.none,
                                        onSelected: (_) {
                                          widget.onLocationSelected(city, null);
                                          Navigator.of(context).pop();
                                        },
                                      );
                                    }).toList(),
                                  ),
                                  const SizedBox(height: 10),
                                  OutlinedButton.icon(
                                    onPressed: _pickOtherLocationOnMap,
                                    icon: const Icon(Icons.map_rounded, size: 18),
                                    label: Text(
                                      JeebliLocale.instance.t('تحديد موقع آخر على الخريطة'),
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                    style: OutlinedButton.styleFrom(
                                      foregroundColor: JeebliColors.navyPrimary,
                                      side: const BorderSide(
                                        color: JeebliColors.navyPrimary,
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                      padding: const EdgeInsets.symmetric(vertical: 10),
                                    ),
                                  ),
                                ],
                              ),
                            )
                          : const SizedBox.shrink(),
                    ),

                    const SizedBox(height: 10),

                    // ==================== 3. إضافة عنوان جديد ====================
                    InkWell(
                      onTap: _openAddNewAddressSteps,
                      borderRadius: BorderRadius.circular(16),
                      child: Container(
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: JeebliColors.navyDark.withValues(alpha: 0.18),
                          ),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright.withValues(alpha: 0.25),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.add_location_alt_rounded,
                                color: JeebliColors.navyDark,
                                size: 22,
                              ),
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    JeebliLocale.instance.t('إضافة عنوان جديد'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: JeebliColors.navyText,
                                    ),
                                  ),
                                  Text(
                                    JeebliLocale.instance.t('حدد على الخريطة واختر نوع عنوانك وأكمل التفاصيل'),
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: JeebliColors.mutedText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const Icon(
                              Icons.arrow_forward_ios_rounded,
                              size: 15,
                              color: JeebliColors.navyText,
                            ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 18),

                    // ==================== 4. العناوين المسجلة ====================
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          JeebliLocale.instance.t('العناوين المسجلة'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
                          decoration: BoxDecoration(
                            color: JeebliColors.pageBg,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            JeebliLocale.instance.t('${_localSaved.length} عناوين'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: JeebliColors.subText,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),

                    if (_localSaved.isEmpty)
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: JeebliColors.pageBg,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text(
                          JeebliLocale.instance.t('لا توجد عناوين مسجلة بعد. اضغط على «إضافة عنوان جديد» لحفظ عنوانك الأول.'),
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12,
                            color: JeebliColors.mutedText,
                          ),
                        ),
                      )
                    else
                      ..._localSaved.map((addr) {
                        final isSelected = addr.id == widget.selectedAddressId;
                        final isHome = addr.label.contains('منزل') || addr.label.contains('بيت');
                        final isWork = addr.label.contains('عمل') || addr.label.contains('مكتب');

                        return Container(
                          margin: const EdgeInsets.only(bottom: 9),
                          decoration: BoxDecoration(
                            color: isSelected
                                ? JeebliColors.yellowBright.withValues(alpha: 0.14)
                                : Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: isSelected
                                  ? JeebliColors.yellowBright
                                  : JeebliColors.cardBorder,
                              width: isSelected ? 1.6 : 1,
                            ),
                          ),
                          child: InkWell(
                            onTap: () {
                              widget.onLocationSelected(
                                addr.label.isNotEmpty
                                    ? addr.label
                                    : _extractShortLabel(addr.address),
                                addr,
                              );
                              Navigator.of(context).pop();
                            },
                            borderRadius: BorderRadius.circular(16),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 11,
                              ),
                              child: Row(
                                children: [
                                  Container(
                                    width: 38,
                                    height: 38,
                                    decoration: BoxDecoration(
                                      color: isSelected
                                          ? JeebliColors.navyDark
                                          : JeebliColors.pageBg,
                                      borderRadius: BorderRadius.circular(11),
                                    ),
                                    child: Icon(
                                      isHome
                                          ? Icons.home_rounded
                                          : isWork
                                              ? Icons.work_rounded
                                              : Icons.location_on_rounded,
                                      size: 20,
                                      color: isSelected
                                          ? JeebliColors.yellowBright
                                          : JeebliColors.navyPrimary,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Text(
                                              JeebliLocale.instance.t(addr.label),
                                              style: const TextStyle(
                                                fontFamily: 'Cairo',
                                                fontSize: 13,
                                                fontWeight: FontWeight.w900,
                                                color: JeebliColors.navyText,
                                              ),
                                            ),
                                            if (isSelected) ...[
                                              const SizedBox(width: 6),
                                              const Icon(
                                                Icons.check_circle_rounded,
                                                size: 16,
                                                color: Color(0xFF10B981),
                                              ),
                                            ],
                                          ],
                                        ),
                                        Text(
                                          JeebliLocale.instance.t(addr.address),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w600,
                                            color: JeebliColors.subText,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    onPressed: () => _editSavedAddress(addr),
                                    icon: const Icon(
                                      Icons.edit_outlined,
                                      size: 19,
                                      color: JeebliColors.navyPrimary,
                                    ),
                                    tooltip: JeebliLocale.instance.tn('تعديل العنوان'),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      }),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LocationBenefitRow extends StatelessWidget {
  final IconData icon;
  final String text;

  const _LocationBenefitRow({
    required this.icon,
    required this.text,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 17, color: JeebliColors.navyPrimary),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            JeebliLocale.instance.t(text),
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 11.2,
              fontWeight: FontWeight.w700,
              color: JeebliColors.navyText,
            ),
          ),
        ),
      ],
    );
  }
}
