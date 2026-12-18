import 'package:flutter/material.dart';
import '../theme/jeebli_theme.dart';

/// Direct pre-order store chat is disabled (no simulated bot replies or fake quotes).
/// Customers use real order chat inside OrdersScreen once an order is created.
class StoreChatScreen extends StatelessWidget {
  final String storeName;
  final String storeAddress;
  final String storeCategory;
  final String deliveryFee;
  final String deliveryTime;
  final String? iconType;

  const StoreChatScreen({
    super.key,
    required this.storeName,
    required this.storeAddress,
    required this.storeCategory,
    required this.deliveryFee,
    required this.deliveryTime,
    this.iconType,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: Text(storeName, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
      ),
      body: const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.chat_bubble_outline_rounded, size: 54, color: JeebliColors.mutedText),
              SizedBox(height: 12),
              Text(
                'مراسلة المتجر المباشرة قبل الطلب غير متاحة حالياً',
                textAlign: TextAlign.center,
                style: TextStyle(fontFamily: 'Cairo', fontSize: 15.5, fontWeight: FontWeight.w900, color: JeebliColors.navyText),
              ),
              SizedBox(height: 8),
              Text(
                'بعد تأكيد الطلب، يمكنك استخدام دردشة الطلب الحقيقية مباشرة من شاشة «طلباتي».',
                textAlign: TextAlign.center,
                style: TextStyle(fontFamily: 'Cairo', fontSize: 13, color: JeebliColors.subText),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
