import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import '../widgets/jeebli_waves.dart';
import 'cart_screen.dart';
import 'membership_management_screen.dart';
import 'offers_screen.dart';
import 'orders_screen.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  String _selectedFilter = 'الكل';

  final List<String> _filters = const [
    'الكل',
    'العروض',
    'الطلبات',
    'المكافآت',
  ];

  @override
  void initState() {
    super.initState();
    JeebliBackendService.instance.addListener(_onSync);
    JeebliBackendService.instance.syncMyNotifications();
  }

  void _onSync() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    JeebliBackendService.instance.removeListener(_onSync);
    super.dispose();
  }

  String _categoryFor(LiveNotificationItem n) {
    final ev = n.eventType.toUpperCase();
    final url = n.actionUrl.toLowerCase();
    if (ev.contains('ORDER') || url.contains('orders')) return 'الطلبات';
    if (ev.contains('VIP') || url.contains('vip') || url.contains('wallet')) return 'المكافآت';
    return 'العروض';
  }

  IconData _iconFor(LiveNotificationItem n) {
    final cat = _categoryFor(n);
    if (cat == 'الطلبات') return Icons.delivery_dining_rounded;
    if (cat == 'المكافآت') return Icons.workspace_premium_rounded;
    return Icons.campaign_rounded;
  }

  Color _colorFor(LiveNotificationItem n) {
    final cat = _categoryFor(n);
    if (cat == 'الطلبات') return const Color(0xFF0284C7);
    if (cat == 'المكافآت') return const Color(0xFFD97706);
    return JeebliColors.navyPrimary;
  }

  String _formatTime(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return 'الآن';
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'الآن';
    if (diff.inMinutes < 60) return 'منذ ${diff.inMinutes} دقيقة';
    if (diff.inHours < 24) return 'منذ ${diff.inHours} ساعة';
    return '${dt.year}/${dt.month.toString().padLeft(2, '0')}/${dt.day.toString().padLeft(2, '0')}';
  }

  void _handleTapNotification(LiveNotificationItem n) {
    if (!n.isRead) {
      JeebliBackendService.instance.markNotificationRead(n.id);
    }
    final url = n.actionUrl.trim().toLowerCase();
    if (url.contains('vip')) {
      showJeebliPlusJoinSheet(context);
    } else if (url.contains('offers')) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OffersScreen()));
    } else if (url.contains('orders')) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OrdersScreen()));
    } else if (url.contains('cart')) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CartScreen()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;
    final backend = JeebliBackendService.instance;
    final allItems = backend.liveNotifications;
    final unreadCount = backend.unreadNotificationsCount;
    final filtered = _selectedFilter == 'الكل'
        ? allItems
        : allItems.where((i) => _categoryFor(i) == _selectedFilter).toList();

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: Column(
        children: [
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
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: JeebliColors.yellowBright,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Icon(
                        Icons.notifications_active_rounded,
                        color: JeebliColors.navyDark,
                        size: 23,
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
                                JeebliLocale.instance.t('الإشعارات'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 20,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                  height: 1.15,
                                ),
                              ),
                              if (unreadCount > 0) ...[
                                const SizedBox(width: 8),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1.5),
                                  decoration: BoxDecoration(
                                    color: JeebliColors.badgeRed,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    '$unreadCount جديد',
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                              ],
                            ],
                          ),
                          Text(
                            JeebliLocale.instance.t('آخر تحديثات طلباتك وعروض جيبلي'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 11.5,
                              color: Color(0xFFD0DCF0),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (unreadCount > 0)
                      TextButton(
                        onPressed: () => backend.markAllNotificationsRead(),
                        child: const Text(
                          'قراءة الكل',
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: JeebliColors.yellowBright,
                          ),
                        ),
                      ),
                    InkWell(
                      onTap: () => Navigator.of(context).pop(),
                      borderRadius: BorderRadius.circular(20),
                      child: Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.16),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.close_rounded, color: Colors.white, size: 20),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          // Filter chips
          SizedBox(
            height: 44,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              scrollDirection: Axis.horizontal,
              itemCount: _filters.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, idx) {
                final f = _filters[idx];
                final active = _selectedFilter == f;
                return GestureDetector(
                  onTap: () => setState(() => _selectedFilter = f),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    decoration: BoxDecoration(
                      color: active ? JeebliColors.navyDark : Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: active ? JeebliColors.yellowBright : JeebliColors.cardBorder,
                      ),
                    ),
                    child: Text(
                      f,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: active ? JeebliColors.yellowBright : JeebliColors.navyText,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => backend.syncMyNotifications(),
              child: filtered.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(36),
                      children: const [
                        SizedBox(height: 50),
                        Icon(Icons.notifications_none_rounded, size: 58, color: JeebliColors.mutedText),
                        SizedBox(height: 12),
                        Text(
                          'لا توجد إشعارات حالياً',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 15.5,
                            fontWeight: FontWeight.w900,
                            color: JeebliColors.navyText,
                          ),
                        ),
                        SizedBox(height: 6),
                        Text(
                          'ستظهر هنا إشعارات طلباتك داخل التطبيق عند التحديث (إشعارات الدفع Push غير مفعلة حالياً)',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 12.5,
                            color: JeebliColors.subText,
                          ),
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(14, 10, 14, 24),
                      itemCount: filtered.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (_, idx) {
                        final n = filtered[idx];
                        final color = _colorFor(n);
                        return Material(
                          color: n.isRead ? Colors.white : const Color(0xFFFFFBEB),
                          borderRadius: BorderRadius.circular(18),
                          child: InkWell(
                            onTap: () => _handleTapNotification(n),
                            borderRadius: BorderRadius.circular(18),
                            child: Container(
                              padding: const EdgeInsets.all(13),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(18),
                                border: Border.all(
                                  color: n.isRead
                                      ? JeebliColors.cardBorder
                                      : JeebliColors.yellowBright,
                                  width: n.isRead ? 1 : 1.5,
                                ),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Row(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Container(
                                        width: 42,
                                        height: 42,
                                        decoration: BoxDecoration(
                                          color: color.withValues(alpha: 0.12),
                                          borderRadius: BorderRadius.circular(13),
                                        ),
                                        child: Icon(_iconFor(n), color: color, size: 22),
                                      ),
                                      const SizedBox(width: 11),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Text(
                                                    n.titleAr,
                                                    style: const TextStyle(
                                                      fontFamily: 'Cairo',
                                                      fontSize: 13.5,
                                                      fontWeight: FontWeight.w900,
                                                      color: JeebliColors.navyText,
                                                    ),
                                                  ),
                                                ),
                                                if (!n.isRead)
                                                  Container(
                                                    width: 8,
                                                    height: 8,
                                                    decoration: const BoxDecoration(
                                                      color: JeebliColors.badgeRed,
                                                      shape: BoxShape.circle,
                                                    ),
                                                  ),
                                              ],
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              n.bodyAr,
                                              style: const TextStyle(
                                                fontFamily: 'Cairo',
                                                fontSize: 12,
                                                color: JeebliColors.subText,
                                                height: 1.45,
                                              ),
                                            ),
                                            const SizedBox(height: 6),
                                            Row(
                                              children: [
                                                Text(
                                                  _formatTime(n.createdAt),
                                                  style: const TextStyle(
                                                    fontFamily: 'Cairo',
                                                    fontSize: 10.8,
                                                    color: JeebliColors.mutedText,
                                                  ),
                                                ),
                                                if (n.zoneName.isNotEmpty) ...[
                                                  const SizedBox(width: 8),
                                                  Container(
                                                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                                                    decoration: BoxDecoration(
                                                      color: const Color(0xFFE0F2FE),
                                                      borderRadius: BorderRadius.circular(8),
                                                    ),
                                                    child: Text(
                                                      'زون ${n.zoneName}',
                                                      style: const TextStyle(
                                                        fontFamily: 'Cairo',
                                                        fontSize: 10,
                                                        fontWeight: FontWeight.w800,
                                                        color: Color(0xFF0369A1),
                                                      ),
                                                    ),
                                                  ),
                                                ],
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                  if (n.imageUrl.isNotEmpty) ...[
                                    const SizedBox(height: 10),
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(13),
                                      child: SizedBox(
                                        height: 135,
                                        width: double.infinity,
                                        child: buildJeebliSmartImage(n.imageUrl, fit: BoxFit.cover),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
