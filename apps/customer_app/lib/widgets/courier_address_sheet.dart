import 'dart:async';
import 'package:flutter/material.dart';
import '../screens/add_address_steps_screen.dart';
import '../screens/address_detail_screen.dart';
import '../screens/courier_map_picker_screen.dart';
import '../theme/jeebli_theme.dart';

import '../state/jeebli_locale.dart';
class CourierAddressSheet extends StatefulWidget {
  final bool isPickup;
  final List<SavedCourierAddress> savedAddresses;
  final SavedCourierAddress? selectedAddress;
  final ValueChanged<SavedCourierAddress> onSelectAddress;
  final ValueChanged<SavedCourierAddress> onAddAddress;
  final ValueChanged<SavedCourierAddress> onUpdateAddress;
  final ValueChanged<String> onDeleteAddress;

  const CourierAddressSheet({
    super.key,
    required this.isPickup,
    required this.savedAddresses,
    required this.selectedAddress,
    required this.onSelectAddress,
    required this.onAddAddress,
    required this.onUpdateAddress,
    required this.onDeleteAddress,
  });

  @override
  State<CourierAddressSheet> createState() => _CourierAddressSheetState();
}

class _CourierAddressSheetState extends State<CourierAddressSheet> {
  final TextEditingController _searchCtrl = TextEditingController();
  late List<SavedCourierAddress> _localSaved;
  List<MapSearchResult> _searchResults = const [];
  bool _searching = false;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _localSaved = List<SavedCourierAddress>.from(widget.savedAddresses);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onSearchChanged(String val) {
    _debounce?.cancel();
    final q = val.trim();
    if (q.isEmpty) {
      setState(() {
        _searchResults = const [];
        _searching = false;
      });
      return;
    }

    _debounce = Timer(const Duration(milliseconds: 260), () async {
      if (!mounted) return;
      setState(() => _searching = true);
      final found = await IraqMapSearchService.search(q);
      if (!mounted) return;
      setState(() {
        _searchResults = found;
        _searching = false;
      });
    });
  }

  Future<void> _openAddNewAddressOnMap() async {
    SavedCourierAddress? draft;
    while (mounted) {
      // Step 1: Pick exact location on Map (تحديد نقطة استلام / تسليم)
      final picked = await Navigator.of(context).push<SavedCourierAddress>(
        MaterialPageRoute<SavedCourierAddress>(
          builder: (_) => CourierMapPickerScreen(
            isPickup: widget.isPickup,
            initialAddress: draft,
          ),
        ),
      );
      if (!mounted || picked == null) return;
      draft = picked;

      // Steps 2 & 3: «حدد نوع عنوانك» -> «إكمال تفاصيل العنوان»
      final completed = await Navigator.of(context).push<SavedCourierAddress>(
        MaterialPageRoute<SavedCourierAddress>(
          builder: (_) => AddAddressStepsScreen(
            isPickup: widget.isPickup,
            draftAddress: picked,
          ),
        ),
      );
      if (!mounted) return;
      if (completed != null) {
        setState(() => _localSaved.insert(0, completed));
        widget.onAddAddress(completed);
        widget.onSelectAddress(completed);
        Navigator.of(context).pop();
        return;
      }
      // If user tapped Back from Step 2, return seamlessly to Step 1 (Map)
    }
  }

  Future<void> _editSavedAddress(SavedCourierAddress addr) async {
    final result = await Navigator.of(context).push<AddressDetailResult>(
      MaterialPageRoute<AddressDetailResult>(
        builder: (_) => AddressDetailScreen(
          address: addr,
          isPickup: widget.isPickup,
        ),
      ),
    );
    if (!mounted || result == null) return;
    if (result.deletedId != null) {
      _deleteSavedAddress(addr);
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

  void _deleteSavedAddress(SavedCourierAddress addr) {
    setState(() {
      _localSaved.removeWhere((a) => a.id == addr.id);
    });
    widget.onDeleteAddress(addr.id);
  }

  @override
  Widget build(BuildContext context) {
    final sheetTitle =
        widget.isPickup ? 'عنوان استلام طلبك' : 'عنوان تسليم طلبك';
    final accentColor =
        widget.isPickup ? JeebliColors.yellowBright : const Color(0xFF10B981);

    return Container(
      height: MediaQuery.of(context).size.height * 0.84,
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Drag handle + Sheet Header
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
                        color: accentColor.withValues(alpha: 0.18),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(
                        widget.isPickup
                            ? Icons.my_location_rounded
                            : Icons.location_on_rounded,
                        color: widget.isPickup
                            ? JeebliColors.navyDark
                            : const Color(0xFF15803D),
                        size: 21,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        JeebliLocale.instance.t(sheetTitle),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 17.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyText,
                        ),
                      ),
                    ),
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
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

          // Dynamic Advanced Map Search Field («ابحث عن منطقة أو شارع»)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: TextField(
              controller: _searchCtrl,
              onChanged: _onSearchChanged,
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 13,
                color: JeebliColors.navyText,
              ),
              decoration: InputDecoration(
                hintText: JeebliLocale.instance.tn('ابحث عن منطقة أو شارع'),
                hintStyle: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 12.5,
                  color: JeebliColors.subText,
                ),
                prefixIcon: const Icon(
                  Icons.search_rounded,
                  color: JeebliColors.navyPrimary,
                  size: 22,
                ),
                suffixIcon: _searching
                    ? const Padding(
                        padding: EdgeInsets.all(12),
                        child: SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        ),
                      )
                    : (_searchCtrl.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.close_rounded, size: 18),
                            onPressed: () {
                              _searchCtrl.clear();
                              _onSearchChanged('');
                            },
                          )
                        : null),
                filled: true,
                fillColor: JeebliColors.searchFieldBg,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(16),
                  borderSide: BorderSide.none,
                ),
              ),
            ),
          ),

          const SizedBox(height: 12),

          // Button: إضافة عنوان جديد (Opens Map Pin Picker Screen)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: InkWell(
              onTap: _openAddNewAddressOnMap,
              borderRadius: BorderRadius.circular(16),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [JeebliColors.navyDark, Color(0xFF133A7A)],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: [
                    BoxShadow(
                      color: JeebliColors.navyDark.withValues(alpha: 0.16),
                      blurRadius: 10,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 18,
                      backgroundColor: JeebliColors.yellowBright,
                      child: Icon(
                        Icons.add_location_alt_rounded,
                        color: JeebliColors.navyDark,
                        size: 20,
                      ),
                    ),
                    SizedBox(width: 11),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            JeebliLocale.instance.t('إضافة عنوان جديد'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            JeebliLocale.instance.t('تحديد الموقع بدقة على الخريطة'),
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11,
                              color: Color(0xFFCBD5E1),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Icon(
                      Icons.chevron_right_rounded,
                      color: JeebliColors.yellowBright,
                    ),
                  ],
                ),
              ),
            ),
          ),

          const SizedBox(height: 14),

          // Dynamic Search Results OR Saved Addresses List
          Expanded(
            child: _searchCtrl.text.trim().isNotEmpty
                ? ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
                    itemCount: _searchResults.length,
                    separatorBuilder: (_, _) =>
                        const Divider(height: 1, color: Color(0xFFF1F5F9)),
                    itemBuilder: (_, i) {
                      final r = _searchResults[i];
                      return ListTile(
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 2,
                        ),
                        leading: Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            Icons.map_rounded,
                            color: JeebliColors.navyPrimary,
                            size: 20,
                          ),
                        ),
                        title: Text(
                          JeebliLocale.instance.t(r.title),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        subtitle: Text(
                          JeebliLocale.instance.t(r.subtitle),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11,
                            color: JeebliColors.subText,
                          ),
                        ),
                        onTap: () {
                          final selected = SavedCourierAddress(
                            id: 'search_${DateTime.now().microsecondsSinceEpoch}',
                            label: r.title,
                            address: r.subtitle,
                            lat: r.lat,
                            lng: r.lng,
                          );
                          widget.onSelectAddress(selected);
                          Navigator.of(context).pop();
                        },
                      );
                    },
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 16),
                        child: Text(
                          JeebliLocale.instance.t('العناوين المسجلة'),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Expanded(
                        child: _localSaved.isEmpty
                            ? Center(
                                child: Text(
                                  JeebliLocale.instance.t('لا توجد عناوين مسجلة بعد — اضغط إضافة عنوان جديد'),
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 12.5,
                                    color: JeebliColors.subText,
                                  ),
                                ),
                              )
                            : ListView.separated(
                                padding:
                                    const EdgeInsets.fromLTRB(16, 0, 16, 20),
                                itemCount: _localSaved.length,
                                separatorBuilder: (_, _) =>
                                    const SizedBox(height: 8),
                                itemBuilder: (_, i) {
                                  final addr = _localSaved[i];
                                  final isSel =
                                      widget.selectedAddress?.id == addr.id;
                                  return GestureDetector(
                                    onTap: () {
                                      widget.onSelectAddress(addr);
                                      Navigator.of(context).pop();
                                    },
                                    child: Container(
                                      padding: const EdgeInsets.all(12),
                                      decoration: BoxDecoration(
                                        color: isSel
                                            ? const Color(0xFFFFFBEB)
                                            : JeebliColors.pageBg,
                                        borderRadius: BorderRadius.circular(16),
                                        border: Border.all(
                                          color: isSel
                                              ? JeebliColors.yellowBright
                                              : JeebliColors.cardBorder,
                                          width: isSel ? 1.6 : 1,
                                        ),
                                      ),
                                      child: Row(
                                        children: [
                                          Container(
                                            width: 40,
                                            height: 40,
                                            decoration: BoxDecoration(
                                              color: Colors.white,
                                              borderRadius:
                                                  BorderRadius.circular(12),
                                            ),
                                            child: Icon(
                                              addr.label == 'المنزل'
                                                  ? Icons.home_rounded
                                                  : (addr.label == 'العمل'
                                                      ? Icons.work_rounded
                                                      : Icons
                                                          .location_on_rounded),
                                              color: JeebliColors.navyPrimary,
                                              size: 20,
                                            ),
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  JeebliLocale.instance.t(addr.label),
                                                  style: const TextStyle(
                                                    fontFamily: 'Cairo',
                                                    fontSize: 13.5,
                                                    fontWeight: FontWeight.w900,
                                                    color:
                                                        JeebliColors.navyText,
                                                  ),
                                                ),
                                                Text(
                                                  JeebliLocale.instance.t(addr.address),
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: const TextStyle(
                                                    fontFamily: 'Cairo',
                                                    fontSize: 11.5,
                                                    color: JeebliColors.subText,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          // Edit Button
                                          IconButton(
                                            tooltip: JeebliLocale.instance.tn('تعديل'),
                                            onPressed: () =>
                                                _editSavedAddress(addr),
                                            icon: const Icon(
                                              Icons.edit_outlined,
                                              size: 19,
                                              color: JeebliColors.navyPrimary,
                                            ),
                                          ),
                                          // Delete Button
                                          IconButton(
                                            tooltip: JeebliLocale.instance.tn('حذف'),
                                            onPressed: () =>
                                                _deleteSavedAddress(addr),
                                            icon: const Icon(
                                              Icons.delete_outline_rounded,
                                              size: 19,
                                              color: JeebliColors.badgeRed,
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
        ],
      ),
    );
  }
}
