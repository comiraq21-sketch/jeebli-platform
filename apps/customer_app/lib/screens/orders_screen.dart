import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';

class OrdersScreen extends StatefulWidget {
  final bool isActive;

  const OrdersScreen({super.key, this.isActive = true});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  int _selectedSegment = 0; // 0 = الحالية, 1 = السابقة
  bool _refreshing = false;

  static const Set<String> _terminalStatuses = {
    'COMPLETED',
    'DELIVERED',
    'CANCELLED',
    'FAILED',
  };

  @override
  void initState() {
    super.initState();
    if (widget.isActive) {
      _refreshOrders();
    }
  }

  @override
  void didUpdateWidget(covariant OrdersScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.isActive && !oldWidget.isActive) {
      _refreshOrders();
    }
  }

  Future<void> _refreshOrders() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    try {
      await JeebliBackendService.instance.fetchMyOrders();
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  String _statusLabelAr(String status) {
    switch (status.toUpperCase()) {
      case 'CREATED':
      case 'PENDING':
        return 'بانتظار التأكيد';
      case 'MERCHANT_ACCEPTED':
        return 'تم قبول الطلب';
      case 'PREPARING':
        return 'قيد التحضير';
      case 'READY_FOR_PICKUP':
      case 'SEARCHING_RIDER':
        return 'جاهز للاستلام';
      case 'RIDER_ASSIGNED':
      case 'EN_ROUTE_TO_PICKUP':
      case 'ARRIVED_AT_PICKUP':
        return 'المندوب في الطريق للاستلام';
      case 'PICKED_UP':
      case 'EN_ROUTE_TO_CUSTOMER':
        return 'المندوب في الطريق إليك';
      case 'DELIVERED':
        return 'تم التوصيل';
      case 'COMPLETED':
        return 'مكتمل';
      case 'CANCELLED':
        return 'ملغى';
      case 'FAILED':
        return 'فشل التوصيل';
      default:
        return status;
    }
  }

  Color _statusColor(String status) {
    final s = status.toUpperCase();
    if (s == 'COMPLETED' || s == 'DELIVERED') return const Color(0xFF15803D);
    if (s == 'CANCELLED' || s == 'FAILED') return const Color(0xFFDC2626);
    return const Color(0xFF0284C7);
  }

  Future<void> _openOrderDetailsSheet(LiveOrderSummary order) async {
    final backend = JeebliBackendService.instance;
    final detail = await backend.fetchOrderDetail(order.id);
    if (!mounted) return;
    final msgCtrl = TextEditingController();
    final messages = await backend.fetchOrderChatMessages(order.id);
    if (!mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final isTerminal = _terminalStatuses.contains(order.status.toUpperCase());
          final items = (detail?['items'] as List?) ?? const [];
          return Padding(
            padding: EdgeInsets.fromLTRB(
              18,
              18,
              18,
              MediaQuery.of(ctx).viewInsets.bottom + 20,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'طلب #${order.orderNumber}',
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 16,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyText,
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: _statusColor(order.status).withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          _statusLabelAr(order.status),
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: _statusColor(order.status),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${order.storeName} • الإجمالي: ${order.totalIqd} د.ع',
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 13,
                      color: JeebliColors.subText,
                    ),
                  ),
                  if (detail?['rider_name'] != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      'المندوب: ${detail!['rider_name']} (${detail['rider_phone'] ?? ''})',
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: JeebliColors.navyDark,
                      ),
                    ),
                  ],
                  if (items.isNotEmpty) ...[
                    const Divider(height: 20),
                    const Text(
                      'الأصناف',
                      style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
                    ),
                    ...items.whereType<Map<String, dynamic>>().map(
                          (it) => Padding(
                            padding: const EdgeInsets.symmetric(vertical: 3),
                            child: Text(
                              '• ${it['quantity']}× ${it['item_name_snapshot']} (${it['unit_price_iqd']} د.ع)',
                              style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5),
                            ),
                          ),
                        ),
                  ],
                  const Divider(height: 20),
                  Text(
                    'دردشة الطلب (${messages.length})',
                    style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: msgCtrl,
                          decoration: const InputDecoration(
                            hintText: 'اكتب رسالة حول الطلب...',
                            border: OutlineInputBorder(),
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      ElevatedButton(
                        onPressed: () async {
                          final text = msgCtrl.text.trim();
                          if (text.isEmpty) return;
                          final sent = await backend.sendOrderChatMessage(order.id, text);
                          if (sent) {
                            msgCtrl.clear();
                            final fresh = await backend.fetchOrderChatMessages(order.id);
                            setSheetState(() {
                              messages
                                ..clear()
                                ..addAll(fresh);
                            });
                          }
                        },
                        child: const Text('إرسال'),
                      ),
                    ],
                  ),
                  if (!isTerminal) ...[
                    const SizedBox(height: 14),
                    OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFFDC2626),
                        side: const BorderSide(color: Color(0xFFDC2626)),
                      ),
                      onPressed: () async {
                        final res = await backend.cancelOrder(order.id);
                        if (!ctx.mounted) return;
                        Navigator.pop(ctx);
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              res.ok
                                  ? 'تم إلغاء الطلب #${order.orderNumber}'
                                  : (res.error ?? 'تعذر إلغاء الطلب'),
                            ),
                          ),
                        );
                      },
                      icon: const Icon(Icons.cancel_outlined, size: 18),
                      label: const Text('إلغاء الطلب', style: TextStyle(fontFamily: 'Cairo')),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final topPad = MediaQuery.of(context).padding.top;

    return ListenableBuilder(
      listenable: JeebliBackendService.instance,
      builder: (context, _) {
        final backend = JeebliBackendService.instance;
        final allOrders = backend.liveOrders;
        final activeOrders = allOrders
            .where((o) => !_terminalStatuses.contains(o.status.toUpperCase()))
            .toList();
        final pastOrders = allOrders
            .where((o) => _terminalStatuses.contains(o.status.toUpperCase()))
            .toList();
        final visibleList = _selectedSegment == 0 ? activeOrders : pastOrders;

        return Scaffold(
          backgroundColor: JeebliColors.pageBg,
          body: Column(
            children: [
              Stack(
                children: [
                  CustomPaint(
                    size: Size(MediaQuery.of(context).size.width, topPad + 98),
                    painter: SubpageWaveHeaderPainter(),
                  ),
                  Positioned(
                    top: topPad + 16,
                    left: 16,
                    right: 16,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          loc.tr('طلباتي', 'My Orders'),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 19,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                          ),
                        ),
                        IconButton(
                          onPressed: _refreshOrders,
                          icon: const Icon(Icons.refresh_rounded, color: JeebliColors.yellowBright),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: ChoiceChip(
                        label: Text('الحالية (${activeOrders.length})', style: const TextStyle(fontFamily: 'Cairo')),
                        selected: _selectedSegment == 0,
                        onSelected: (_) => setState(() => _selectedSegment = 0),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ChoiceChip(
                        label: Text('السابقة (${pastOrders.length})', style: const TextStyle(fontFamily: 'Cairo')),
                        selected: _selectedSegment == 1,
                        onSelected: (_) => setState(() => _selectedSegment = 1),
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: !backend.isLoggedIn
                    ? Center(
                        child: Text(
                          loc.tr('يرجى تسجيل الدخول لعرض طلباتك الحقيقية.', 'Please sign in to view your orders.'),
                          style: const TextStyle(fontFamily: 'Cairo', color: JeebliColors.subText),
                        ),
                      )
                    : visibleList.isEmpty
                        ? Center(
                            child: Text(
                              _selectedSegment == 0
                                  ? loc.tr('لا توجد طلبات نشطة حالياً.', 'No active orders right now.')
                                  : loc.tr('لا توجد طلبات سابقة بعد.', 'No past orders yet.'),
                              style: const TextStyle(fontFamily: 'Cairo', color: JeebliColors.subText),
                            ),
                          )
                        : RefreshIndicator(
                            onRefresh: _refreshOrders,
                            child: ListView.builder(
                              padding: const EdgeInsets.fromLTRB(16, 6, 16, 90),
                              itemCount: visibleList.length,
                              itemBuilder: (context, index) {
                                final order = visibleList[index];
                                return Card(
                                  margin: const EdgeInsets.only(bottom: 10),
                                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                                  child: ListTile(
                                    onTap: () => _openOrderDetailsSheet(order),
                                    title: Text(
                                      '#${order.orderNumber} — ${order.storeName}',
                                      style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
                                    ),
                                    subtitle: Text(
                                      '${_statusLabelAr(order.status)} • ${order.totalIqd} د.ع',
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        color: _statusColor(order.status),
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    trailing: const Icon(Icons.chevron_left_rounded),
                                  ),
                                );
                              },
                            ),
                          ),
              ),
            ],
          ),
        );
      },
    );
  }
}
