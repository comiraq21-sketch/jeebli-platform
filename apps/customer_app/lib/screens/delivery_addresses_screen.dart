import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../theme/jeebli_theme.dart';
import 'add_address_steps_screen.dart';
import 'address_detail_screen.dart';
import 'courier_map_picker_screen.dart';

import '../state/jeebli_locale.dart';
class DeliveryAddressesScreen extends StatefulWidget {
  final List<SavedCourierAddress> initialAddresses;
  final String selectedAddressId;
  final ValueChanged<SavedCourierAddress> onSelectDefault;
  final ValueChanged<SavedCourierAddress> onAddAddress;
  final ValueChanged<SavedCourierAddress> onUpdateAddress;
  final ValueChanged<String> onDeleteAddress;

  const DeliveryAddressesScreen({
    super.key,
    required this.initialAddresses,
    required this.selectedAddressId,
    required this.onSelectDefault,
    required this.onAddAddress,
    required this.onUpdateAddress,
    required this.onDeleteAddress,
  });

  @override
  State<DeliveryAddressesScreen> createState() => _DeliveryAddressesScreenState();
}

class _DeliveryAddressesScreenState extends State<DeliveryAddressesScreen> {
  late List<SavedCourierAddress> _addresses;
  late String _selectedId;
  bool _loading = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _addresses = List<SavedCourierAddress>.from(widget.initialAddresses);
    _selectedId = widget.selectedAddressId;
    _syncFromServer();
  }

  SavedCourierAddress _toSavedAddress(LiveAddressRecord rec) {
    return SavedCourierAddress(
      id: rec.id,
      label: rec.label.isNotEmpty ? rec.label : 'عنوان التوصيل',
      address: rec.street.isNotEmpty ? rec.street : rec.label,
      lat: rec.lat,
      lng: rec.lng,
      landmarkNotes: rec.notes,
      buildingName: rec.building,
      floorNumber: rec.floor,
    );
  }

  Future<void> _syncFromServer() async {
    if (!JeebliBackendService.instance.isLoggedIn) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final serverList = await JeebliBackendService.instance.fetchMyAddresses();
      if (!mounted) return;
      final mapped = serverList.map(_toSavedAddress).toList();
      final def = serverList.where((a) => a.isDefault).firstOrNull ?? serverList.firstOrNull;
      setState(() {
        _addresses = mapped;
        if (def != null) _selectedId = def.id;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'تعذر تحميل العناوين من الخادم. يرجى المحاولة مجدداً.';
      });
    }
  }

  void _showSnack(String msg) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        backgroundColor: JeebliColors.navyPrimary,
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

  Future<void> _addNewAddress() async {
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
        if (!JeebliBackendService.instance.isLoggedIn) {
          _showSnack('يرجى تسجيل الدخول أولاً لحفظ العنوان على حسابك.');
          return;
        }
        setState(() => _busy = true);
        final res = await JeebliBackendService.instance.createAddress(
          label: completed.label,
          street: completed.address,
          building: completed.buildingName,
          floor: completed.floorNumber,
          notes: completed.landmarkNotes,
          lat: completed.lat,
          lng: completed.lng,
          isDefault: true,
        );
        if (!mounted) return;
        setState(() => _busy = false);
        if (!res.ok || res.address == null) {
          _showSnack(res.error ?? 'تعذر حفظ العنوان على الخادم. يرجى المحاولة مجدداً.');
          return;
        }
        final saved = _toSavedAddress(res.address!);
        setState(() {
          _addresses.insert(0, saved);
          _selectedId = saved.id;
        });
        widget.onAddAddress(saved);
        widget.onSelectDefault(saved);
        _showSnack('تمت إضافة العنوان الجديد وحفظه على الخادم بنجاح');
        return;
      }
    }
  }

  Future<void> _editAddress(SavedCourierAddress addr) async {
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
      setState(() => _busy = true);
      final ok = await JeebliBackendService.instance.deleteAddress(result.deletedId!);
      if (!mounted) return;
      setState(() => _busy = false);
      if (!ok) {
        _showSnack('تعذر حذف العنوان من الخادم. يرجى المحاولة مجدداً.');
        return;
      }
      setState(() {
        _addresses.removeWhere((a) => a.id == result.deletedId);
        if (_selectedId == result.deletedId && _addresses.isNotEmpty) {
          _selectedId = _addresses.first.id;
          widget.onSelectDefault(_addresses.first);
        }
      });
      widget.onDeleteAddress(result.deletedId!);
      _showSnack('تم حذف العنوان من الخادم');
      return;
    }
    if (result.updated != null) {
      final updated = result.updated!;
      setState(() => _busy = true);
      final res = await JeebliBackendService.instance.updateAddress(
        updated.id,
        label: updated.label,
        street: updated.address,
        building: updated.buildingName,
        floor: updated.floorNumber,
        notes: updated.landmarkNotes,
        lat: updated.lat,
        lng: updated.lng,
        isDefault: updated.id == _selectedId,
      );
      if (!mounted) return;
      setState(() => _busy = false);
      if (!res.ok || res.address == null) {
        _showSnack(res.error ?? 'تعذر تحديث العنوان على الخادم.');
        return;
      }
      final serverUpdated = _toSavedAddress(res.address!);
      setState(() {
        final idx = _addresses.indexWhere((a) => a.id == serverUpdated.id);
        if (idx != -1) _addresses[idx] = serverUpdated;
      });
      widget.onUpdateAddress(serverUpdated);
      if (serverUpdated.id == _selectedId) {
        widget.onSelectDefault(serverUpdated);
      }
      _showSnack('تم تحديث بيانات العنوان على الخادم');
    }
  }

  IconData _iconForAddress(SavedCourierAddress addr) {
    final text = '${addr.label} ${addr.addressType}';
    if (text.contains('منزل') || text.contains('بيت')) return Icons.home_rounded;
    if (text.contains('عمل') || text.contains('مكتب')) return Icons.work_rounded;
    if (text.contains('شقة') || text.contains('مجمع')) return Icons.apartment_rounded;
    if (text.contains('فندق')) return Icons.hotel_rounded;
    return Icons.location_on_rounded;
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final bottomPad = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
          // ==================== Top Navy-Gold Header ====================
          Container(
            padding: EdgeInsets.fromLTRB(14, topPad + 10, 14, 16),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [JeebliColors.navyPrimary, JeebliColors.navyDark],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(26)),
            ),
            child: Row(
              children: [
                GestureDetector(
                  onTap: () => Navigator.of(context).pop(),
                  child: Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.16),
                      shape: BoxShape.circle,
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
                        JeebliLocale.instance.t('عناوين التوصيل'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 18,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                          height: 1.15,
                        ),
                      ),
                      Text(
                        JeebliLocale.instance.t('أضف عناوينك أو اختر عنوان التوصيل الافتراضي'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: JeebliColors.yellowLight,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: JeebliColors.yellowBright,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    JeebliLocale.instance.t('${_addresses.length}'),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12.5,
                      fontWeight: FontWeight.w900,
                      color: JeebliColors.navyDark,
                    ),
                  ),
                ),
              ],
            ),
          ),

          // ==================== Body: Add New Address + Saved Addresses ====================
          Expanded(
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: EdgeInsets.fromLTRB(14, 16, 14, 24 + bottomPad),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // 1. زر إضافة عنوان جديد
                  InkWell(
                    onTap: _addNewAddress,
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      padding: const EdgeInsets.all(15),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [JeebliColors.yellowLight, JeebliColors.yellowBright],
                          begin: Alignment.topRight,
                          end: Alignment.bottomLeft,
                        ),
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: [
                          BoxShadow(
                            color: JeebliColors.yellowDeep.withValues(alpha: 0.28),
                            blurRadius: 14,
                            offset: const Offset(0, 5),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 46,
                            height: 46,
                            decoration: BoxDecoration(
                              color: JeebliColors.navyDark,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: const Icon(
                              Icons.add_location_alt_rounded,
                              color: JeebliColors.yellowBright,
                              size: 25,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  JeebliLocale.instance.t('إضافة عنوان جديد'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 15,
                                    fontWeight: FontWeight.w900,
                                    color: JeebliColors.navyDark,
                                  ),
                                ),
                                Text(
                                  JeebliLocale.instance.t('حدد الموقع على الخريطة وأكمل تفاصيل عنوانك'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11.2,
                                    fontWeight: FontWeight.w700,
                                    color: JeebliColors.navyPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const Icon(
                            Icons.arrow_forward_ios_rounded,
                            size: 17,
                            color: JeebliColors.navyDark,
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: 20),

                  // 2. العناوين المسجلة
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        JeebliLocale.instance.t('العناوين المسجلة'),
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 15.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyText,
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: JeebliColors.cardBorder),
                        ),
                        child: Text(
                          JeebliLocale.instance.t('${_addresses.length} عناوين'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.subText,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 11),

                  if (_loading || _busy)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 12),
                      child: LinearProgressIndicator(color: JeebliColors.navyPrimary),
                    ),
                  if (_error != null)
                    Container(
                      margin: const EdgeInsets.only(bottom: 12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFFFECACA)),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              _error!,
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: JeebliColors.badgeRed,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: _syncFromServer,
                            child: const Text('إعادة المحاولة', style: TextStyle(fontFamily: 'Cairo')),
                          ),
                        ],
                      ),
                    ),
                  if (_addresses.isEmpty)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: JeebliColors.cardBorder),
                      ),
                      child: Column(
                        children: [
                          Icon(
                            Icons.location_off_rounded,
                            size: 40,
                            color: JeebliColors.mutedText,
                          ),
                          SizedBox(height: 10),
                          Text(
                            JeebliLocale.instance.t('لا توجد عناوين مسجلة بعد'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyText,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            JeebliLocale.instance.t('اضغط على «إضافة عنوان جديد» لحفظ عنوان التوصيل الخاص بك.'),
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              color: JeebliColors.mutedText,
                            ),
                          ),
                        ],
                      ),
                    )
                  else
                    ..._addresses.map((addr) {
                      final isDefault = addr.id == _selectedId;
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        decoration: BoxDecoration(
                          color: isDefault
                              ? JeebliColors.yellowBright.withValues(alpha: 0.13)
                              : Colors.white,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: isDefault
                                ? JeebliColors.yellowBright
                                : JeebliColors.cardBorder,
                            width: isDefault ? 1.7 : 1,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: JeebliColors.navyDark.withValues(alpha: 0.045),
                              blurRadius: 10,
                              offset: const Offset(0, 3),
                            ),
                          ],
                        ),
                        child: InkWell(
                          onTap: _busy
                              ? null
                              : () async {
                                  setState(() => _busy = true);
                                  final res = await JeebliBackendService.instance.setDefaultAddress(addr.id);
                                  if (!mounted) return;
                                  setState(() => _busy = false);
                                  if (!res.ok) {
                                    _showSnack(res.error ?? 'تعذر تعيين العنوان الافتراضي على الخادم.');
                                    return;
                                  }
                                  setState(() => _selectedId = addr.id);
                                  widget.onSelectDefault(addr);
                                  _showSnack('تم تحديد «${addr.label}» كعنوان التوصيل الافتراضي');
                                },
                          borderRadius: BorderRadius.circular(20),
                          child: Padding(
                            padding: const EdgeInsets.all(13),
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: isDefault
                                        ? JeebliColors.navyDark
                                        : JeebliColors.searchFieldBg,
                                    borderRadius: BorderRadius.circular(13),
                                  ),
                                  child: Icon(
                                    _iconForAddress(addr),
                                    color: isDefault
                                        ? JeebliColors.yellowBright
                                        : JeebliColors.navyPrimary,
                                    size: 22,
                                  ),
                                ),
                                const SizedBox(width: 11),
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
                                              fontSize: 14,
                                              fontWeight: FontWeight.w900,
                                              color: JeebliColors.navyText,
                                            ),
                                          ),
                                          if (isDefault) ...[
                                            const SizedBox(width: 7),
                                            Container(
                                              padding: const EdgeInsets.symmetric(
                                                horizontal: 7,
                                                vertical: 1,
                                              ),
                                              decoration: BoxDecoration(
                                                color: const Color(0xFFDCFCE7),
                                                borderRadius: BorderRadius.circular(8),
                                              ),
                                              child: Text(
                                                JeebliLocale.instance.t('الافتراضي'),
                                                style: TextStyle(
                                                  fontFamily: 'Cairo',
                                                  fontSize: 9.5,
                                                  fontWeight: FontWeight.w800,
                                                  color: Color(0xFF15803D),
                                                ),
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        JeebliLocale.instance.t(addr.address),
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 12,
                                          fontWeight: FontWeight.w600,
                                          color: JeebliColors.subText,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                IconButton(
                                  onPressed: () => _editAddress(addr),
                                  icon: const Icon(
                                    Icons.edit_outlined,
                                    size: 20,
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
    );
  }
}
