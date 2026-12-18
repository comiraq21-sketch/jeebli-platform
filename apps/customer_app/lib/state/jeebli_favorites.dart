import 'package:flutter/foundation.dart';

enum FavoriteKind {
  restaurant,
  store,
  dish,
}

class FavoriteEntry {
  final String id;
  final FavoriteKind kind;
  final String title;
  final String subtitle;
  final String image;
  final String rating;
  final String deliveryTime;
  final String deliveryFee;
  final int? priceIqd;
  final String? parentName;
  final String? iconType;

  const FavoriteEntry({
    required this.id,
    required this.kind,
    required this.title,
    required this.subtitle,
    required this.image,
    this.rating = '4.9',
    this.deliveryTime = '25 - 35 دقيقة',
    this.deliveryFee = 'مجاني',
    this.priceIqd,
    this.parentName,
    this.iconType,
  });
}

/// Shared live favorites store synced across Restaurants, Stores, Dishes, and Account -> Favorites.
class JeebliFavorites extends ChangeNotifier {
  JeebliFavorites._();

  static final JeebliFavorites instance = JeebliFavorites._();

  final List<FavoriteEntry> _items = [];

  List<FavoriteEntry> get items => List.unmodifiable(_items);

  bool contains(String id) => _items.any((e) => e.id == id);

  List<FavoriteEntry> byKind(FavoriteKind? kind) {
    if (kind == null) return items;
    return _items.where((e) => e.kind == kind).toList();
  }

  void setFavorite(FavoriteEntry entry, bool isFav) {
    final idx = _items.indexWhere((e) => e.id == entry.id);
    if (isFav) {
      if (idx == -1) {
        _items.insert(0, entry);
        notifyListeners();
      }
    } else {
      if (idx != -1) {
        _items.removeAt(idx);
        notifyListeners();
      }
    }
  }

  bool toggle(FavoriteEntry entry) {
    final exists = contains(entry.id);
    setFavorite(entry, !exists);
    return !exists;
  }

  void remove(String id) {
    _items.removeWhere((e) => e.id == id);
    notifyListeners();
  }
}
