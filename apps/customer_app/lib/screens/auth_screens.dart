import 'package:flutter/material.dart';
import '../main.dart';
import '../services/jeebli_backend_service.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';
import 'legal_policies_screen.dart';

/// Opens AuthLoginScreen smoothly if the user is browsing as a guest;
/// otherwise executes [onAuthenticated] immediately.
void requireLoginOrRun(BuildContext context, VoidCallback onAuthenticated) {
  if (JeebliBackendService.instance.isLoggedIn) {
    onAuthenticated();
    return;
  }
  Navigator.of(context).push(
    PageRouteBuilder<void>(
      transitionDuration: const Duration(milliseconds: 360),
      pageBuilder: (_, _, _) => const AuthLoginScreen(),
      transitionsBuilder: (_, animation, _, child) {
        final slide = Tween<Offset>(
          begin: const Offset(0, 0.08),
          end: Offset.zero,
        ).animate(CurvedAnimation(parent: animation, curve: Curves.easeOutCubic));
        return FadeTransition(
          opacity: animation,
          child: SlideTransition(position: slide, child: child),
        );
      },
    ),
  );
}

/// Professional Jeebli Login Screen (شاشة تسجيل الدخول)
/// Includes:
/// - Email / Phone + Password fields
/// - Primary «تسجيل الدخول» button
/// - «إنشاء حساب» button opening AuthSignUpScreen
class AuthLoginScreen extends StatefulWidget {
  const AuthLoginScreen({super.key});

  @override
  State<AuthLoginScreen> createState() => _AuthLoginScreenState();
}

class _AuthLoginScreenState extends State<AuthLoginScreen> {
  final TextEditingController _identifierCtrl = TextEditingController();
  final TextEditingController _passwordCtrl = TextEditingController();
  bool _obscurePassword = true;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  void _enterMainApp({String? welcomeBanner}) {
    Navigator.of(context).pushReplacement(
      PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 450),
        pageBuilder: (_, _, _) => const CustomerMainScreen(),
        transitionsBuilder: (_, animation, _, child) =>
            FadeTransition(opacity: animation, child: child),
      ),
    );
    if (welcomeBanner != null && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            welcomeBanner,
            style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700),
          ),
          backgroundColor: JeebliColors.navyDark,
          behavior: SnackBarBehavior.floating,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      );
    }
  }

  Future<void> _handleLogin() async {
    final loc = JeebliLocale.instance;
    final id = _identifierCtrl.text.trim();
    final pass = _passwordCtrl.text.trim();
    if (id.isEmpty) {
      setState(() {
        _error = loc.tr(
          'يرجى إدخال البريد الإلكتروني أو رقم الهاتف',
          'Please enter your email or phone number',
        );
      });
      return;
    }
    if (pass.length < 8) {
      setState(() {
        _error = loc.tr(
          'يرجى إدخال كلمة المرور (8 أحرف على الأقل)',
          'Please enter your password (at least 8 characters)',
        );
      });
      return;
    }
    setState(() {
      _error = null;
      _loading = true;
    });
    final res = await JeebliBackendService.instance.loginCustomer(
      identifier: id,
      password: pass,
    );
    if (!mounted) return;
    if (!res.ok) {
      setState(() {
        _loading = false;
        _error = res.error ??
            loc.tr('بيانات الدخول غير صحيحة', 'Invalid credentials');
      });
      return;
    }
    setState(() => _loading = false);
    _enterMainApp(
      welcomeBanner: loc.tr(
        'أهلاً بك مجدداً في جيبلي!',
        'Welcome back to Jeebli!',
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: SingleChildScrollView(
        child: Column(
          children: [
            // ==================== Branded Luxury Hero Header ====================
            Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
                borderRadius: BorderRadius.vertical(bottom: Radius.circular(36)),
              ),
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(18, 12, 18, 34),
                  child: Column(
                    children: [
                      // Top row: Language quick switch
                      Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          InkWell(
                            onTap: () {
                              loc.setLanguage(loc.isArabic ? 'en' : 'ar');
                              setState(() {});
                            },
                            borderRadius: BorderRadius.circular(16),
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: JeebliColors.yellowBright.withValues(alpha: 0.55),
                                ),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.language_rounded,
                                    size: 15,
                                    color: JeebliColors.yellowBright,
                                  ),
                                  const SizedBox(width: 5),
                                  Text(
                                    loc.isArabic ? 'EN' : 'عربي',
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w900,
                                      color: Colors.white,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),

                      // Brand Logo (Large & Prominent Hero Showcase)
                      Container(
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: JeebliColors.yellowBright.withValues(alpha: 0.16),
                              blurRadius: 42,
                              spreadRadius: 4,
                            ),
                          ],
                        ),
                        child: Image.asset(
                          'assets/images/jeebli_logo.png',
                          width: 225,
                          height: 135,
                          fit: BoxFit.contain,
                          errorBuilder: (_, _, _) => const Icon(
                            Icons.delivery_dining_rounded,
                            size: 92,
                            color: JeebliColors.yellowBright,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        loc.tr('أهلاً بعودتك إلى جيبلي', 'Welcome Back to Jeebli'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 22,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        loc.tr(
                          'سجّل دخولك واستمتع بأسرع خدمة توصيل في العراق',
                          'Sign in and enjoy Iraq\'s fastest delivery service',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.2,
                          color: Color(0xFFCBD5E1),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // ==================== Login Card ====================
            Transform.translate(
              offset: const Offset(0, -18),
              child: Padding(
                padding: EdgeInsets.fromLTRB(16, 0, 16, bottomInset + 16),
                child: Container(
                  padding: const EdgeInsets.fromLTRB(18, 22, 18, 22),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(26),
                    border: Border.all(color: JeebliColors.cardBorder),
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.08),
                        blurRadius: 20,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        loc.tr('تسجيل الدخول', 'Sign In'),
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 17.5,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.navyDark,
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Email or Phone Field
                      _AuthFieldLabel(
                        label: loc.tr(
                          'البريد الإلكتروني أو رقم الهاتف',
                          'Email or Phone Number',
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _identifierCtrl,
                        keyboardType: TextInputType.emailAddress,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: _authInputDecoration(
                          hint: loc.tr(
                            'أدخل بريدك الإلكتروني أو رقم هاتفك',
                            'Enter your email or phone number',
                          ),
                          icon: Icons.person_outline_rounded,
                        ),
                      ),
                      const SizedBox(height: 14),

                      // Password Field
                      _AuthFieldLabel(
                        label: loc.tr('كلمة المرور', 'Password'),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _passwordCtrl,
                        obscureText: _obscurePassword,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: _authInputDecoration(
                          hint: loc.tr('أدخل كلمة المرور', 'Enter your password'),
                          icon: Icons.lock_outline_rounded,
                          suffix: IconButton(
                            onPressed: () =>
                                setState(() => _obscurePassword = !_obscurePassword),
                            icon: Icon(
                              _obscurePassword
                                  ? Icons.visibility_off_outlined
                                  : Icons.visibility_outlined,
                              color: JeebliColors.mutedText,
                              size: 20,
                            ),
                          ),
                        ),
                      ),

                      // Forgot Password
                      Align(
                        alignment: AlignmentDirectional.centerEnd,
                        child: TextButton(
                          onPressed: () {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  loc.tr(
                                    'استعادة كلمة المرور الذاتية غير مفعلة بعد؛ يرجى التواصل مع الإدارة لإعادة تعيين كلمة المرور.',
                                    'Self-service password reset is not enabled yet; please contact support to reset your password.',
                                  ),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                backgroundColor: JeebliColors.navyDark,
                                behavior: SnackBarBehavior.floating,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                            );
                          },
                          child: Text(
                            loc.tr('نسيت كلمة المرور؟', 'Forgot Password?'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: JeebliColors.navyPrimary,
                            ),
                          ),
                        ),
                      ),

                      if (_error != null) ...[
                        Container(
                          margin: const EdgeInsets.only(bottom: 12),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFEF2F2),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFFECACA)),
                          ),
                          child: Text(
                            _error!,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: JeebliColors.badgeRed,
                            ),
                          ),
                        ),
                      ],

                      // 1. Primary Button: «تسجيل الدخول»
                      SizedBox(
                        height: 52,
                        child: ElevatedButton(
                          onPressed: _loading ? null : _handleLogin,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: JeebliColors.yellowBright,
                            foregroundColor: JeebliColors.navyDark,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                          ),
                          child: _loading
                              ? const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.4,
                                    color: JeebliColors.navyDark,
                                  ),
                                )
                              : Text(
                                  loc.tr('تسجيل الدخول', 'Sign In'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 15.5,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // Social OAuth buttons hidden until official Google/Facebook OAuth is configured.
                      const SizedBox(height: 4),

                      // 3. Button directly under «تسجيل بواسطة»: «إنشاء حساب»
                      SizedBox(
                        height: 50,
                        child: ElevatedButton.icon(
                          onPressed: _loading
                              ? null
                              : () {
                                  Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => const AuthSignUpScreen(),
                                    ),
                                  );
                                },
                          icon: const Icon(
                            Icons.person_add_alt_1_rounded,
                            size: 20,
                            color: JeebliColors.yellowBright,
                          ),
                          label: Text(
                            loc.tr('إنشاء حساب', 'Create Account'),
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 14.5,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                            ),
                          ),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: JeebliColors.navyDark,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Professional Jeebli Sign Up Screen (شاشة إنشاء حساب)
/// Contains:
/// 1. Full Name, Email or Phone Number, and Password fields
/// 2. Terms & Conditions agreement checkbox
/// 3. «إنشاء حساب» primary button
class AuthSignUpScreen extends StatefulWidget {
  const AuthSignUpScreen({super.key});

  @override
  State<AuthSignUpScreen> createState() => _AuthSignUpScreenState();
}

class _AuthSignUpScreenState extends State<AuthSignUpScreen> {
  final TextEditingController _nameCtrl = TextEditingController();
  final TextEditingController _identifierCtrl = TextEditingController();
  final TextEditingController _passwordCtrl = TextEditingController();
  bool _obscurePassword = true;
  bool _agreedToTerms = false;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  void _enterMainApp() {
    Navigator.of(context).pushAndRemoveUntil(
      PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 450),
        pageBuilder: (_, _, _) => const CustomerMainScreen(),
        transitionsBuilder: (_, animation, _, child) =>
            FadeTransition(opacity: animation, child: child),
      ),
      (_) => false,
    );
  }

  Future<void> _handleSignUp() async {
    final loc = JeebliLocale.instance;
    final fullName = _nameCtrl.text.trim();
    final id = _identifierCtrl.text.trim();
    final pass = _passwordCtrl.text.trim();

    if (fullName.isEmpty) {
      setState(() {
        _error = loc.tr(
          'يرجى إدخال الاسم الكامل',
          'Please enter your full name',
        );
      });
      return;
    }
    if (id.isEmpty) {
      setState(() {
        _error = loc.tr(
          'يرجى إدخال البريد الإلكتروني أو رقم الهاتف',
          'Please enter your email or phone number',
        );
      });
      return;
    }
    if (pass.length < 8 || RegExp(r'^\d+$').hasMatch(pass)) {
      setState(() {
        _error = loc.tr(
          'يجب أن تكون كلمة المرور 8 أحرف على الأقل وألا تكون أرقاماً فقط',
          'Password must be at least 8 characters and not entirely numeric',
        );
      });
      return;
    }
    if (!_agreedToTerms) {
      setState(() {
        _error = loc.tr(
          'يرجى الموافقة على الشروط والأحكام للمتابعة',
          'Please agree to the Terms & Conditions to continue',
        );
      });
      return;
    }

    setState(() {
      _error = null;
      _loading = true;
    });
    final isEmail = id.contains('@');
    final res = await JeebliBackendService.instance.registerCustomer(
      fullName: fullName,
      phone: isEmail ? '' : id,
      email: isEmail ? id : null,
      password: pass,
    );
    if (!mounted) return;
    if (!res.ok) {
      setState(() {
        _loading = false;
        _error = res.error ??
            loc.tr('تعذر إنشاء الحساب', 'Could not create account');
      });
      return;
    }
    setState(() => _loading = false);
    _enterMainApp();
  }

  @override
  Widget build(BuildContext context) {
    final loc = JeebliLocale.instance;
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      backgroundColor: JeebliColors.pageBg,
      body: SingleChildScrollView(
        child: Column(
          children: [
            // Branded Header
            Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [JeebliColors.navyDark, JeebliColors.navyPrimary],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
                borderRadius: BorderRadius.vertical(bottom: Radius.circular(32)),
              ),
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 28),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          InkWell(
                            onTap: () => Navigator.of(context).pop(),
                            borderRadius: BorderRadius.circular(20),
                            child: Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.14),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.arrow_back_rounded,
                                color: Colors.white,
                                size: 20,
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              loc.tr('إنشاء حساب', 'Create Account'),
                              style: const TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 19,
                                fontWeight: FontWeight.w900,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      Text(
                        loc.tr(
                          'انضم إلى عائلة جيبلي خلال ثوانٍ',
                          'Join the Jeebli family in seconds',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 17,
                          fontWeight: FontWeight.w900,
                          color: JeebliColors.yellowBright,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        loc.tr(
                          'اطلب من أفضل المطاعم والمتاجر مع عروض حصرية يومية',
                          'Order from top restaurants & stores with exclusive daily deals',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12,
                          color: Color(0xFFCBD5E1),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // Sign Up Card
            Transform.translate(
              offset: const Offset(0, -16),
              child: Padding(
                padding: EdgeInsets.fromLTRB(16, 0, 16, bottomInset + 20),
                child: Container(
                  padding: const EdgeInsets.fromLTRB(18, 22, 18, 22),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(26),
                    border: Border.all(color: JeebliColors.cardBorder),
                    boxShadow: [
                      BoxShadow(
                        color: JeebliColors.navyDark.withValues(alpha: 0.08),
                        blurRadius: 20,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // 0. الاسم الكامل (فوق البريد الإلكتروني أو رقم الهاتف)
                      _AuthFieldLabel(
                        label: loc.tr('الاسم الكامل', 'Full Name'),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _nameCtrl,
                        keyboardType: TextInputType.name,
                        textCapitalization: TextCapitalization.words,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: _authInputDecoration(
                          hint: loc.tr(
                            'أدخل اسمك الكامل',
                            'Enter your full name',
                          ),
                          icon: Icons.person_outline_rounded,
                        ),
                      ),
                      const SizedBox(height: 14),

                      // 1. البريد الإلكتروني أو رقم الهاتف
                      _AuthFieldLabel(
                        label: loc.tr(
                          'البريد الإلكتروني أو رقم الهاتف',
                          'Email or Phone Number',
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _identifierCtrl,
                        keyboardType: TextInputType.emailAddress,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: _authInputDecoration(
                          hint: loc.tr(
                            'أدخل بريدك الإلكتروني أو رقم هاتفك',
                            'Enter your email or phone number',
                          ),
                          icon: Icons.email_outlined,
                        ),
                      ),
                      const SizedBox(height: 14),

                      // 2. كلمة المرور
                      _AuthFieldLabel(
                        label: loc.tr('كلمة المرور', 'Password'),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _passwordCtrl,
                        obscureText: _obscurePassword,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: JeebliColors.navyText,
                        ),
                        decoration: _authInputDecoration(
                          hint: loc.tr(
                            'اختر كلمة مرور قوية (8 أحرف فأكثر)',
                            'Choose a strong password (8+ chars)',
                          ),
                          icon: Icons.lock_outline_rounded,
                          suffix: IconButton(
                            onPressed: () =>
                                setState(() => _obscurePassword = !_obscurePassword),
                            icon: Icon(
                              _obscurePassword
                                  ? Icons.visibility_off_outlined
                                  : Icons.visibility_outlined,
                              color: JeebliColors.mutedText,
                              size: 20,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),

                      // 3. موافقة الشروط
                      InkWell(
                        onTap: () => setState(() => _agreedToTerms = !_agreedToTerms),
                        borderRadius: BorderRadius.circular(12),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(
                            children: [
                              SizedBox(
                                width: 24,
                                height: 24,
                                child: Checkbox(
                                  value: _agreedToTerms,
                                  activeColor: JeebliColors.navyDark,
                                  checkColor: JeebliColors.yellowBright,
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  onChanged: (v) =>
                                      setState(() => _agreedToTerms = v ?? false),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: GestureDetector(
                                  onTap: () {
                                    Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => const LegalPoliciesScreen(),
                                      ),
                                    );
                                  },
                                  child: Text(
                                    loc.tr(
                                      'أوافق على الشروط والأحكام وسياسة الخصوصية',
                                      'I agree to the Terms & Conditions and Privacy Policy',
                                    ),
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12.2,
                                      fontWeight: FontWeight.w700,
                                      color: JeebliColors.navyPrimary,
                                      decoration: TextDecoration.underline,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                      if (_error != null) ...[
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFEF2F2),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFFECACA)),
                          ),
                          child: Text(
                            _error!,
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: JeebliColors.badgeRed,
                            ),
                          ),
                        ),
                      ],

                      const SizedBox(height: 16),

                      // 4. زر إنشاء حساب
                      SizedBox(
                        height: 52,
                        child: ElevatedButton(
                          onPressed: _loading ? null : _handleSignUp,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: JeebliColors.yellowBright,
                            foregroundColor: JeebliColors.navyDark,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                          ),
                          child: _loading
                              ? const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.4,
                                    color: JeebliColors.navyDark,
                                  ),
                                )
                              : Text(
                                  loc.tr('إنشاء حساب', 'Create Account'),
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 15.5,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AuthFieldLabel extends StatelessWidget {
  final String label;
  const _AuthFieldLabel({required this.label});

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: const TextStyle(
        fontFamily: 'Cairo',
        fontSize: 12.5,
        fontWeight: FontWeight.w800,
        color: JeebliColors.navyText,
      ),
    );
  }
}

InputDecoration _authInputDecoration({
  required String hint,
  required IconData icon,
  Widget? suffix,
}) {
  return InputDecoration(
    hintText: hint,
    hintStyle: const TextStyle(
      fontFamily: 'Cairo',
      fontSize: 12.2,
      color: JeebliColors.mutedText,
    ),
    prefixIcon: Icon(icon, color: JeebliColors.navyPrimary, size: 20),
    suffixIcon: suffix,
    filled: true,
    fillColor: const Color(0xFFF8FAFC),
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(15),
      borderSide: const BorderSide(color: JeebliColors.cardBorder),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(15),
      borderSide: const BorderSide(color: JeebliColors.cardBorder),
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(15),
      borderSide: const BorderSide(color: JeebliColors.navyPrimary, width: 1.6),
    ),
  );
}
