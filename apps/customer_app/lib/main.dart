import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'screens/account_screen.dart';
import 'screens/auth_screens.dart';
import 'screens/cart_screen.dart';
import 'screens/home_screen.dart';
import 'screens/offers_screen.dart';
import 'screens/orders_screen.dart';
import 'services/jeebli_backend_service.dart';
import 'state/jeebli_locale.dart';
import 'theme/jeebli_theme.dart';
import 'widgets/jeebli_ai_chat_overlay.dart';
import 'widgets/jeebli_bottom_nav.dart';
import 'widgets/jeebli_pull_to_refresh.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await JeebliBackendService.instance.restoreSession();
  unawaited(JeebliBackendService.instance.syncFromBackend());
  JeebliBackendService.instance.startLiveAutoSync();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      statusBarBrightness: Brightness.dark,
      systemNavigationBarColor: JeebliColors.navyDark,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );
  runApp(const JeebliCustomerApp());
}

class JeebliCustomerApp extends StatefulWidget {
  const JeebliCustomerApp({super.key});

  @override
  State<JeebliCustomerApp> createState() => _JeebliCustomerAppState();
}

class _JeebliCustomerAppState extends State<JeebliCustomerApp>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      JeebliBackendService.instance.resumeLiveAutoSync();
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden) {
      JeebliBackendService.instance.pauseLiveAutoSync();
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([
        JeebliLocale.instance,
        JeebliBackendService.instance,
      ]),
      builder: (_, _) {
        final loc = JeebliLocale.instance;
        final backend = JeebliBackendService.instance;
        return MaterialApp(
          title: loc.tr('جيبلي | JEEBLI', 'JEEBLI | Delivery'),
          debugShowCheckedModeBanner: false,
          theme: JeebliTheme.lightTheme,
          builder: (context, child) {
            return Directionality(
              textDirection: loc.textDirection,
              child: child ?? const SizedBox(),
            );
          },
          home: backend.maintenanceMode
              ? _JeebliMaintenanceScreen(
                  title: backend.maintenanceTitleAr,
                  message: backend.maintenanceMessageAr,
                  etaIso: backend.maintenanceEtaIso,
                  showCountdown: backend.maintenanceShowCountdown,
                )
              : const JeebliSplashScreen(),
        );
      },
    );
  }
}

class _JeebliMaintenanceScreen extends StatefulWidget {
  const _JeebliMaintenanceScreen({
    required this.title,
    required this.message,
    this.etaIso = '',
    this.showCountdown = false,
  });
  final String title;
  final String message;
  final String etaIso;
  final bool showCountdown;

  @override
  State<_JeebliMaintenanceScreen> createState() => _JeebliMaintenanceScreenState();
}

class _JeebliMaintenanceScreenState extends State<_JeebliMaintenanceScreen> {
  Timer? _timer;
  String _countdown = '';

  @override
  void initState() {
    super.initState();
    _updateCountdown();
    if (widget.showCountdown && widget.etaIso.isNotEmpty) {
      _timer = Timer.periodic(const Duration(seconds: 1), (_) => _updateCountdown());
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _updateCountdown() {
    if (!widget.showCountdown || widget.etaIso.isEmpty) return;
    final target = DateTime.tryParse(widget.etaIso);
    if (target == null) return;
    final diff = target.difference(DateTime.now()).inSeconds;
    if (!mounted) return;
    if (diff <= 0) {
      setState(() => _countdown = 'العودة خلال لحظات...');
      return;
    }
    final h = (diff ~/ 3600).toString().padLeft(2, '0');
    final m = ((diff % 3600) ~/ 60).toString().padLeft(2, '0');
    final s = (diff % 60).toString().padLeft(2, '0');
    setState(() => _countdown = '$h:$m:$s');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topRight,
            end: Alignment.bottomLeft,
            colors: [Color(0xFF051433), JeebliColors.navyDark, Color(0xFF10326E)],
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
                  border: const Border(top: BorderSide(color: JeebliColors.yellowBright, width: 6)),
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
                    Image.asset('assets/images/jeebli_logo.png', height: 54, fit: BoxFit.contain),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF7D6),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: JeebliColors.yellowBright),
                      ),
                      child: const Text(
                        'النظام قيد الصيانة المؤقتة',
                        style: TextStyle(
                          color: JeebliColors.navyDark,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      widget.title,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: JeebliColors.navyDark,
                        fontSize: 23,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      widget.message,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Color(0xFF475569),
                        fontSize: 14.5,
                        fontWeight: FontWeight.w600,
                        height: 1.75,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Image.asset('assets/images/jeebli_bike.png', height: 140, fit: BoxFit.contain),
                    if (_countdown.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 6),
                        decoration: BoxDecoration(
                          color: JeebliColors.yellowBright,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          _countdown,
                          textDirection: TextDirection.ltr,
                          style: const TextStyle(
                            color: JeebliColors.navyDark,
                            fontSize: 18,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: 22),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: () => JeebliBackendService.instance.syncFromBackend(),
                        icon: const Icon(Icons.refresh_rounded),
                        label: const Text('إعادة التحقق الآن', style: TextStyle(fontWeight: FontWeight.w900)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: JeebliColors.yellowBright,
                          foregroundColor: JeebliColors.navyDark,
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

// ==================== شاشة التحميل الاحترافية ====================
class JeebliSplashScreen extends StatefulWidget {
  const JeebliSplashScreen({
    super.key,
    this.duration = defaultSplashDuration,
  });

  /// المدة الافتراضية لشاشة التحميل (5 ثوانٍ) لتجربة سريعة وسلسة.
  static const Duration defaultSplashDuration = Duration(seconds: 5);

  final Duration duration;

  @override
  State<JeebliSplashScreen> createState() => _JeebliSplashScreenState();
}

class _JeebliSplashScreenState extends State<JeebliSplashScreen>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _progressAnimation;
  String _statusText = 'جارٍ تشغيل تطبيق جيبلي...';

  final List<Map<String, dynamic>> _steps = [
    {'at': 0.15, 'text': 'التحقق من الاتصال والموقع...'},
    {'at': 0.40, 'text': 'تحميل المطاعم والأسواق القريبة...'},
    {'at': 0.70, 'text': 'مزامنة العروض الحصرية والخصومات...'},
    {'at': 0.95, 'text': 'أهلاً بك في جيبلي! التوصيل الأسرع 🛵'},
  ];

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: widget.duration,
    );

    _progressAnimation = CurvedAnimation(
      parent: _controller,
      curve: Curves.easeInOut,
    )..addListener(() {
        final val = _progressAnimation.value;
        for (final step in _steps.reversed) {
          if (val >= (step['at'] as double)) {
            if (_statusText != step['text']) {
              setState(() {
                _statusText = step['text'] as String;
              });
            }
            break;
          }
        }
      });

    _controller.forward().then((_) {
      Future.delayed(const Duration(milliseconds: 250), () {
        if (!mounted) return;
        Navigator.of(context).pushReplacement(
          PageRouteBuilder(
            pageBuilder: (context, anim, _) => const CustomerMainScreen(),
            transitionsBuilder: (context, anim, _, child) {
              return FadeTransition(opacity: anim, child: child);
            },
            transitionDuration: const Duration(milliseconds: 350),
          ),
        );
      });
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: JeebliColors.navyDark,
      body: Stack(
        children: [
          Positioned(
            top: -100,
            right: -100,
            child: Container(
              width: 320,
              height: 320,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: JeebliColors.yellowBright.withValues(alpha: 0.15),
              ),
            ),
          ),
          Positioned(
            bottom: -80,
            left: -80,
            child: Container(
              width: 260,
              height: 260,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: const Color(0xFF163264).withValues(alpha: 0.3),
              ),
            ),
          ),
          Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 28),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Hero(
                    tag: 'jeebli_logo',
                    child: Image.asset(
                      'assets/images/jeebli_logo.png',
                      width: 260,
                      fit: BoxFit.contain,
                      errorBuilder: (context, error, stackTrace) => Column(
                        children: [
                          const Icon(Icons.delivery_dining, size: 80, color: JeebliColors.yellowBright),
                          Text(
                            JeebliLocale.instance.t('جيبلي | JEEBLI'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              color: JeebliColors.yellowBright,
                              fontSize: 28,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    JeebliLocale.instance.t('منصة التوصيل الأسرع في العراق 🇮🇶'),
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      color: Color(0xFF94A3B8),
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 50),
                  AnimatedBuilder(
                    animation: _progressAnimation,
                    builder: (context, child) {
                      final progress = _progressAnimation.value;
                      return Column(
                        children: [
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: SizedBox(
                              height: 68,
                              child: LayoutBuilder(
                                builder: (context, constraints) {
                                  final roadWidth = constraints.maxWidth;
                                  final bikeX = (roadWidth - 64) * progress.clamp(0.0, 1.0);

                                  return Stack(
                                    clipBehavior: Clip.none,
                                    children: [
                                      Positioned(
                                        bottom: 0,
                                        left: 0,
                                        right: 0,
                                        child: Container(
                                          height: 14,
                                          decoration: BoxDecoration(
                                            color: const Color(0xFF162544),
                                            borderRadius: BorderRadius.circular(10),
                                            border: Border.all(
                                              color: JeebliColors.yellowBright.withValues(alpha: 0.35),
                                              width: 1.5,
                                            ),
                                            boxShadow: [
                                              BoxShadow(
                                                color: Colors.black.withValues(alpha: 0.3),
                                                blurRadius: 8,
                                                offset: const Offset(0, 3),
                                              ),
                                            ],
                                          ),
                                          child: ClipRRect(
                                            borderRadius: BorderRadius.circular(8),
                                            child: Align(
                                              alignment: Alignment.centerLeft,
                                              child: FractionallySizedBox(
                                                widthFactor: progress.clamp(0.0, 1.0),
                                                child: Container(
                                                  decoration: const BoxDecoration(
                                                    gradient: LinearGradient(
                                                      colors: [
                                                        Color(0xFFF59E0B),
                                                        JeebliColors.yellowBright,
                                                        Color(0xFFFFE066),
                                                      ],
                                                    ),
                                                  ),
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                      const Positioned(
                                        right: 0,
                                        bottom: 6,
                                        child: Icon(
                                          Icons.location_on,
                                          color: JeebliColors.yellowBright,
                                          size: 26,
                                        ),
                                      ),
                                      Positioned(
                                        left: bikeX,
                                        bottom: 9,
                                        child: Image.asset(
                                          'assets/images/jeebli_bike.png',
                                          width: 64,
                                          height: 50,
                                          fit: BoxFit.contain,
                                          errorBuilder: (context, error, stackTrace) => const Icon(
                                            Icons.two_wheeler,
                                            size: 40,
                                            color: JeebliColors.yellowBright,
                                          ),
                                        ),
                                      ),
                                    ],
                                  );
                                },
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                JeebliLocale.instance.t(_statusText),
                                style: const TextStyle(
                                  fontFamily: 'Cairo',
                                  color: Color(0xFFCBD5E1),
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                                decoration: BoxDecoration(
                                  color: JeebliColors.yellowBright,
                                  borderRadius: BorderRadius.circular(20),
                                ),
                                child: Text(
                                  '${(progress * 100).toInt()}%',
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    color: JeebliColors.navyDark,
                                    fontWeight: FontWeight.bold,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      );
                    },
                  ),
                ],
              ),
            ),
          ),
          Positioned(
            bottom: MediaQuery.of(context).padding.bottom + 14,
            left: 0,
            right: 0,
            child: Center(
              child: Text(
                JeebliLocale.instance.t('© 2026 شركة جيبلي لخدمات التوصيل واللوجستيات'),
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  color: Color(0xFF64748B),
                  fontSize: 11,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ==================== الشاشة الرئيسية لتطبيق العميل ====================
class CustomerMainScreen extends StatefulWidget {
  const CustomerMainScreen({super.key});

  static final ValueNotifier<int> activeTabNotifier = ValueNotifier<int>(0);

  static void switchToTab(int index) {
    activeTabNotifier.value = index;
  }

  @override
  State<CustomerMainScreen> createState() => _CustomerMainScreenState();
}

class _CustomerMainScreenState extends State<CustomerMainScreen> {
  int _currentNavIndex = 0;
  static bool _locationPromptShown = false;

  @override
  void initState() {
    super.initState();
    CustomerMainScreen.activeTabNotifier.value = 0;
    CustomerMainScreen.activeTabNotifier.addListener(_onExternalTabChange);
    if (!_locationPromptShown) {
      _locationPromptShown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _detectLocationDirectly();
      });
    }
  }

  Future<void> _detectLocationDirectly() async {
    try {
      LocationPermission perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.always ||
          perm == LocationPermission.whileInUse) {
        Position? pos;
        try {
          pos = await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.high,
              timeLimit: Duration(seconds: 8),
            ),
          );
        } catch (_) {
          pos = await Geolocator.getLastKnownPosition();
        }
        if (pos != null) {
          await JeebliBackendService.instance.updateLocationFromGps(
            pos.latitude,
            pos.longitude,
          );
        }
      }
    } catch (_) {
      // Ignore if GPS is unavailable or denied
    }
  }

  @override
  void dispose() {
    CustomerMainScreen.activeTabNotifier.removeListener(_onExternalTabChange);
    super.dispose();
  }

  void _onExternalTabChange() {
    final target = CustomerMainScreen.activeTabNotifier.value;
    if (mounted && target != _currentNavIndex) {
      if (target != 0 && !JeebliBackendService.instance.isLoggedIn) {
        CustomerMainScreen.activeTabNotifier.value = 0;
        requireLoginOrRun(context, () {});
        return;
      }
      setState(() => _currentNavIndex = target);
    }
  }

  void _openCartPage() {
    requireLoginOrRun(context, () {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const CartScreen(),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([
        JeebliLocale.instance,
        JeebliBackendService.instance,
      ]),
      builder: (_, _) => Directionality(
        textDirection: JeebliLocale.instance.textDirection,
        child: Stack(
          children: [
            Scaffold(
              extendBody: true,
              backgroundColor: JeebliColors.pageBg,
              body: IndexedStack(
                index: _currentNavIndex,
                // Non-const so ListenableBuilder(JeebliLocale) rebuilds all tabs live on language switch
                children: [
                  // ignore: prefer_const_constructors
                  JeebliPullToRefresh(child: HomeScreen()),
                  // ignore: prefer_const_constructors
                  JeebliPullToRefresh(child: OffersScreen()),
                  JeebliPullToRefresh(child: OrdersScreen(isActive: _currentNavIndex == 2)),
                  // ignore: prefer_const_constructors
                  JeebliPullToRefresh(child: AccountScreen()),
                ],
              ),
              bottomNavigationBar: JeebliBottomNav(
                currentIndex: _currentNavIndex,
                onTap: (idx) {
                  if (idx == 0) {
                    setState(() => _currentNavIndex = 0);
                    return;
                  }
                  requireLoginOrRun(context, () {
                    setState(() => _currentNavIndex = idx);
                  });
                },
                onNewOrderTap: _openCartPage,
              ),
            ),
            if (JeebliBackendService.instance.isLoggedIn)
              const JeebliAiChatOverlay(),
          ],
        ),
      ),
    );
  }
}
