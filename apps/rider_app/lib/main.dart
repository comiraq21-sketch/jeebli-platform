import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'services/rider_api_service.dart';
import 'services/rider_navigation_controller.dart';
import 'screens/offer_detail_screen.dart';
import 'screens/rider_navigation_screen.dart';
import 'widgets/rider_route_map.dart';

const Color _kNavyDeep = Color(0xFF061635);
const Color _kNavy = Color(0xFF0A2351);
const Color _kNavyLight = Color(0xFF133673);
const Color _kYellow = Color(0xFFFFC700);
const Color _kYellowSoft = Color(0xFFFFF8DB);
const Color _kBg = Color(0xFFF4F6FA);
const String _kAppVersionLabel = 'الإصدار 1.0.0 (1)';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
    ),
  );
  runApp(const JeebliRiderApp());
}

class JeebliRiderApp extends StatelessWidget {
  const JeebliRiderApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'جيبلي مندوب',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        fontFamily: 'Cairo',
        scaffoldBackgroundColor: _kBg,
        colorScheme: ColorScheme.fromSeed(
          seedColor: _kNavy,
          primary: _kNavy,
          secondary: _kYellow,
        ),
        appBarTheme: const AppBarTheme(
          backgroundColor: _kNavy,
          foregroundColor: _kYellow,
          elevation: 0,
        ),
        useMaterial3: true,
      ),
      home: const Directionality(
        textDirection: TextDirection.rtl,
        child: _RiderBootstrapGate(),
      ),
    );
  }
}

/// Short branded Splash Screen that restores session smoothly before routing.
class _RiderBootstrapGate extends StatefulWidget {
  const _RiderBootstrapGate();

  @override
  State<_RiderBootstrapGate> createState() => _RiderBootstrapGateState();
}

class _RiderBootstrapGateState extends State<_RiderBootstrapGate> {
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    await Future.wait([
      RiderApiService.instance.checkMaintenanceStatus(),
      RiderApiService.instance.restoreSession(),
      Future<void>.delayed(const Duration(milliseconds: 700)),
    ]);
    if (mounted) setState(() => _ready = true);
  }

  @override
  Widget build(BuildContext context) {
    if (!_ready) {
      return Scaffold(
        body: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topRight,
              end: Alignment.bottomLeft,
              colors: [_kNavyDeep, _kNavy, _kNavyLight],
            ),
          ),
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.08),
                    border: Border.all(color: _kYellow.withValues(alpha: 0.45), width: 1.5),
                  ),
                  child: Image.asset(
                    'assets/images/jeebli_logo.png',
                    width: 112,
                    height: 112,
                    fit: BoxFit.contain,
                  ),
                ),
                const SizedBox(height: 18),
                const Text(
                  'جيبلي مندوب',
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    color: _kYellow,
                    fontSize: 26,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'منصة مناديب التوصيل المعتمدة',
                  style: TextStyle(fontFamily: 'Cairo', color: Colors.white70, fontSize: 13.5),
                ),
                const SizedBox(height: 24),
                const SizedBox(
                  width: 26,
                  height: 26,
                  child: CircularProgressIndicator(strokeWidth: 2.6, color: _kYellow),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return AnimatedBuilder(
      animation: RiderApiService.instance,
      builder: (_, __) {
        if (RiderApiService.instance.isUnderMaintenance) {
          return const _RiderMaintenanceScreen();
        }
        return RiderApiService.instance.isLoggedIn
            ? const RiderDashboardScreen()
            : const RiderLoginScreen();
      },
    );
  }
}

class _RiderMaintenanceScreen extends StatefulWidget {
  const _RiderMaintenanceScreen();

  @override
  State<_RiderMaintenanceScreen> createState() => _RiderMaintenanceScreenState();
}

class _RiderMaintenanceScreenState extends State<_RiderMaintenanceScreen> {
  Timer? _timer;
  String _countdown = '';
  bool _checking = false;

  @override
  void initState() {
    super.initState();
    _updateCountdown();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) => _updateCountdown());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _updateCountdown() {
    final svc = RiderApiService.instance;
    if (!svc.maintenanceShowCountdown || svc.maintenanceEtaIso.isEmpty) return;
    final target = DateTime.tryParse(svc.maintenanceEtaIso);
    if (target == null || !mounted) return;
    final diff = target.difference(DateTime.now()).inSeconds;
    if (diff <= 0) {
      setState(() => _countdown = 'العودة خلال لحظات...');
      return;
    }
    final h = (diff ~/ 3600).toString().padLeft(2, '0');
    final m = ((diff % 3600) ~/ 60).toString().padLeft(2, '0');
    final s = (diff % 60).toString().padLeft(2, '0');
    setState(() => _countdown = '$h:$m:$s');
  }

  Future<void> _retry() async {
    setState(() => _checking = true);
    await RiderApiService.instance.checkMaintenanceStatus();
    if (!RiderApiService.instance.isUnderMaintenance) {
      await RiderApiService.instance.restoreSession();
    }
    if (mounted) setState(() => _checking = false);
  }

  @override
  Widget build(BuildContext context) {
    final svc = RiderApiService.instance;
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topRight,
            end: Alignment.bottomLeft,
            colors: [_kNavyDeep, _kNavy, _kNavyLight],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Container(
                constraints: const BoxConstraints(maxWidth: 420),
                padding: const EdgeInsets.fromLTRB(22, 26, 22, 24),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(28),
                  border: const Border(top: BorderSide(color: _kYellow, width: 6)),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.30),
                      blurRadius: 32,
                      offset: const Offset(0, 14),
                    ),
                  ],
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset('assets/images/jeebli_logo.png', height: 52, fit: BoxFit.contain),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
                      decoration: BoxDecoration(
                        color: _kYellowSoft,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: _kYellow),
                      ),
                      child: const Text(
                        'النظام قيد الصيانة المؤقتة',
                        style: TextStyle(fontFamily: 'Cairo', color: _kNavy, fontSize: 12.5, fontWeight: FontWeight.w800),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      svc.maintenanceTitle,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontFamily: 'Cairo', color: _kNavy, fontSize: 22, fontWeight: FontWeight.w900),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      svc.maintenanceMessage,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontFamily: 'Cairo', color: Color(0xFF475569), fontSize: 14.5, fontWeight: FontWeight.w600, height: 1.75),
                    ),
                    const SizedBox(height: 16),
                    Image.asset('assets/images/jeebli_bike.png', height: 136, fit: BoxFit.contain),
                    if (_countdown.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 6),
                        decoration: BoxDecoration(color: _kYellow, borderRadius: BorderRadius.circular(999)),
                        child: Text(
                          _countdown,
                          textDirection: TextDirection.ltr,
                          style: const TextStyle(fontFamily: 'Cairo', color: _kNavy, fontSize: 18, fontWeight: FontWeight.w900),
                        ),
                      ),
                    ],
                    const SizedBox(height: 22),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _checking ? null : _retry,
                        icon: const Icon(Icons.refresh_rounded),
                        label: Text(
                          _checking ? 'جارٍ التحقق...' : 'إعادة التحقق الآن',
                          style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: _kYellow,
                          foregroundColor: _kNavy,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Animated delivery route, road arcs & pulsing location pins backdrop painter for the hero header.
class _DeliveryRouteBackdropPainter extends CustomPainter {
  const _DeliveryRouteBackdropPainter({this.progress = 0.0});

  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    final routePaint = Paint()
      ..color = _kYellow.withValues(alpha: 0.18)
      ..strokeWidth = 2.0
      ..style = PaintingStyle.stroke;

    final path = Path()
      ..moveTo(-20, size.height * 0.78)
      ..quadraticBezierTo(size.width * 0.28, size.height * 0.30, size.width * 0.56, size.height * 0.58)
      ..quadraticBezierTo(size.width * 0.82, size.height * 0.82, size.width + 20, size.height * 0.26);

    // Draw subtly moving dashed route path
    final dashShift = progress * 18.0;
    for (final metric in path.computeMetrics()) {
      double dist = dashShift;
      while (dist < metric.length) {
        final next = (dist + 10).clamp(0.0, metric.length);
        canvas.drawPath(metric.extractPath(dist, next), routePaint);
        dist += 18;
      }
    }

    // Soft glowing road arc
    final arcPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.05)
      ..strokeWidth = 24
      ..style = PaintingStyle.stroke;
    canvas.drawArc(
      Rect.fromCircle(center: Offset(size.width * 0.88, size.height * 0.12), radius: 95),
      0,
      3.14,
      false,
      arcPaint,
    );

    // Pulsing route pin halos & crisp yellow cores
    final pulse = 0.5 + 0.5 * (progress < 0.5 ? progress * 2 : (1.0 - progress) * 2);
    final pinHalo = Paint()..color = _kYellow.withValues(alpha: 0.14 + 0.14 * pulse);
    final pinCore = Paint()..color = _kYellow.withValues(alpha: 0.82);
    for (final pt in [
      Offset(size.width * 0.16, size.height * 0.56),
      Offset(size.width * 0.84, size.height * 0.44),
    ]) {
      canvas.drawCircle(pt, 9 + 4 * pulse, pinHalo);
      canvas.drawCircle(pt, 4.2, pinCore);
    }
  }

  @override
  bool shouldRepaint(covariant _DeliveryRouteBackdropPainter oldDelegate) =>
      oldDelegate.progress != progress;
}

class RiderLoginScreen extends StatefulWidget {
  const RiderLoginScreen({super.key});

  @override
  State<RiderLoginScreen> createState() => _RiderLoginScreenState();
}

class _RiderLoginScreenState extends State<RiderLoginScreen> with SingleTickerProviderStateMixin {
  final _formKey = GlobalKey<FormState>();
  final _phoneCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  late final AnimationController _backdropAnim;
  bool _obscurePassword = true;
  bool _loading = false;
  bool _checkingHealth = true;
  bool _serverOnline = true;
  RiderErrorKind _healthKind = RiderErrorKind.none;
  String? _healthError;
  RiderErrorKind _loginErrorKind = RiderErrorKind.none;
  String? _loginError;

  @override
  void initState() {
    super.initState();
    _backdropAnim = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 4),
    )..repeat();
    _runHealthCheck();
  }

  @override
  void dispose() {
    _backdropAnim.dispose();
    _phoneCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _runHealthCheck() async {
    setState(() {
      _checkingHealth = true;
      _healthError = null;
    });
    final res = await RiderApiService.instance.checkServerHealth();
    if (!mounted) return;
    setState(() {
      _checkingHealth = false;
      _serverOnline = res.ok;
      _healthKind = res.kind;
      _healthError = res.message;
    });
  }

  String? _validateIdentifier(String? v) {
    final val = (v ?? '').trim();
    if (val.isEmpty) return 'يرجى إدخال رقم الهاتف';
    final digits = val.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length < 10 || digits.length > 15) {
      return 'أدخل رقم هاتف عراقي صحيح (مثال: 0770 123 4567)';
    }
    return null;
  }

  String? _validatePassword(String? v) {
    final val = v ?? '';
    if (val.isEmpty) return 'يرجى إدخال كلمة المرور';
    if (val.length < 8) return 'كلمة المرور يجب أن تكون 8 أحرف على الأقل';
    return null;
  }

  Future<void> _submit() async {
    if (_loading) return;
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;

    setState(() {
      _loading = true;
      _loginError = null;
      _loginErrorKind = RiderErrorKind.none;
    });

    final res = await RiderApiService.instance.login(
      identifier: _phoneCtrl.text.trim(),
      password: _passCtrl.text,
    );
    if (!mounted) return;
    setState(() {
      _loading = false;
      if (!res.ok) {
        _loginErrorKind = res.kind;
        _loginError = res.error;
        if (res.kind == RiderErrorKind.noInternet || res.kind == RiderErrorKind.serverUnreachable) {
          _serverOnline = false;
          _healthKind = res.kind;
          _healthError = res.error;
        }
      } else {
        _serverOnline = true;
        _healthError = null;
      }
    });
  }

  void _showForgotPasswordDialog() {
    showDialog<void>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: const Row(
            children: [
              Icon(Icons.support_agent_rounded, color: _kNavy),
              SizedBox(width: 8),
              Text('استعادة كلمة المرور', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 17)),
            ],
          ),
          content: const Text(
            'حسابات المناديب محمية بإدارة العمليات. لإعادة تعيين كلمة المرور، يرجى التواصل مع دعم جيبلي عبر البريد الرسمي:\n\nsupport@jeebli.iq\n\nساعات العمل: يومياً من 08:00 صباحاً حتى 02:00 بعد منتصف الليل.',
            style: TextStyle(fontFamily: 'Cairo', fontSize: 13.5, height: 1.6),
          ),
          actions: [
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: _kNavy, foregroundColor: _kYellow),
              onPressed: () => Navigator.pop(ctx),
              child: const Text('فهمت', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
            ),
          ],
        ),
      ),
    );
  }

  IconData _iconForError(RiderErrorKind kind) {
    switch (kind) {
      case RiderErrorKind.noInternet:
        return Icons.wifi_off_rounded;
      case RiderErrorKind.serverUnreachable:
        return Icons.cloud_off_rounded;
      case RiderErrorKind.notRiderOrSuspended:
        return Icons.gpp_bad_rounded;
      case RiderErrorKind.invalidCredentials:
        return Icons.lock_person_rounded;
      default:
        return Icons.error_outline_rounded;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _kBg,
      body: SafeArea(
        top: false,
        child: SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // === Luxury Navy Hero Header with Official Logo & Subtle Delivery Route ===
              Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                    colors: [_kNavyDeep, _kNavy, _kNavyLight],
                  ),
                  borderRadius: BorderRadius.vertical(bottom: Radius.circular(36)),
                ),
                child: AnimatedBuilder(
                  animation: _backdropAnim,
                  builder: (_, child) => CustomPaint(
                    painter: _DeliveryRouteBackdropPainter(progress: _backdropAnim.value),
                    child: child,
                  ),
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(
                      20,
                      MediaQuery.of(context).padding.top + 22,
                      20,
                      44,
                    ),
                    child: Column(
                      children: [
                        // Official Rider Logo inside subtle glowing ring
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: Colors.white.withValues(alpha: 0.08),
                            border: Border.all(color: _kYellow.withValues(alpha: 0.55), width: 1.6),
                            boxShadow: [
                              BoxShadow(
                                color: _kYellow.withValues(alpha: 0.16),
                                blurRadius: 28,
                                spreadRadius: 2,
                              ),
                            ],
                          ),
                          child: Semantics(
                            label: 'شعار جيبلي مندوب',
                            child: Image.asset(
                              'assets/images/jeebli_logo.png',
                              width: 92,
                              height: 92,
                              fit: BoxFit.contain,
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'جيبلي مندوب',
                          style: TextStyle(
                            fontFamily: 'Cairo',
                            color: _kYellow,
                            fontSize: 25,
                            fontWeight: FontWeight.w900,
                            letterSpacing: 0.3,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                _checkingHealth
                                    ? Icons.sync_rounded
                                    : (_serverOnline ? Icons.verified_user_rounded : Icons.cloud_off_rounded),
                                size: 15,
                                color: _serverOnline ? _kYellow : const Color(0xFFFCA5A5),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                _checkingHealth
                                    ? 'جارٍ التحقق من الاتصال بالخادم...'
                                    : (_serverOnline ? 'متصل بخادم جيبلي' : 'تعذر الوصول للخادم'),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),

              // === Branded Offline / Unreachable Card with Retry ===
              if (!_checkingHealth && !_serverOnline && _healthError != null)
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 14, 18, 0),
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: _kYellowSoft,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: _kYellow, width: 1.4),
                    ),
                    child: Row(
                      children: [
                        Icon(_iconForError(_healthKind), color: _kNavy, size: 26),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            _healthError!,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              color: _kNavy,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              height: 1.4,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        TextButton(
                          style: TextButton.styleFrom(
                            backgroundColor: _kNavy,
                            foregroundColor: _kYellow,
                            minimumSize: const Size(48, 40),
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                          onPressed: _runHealthCheck,
                          child: const Text('إعادة المحاولة', style: TextStyle(fontFamily: 'Cairo', fontSize: 12, fontWeight: FontWeight.w800)),
                        ),
                      ],
                    ),
                  ),
                ),

              // === White Rounded Login Card (Responsive for Small & Large Screens) ===
              Transform.translate(
                offset: const Offset(0, -24),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 440),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 18),
                      child: Container(
                        padding: const EdgeInsets.fromLTRB(20, 24, 20, 22),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(28),
                          boxShadow: [
                            BoxShadow(
                              color: _kNavy.withValues(alpha: 0.10),
                              blurRadius: 26,
                              offset: const Offset(0, 10),
                            ),
                          ],
                        ),
                        child: Form(
                          key: _formKey,
                          autovalidateMode: AutovalidateMode.onUserInteraction,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              const Text(
                                'أهلاً بعودتك أيها المندوب',
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 21.5,
                                  fontWeight: FontWeight.w900,
                                  color: _kNavy,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                'الدخول مخصص للمندوبين المعتمدين في منصة جيبلي فقط',
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13.2,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.blueGrey.shade600,
                                  height: 1.45,
                                ),
                              ),
                              const SizedBox(height: 20),

                              // Iraqi Phone Field with Numeric Keyboard
                              Semantics(
                                label: 'حقل رقم الهاتف العراقي',
                                textField: true,
                                child: TextFormField(
                                  controller: _phoneCtrl,
                                  keyboardType: TextInputType.phone,
                                  textDirection: TextDirection.ltr,
                                  textAlign: TextAlign.right,
                                  textInputAction: TextInputAction.next,
                                  inputFormatters: [
                                    FilteringTextInputFormatter.allow(RegExp(r'[0-9+\s\-]')),
                                  ],
                                  validator: _validateIdentifier,
                                  style: const TextStyle(fontFamily: 'Cairo', fontSize: 15.5, fontWeight: FontWeight.w700),
                                  decoration: InputDecoration(
                                    labelText: 'رقم الهاتف العراقي',
                                    hintText: '077X XXX XXXX',
                                    prefixIcon: const Icon(Icons.phone_android_rounded, color: _kNavy),
                                    filled: true,
                                    fillColor: const Color(0xFFF8FAFC),
                                    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
                                    border: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(16),
                                      borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
                                    ),
                                    enabledBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(16),
                                      borderSide: const BorderSide(color: Color(0xFFE2E8F0), width: 1.4),
                                    ),
                                    focusedBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(16),
                                      borderSide: const BorderSide(color: _kNavy, width: 1.8),
                                    ),
                                  ),
                                ),
                              ),
                          const SizedBox(height: 14),

                          // Password field with show/hide eye
                          TextFormField(
                            controller: _passCtrl,
                            obscureText: _obscurePassword,
                            keyboardType: TextInputType.visiblePassword,
                            textInputAction: TextInputAction.done,
                            onFieldSubmitted: (_) => _submit(),
                            validator: _validatePassword,
                            style: const TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w700),
                            decoration: InputDecoration(
                              labelText: 'كلمة المرور',
                              prefixIcon: const Icon(Icons.lock_outline_rounded, color: _kNavy),
                              suffixIcon: IconButton(
                                tooltip: _obscurePassword ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور',
                                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                                icon: Icon(
                                  _obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                                  color: Colors.blueGrey.shade600,
                                ),
                                onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                              ),
                              filled: true,
                              fillColor: const Color(0xFFF8FAFC),
                              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(16),
                                borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
                              ),
                              enabledBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(16),
                                borderSide: const BorderSide(color: Color(0xFFE2E8F0), width: 1.4),
                              ),
                              focusedBorder: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(16),
                                borderSide: const BorderSide(color: _kNavy, width: 1.8),
                              ),
                            ),
                          ),

                          // Forgot Password link
                          Align(
                            alignment: AlignmentDirectional.centerEnd,
                            child: TextButton(
                              style: TextButton.styleFrom(
                                minimumSize: const Size(48, 48),
                                foregroundColor: _kNavyLight,
                              ),
                              onPressed: _showForgotPasswordDialog,
                              child: const Text(
                                'نسيت كلمة المرور؟',
                                style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700, fontSize: 13),
                              ),
                            ),
                          ),

                          // Styled inline error box inside card
                          if (_loginError != null) ...[
                            Container(
                              padding: const EdgeInsets.all(12),
                              margin: const EdgeInsets.only(bottom: 14),
                              decoration: BoxDecoration(
                                color: const Color(0xFFFEF2F2),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: const Color(0xFFFECACA), width: 1.3),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(_iconForError(_loginErrorKind), color: const Color(0xFFB91C1C), size: 22),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      _loginError!,
                                      style: const TextStyle(
                                        fontFamily: 'Cairo',
                                        color: Color(0xFF991B1B),
                                        fontSize: 12.8,
                                        fontWeight: FontWeight.w700,
                                        height: 1.45,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],

                          // Prominent Yellow Primary Submit Button (min 54dp height)
                          SizedBox(
                            height: 54,
                            child: ElevatedButton(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: _kYellow,
                                foregroundColor: _kNavy,
                                disabledBackgroundColor: _kYellow.withValues(alpha: 0.55),
                                elevation: 0,
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                              ),
                              onPressed: _loading ? null : _submit,
                              child: _loading
                                  ? const Row(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      children: [
                                        SizedBox(
                                          width: 20,
                                          height: 20,
                                          child: CircularProgressIndicator(strokeWidth: 2.5, color: _kNavy),
                                        ),
                                        SizedBox(width: 10),
                                        Text(
                                          'جارٍ تسجيل الدخول...',
                                          style: TextStyle(fontFamily: 'Cairo', fontSize: 15.5, fontWeight: FontWeight.w900),
                                        ),
                                      ],
                                    )
                                  : const Text(
                                      'تسجيل الدخول',
                                      style: TextStyle(fontFamily: 'Cairo', fontSize: 16, fontWeight: FontWeight.w900),
                                    ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),

              // Version footer
              Padding(
                padding: const EdgeInsets.only(bottom: 20),
                child: Text(
                  'جيبلي مندوب • $_kAppVersionLabel',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: Colors.blueGrey.shade500,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class RiderDashboardScreen extends StatefulWidget {
  const RiderDashboardScreen({super.key});

  @override
  State<RiderDashboardScreen> createState() => _RiderDashboardScreenState();
}

class _RiderDashboardScreenState extends State<RiderDashboardScreen> with WidgetsBindingObserver {
  Timer? _pollTimer;
  Timer? _countdownTimer;
  bool _inForeground = true;
  int _tabIndex = 0;
  String? _bannerError;
  String? _historyError;
  String? _notifError;
  bool _loadingHistory = false;
  bool _loadingNotifs = false;
  bool _busy = false;
  int _offerSecondsLeft = 180;
  final Set<String> _alertedOrderIds = {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    RiderNavigationController.instance.addListener(_onNavUpdated);
    _refreshAll();
    _loadHistory();
    _loadNotifications();
    _scheduleNextPoll();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted || !_inForeground) return;
      if (RiderApiService.instance.availableOrders.isNotEmpty) {
        setState(() {
          _offerSecondsLeft = _offerSecondsLeft > 1 ? _offerSecondsLeft - 1 : 180;
        });
      }
    });
  }

  void _scheduleNextPoll() {
    _pollTimer?.cancel();
    if (!_inForeground) return;
    final secs = RiderApiService.instance.recommendedPollIntervalSeconds;
    _pollTimer = Timer(Duration(seconds: secs), () async {
      if (!mounted || !_inForeground) return;
      await _refreshAll();
      _scheduleNextPoll();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final active = state == AppLifecycleState.resumed;
    _inForeground = active;
    if (active) {
      _refreshAll().then((_) => _scheduleNextPoll());
    } else {
      _pollTimer?.cancel();
    }
  }

  void _onNavUpdated() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    RiderNavigationController.instance.removeListener(_onNavUpdated);
    WidgetsBinding.instance.removeObserver(this);
    _pollTimer?.cancel();
    _countdownTimer?.cancel();
    super.dispose();
  }

  Future<void> _refreshAll() async {
    final s = await RiderApiService.instance.fetchSummary();
    final o = await RiderApiService.instance.fetchAvailableOrders();
    if (!mounted) return;
    for (final ord in RiderApiService.instance.availableOrders) {
      final id = ord['id']?.toString() ?? '';
      if (id.isNotEmpty && !_alertedOrderIds.contains(id)) {
        _alertedOrderIds.add(id);
        _offerSecondsLeft = 180;
        HapticFeedback.heavyImpact();
        SystemSound.play(SystemSoundType.alert);
      }
    }
    setState(() => _bannerError = !s.ok ? s.error : (!o.ok ? o.error : null));
    final activeOrd = RiderApiService.instance.summary?.activeOrder;
    RiderNavigationController.instance.syncActiveOrder(activeOrd);
    if (activeOrd != null) {
      RiderNavigationController.instance.startGpsTracking(consentGranted: RiderApiService.instance.locationConsentGranted);
    }
  }

  Future<void> _loadHistory() async {
    if (_loadingHistory) return;
    setState(() {
      _loadingHistory = true;
      _historyError = null;
    });
    final res = await RiderApiService.instance.fetchOrderHistory();
    if (!mounted) return;
    setState(() {
      _loadingHistory = false;
      if (!res.ok) _historyError = res.error;
    });
  }

  Future<void> _loadNotifications() async {
    if (_loadingNotifs) return;
    setState(() {
      _loadingNotifs = true;
      _notifError = null;
    });
    final res = await RiderApiService.instance.fetchNotifications();
    if (!mounted) return;
    setState(() {
      _loadingNotifs = false;
      if (!res.ok) _notifError = res.error;
    });
  }

  Future<void> _runAction(Future<({bool ok, String? error})> Function() fn) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _bannerError = null;
    });
    final res = await fn();
    if (!mounted) return;
    setState(() {
      _busy = false;
      if (!res.ok) _bannerError = res.error;
    });
    if (res.ok) {
      await _refreshAll();
      await _loadHistory();
    }
  }

  Future<void> _promptReject(String orderId) async {
    final ctrl = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: const Text('رفض الطلب (سبب إلزامي)', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, color: _kNavy)),
          content: TextField(
            controller: ctrl,
            decoration: InputDecoration(
              hintText: 'مثال: ازدحام شديد / بعيد عن المنطقة',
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
    await _runAction(() => RiderApiService.instance.rejectOrder(orderId, reason: reason));
  }

  Future<void> _promptDeliveryProof(Map<String, dynamic> active) async {
    final noteCtrl = TextEditingController();
    final strokes = <List<Offset>>[];
    String? sigError;

    final confirmed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: StatefulBuilder(
          builder: (ctx, setSheetState) {
            final pointCount = strokes.fold<int>(0, (acc, s) => acc + s.length);
            return Padding(
              padding: EdgeInsets.fromLTRB(20, 18, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: Text('إثبات التسليم بالتوقيع الحقيقي', style: TextStyle(fontFamily: 'Cairo', fontSize: 16.5, fontWeight: FontWeight.w900, color: _kNavy)),
                      ),
                      TextButton.icon(
                        onPressed: () => setSheetState(() {
                          strokes.clear();
                          sigError = null;
                        }),
                        icon: const Icon(Icons.cleaning_services_rounded, size: 16),
                        label: const Text('مسح', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  Text(
                    'الطلب #${active['order_number']} — اطلب من المستلم التوقيع داخل المربع أدناه (التوقيع هو وسيلة الإثبات المفعّلة حالياً).',
                    style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFF64748B)),
                  ),
                  const SizedBox(height: 10),
                  // Real Interactive Signature Pad
                  Container(
                    height: 150,
                    decoration: BoxDecoration(
                      color: const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: sigError != null ? const Color(0xFFDC2626) : _kNavy, width: 1.5),
                    ),
                    child: GestureDetector(
                      onPanStart: (d) => setSheetState(() {
                        sigError = null;
                        strokes.add([d.localPosition]);
                      }),
                      onPanUpdate: (d) => setSheetState(() {
                        if (strokes.isEmpty) strokes.add([]);
                        strokes.last.add(d.localPosition);
                      }),
                      child: CustomPaint(
                        painter: _SignaturePadPainter(strokes),
                        child: strokes.isEmpty
                            ? const Center(
                                child: Text('وقّع هنا بإصبعك لتأكيد الاستلام', style: TextStyle(fontFamily: 'Cairo', fontSize: 13, color: Color(0xFF94A3B8))),
                              )
                            : const SizedBox.expand(),
                      ),
                    ),
                  ),
                  if (sigError != null) ...[
                    const SizedBox(height: 6),
                    Text(sigError!, style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFFDC2626), fontWeight: FontWeight.w800)),
                  ],
                  const SizedBox(height: 10),
                  TextField(
                    controller: noteCtrl,
                    decoration: InputDecoration(
                      labelText: 'ملاحظة التسليم (اختياري)',
                      filled: true,
                      fillColor: const Color(0xFFF8FAFC),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                  const SizedBox(height: 14),
                  SizedBox(
                    height: 50,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _kNavy,
                        foregroundColor: _kYellow,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      icon: const Icon(Icons.verified_rounded),
                      label: const Text('حفظ التوقيع وإتمام التسليم', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 15)),
                      onPressed: () {
                        if (pointCount < 5) {
                          setSheetState(() => sigError = 'يرجى رسم توقيع المستلم أولاً قبل إتمام التسليم.');
                          return;
                        }
                        Navigator.pop(ctx, true);
                      },
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
    final note = noteCtrl.text.trim();
    final totalPoints = strokes.fold<int>(0, (acc, s) => acc + s.length);
    noteCtrl.dispose();
    if (confirmed != true) return;
    await _runAction(() async {
      final dropoff = active['dropoff_address_snapshot'] is Map ? (active['dropoff_address_snapshot']['address_text'] ?? '').toString() : '';
      final p = await RiderApiService.instance.submitDeliveryProof(
        active['id'].toString(),
        proofType: 'SIGNATURE',
        otpVerified: false,
        addressText: dropoff,
      );
      if (!p.ok) return p;
      return RiderApiService.instance.transitionOrder(
        active['id'].toString(),
        'DELIVERED',
        note: note.isNotEmpty ? note : 'تم التسليم بتوقيع حقيقي ($totalPoints نقطة)',
      );
    });
  }

  String _formatIqd(num amount) {
    final s = amount.toInt().toString();
    final buf = StringBuffer();
    for (int i = 0; i < s.length; i++) {
      final rev = s.length - i;
      buf.write(s[i]);
      if (rev > 1 && rev % 3 == 1) buf.write(',');
    }
    return '${buf.toString()} د.ع';
  }

  String _statusLabel(String status) {
    switch (status.toUpperCase()) {
      case 'PENDING':
        return 'بانتظار التأكيد';
      case 'ACCEPTED':
      case 'CONFIRMED':
        return 'مقبول';
      case 'PREPARING':
        return 'قيد التحضير';
      case 'READY_FOR_PICKUP':
        return 'جاهز للاستلام';
      case 'ASSIGNED':
      case 'RIDER_ASSIGNED':
        return 'تم الإسناد لك';
      case 'EN_ROUTE_TO_PICKUP':
        return 'في الطريق للمطعم';
      case 'PICKED_UP':
        return 'تم الاستلام';
      case 'EN_ROUTE_TO_CUSTOMER':
      case 'OUT_FOR_DELIVERY':
        return 'في الطريق للعميل';
      case 'DELIVERED':
        return 'تم التسليم';
      case 'CANCELLED':
        return 'ملغى';
      default:
        return status;
    }
  }

  String _formatSyncTime(DateTime? dt) {
    if (dt == null) return 'لم يتزامن بعد';
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    final s = dt.second.toString().padLeft(2, '0');
    return '$h:$m:$s';
  }

  void _showOrderDetailSheet(Map<String, dynamic> ord) {
    final dropoff = ord['dropoff_address_snapshot'] is Map ? (ord['dropoff_address_snapshot']['address_text'] ?? '—').toString() : '—';
    final pickup = (ord['store_name'] ?? (ord['pickup_address_snapshot'] is Map ? ord['pickup_address_snapshot']['address_text'] : '') ?? 'نقطة الاستلام').toString();
    final navSt = RiderNavigationController.instance.state;
    final isThisActive = navSt.orderId != null && navSt.orderId == ord['id']?.toString() && navSt.destinationPoint != null;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 26),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Text('تفاصيل الطلب #${ord['order_number'] ?? ord['id']}', style: const TextStyle(fontFamily: 'Cairo', fontSize: 16.5, fontWeight: FontWeight.w900, color: _kNavy)),
                  const Spacer(),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(color: _kYellowSoft, borderRadius: BorderRadius.circular(999)),
                    child: Text(_statusLabel((ord['status'] ?? '').toString()), style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, fontWeight: FontWeight.w800, color: _kNavy)),
                  ),
                ],
              ),
              if (isThisActive) ...[
                const SizedBox(height: 12),
                RiderRouteMap(
                  riderLat: navSt.riderPos?.latitude ?? 33.3128,
                  riderLng: navSt.riderPos?.longitude ?? 44.3615,
                  destLat: navSt.destinationPoint!.latitude,
                  destLng: navSt.destinationPoint!.longitude,
                  destTitle: navSt.destinationTitle,
                  isPickupDestination: navSt.isPickupStage,
                  isStaleOrOffline: !RiderApiService.instance.isConnectionHealthy,
                  lastUpdatedAt: RiderApiService.instance.lastSuccessfulSyncAt,
                  height: 170,
                  navState: navSt,
                  onOpenExternalNavigation: () => _openNativeMaps(navSt.destinationPoint!.latitude, navSt.destinationPoint!.longitude, navSt.destinationAddress),
                ),
              ],
              const Divider(height: 22),
              Text('الاستلام: $pickup', style: const TextStyle(fontFamily: 'Cairo', fontSize: 13.5, fontWeight: FontWeight.w700, color: _kNavy)),
              const SizedBox(height: 6),
              Text('التسليم: $dropoff', style: const TextStyle(fontFamily: 'Cairo', fontSize: 13.5, color: Color(0xFF334155))),
              const SizedBox(height: 6),
              Text('طريقة الدفع: ${ord['payment_method'] ?? "COD"}', style: const TextStyle(fontFamily: 'Cairo', fontSize: 13, color: Color(0xFF475569))),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('المبلغ الإجمالي:', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, color: _kNavy)),
                  Text(_formatIqd((ord['total_iqd'] as num?) ?? 0), style: const TextStyle(fontFamily: 'Cairo', fontSize: 16, fontWeight: FontWeight.w900, color: Color(0xFF15803D))),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _formatCountdown(int sec) {
    final m = (sec ~/ 60).toString().padLeft(2, '0');
    final s = (sec % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  Widget _buildErrorBanner(String message, VoidCallback onRetry) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFEF2F2),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFFCA5A5)),
      ),
      child: Row(
        children: [
          const Icon(Icons.wifi_off_rounded, color: Color(0xFFDC2626)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(message, style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, fontWeight: FontWeight.w700, color: Color(0xFF991B1B))),
          ),
          TextButton(
            onPressed: onRetry,
            child: const Text('إعادة المحاولة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, color: _kNavy)),
          ),
        ],
      ),
    );
  }

  Widget _buildHomeTab(RiderApiService svc, RiderSummaryData? sum) {
    final active = sum?.activeOrder;
    final codRatio = (sum != null && sum.cashLimitIqd > 0)
        ? (sum.heldCashIqd / sum.cashLimitIqd).clamp(0.0, 1.0)
        : 0.0;

    return RefreshIndicator(
      color: _kNavy,
      backgroundColor: _kYellow,
      onRefresh: _refreshAll,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
        children: [
          if (_bannerError != null) _buildErrorBanner(_bannerError!, _refreshAll),
          // Navy & Gold Visual Summary Hero
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
                colors: [_kNavyDeep, _kNavy, Color(0xFF1A3A7A)],
              ),
              borderRadius: BorderRadius.circular(22),
              boxShadow: [BoxShadow(color: _kNavy.withValues(alpha: 0.22), blurRadius: 18, offset: const Offset(0, 8))],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Image.asset('assets/images/jeebli_logo.png', height: 30, errorBuilder: (_, __, ___) => const Icon(Icons.two_wheeler, color: _kYellow, size: 28)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            sum?.fullName.isNotEmpty == true ? 'أهلاً، ${sum!.fullName}' : 'مندوب جيبلي',
                            style: const TextStyle(fontFamily: 'Cairo', fontSize: 16, fontWeight: FontWeight.w900, color: Colors.white),
                          ),
                          const SizedBox(height: 2),
                          Row(
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: sum?.isOnline == true ? const Color(0xFF22C55E) : const Color(0xFF94A3B8),
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                sum?.isOnline == true ? 'التوفر: متاح لاستقبال العروض' : 'التوفر: غير متاح حالياً',
                                style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFFCBD5E1), fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                          const SizedBox(height: 3),
                          Text(
                            svc.isConnectionHealthy
                                ? '🟢 اتصال الخادم سليم • آخر تحديث ${_formatSyncTime(svc.lastSuccessfulSyncAt)}'
                                : (svc.lastSyncErrorKind == RiderErrorKind.timeout
                                    ? '🟠 مهلة اتصال بالخادم — إعادة محاولة تلقائية'
                                    : (svc.lastSyncErrorKind == RiderErrorKind.serverError
                                        ? '🔴 خطأ خادم مؤقت — إعادة محاولة تلقائية'
                                        : (svc.lastSyncErrorKind == RiderErrorKind.sessionExpired
                                            ? '🔴 انتهت الجلسة — أعد تسجيل الدخول'
                                            : '🟡 جاري التحقق من الاتصال بالخادم...'))),
                            style: const TextStyle(fontFamily: 'Cairo', fontSize: 10.8, color: _kYellow, fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                    ),
                    Switch(
                      value: sum?.isOnline == true,
                      activeColor: _kNavy,
                      activeTrackColor: _kYellow,
                      inactiveThumbColor: Colors.white,
                      inactiveTrackColor: Colors.white24,
                      onChanged: _busy ? null : (v) => _runAction(() => svc.setOnline(v)),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                // Zones chips
                if (sum != null)
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(999)),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.map_rounded, size: 14, color: _kYellow),
                            const SizedBox(width: 4),
                            Text(
                              sum.workingAreas.isEmpty ? 'كل مناطق الخدمة' : sum.workingAreas.join(' • '),
                              style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Colors.white, fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                const SizedBox(height: 14),
                // Earnings & COD Summary Row
                Row(
                  children: [
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(14)),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('الأرباح المسجلة', style: TextStyle(fontFamily: 'Cairo', fontSize: 11, color: Color(0xFFCBD5E1))),
                            const SizedBox(height: 2),
                            Text(_formatIqd(sum?.earningsIqd ?? 0), style: const TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w900, color: _kYellow)),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(14)),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('النقد المحتجز (COD)', style: TextStyle(fontFamily: 'Cairo', fontSize: 11, color: Color(0xFFCBD5E1))),
                            const SizedBox(height: 2),
                            Text(
                              '${_formatIqd(sum?.heldCashIqd ?? 0)}',
                              style: TextStyle(fontFamily: 'Cairo', fontSize: 15, fontWeight: FontWeight.w900, color: sum?.atCashLimit == true ? const Color(0xFFFCA5A5) : Colors.white),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                // COD Cap Progress Bar
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('سقف النقد المسموح', style: TextStyle(fontFamily: 'Cairo', fontSize: 11, color: Color(0xFFCBD5E1))),
                    Text('${_formatIqd(sum?.heldCashIqd ?? 0)} / ${_formatIqd(sum?.cashLimitIqd ?? 150000)}', style: const TextStyle(fontFamily: 'Cairo', fontSize: 11, color: Colors.white, fontWeight: FontWeight.w700)),
                  ],
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(
                    value: codRatio,
                    minHeight: 7,
                    backgroundColor: Colors.white24,
                    valueColor: AlwaysStoppedAnimation<Color>(sum?.atCashLimit == true ? const Color(0xFFEF4444) : _kYellow),
                  ),
                ),
                if (sum?.atCashLimit == true) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: const Color(0xFFDC2626).withValues(alpha: 0.25), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFFCA5A5))),
                    child: const Text(
                      '⚠️ تم بلوغ حد النقد المحتجز — أُوقفت العروض الجديدة تلقائياً حتى توريد النقد للإدارة (يمكنك إكمال طلبك النشط).',
                      style: TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Colors.white, fontWeight: FontWeight.w800),
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          // Location Tracking Card (Active Order Only — with explicit RED WARNING if off while active!)
          if (active != null && !svc.isLocationTrackingActive)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: const Color(0xFFDC2626), width: 1.5),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Row(
                    children: [
                      Icon(Icons.location_off_rounded, color: Color(0xFFDC2626)),
                      SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '⚠️ تنبيه: تتبع الموقع متوقف أثناء وجود طلب نشط!',
                          style: TextStyle(fontFamily: 'Cairo', fontSize: 13, fontWeight: FontWeight.w900, color: Color(0xFF991B1B)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'السبب: لم يتم تفعيل إذن مشاركة الموقع أو تم إيقافه من النظام. فعّل التتبع الآن لإرسال موقعك للعميل والإدارة أثناء التوصيل فقط.',
                    style: TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Color(0xFF7F1D1D)),
                  ),
                  const SizedBox(height: 10),
                  ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFDC2626),
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    icon: const Icon(Icons.my_location_rounded, size: 18),
                    label: const Text('تفعيل التتبع وإرسال الموقع الآن', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
                    onPressed: () async {
                      svc.setLocationConsent(true);
                      await svc.reportLocation(
                        lat: sum?.riderLastLat ?? 33.3128,
                        lng: sum?.riderLastLng ?? 44.3615,
                        recordedAt: DateTime.now(),
                      );
                    },
                  ),
                ],
              ),
            )
          else
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: svc.isLocationTrackingActive ? const Color(0xFF86EFAC) : const Color(0xFFE2E8F0)),
              ),
              child: SwitchListTile(
                title: const Text('تتبع الموقع بالخلفية (أثناء الطلب النشط فقط)', style: TextStyle(fontFamily: 'Cairo', fontSize: 13, fontWeight: FontWeight.w800, color: _kNavy)),
                subtitle: Text(
                  svc.isLocationTrackingActive ? '🟢 الموقع يعمل الآن للطلب النشط ويتوقف فور التسليم' : '⚪ التتبع متوقف تلقائياً خارج الطلب النشط أو عند الخروج',
                  style: TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: svc.isLocationTrackingActive ? const Color(0xFF15803D) : const Color(0xFF64748B), fontWeight: FontWeight.w700),
                ),
                value: svc.locationConsentGranted,
                activeColor: const Color(0xFF15803D),
                onChanged: (v) async {
                  svc.setLocationConsent(v);
                  if (v && active != null) {
                    await svc.reportLocation(
                      lat: sum?.riderLastLat ?? 33.3128,
                      lng: sum?.riderLastLng ?? 44.3615,
                      recordedAt: DateTime.now(),
                    );
                  }
                },
              ),
            ),
          const SizedBox(height: 16),
          // Active Order OR Incoming Offers
          if (active != null)
            _buildActiveOrderCard(svc, active)
          else
            _buildIncomingOffersSection(svc, sum),
        ],
      ),
    );
  }

  Widget _buildActiveOrderCard(RiderApiService svc, Map<String, dynamic> active) {
    final sum = svc.summary;
    final dropoff = active['dropoff_address_snapshot'] is Map ? active['dropoff_address_snapshot'] as Map : const {};
    final pickup = active['pickup_address_snapshot'] is Map ? active['pickup_address_snapshot'] as Map : const {};
    final dropoffText = (dropoff['address_text'] ?? 'عنوان التسليم غير محدد').toString();
    final pickupText = (active['store_name'] ?? active['pickup_address_text'] ?? pickup['address_text'] ?? 'نقطة الاستلام').toString();
    final pickupAddressFull = (active['pickup_address_text'] ?? pickup['address_text'] ?? pickupText).toString();
    final status = (active['status'] ?? '').toString().toUpperCase();
    final isPickupStage = RiderApiService.isPickupStage(status);

    final rLat = sum?.riderLastLat ?? 33.3128;
    final rLng = sum?.riderLastLng ?? 44.3615;
    final pLat = (active['pickup_lat'] as num?)?.toDouble() ?? (pickup['lat'] as num?)?.toDouble() ?? 33.3152;
    final pLng = (active['pickup_lng'] as num?)?.toDouble() ?? (pickup['lng'] as num?)?.toDouble() ?? 44.3661;
    final dLat = (active['dropoff_lat'] as num?)?.toDouble() ?? (dropoff['lat'] as num?)?.toDouble() ?? 33.3050;
    final dLng = (active['dropoff_lng'] as num?)?.toDouble() ?? (dropoff['lng'] as num?)?.toDouble() ?? 44.3550;

    // Automatic stage-aware active destination (Pickup ONLY before PICKED_UP; Customer ONLY after PICKED_UP)
    final activeLat = isPickupStage ? pLat : dLat;
    final activeLng = isPickupStage ? pLng : dLng;
    final activeLabel = isPickupStage ? 'الوجهة الحالية: الاستلام من $pickupText' : 'الوجهة الحالية: التسليم للعميل';
    final activeAddress = isPickupStage ? pickupAddressFull : dropoffText;
    final secondaryNote = isPickupStage ? 'التسليم لاحقاً: $dropoffText' : 'تم الاستلام من: $pickupText';

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: _kNavy, width: 1.8),
        boxShadow: [BoxShadow(color: _kNavy.withValues(alpha: 0.08), blurRadius: 16, offset: const Offset(0, 6))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(color: _kNavy, borderRadius: BorderRadius.circular(10)),
                child: Text('طلب نشط #${active['order_number']}', style: const TextStyle(fontFamily: 'Cairo', color: _kYellow, fontWeight: FontWeight.w900, fontSize: 13)),
              ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: const Color(0xFFDBEAFE), borderRadius: BorderRadius.circular(999)),
                child: Text(_statusLabel(status), style: const TextStyle(fontFamily: 'Cairo', color: _kNavy, fontWeight: FontWeight.w800, fontSize: 12)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          // Primary Embedded Interactive Map (Tap map OR Start Navigation button -> Full-Screen Live Navigation!)
          InkWell(
            borderRadius: BorderRadius.circular(18),
            onTap: _openFullScreenNavigation,
            child: RiderRouteMap(
              riderLat: rLat,
              riderLng: rLng,
              destLat: activeLat,
              destLng: activeLng,
              destTitle: activeLabel,
              isPickupDestination: isPickupStage,
              isStaleOrOffline: !svc.isConnectionHealthy,
              lastUpdatedAt: svc.lastSuccessfulSyncAt,
              height: 205,
              navState: RiderNavigationController.instance.state,
              onOpenExternalNavigation: () => _openNativeMaps(activeLat, activeLng, activeAddress),
            ),
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 46,
            child: ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: _kYellow,
                foregroundColor: _kNavy,
                elevation: 0,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
              ),
              icon: const Icon(Icons.navigation_rounded, size: 20),
              label: const Text('بدء الملاحة الحية (ملء الشاشة)', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 14)),
              onPressed: _openFullScreenNavigation,
            ),
          ),
          const SizedBox(height: 12),
          // Prominent Current Stage Destination Card + Secondary Next/Past Info
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: isPickupStage ? const Color(0xFFFFFBEB) : const Color(0xFFFEF2F2),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: isPickupStage ? _kYellow : const Color(0xFFFCA5A5)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(isPickupStage ? Icons.store_mall_directory_rounded : Icons.person_pin_circle_rounded, color: isPickupStage ? const Color(0xFFD97706) : const Color(0xFFDC2626), size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        activeLabel,
                        style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 13.5, color: _kNavy),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(activeAddress, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700, fontSize: 13, color: Color(0xFF1E293B))),
                const SizedBox(height: 6),
                Text(secondaryNote, style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Color(0xFF64748B))),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text('المبلغ المطلوب تحصيله:', style: TextStyle(fontFamily: 'Cairo', fontSize: 13, color: Color(0xFF475569), fontWeight: FontWeight.w700)),
              Text(_formatIqd((active['total_iqd'] as num?) ?? 0), style: const TextStyle(fontFamily: 'Cairo', fontSize: 16, fontWeight: FontWeight.w900, color: _kNavy)),
            ],
          ),
          if ((active['notes'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text('ملاحظات: ${active['notes']}', style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: Color(0xFF64748B))),
          ],
          const SizedBox(height: 14),
          // Active Order Operational Tools: Real Masked Contact & Escalate / Unable to Deliver
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: _kNavy,
                    side: const BorderSide(color: _kNavy),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    padding: const EdgeInsets.symmetric(vertical: 11),
                  ),
                  icon: const Icon(Icons.shield_outlined, size: 17),
                  label: const Text('تواصل محمي', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 12.5)),
                  onPressed: () => _showMaskedContactSheet(active['id'].toString(), pickupText, dropoffText, isPickupStage),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xFFDC2626),
                    side: const BorderSide(color: Color(0xFFFCA5A5)),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    padding: const EdgeInsets.symmetric(vertical: 10),
                  ),
                  icon: const Icon(Icons.report_problem_outlined, size: 17),
                  label: const Text('تعذر/تصعيد', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 12)),
                  onPressed: _busy ? null : () => _promptUnableToDeliver(active['id'].toString()),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          // Guarded Forward-Only Stepper Indicator (visual only — past & skipped stages cannot be clicked)
          Row(
            children: [
              _stagePill('1. للمطعم', status == 'EN_ROUTE_TO_PICKUP' || status == 'ARRIVED_AT_PICKUP', const {'PICKED_UP', 'EN_ROUTE_TO_CUSTOMER', 'OUT_FOR_DELIVERY', 'DELIVERED'}.contains(status)),
              _stagePill('2. استلام', status == 'PICKED_UP', const {'EN_ROUTE_TO_CUSTOMER', 'OUT_FOR_DELIVERY', 'DELIVERED'}.contains(status)),
              _stagePill('3. للعميل', status == 'EN_ROUTE_TO_CUSTOMER' || status == 'OUT_FOR_DELIVERY', status == 'DELIVERED'),
              _stagePill('4. تسليم', status == 'DELIVERED', false),
            ],
          ),
          const SizedBox(height: 12),
          // Optional "Arrived & Waiting" action while en route to pickup
          if (status == 'EN_ROUTE_TO_PICKUP') ...[
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: _kNavy,
                backgroundColor: _kYellowSoft,
                side: const BorderSide(color: _kYellow),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                minimumSize: const Size(0, 44),
              ),
              icon: const Icon(Icons.hourglass_bottom_rounded, size: 18),
              label: const Text('تسجيل الوصول والانتظار في المطعم', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 13)),
              onPressed: _busy ? null : () => _runAction(() => svc.transitionOrder(active['id'].toString(), 'ARRIVED_AT_PICKUP', note: 'وصل المندوب للمطعم وبانتظار الطلب')),
            ),
            const SizedBox(height: 8),
          ],
          // Single Valid Next Primary Action (Strict Forward-Only Guard)
          _buildNextPrimaryActionButton(svc, active, status),
        ],
      ),
    );
  }

  Widget _stagePill(String label, bool isCurrent, bool isDone) {
    return Expanded(
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 2),
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: BoxDecoration(
          color: isDone ? const Color(0xFFDCFCE7) : (isCurrent ? _kYellow : const Color(0xFFF1F5F9)),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: isCurrent ? _kNavy : Colors.transparent),
        ),
        child: Text(
          isDone ? '✓ $label' : label,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 10.5,
            fontWeight: FontWeight.w800,
            color: isDone ? const Color(0xFF15803D) : (isCurrent ? _kNavy : const Color(0xFF64748B)),
          ),
        ),
      ),
    );
  }

  Widget _buildNextPrimaryActionButton(RiderApiService svc, Map<String, dynamic> active, String status) {
    final next = RiderApiService.nextAllowedStatus(status);
    if (next == null) return const SizedBox.shrink();

    late final String label;
    late final IconData icon;
    late final VoidCallback onPressed;

    if (next == 'EN_ROUTE_TO_PICKUP') {
      label = 'الخطوة التالية: التوجه للمطعم';
      icon = Icons.directions_bike_rounded;
      onPressed = () => _runAction(() => svc.transitionOrder(active['id'].toString(), 'EN_ROUTE_TO_PICKUP'));
    } else if (next == 'PICKED_UP') {
      label = 'الخطوة التالية: استلمت الطلب من المطعم';
      icon = Icons.inventory_2_rounded;
      onPressed = () => _runAction(() => svc.transitionOrder(active['id'].toString(), 'PICKED_UP'));
    } else if (next == 'EN_ROUTE_TO_CUSTOMER') {
      label = 'الخطوة التالية: في الطريق إلى العميل';
      icon = Icons.local_shipping_rounded;
      onPressed = () => _runAction(() => svc.transitionOrder(active['id'].toString(), 'EN_ROUTE_TO_CUSTOMER'));
    } else {
      label = 'الخطوة الأخيرة: تسليم الطلب مع إثبات التسليم';
      icon = Icons.verified_rounded;
      onPressed = () => _promptDeliveryProof(active);
    }

    return SizedBox(
      height: 52,
      child: ElevatedButton.icon(
        style: ElevatedButton.styleFrom(
          backgroundColor: _kNavy,
          foregroundColor: _kYellow,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
        icon: Icon(icon),
        label: Text(label, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 14)),
        onPressed: _busy ? null : onPressed,
      ),
    );
  }

  Future<void> _openFullScreenNavigation() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => RiderNavigationScreen(
          onPromptDeliveryProof: _promptDeliveryProof,
          onOpenMaskedContact: _showMaskedContactSheet,
          onPromptUnableToDeliver: _promptUnableToDeliver,
          onOpenExternalMaps: _openNativeMaps,
        ),
      ),
    );
    if (mounted) {
      await _refreshAll();
      await _loadHistory();
    }
  }

  Future<void> _openNativeMaps(dynamic lat, dynamic lng, String label) async {
    final dLat = lat is num ? lat.toDouble() : double.tryParse(lat?.toString() ?? '') ?? 33.3152;
    final dLng = lng is num ? lng.toDouble() : double.tryParse(lng?.toString() ?? '') ?? 44.3661;
    try {
      const ch = MethodChannel('com.jeebli.rider_app/native');
      final opened = await ch.invokeMethod<bool>('openMaps', {'lat': dLat, 'lng': dLng, 'label': label});
      if (opened != true && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'لا يوجد تطبيق ملاحة خارجي مثبت على الجهاز — يمكنك المتابعة عبر الخريطة الداخلية.',
              style: TextStyle(fontFamily: 'Cairo'),
            ),
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'تعذر فتح تطبيق ملاحة خارجي — يمكنك المتابعة عبر الخريطة الداخلية.',
              style: TextStyle(fontFamily: 'Cairo'),
            ),
          ),
        );
      }
    }
  }

  Future<void> _showMaskedContactSheet(String orderId, String pickupText, String dropoffText, bool isPickupStage) async {
    final msgCtrl = TextEditingController();
    List<Map<String, dynamic>> logs = const [];
    bool sending = false;
    String? feedback;
    final initial = await RiderApiService.instance.fetchMaskedContactLog(orderId);
    if (initial.ok) logs = initial.logs;
    if (!mounted) {
      msgCtrl.dispose();
      return;
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: StatefulBuilder(
          builder: (ctx, setSheetState) {
            Future<void> send(String target, String type, {String custom = ''}) async {
              if (sending) return;
              setSheetState(() {
                sending = true;
                feedback = null;
              });
              final r = await RiderApiService.instance.sendMaskedContact(orderId, target: target, messageType: type, message: custom);
              final refreshed = await RiderApiService.instance.fetchMaskedContactLog(orderId);
              setSheetState(() {
                sending = false;
                if (refreshed.ok) logs = refreshed.logs;
                feedback = r.ok ? 'تم إرسال الإشعار المحمي وتسجيله بنجاح ✅' : (r.error ?? 'تعذر الإرسال.');
                if (r.ok) msgCtrl.clear();
              });
            }

            return Padding(
              padding: EdgeInsets.fromLTRB(20, 18, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text('التواصل المحمي وإشعار الوصول', style: TextStyle(fontFamily: 'Cairo', fontSize: 16, fontWeight: FontWeight.w900, color: _kNavy)),
                  const SizedBox(height: 4),
                  const Text(
                    'إشعارات ورسائل مباشرة عبر المنصة دون كشف الأرقام الشخصية الخام.',
                    style: TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFF64748B)),
                  ),
                  if (feedback != null) ...[
                    const SizedBox(height: 8),
                    Text(feedback!, style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, fontWeight: FontWeight.w800, color: Color(0xFF15803D))),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(backgroundColor: _kNavy, foregroundColor: _kYellow, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                          icon: const Icon(Icons.store_rounded, size: 17),
                          label: const Text('إشعار وصول للمطعم', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 11.5)),
                          onPressed: sending ? null : () => send('MERCHANT', 'ARRIVED_PICKUP'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF15803D), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                          icon: const Icon(Icons.person_pin_circle_rounded, size: 17),
                          label: const Text('إشعار وصول للعميل', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 11.5)),
                          onPressed: sending ? null : () => send('CUSTOMER', 'ARRIVED_DROPOFF'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: msgCtrl,
                          decoration: InputDecoration(
                            hintText: isPickupStage ? 'رسالة سريعة للمطعم...' : 'رسالة سريعة للعميل...',
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton.filled(
                        style: IconButton.styleFrom(backgroundColor: _kNavy, foregroundColor: _kYellow),
                        icon: const Icon(Icons.send_rounded),
                        onPressed: sending
                            ? null
                            : () {
                                if (msgCtrl.text.trim().isEmpty) return;
                                send(isPickupStage ? 'MERCHANT' : 'CUSTOMER', 'CUSTOM', custom: msgCtrl.text.trim());
                              },
                      ),
                    ],
                  ),
                  if (logs.isNotEmpty) ...[
                    const Divider(height: 20),
                    const Text('سجل التواصل المحمي:', style: TextStyle(fontFamily: 'Cairo', fontSize: 12, fontWeight: FontWeight.w900, color: _kNavy)),
                    const SizedBox(height: 6),
                    ...logs.take(3).map(
                          (l) => Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Text(
                              '• [${l['target'] == 'MERCHANT' ? 'المطعم' : 'العميل'}] ${l['message']}',
                              style: const TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: Color(0xFF334155)),
                            ),
                          ),
                        ),
                  ],
                ],
              ),
            );
          },
        ),
      ),
    );
    msgCtrl.dispose();
  }

  Future<void> _promptUnableToDeliver(String orderId) async {
    final ctrl = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: const Text('تعذر التسليم / إرجاع للمطعم وتصعيد للإدارة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 15, color: Color(0xFFDC2626))),
          content: TextField(
            controller: ctrl,
            decoration: InputDecoration(
              hintText: 'السبب الإلزامي: العميل لا يرد / إرجاع للمطعم / عنوان خاطئ',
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
              child: const Text('تصعيد للإدارة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
            ),
          ],
        ),
      ),
    );
    ctrl.dispose();
    if (reason == null || reason.isEmpty) return;
    await _runAction(() => RiderApiService.instance.transitionOrder(orderId, 'FAILED', note: reason));
  }

  Widget _buildIncomingOffersSection(RiderApiService svc, RiderSummaryData? sum) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const Text('العروض الواردة المتاحة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 15.5, color: _kNavy)),
            const Spacer(),
            if (svc.availableOrders.isNotEmpty)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: _kYellow, borderRadius: BorderRadius.circular(999)),
                child: Text('⏱ ${_formatCountdown(_offerSecondsLeft)}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 12, color: _kNavy)),
              ),
          ],
        ),
        const SizedBox(height: 10),
        if (svc.availableOrders.isEmpty)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 20),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: const Color(0xFFE2E8F0))),
            child: Column(
              children: [
                Icon(sum?.isOnline == true ? Icons.radar_rounded : Icons.pause_circle_outline_rounded, size: 42, color: const Color(0xFF94A3B8)),
                const SizedBox(height: 10),
                Text(
                  sum?.isOnline == true ? 'بانتظار عروض توصيل جديدة...' : 'أنت غير متصل حالياً',
                  style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 14.5, color: _kNavy),
                ),
                const SizedBox(height: 4),
                Text(
                  sum?.isOnline == true ? 'سيصلك تنبيه صوتي واهتزاز فور توفر طلب في منطقتك.' : 'فعّل زر الاتصال في الأعلى لبدء استقبال طلبات التوصيل.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: Color(0xFF64748B)),
                ),
              ],
            ),
          )
        else
          ...svc.availableOrders.map(
            (o) => InkWell(
              borderRadius: BorderRadius.circular(20),
              onTap: () async {
                final res = await Navigator.of(context).push<String>(
                  MaterialPageRoute<String>(
                    builder: (_) => OfferDetailScreen(offer: o, initialSecondsLeft: _offerSecondsLeft),
                  ),
                );
                if (res == 'ACCEPTED' || res == 'REJECTED') {
                  await _refreshAll();
                  await _loadHistory();
                }
              },
              child: Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: _kYellow, width: 2),
                  boxShadow: [BoxShadow(color: _kNavy.withValues(alpha: 0.06), blurRadius: 12, offset: const Offset(0, 4))],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.notifications_active_rounded, color: _kNavy),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text('عرض توصيل #${o['order_number']}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 15, color: _kNavy)),
                        ),
                        Text('أجرتك: ${_formatIqd((o['rider_earning_iqd'] as num?) ?? (o['delivery_fee_iqd'] as num?) ?? 2000)}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 13.5, color: Color(0xFF15803D))),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text('المطعم: ${o['store_name'] ?? "طلب توصيل"} • المنطقة: ${o['dropoff_area'] ?? "—"}', style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: Color(0xFF475569))),
                    Text('تحصيل COD: ${_formatIqd((o['total_iqd'] as num?) ?? 0)} • المهلة: $_offerSecondsLeft ثانية', style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFFB45309), fontWeight: FontWeight.w700)),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      decoration: BoxDecoration(color: _kNavy, borderRadius: BorderRadius.circular(12)),
                      child: const Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.map_rounded, color: _kYellow, size: 18),
                          SizedBox(width: 6),
                          Text('عرض تفاصيل العرض والخريطة قبل القرار', style: TextStyle(fontFamily: 'Cairo', color: _kYellow, fontWeight: FontWeight.w900, fontSize: 13.5)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildHistoryTab(RiderApiService svc) {
    if (_loadingHistory && svc.orderHistory.isEmpty) {
      return const Center(child: CircularProgressIndicator(color: _kNavy));
    }
    return RefreshIndicator(
      color: _kNavy,
      onRefresh: _loadHistory,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_historyError != null) _buildErrorBanner(_historyError!, _loadHistory),
          if (svc.orderHistory.isEmpty)
            Container(
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: const Color(0xFFE2E8F0))),
              child: const Column(
                children: [
                  Icon(Icons.receipt_long_rounded, size: 42, color: Color(0xFF94A3B8)),
                  SizedBox(height: 10),
                  Text('لا توجد طلبات مسجلة في سجلك بعد', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, color: _kNavy)),
                ],
              ),
            )
          else
            ...svc.orderHistory.map(
              (ord) => InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => _showOrderDetailSheet(ord),
                child: Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFE2E8F0))),
                  child: Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(12)),
                        child: const Icon(Icons.delivery_dining_rounded, color: _kNavy),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('طلب #${ord['order_number'] ?? ord['id']}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, color: _kNavy)),
                            Text('${_statusLabel((ord['status'] ?? '').toString())} • اضغط للتفاصيل', style: const TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFF64748B))),
                          ],
                        ),
                      ),
                      Text(_formatIqd((ord['total_iqd'] as num?) ?? 0), style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, color: _kNavy)),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildNotificationsTab(RiderApiService svc) {
    if (_loadingNotifs && svc.notifications.isEmpty) {
      return const Center(child: CircularProgressIndicator(color: _kNavy));
    }
    return RefreshIndicator(
      color: _kNavy,
      onRefresh: _loadNotifications,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFFFFBEB), borderRadius: BorderRadius.circular(14), border: Border.all(color: _kYellow)),
            child: const Row(
              children: [
                Icon(Icons.info_outline_rounded, color: _kNavy, size: 18),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'إشعارات داخل التطبيق تعمل مباشرة مع الخادم. إشعارات الدفع الفوري (Push/FCM) غير مفعّلة حالياً حتى تهيئة بيانات Firebase على الخادم.',
                    style: TextStyle(fontFamily: 'Cairo', fontSize: 11.5, color: _kNavy, fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
          if (_notifError != null) _buildErrorBanner(_notifError!, _loadNotifications),
          if (svc.notifications.isEmpty)
            Container(
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: const Color(0xFFE2E8F0))),
              child: const Column(
                children: [
                  Icon(Icons.notifications_none_rounded, size: 42, color: Color(0xFF94A3B8)),
                  SizedBox(height: 10),
                  Text('لا توجد إشعارات حالياً', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, color: _kNavy)),
                ],
              ),
            )
          else
            ...svc.notifications.map((n) {
              final isRead = n['is_read'] == true;
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  color: isRead ? Colors.white : const Color(0xFFEFF6FF),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: isRead ? const Color(0xFFE2E8F0) : _kNavy.withValues(alpha: 0.3)),
                ),
                child: ListTile(
                  leading: Icon(isRead ? Icons.notifications_none : Icons.notifications_active, color: _kNavy),
                  title: Text((n['title'] ?? 'إشعار').toString(), style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 13.5, color: _kNavy)),
                  subtitle: Text((n['body'] ?? '').toString(), style: const TextStyle(fontFamily: 'Cairo', fontSize: 12)),
                  onTap: () {
                    if (!isRead) svc.markNotificationRead((n['id'] ?? '').toString());
                    final dataMap = n['data'] is Map ? n['data'] as Map : const {};
                    final targetOrderId = (n['order_id'] ?? dataMap['order_id'] ?? '').toString();
                    if (targetOrderId.isNotEmpty) {
                      final active = svc.summary?.activeOrder;
                      if (active != null && active['id']?.toString() == targetOrderId) {
                        setState(() => _tabIndex = 0);
                        return;
                      }
                      final matched = svc.orderHistory.where((o) => o['id']?.toString() == targetOrderId).toList();
                      if (matched.isNotEmpty) {
                        _showOrderDetailSheet(matched.first);
                      }
                    }
                  },
                ),
              );
            }),
        ],
      ),
    );
  }

  Widget _buildProfileTab(RiderApiService svc, RiderSummaryData? sum) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            gradient: const LinearGradient(colors: [_kNavyDeep, _kNavy]),
            borderRadius: BorderRadius.circular(22),
          ),
          child: Column(
            children: [
              CircleAvatar(
                radius: 34,
                backgroundColor: _kYellow,
                child: const Icon(Icons.two_wheeler_rounded, color: _kNavy, size: 34),
              ),
              const SizedBox(height: 12),
              Text(sum?.fullName ?? 'مندوب جيبلي', style: const TextStyle(fontFamily: 'Cairo', fontSize: 18, fontWeight: FontWeight.w900, color: Colors.white)),
              const SizedBox(height: 4),
              Text('الحالة: ${sum?.status ?? "ACTIVE"}', style: const TextStyle(fontFamily: 'Cairo', fontSize: 12.5, color: _kYellow, fontWeight: FontWeight.w700)),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: const Color(0xFFE2E8F0))),
          child: Column(
            children: [
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.map_outlined, color: _kNavy),
                title: const Text('مناطق العمل', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 13.5)),
                subtitle: Text(sum?.workingAreas.isEmpty != false ? 'كل المناطق المفعّلة' : sum!.workingAreas.join('، '), style: const TextStyle(fontFamily: 'Cairo')),
              ),
              const Divider(),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.account_balance_wallet_outlined, color: _kNavy),
                title: const Text('الأرباح المسجلة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 13.5)),
                trailing: Text(_formatIqd(sum?.earningsIqd ?? 0), style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, color: _kNavy)),
              ),
              const Divider(),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.payments_outlined, color: _kNavy),
                title: const Text('النقد المحتجز / السقف', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800, fontSize: 13.5)),
                trailing: Text('${_formatIqd(sum?.heldCashIqd ?? 0)} / ${_formatIqd(sum?.cashLimitIqd ?? 150000)}', style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800)),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        SizedBox(
          height: 52,
          child: ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFFDC2626),
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
            icon: const Icon(Icons.logout_rounded),
            label: const Text('تسجيل الخروج وإلغاء الجلسة', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w900, fontSize: 14.5)),
            onPressed: () => svc.logout(),
          ),
        ),
        const SizedBox(height: 14),
        const Text(
          'جيبلي مندوب • $_kAppVersionLabel',
          textAlign: TextAlign.center,
          style: TextStyle(fontFamily: 'Cairo', fontSize: 12, color: Color(0xFF64748B)),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final svc = RiderApiService.instance;
    final sum = svc.summary;
    final titles = ['جيبلي مندوب', 'سجل الطلبات', 'الإشعارات', 'الملف الشخصي'];

    return Scaffold(
      backgroundColor: _kBg,
      appBar: AppBar(
        backgroundColor: _kNavy,
        foregroundColor: Colors.white,
        elevation: 0,
        title: Text(titles[_tabIndex], style: const TextStyle(fontFamily: 'Cairo', fontSize: 16, fontWeight: FontWeight.w900)),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'تحديث',
            onPressed: () {
              if (_tabIndex == 0) _refreshAll();
              if (_tabIndex == 1) _loadHistory();
              if (_tabIndex == 2) _loadNotifications();
              if (_tabIndex == 3) _refreshAll();
            },
          ),
        ],
      ),
      body: IndexedStack(
        index: _tabIndex,
        children: [
          _buildHomeTab(svc, sum),
          _buildHistoryTab(svc),
          _buildNotificationsTab(svc),
          _buildProfileTab(svc, sum),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        backgroundColor: Colors.white,
        indicatorColor: _kYellow.withValues(alpha: 0.45),
        onDestinationSelected: (idx) {
          setState(() => _tabIndex = idx);
          if (idx == 1) _loadHistory();
          if (idx == 2) _loadNotifications();
        },
        destinations: [
          const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home_rounded, color: _kNavy), label: 'الرئيسية'),
          const NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long_rounded, color: _kNavy), label: 'الطلبات'),
          NavigationDestination(
            icon: Badge(
              isLabelVisible: svc.unreadNotificationsCount > 0,
              label: Text('${svc.unreadNotificationsCount}'),
              child: const Icon(Icons.notifications_outlined),
            ),
            selectedIcon: const Icon(Icons.notifications_rounded, color: _kNavy),
            label: 'الإشعارات',
          ),
          const NavigationDestination(icon: Icon(Icons.person_outline_rounded), selectedIcon: Icon(Icons.person_rounded, color: _kNavy), label: 'حسابي'),
        ],
      ),
    );
  }
}

class _SignaturePadPainter extends CustomPainter {
  final List<List<Offset>> strokes;
  const _SignaturePadPainter(this.strokes);

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = _kNavy
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 3.0;
    for (final stroke in strokes) {
      for (int i = 0; i < stroke.length - 1; i++) {
        canvas.drawLine(stroke[i], stroke[i + 1], paint);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _SignaturePadPainter oldDelegate) => true;
}
