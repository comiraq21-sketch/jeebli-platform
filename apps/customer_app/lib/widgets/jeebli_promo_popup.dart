import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../state/jeebli_locale.dart';
import '../theme/jeebli_theme.dart';

class JeebliPromoPopupData {
  const JeebliPromoPopupData({
    required this.badgeAr,
    required this.badgeEn,
    required this.titleAr,
    required this.titleEn,
    required this.subtitleAr,
    required this.subtitleEn,
    required this.ctaLabelAr,
    required this.ctaLabelEn,
    this.promoCode,
    this.imageUrl,
    this.dismissible = true,
    this.skipDelaySeconds = 3,
    this.secondaryAd,
  });

  final String badgeAr;
  final String badgeEn;
  final String titleAr;
  final String titleEn;
  final String subtitleAr;
  final String subtitleEn;
  final String ctaLabelAr;
  final String ctaLabelEn;
  final String? promoCode;
  final String? imageUrl;
  final bool dismissible;
  final int skipDelaySeconds;
  final JeebliPromoPopupData? secondaryAd;

  static const JeebliPromoPopupData defaultSecondaryCampaign =
      JeebliPromoPopupData(
    badgeAr: 'عرض إضافي خاص ✨',
    badgeEn: 'Bonus VIP Offer ✨',
    titleAr: 'اشترك في جيبلي بلس واحصل على توصيل مجاني! 👑',
    titleEn: 'Join Jeebli Plus for Free Delivery! 👑',
    subtitleAr:
        'توصيل مجاني غير محدود وكاش باك 5% وأولوية التوصيل على جميع طلباتك الشهرية.',
    subtitleEn:
        'Unlimited free delivery, 5% cashback, and priority support on all monthly orders.',
    ctaLabelAr: 'اشترك في جيبلي بلس الآن',
    ctaLabelEn: 'Join Jeebli Plus Now',
    promoCode: 'PLUSVIP',
    skipDelaySeconds: 2,
  );

  static const JeebliPromoPopupData defaultCampaign = JeebliPromoPopupData(
    badgeAr: 'عرض حصري اليوم 🔥',
    badgeEn: 'Exclusive Today 🔥',
    titleAr: 'خصم 25% على طلبك القادم!',
    titleEn: '25% OFF Your Next Order!',
    subtitleAr:
        'استخدم كود الخصم الحصري واستمتع بتخفيض فوري وتوصيل سريع لباب بيتك من أفضل المطاعم والمتاجر.',
    subtitleEn:
        'Use this exclusive promo code for an instant discount and ultra-fast delivery from top restaurants & stores.',
    ctaLabelAr: 'استفد من العرض الآن',
    ctaLabelEn: 'Claim Offer Now',
    promoCode: 'JEEBLI25',
    skipDelaySeconds: 3,
    secondaryAd: defaultSecondaryCampaign,
  );
}

Future<void> showJeebliPromoPopup(
  BuildContext context, {
  JeebliPromoPopupData data = JeebliPromoPopupData.defaultCampaign,
  VoidCallback? onClaimed,
}) {
  return showGeneralDialog<void>(
    context: context,
    barrierDismissible: data.dismissible && data.skipDelaySeconds == 0,
    barrierLabel: 'PromoPopup',
    barrierColor: const Color(0xCC060C1A),
    transitionDuration: const Duration(milliseconds: 340),
    pageBuilder: (ctx, _, _) {
      return Center(
        child: _JeebliPromoPopupCard(
          data: data,
          onClaimed: onClaimed,
        ),
      );
    },
    transitionBuilder: (ctx, animation, _, child) {
      final curved = CurvedAnimation(
        parent: animation,
        curve: Curves.easeOutBack,
        reverseCurve: Curves.easeIn,
      );
      return FadeTransition(
        opacity: animation,
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.84, end: 1.0).animate(curved),
          child: child,
        ),
      );
    },
  );
}

class _JeebliPromoPopupCard extends StatefulWidget {
  const _JeebliPromoPopupCard({
    required this.data,
    this.onClaimed,
  });

  final JeebliPromoPopupData data;
  final VoidCallback? onClaimed;

  @override
  State<_JeebliPromoPopupCard> createState() => _JeebliPromoPopupCardState();
}

class _JeebliPromoPopupCardState extends State<_JeebliPromoPopupCard> {
  bool _showingSecondary = false;
  bool _copied = false;
  int _remainingSkipSec = 0;
  Timer? _skipTimer;

  JeebliPromoPopupData get _currentAd =>
      (_showingSecondary && widget.data.secondaryAd != null)
          ? widget.data.secondaryAd!
          : widget.data;

  bool get _hasSecondary => widget.data.secondaryAd != null;
  bool get _canSkip => _remainingSkipSec <= 0;

  @override
  void initState() {
    super.initState();
    _startSkipCountdown(_currentAd.skipDelaySeconds);
  }

  @override
  void dispose() {
    _skipTimer?.cancel();
    super.dispose();
  }

  void _startSkipCountdown(int seconds) {
    _skipTimer?.cancel();
    final safeSeconds = seconds < 0 ? 0 : seconds;
    setState(() {
      _remainingSkipSec = safeSeconds;
      _copied = false;
    });
    if (safeSeconds == 0) return;
    _skipTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_remainingSkipSec <= 1) {
        timer.cancel();
        setState(() => _remainingSkipSec = 0);
      } else {
        setState(() => _remainingSkipSec -= 1);
      }
    });
  }

  void _handleSkip() {
    if (!_canSkip) return;
    if (!_showingSecondary && _hasSecondary) {
      setState(() => _showingSecondary = true);
      _startSkipCountdown(widget.data.secondaryAd!.skipDelaySeconds);
      return;
    }
    Navigator.of(context).pop();
  }

  Future<void> _copyCode() async {
    final code = _currentAd.promoCode;
    if (code == null || code.isEmpty) return;
    await Clipboard.setData(ClipboardData(text: code));
    if (!mounted) return;
    setState(() => _copied = true);
    Future<void>.delayed(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copied = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final isAr = JeebliLocale.instance.isArabic;
    final data = _currentAd;
    final hasImage = data.imageUrl != null && data.imageUrl!.trim().isNotEmpty;

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: Material(
        color: Colors.transparent,
        child: Container(
          width: MediaQuery.of(context).size.width * 0.88,
          constraints: const BoxConstraints(maxWidth: 380),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                Color(0xFF0D1B3E),
                Color(0xFF172F66),
                Color(0xFF09132B),
              ],
            ),
            border: Border.all(
              color: JeebliColors.yellowBright.withValues(alpha: 0.65),
              width: 1.6,
            ),
            boxShadow: [
              BoxShadow(
                color: JeebliColors.yellowBright.withValues(alpha: 0.22),
                blurRadius: 32,
                spreadRadius: 1,
                offset: const Offset(0, 12),
              ),
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.5),
                blurRadius: 28,
                offset: const Offset(0, 14),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(26.5),
            child: Stack(
              children: [
                Positioned(
                  top: -55,
                  left: -40,
                  child: Container(
                    width: 170,
                    height: 170,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(
                        colors: [
                          JeebliColors.yellowBright.withValues(alpha: 0.24),
                          Colors.transparent,
                        ],
                      ),
                    ),
                  ),
                ),
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 280),
                  transitionBuilder: (child, animation) => FadeTransition(
                    opacity: animation,
                    child: ScaleTransition(
                      scale: Tween<double>(begin: 0.96, end: 1.0)
                          .animate(animation),
                      child: child,
                    ),
                  ),
                  child: Padding(
                    key: ValueKey<bool>(_showingSecondary),
                    padding: const EdgeInsets.fromLTRB(22, 22, 22, 20),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        // Top Row: Badge + Timed Skip Pill
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright
                                    .withValues(alpha: 0.16),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: JeebliColors.yellowBright
                                      .withValues(alpha: 0.55),
                                ),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.auto_awesome_rounded,
                                    size: 14,
                                    color: JeebliColors.yellowBright,
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    isAr ? data.badgeAr : data.badgeEn,
                                    style: const TextStyle(
                                      color: JeebliColors.yellowBright,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (widget.data.dismissible)
                              InkWell(
                                onTap: _canSkip ? _handleSkip : null,
                                borderRadius: BorderRadius.circular(999),
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 200),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 11,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: _canSkip
                                        ? Colors.white.withValues(alpha: 0.16)
                                        : Colors.white.withValues(alpha: 0.08),
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(
                                      color: _canSkip
                                          ? Colors.white.withValues(alpha: 0.35)
                                          : Colors.white.withValues(alpha: 0.14),
                                    ),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      if (!_canSkip) ...[
                                        const Icon(
                                          Icons.timer_outlined,
                                          size: 14,
                                          color: JeebliColors.yellowBright,
                                        ),
                                        const SizedBox(width: 5),
                                        Text(
                                          isAr
                                              ? 'تخطي ($_remainingSkipSecث)'
                                              : 'Skip (${_remainingSkipSec}s)',
                                          style: const TextStyle(
                                            color: Colors.white70,
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ] else ...[
                                        Text(
                                          isAr
                                              ? (_showingSecondary || !_hasSecondary
                                                  ? 'إغلاق'
                                                  : 'تخطي')
                                              : (_showingSecondary || !_hasSecondary
                                                  ? 'Close'
                                                  : 'Skip'),
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                        const SizedBox(width: 4),
                                        const Icon(
                                          Icons.close_rounded,
                                          size: 15,
                                          color: Colors.white,
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 18),

                        if (hasImage)
                          ClipRRect(
                            borderRadius: BorderRadius.circular(18),
                            child: Image.network(
                              data.imageUrl!,
                              height: 145,
                              width: double.infinity,
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) => _buildFallbackHero(),
                            ),
                          )
                        else
                          _buildFallbackHero(),

                        const SizedBox(height: 18),

                        Text(
                          isAr ? data.titleAr : data.titleEn,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 20.5,
                            fontWeight: FontWeight.w900,
                            height: 1.3,
                          ),
                        ),
                        const SizedBox(height: 8),

                        Text(
                          isAr ? data.subtitleAr : data.subtitleEn,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.8),
                            fontSize: 13.5,
                            fontWeight: FontWeight.w500,
                            height: 1.55,
                          ),
                        ),

                        if (data.promoCode != null &&
                            data.promoCode!.trim().isNotEmpty) ...[
                          const SizedBox(height: 16),
                          InkWell(
                            onTap: _copyCode,
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 11,
                              ),
                              decoration: BoxDecoration(
                                color: JeebliColors.yellowBright
                                    .withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: JeebliColors.yellowBright
                                      .withValues(alpha: 0.6),
                                  width: 1.3,
                                ),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    _copied
                                        ? Icons.check_circle_rounded
                                        : Icons.local_offer_rounded,
                                    size: 18,
                                    color: _copied
                                        ? const Color(0xFF34D399)
                                        : JeebliColors.yellowBright,
                                  ),
                                  const SizedBox(width: 9),
                                  Text(
                                    data.promoCode!,
                                    style: const TextStyle(
                                      color: JeebliColors.yellowBright,
                                      fontSize: 16,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 1.8,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 9,
                                      vertical: 3,
                                    ),
                                    decoration: BoxDecoration(
                                      color: _copied
                                          ? const Color(0xFF10B981)
                                          : Colors.white.withValues(alpha: 0.14),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      _copied
                                          ? (isAr ? 'تم النسخ ✓' : 'Copied ✓')
                                          : (isAr ? 'نسخ الكود' : 'Copy'),
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],

                        const SizedBox(height: 18),

                        SizedBox(
                          width: double.infinity,
                          height: 50,
                          child: ElevatedButton(
                            onPressed: () async {
                              if (data.promoCode != null &&
                                  data.promoCode!.isNotEmpty) {
                                await Clipboard.setData(
                                  ClipboardData(text: data.promoCode!),
                                );
                              }
                              if (!context.mounted) return;
                              Navigator.of(context).pop();
                              widget.onClaimed?.call();
                            },
                            style: ElevatedButton.styleFrom(
                              backgroundColor: JeebliColors.yellowBright,
                              foregroundColor: JeebliColors.navyPrimary,
                              elevation: 0,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(15),
                              ),
                            ),
                            child: Text(
                              isAr ? data.ctaLabelAr : data.ctaLabelEn,
                              style: const TextStyle(
                                fontSize: 15.5,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                          ),
                        ),

                        if (widget.data.dismissible) ...[
                          const SizedBox(height: 6),
                          TextButton(
                            onPressed: _canSkip ? _handleSkip : null,
                            child: Text(
                              !_canSkip
                                  ? (isAr
                                      ? 'يمكنك التخطي خلال $_remainingSkipSec ث...'
                                      : 'Skip available in ${_remainingSkipSec}s...')
                                  : (isAr
                                      ? (_showingSecondary || !_hasSecondary
                                          ? 'إغلاق الإعلان'
                                          : 'تخطي للإعلان التالي')
                                      : (_showingSecondary || !_hasSecondary
                                          ? 'Close Ad'
                                          : 'Skip to Next Ad')),
                              style: TextStyle(
                                color: _canSkip
                                    ? Colors.white.withValues(alpha: 0.78)
                                    : Colors.white.withValues(alpha: 0.45),
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],

                        if (_hasSecondary)
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              _stepDot(!_showingSecondary),
                              const SizedBox(width: 6),
                              _stepDot(_showingSecondary),
                            ],
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _stepDot(bool active) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      width: active ? 22 : 7,
      height: 7,
      decoration: BoxDecoration(
        color: active
            ? JeebliColors.yellowBright
            : Colors.white.withValues(alpha: 0.28),
        borderRadius: BorderRadius.circular(999),
      ),
    );
  }

  Widget _buildFallbackHero() {
    return Container(
      width: 88,
      height: 88,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFFFD84D), Color(0xFFFFB000)],
        ),
        boxShadow: [
          BoxShadow(
            color: JeebliColors.yellowBright.withValues(alpha: 0.4),
            blurRadius: 24,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Icon(
        _showingSecondary
            ? Icons.workspace_premium_rounded
            : Icons.campaign_rounded,
        size: 46,
        color: JeebliColors.navyPrimary,
      ),
    );
  }
}
