import 'package:flutter/material.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

class CustomerProfileData {
  final String firstName;
  final String lastName;
  final String nickname;
  final DateTime birthDate;
  final String gender;
  final String phone;
  final bool facebookLinked;
  final bool googleLinked;
  final bool phoneLinked;

  const CustomerProfileData({
    required this.firstName,
    required this.lastName,
    required this.nickname,
    required this.birthDate,
    required this.gender,
    required this.phone,
    this.facebookLinked = false,
    this.googleLinked = false,
    this.phoneLinked = false,
  });

  String get fullName => '$firstName $lastName'.trim();

  CustomerProfileData copyWith({
    String? firstName,
    String? lastName,
    String? nickname,
    DateTime? birthDate,
    String? gender,
    String? phone,
    bool? facebookLinked,
    bool? googleLinked,
    bool? phoneLinked,
  }) {
    return CustomerProfileData(
      firstName: firstName ?? this.firstName,
      lastName: lastName ?? this.lastName,
      nickname: nickname ?? this.nickname,
      birthDate: birthDate ?? this.birthDate,
      gender: gender ?? this.gender,
      phone: phone ?? this.phone,
      facebookLinked: facebookLinked ?? this.facebookLinked,
      googleLinked: googleLinked ?? this.googleLinked,
      phoneLinked: phoneLinked ?? this.phoneLinked,
    );
  }
}

/// Real profile editor backed by `PATCH /api/v1/accounts/me/`.
/// Mock Google/Facebook/WhatsApp linking and demo OTP codes have been removed.
class ProfileScreen extends StatefulWidget {
  final CustomerProfileData initialData;
  final ValueChanged<CustomerProfileData> onSave;
  final VoidCallback? onDeleteAccount;

  const ProfileScreen({
    super.key,
    required this.initialData,
    required this.onSave,
    this.onDeleteAccount,
  });

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final TextEditingController _firstCtrl;
  late final TextEditingController _lastCtrl;
  late final TextEditingController _emailCtrl;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final user = JeebliBackendService.instance.currentUser;
    _firstCtrl = TextEditingController(
      text: widget.initialData.firstName.isNotEmpty
          ? widget.initialData.firstName
          : (user?.fullName ?? ''),
    );
    _lastCtrl = TextEditingController(text: widget.initialData.lastName);
    _emailCtrl = TextEditingController(text: user?.email ?? '');
  }

  @override
  void dispose() {
    _firstCtrl.dispose();
    _lastCtrl.dispose();
    _emailCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving) return;
    final full = '${_firstCtrl.text.trim()} ${_lastCtrl.text.trim()}'.trim();
    if (full.isEmpty) {
      setState(() => _error = 'يرجى إدخال الاسم الكامل.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final res = await JeebliBackendService.instance.updateProfile(
        fullName: full,
        email: _emailCtrl.text.trim(),
      );
      if (!mounted) return;
      if (!res.ok) {
        setState(() => _error = res.error ?? 'تعذر حفظ التعديلات.');
        return;
      }
      widget.onSave(
        widget.initialData.copyWith(
          firstName: _firstCtrl.text.trim(),
          lastName: _lastCtrl.text.trim(),
        ),
      );
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم تحديث الملف الشخصي بنجاح.')),
      );
      Navigator.pop(context);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final user = JeebliBackendService.instance.currentUser;
    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      appBar: AppBar(
        backgroundColor: JeebliColors.navyDark,
        foregroundColor: Colors.white,
        title: Text(
          loc.tr('الملف الشخصي', 'Profile'),
          style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: _firstCtrl,
            decoration: const InputDecoration(
              labelText: 'الاسم الأول',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _lastCtrl,
            decoration: const InputDecoration(
              labelText: 'الاسم الأخير',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'البريد الإلكتروني',
              filled: true,
              fillColor: Colors.white,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          ListTile(
            tileColor: Colors.white,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            leading: const Icon(Icons.phone_outlined, color: JeebliColors.navyDark),
            title: const Text('رقم الهاتف المسجل', style: TextStyle(fontFamily: 'Cairo', fontSize: 12.5)),
            subtitle: Text(user?.phone ?? widget.initialData.phone, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(_error!, style: const TextStyle(fontFamily: 'Cairo', color: Color(0xFFDC2626))),
          ],
          const SizedBox(height: 16),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: JeebliColors.navyDark,
              foregroundColor: JeebliColors.yellowBright,
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
            onPressed: _saving ? null : _save,
            child: Text(
              _saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات',
              style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
            ),
          ),
          if (widget.onDeleteAccount != null) ...[
            const SizedBox(height: 24),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: const Color(0xFFDC2626),
                side: const BorderSide(color: Color(0xFFFCA5A5)),
                padding: const EdgeInsets.symmetric(vertical: 13),
              ),
              icon: const Icon(Icons.delete_forever_rounded),
              label: const Text(
                'حذف الحساب نهائياً',
                style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
              ),
              onPressed: _saving
                  ? null
                  : () async {
                      final confirmed = await showDialog<bool>(
                        context: context,
                        builder: (ctx) => AlertDialog(
                          title: const Text('تأكيد حذف الحساب', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900)),
                          content: const Text(
                            'سيتم تعطيل حسابك وإبطال جميع الجلسات النشطة وتسجيل الطلب في سجل الإدارة. هل تريد المتابعة؟',
                            style: TextStyle(fontFamily: 'Cairo', fontSize: 13),
                          ),
                          actions: [
                            TextButton(
                              onPressed: () => Navigator.pop(ctx, false),
                              child: const Text('إلغاء', style: TextStyle(fontFamily: 'Cairo')),
                            ),
                            ElevatedButton(
                              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                              onPressed: () => Navigator.pop(ctx, true),
                              child: const Text('تأكيد الحذف', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
                            ),
                          ],
                        ),
                      );
                      if (confirmed == true && mounted) {
                        widget.onDeleteAccount?.call();
                      }
                    },
            ),
          ],
        ],
      ),
    );
  }
}
