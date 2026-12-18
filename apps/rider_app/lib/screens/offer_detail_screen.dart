import 'dart:async';
import 'package:flutter/material.dart';
import '../services/rider_api_service.dart';
import '../widgets/rider_route_map.dart';

const Color _kOfferNavy = Color(0xFF0A2351);
const Color _kOfferYellow = Color(0xFFFFC700);
const Color _kOfferBg = Color(0xFFF4F6FA);

/// Full Offer Details screen shown BEFORE accepting or rejecting an incoming offer.
/// Displays privacy-safe preview (no raw customer phone or exact street before accept):
/// embedded mini-map, pickup -> dropoff route, distances, rider earning, COD, prep time,
/// notes, countdown timer, and Accept (409-safe) / Reject-with-reason actions.
class OfferDetailScreen extends StatefulWidget {
  final Map<String, dynamic> offer;
  final int initialSecondsLeft;

  const OfferDetailScreen({
    super.key,
    required this.offer,
    required this.initialSecondsLeft,
  });

  @override
  State<OfferDetailScreen> createState() => _OfferDetailScreenState();
}

class _OfferDetailScreenState extends State<OfferDetailScreen> {
  late int _secondsLeft;
  Timer? _timer;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _secondsLeft = widget.initialSecondsLeft;
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      if (_secondsLeft > 0) {
        setState(() => _secondsLeft--);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  String _fmtIqd(num amount) {
    final s = amount.toInt().toString();
    final buf = StringBuffer();
    for (int i = 0; i < s.length; i++) {
      final rev = s.length - i;
      buf.write(s[i]);
      if (rev > 1 && rev % 3 == 1) buf.write(',');
    }
    return '${buf.toString()} د.ع';
  }

  Future<void> _acceptOffer() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final res = await RiderApiService.instance.acceptOrder(widget.offer['id'].toString());
    if (!mounted) return;
    setState(() => _busy = false);
    if (res.ok) {
      Navigator.pop(context, 'ACCEPTED');
    } else {
      setState(() => _error = res.error ?? 'تعذر قبول الطلب.');
    }
  }

  Future<void> _rejectOffer() async {
    if (_busy) return;
    final ctrl = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: const Text('رفض العرض (سبب إلزامي)', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, color: _kOfferNavy)),
          content: TextField(
            controller: ctrl,
            decoration: InputDecoration(
              hintText: 'مثال: ازدحام شديد / بعيد عن موقعي',
              filled: true,
              fillColor: const Color(0xFFF8FAFC),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء', style: TextStyle(fontFamily: 'Cairo'))),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
              onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
              child: const Text('تأكيد الرفض', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
            ),
          ],
        ),
      ),
    );
    ctrl.dispose();
    if (reason == null || reason.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final res = await RiderApiService.instance.rejectOrder(widget.offer['id'].toString(), reason: reason);
    if (!mounted) return;
    setState(() => _busy = false);
    if (res.ok) {
      Navigator.pop(context, 'REJECTED');
    } else {
      setState(() => _error = res.error ?? 'تعذر رفض الطلب.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.offer;
    final sum = RiderApiService.instance.summary;
    final rLat = sum?.riderLastLat ?? 33.3128;
    final rLng = sum?.riderLastLng ?? 44.3615;
    final pLat = (o['pickup_lat'] as num?)?.toDouble() ?? 33.3152;
    final pLng = (o['pickup_lng'] as num?)?.toDouble() ?? 44.3661;
    final dLat = (o['dropoff_lat'] as num?)?.toDouble() ?? 33.3050;
    final dLng = (o['dropoff_lng'] as num?)?.toDouble() ?? 44.3550;

    final toStoreKm = RiderRouteMap.distanceKm(rLat, rLng, pLat, pLng);
    final deliveryKm = RiderRouteMap.distanceKm(pLat, pLng, dLat, dLng);

    final storeName = (o['store_name'] ?? 'مطعم / متجر جيبلي').toString();
    final pickupAddress = (o['pickup_address_text'] ?? 'نقطة الاستلام').toString();
    final dropoffArea = (o['dropoff_area'] ?? 'منطقة التسليم').toString();
    final riderEarning = (o['rider_earning_iqd'] as num?) ?? (o['delivery_fee_iqd'] as num?) ?? 2000;
    final totalCod = (o['total_iqd'] as num?) ?? 0;
    final prepMins = (o['prep_time_minutes'] as num?) ?? 15;
    final notes = (o['notes'] ?? '').toString();

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: _kOfferBg,
        appBar: AppBar(
          backgroundColor: _kOfferNavy,
          foregroundColor: Colors.white,
          title: Text('تفاصيل العرض #${o['order_number']}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 16)),
          actions: [
            Container(
              margin: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: _kOfferYellow, borderRadius: BorderRadius.circular(999)),
              child: Center(
                child: Text(
                  '⏱ $_secondsLeft ث',
                  style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 12.5, color: _kOfferNavy),
                ),
              ),
            ),
          ],
        ),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_error != null)
              Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: const Color(0xFFFEF2F2), borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFFCA5A5))),
                child: Text(_error!, style: const TextStyle(fontFamily: 'Cairo', color: Color(0xFF991B1B), fontWeight: FontWeight.w800)),
              ),
            // Mini-map preview (Rider -> Pickup -> General Dropoff area)
            RiderRouteMap(
              riderLat: rLat,
              riderLng: rLng,
              destLat: pLat,
              destLng: pLng,
              destTitle: 'الاستلام: $storeName',
              isPickupDestination: true,
              secondaryLat: dLat,
              secondaryLng: dLng,
              secondaryTitle: dropoffArea,
              isStaleOrOffline: !RiderApiService.instance.isConnectionHealthy,
              lastUpdatedAt: RiderApiService.instance.lastSuccessfulSyncAt,
              height: 195,
            ),
            const SizedBox(height: 14),
            // Earning & COD Cards
            Row(
              children: [
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(color: _kOfferNavy, borderRadius: BorderRadius.circular(16)),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('أجرتك من التوصيل', style: TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Color(0xFFCBD5E1))),
                        const SizedBox(height: 2),
                        Text(_fmtIqd(riderEarning), style: const TextStyle(fontFamily: 'Cairo', fontSize: 17, fontWeight: FontWeight.w900, color: _kOfferYellow)),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFE2E8F0))),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('مبلغ التحصيل (COD)', style: TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Color(0xFF64748B))),
                        const SizedBox(height: 2),
                        Text(_fmtIqd(totalCod), style: const TextStyle(fontFamily: 'Cairo', fontSize: 17, fontWeight: FontWeight.w900, color: _kOfferNavy)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            // Route & Privacy-Safe Details Card
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: const Color(0xFFE2E8F0))),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _infoRow(Icons.store_mall_directory_rounded, _kOfferNavy, 'المطعم / المتجر', storeName),
                  const Divider(height: 18),
                  _infoRow(Icons.pin_drop_rounded, const Color(0xFFD97706), 'عنوان الاستلام', pickupAddress),
                  const Divider(height: 18),
                  _infoRow(Icons.location_city_rounded, const Color(0xFFDC2626), 'منطقة التسليم (محمية قبل القبول)', dropoffArea),
                  const Divider(height: 18),
                  Row(
                    children: [
                      Expanded(child: _chipMetric('للمطعم', '${toStoreKm.toStringAsFixed(1)} كم')),
                      const SizedBox(width: 8),
                      Expanded(child: _chipMetric('مسافة التوصيل', '${deliveryKm.toStringAsFixed(1)} كم')),
                      const SizedBox(width: 8),
                      Expanded(child: _chipMetric('وقت التحضير', '$prepMins د')),
                    ],
                  ),
                  if (notes.isNotEmpty) ...[
                    const Divider(height: 18),
                    _infoRow(Icons.notes_rounded, const Color(0xFF475569), 'ملاحظات', notes),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 18),
            // Accept / Reject Buttons (ONLY from this Detail Screen!)
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFFDC2626),
                      side: const BorderSide(color: Color(0xFFFCA5A5)),
                      minimumSize: const Size(0, 52),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: _busy ? null : _rejectOffer,
                    child: const Text('رفض بسبب', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 14)),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: _kOfferNavy,
                      foregroundColor: _kOfferYellow,
                      minimumSize: const Size(0, 52),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    icon: _busy
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: _kOfferYellow))
                        : const Icon(Icons.check_circle_rounded),
                    label: const Text('قبول الطلب الآن', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 15)),
                    onPressed: _busy ? null : _acceptOffer,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _infoRow(IconData icon, Color color, String label, String value) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: color, size: 20),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Color(0xFF64748B))),
              Text(value, style: const TextStyle(fontFamily: 'Cairo', fontSize: 13.5, fontWeight: FontWeight.w800, color: _kOfferNavy)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _chipMetric(String label, String value) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
      decoration: BoxDecoration(color: const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFE2E8F0))),
      child: Column(
        children: [
          Text(label, style: const TextStyle(fontFamily: 'Cairo', fontSize: 10.5, color: Color(0xFF64748B))),
          Text(value, style: const TextStyle(fontFamily: 'Cairo', fontSize: 13, fontWeight: FontWeight.w900, color: _kOfferNavy)),
        ],
      ),
    );
  }
}
