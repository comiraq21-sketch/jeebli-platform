import 'package:flutter/foundation.dart';

class CartLineItem {
  final String id;
  final String name;
  final String image;
  final int unitPrice;
  int quantity;
  final String? notes;

  CartLineItem({
    required this.id,
    required this.name,
    required this.image,
    required this.unitPrice,
    this.quantity = 1,
    this.notes,
  });

  int get lineTotal => unitPrice * quantity;
}

class JeebliCart extends ChangeNotifier {
  JeebliCart._();
  static final JeebliCart instance = JeebliCart._();

  String restaurantName = '';
  String restaurantImage = '';

  final List<CartLineItem> _items = [];

  List<CartLineItem> get items => List.unmodifiable(_items);

  int get totalCount => _items.fold<int>(0, (s, e) => s + e.quantity);

  int get subtotal => _items.fold<int>(0, (s, e) => s + e.lineTotal);

  bool get isEmpty => _items.isEmpty;

  void increment(String id) {
    final idx = _items.indexWhere((e) => e.id == id);
    if (idx != -1) {
      _items[idx].quantity++;
      notifyListeners();
    }
  }

  void decrement(String id) {
    final idx = _items.indexWhere((e) => e.id == id);
    if (idx == -1) return;
    if (_items[idx].quantity > 1) {
      _items[idx].quantity--;
    } else {
      _items.removeAt(idx);
    }
    notifyListeners();
  }

  void remove(String id) {
    _items.removeWhere((e) => e.id == id);
    notifyListeners();
  }

  void addItem({
    required String restaurant,
    required String id,
    required String name,
    required String image,
    required int unitPrice,
    int quantity = 1,
    String? notes,
  }) {
    restaurantName = restaurant;
    final idx = _items.indexWhere((e) => e.id == id);
    if (idx != -1) {
      _items[idx].quantity += quantity;
    } else {
      _items.add(
        CartLineItem(
          id: id,
          name: name,
          image: image,
          unitPrice: unitPrice,
          quantity: quantity,
          notes: notes,
        ),
      );
    }
    notifyListeners();
  }

  void clear() {
    _items.clear();
    notifyListeners();
  }

  static String formatIqd(int amount) {
    final s = amount.toString();
    final buf = StringBuffer();
    for (int i = 0; i < s.length; i++) {
      final revIdx = s.length - i;
      buf.write(s[i]);
      if (revIdx > 1 && revIdx % 3 == 1) buf.write(',');
    }
    return '${buf.toString()} د.ع';
  }
}
