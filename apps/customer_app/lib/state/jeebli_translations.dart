/// Comprehensive Arabic-to-English live translation engine for Jeebli Customer App.
///
/// Only invoked when `JeebliLocale.instance.isEnglish` is true.
/// When Arabic is active, `JeebliLocale.instance.t(s)` returns `s` untouched.
String translateJeebliArToEn(String input) {
  if (input.isEmpty) return input;
  if (!_hasArabicRegex.hasMatch(input)) return input;

  // 1. Exact full-string match (fastest & highest fidelity)
  final exact = _exactArToEn[input];
  if (exact != null) return exact;

  final trimmed = input.trim();
  final exactTrimmed = _exactArToEn[trimmed];
  if (exactTrimmed != null) {
    return input.replaceFirst(trimmed, exactTrimmed);
  }

  // 2. Multi-line strings: translate line by line
  if (input.contains('\n')) {
    return input.split('\n').map(translateJeebliArToEn).join('\n');
  }

  // 3. Structured dynamic pattern translators
  final patterned = _translatePatterns(input);
  if (patterned != null) return patterned;

  // 4. Composite separator handling (' • ', ' — ', ': ')
  if (input.contains(' • ')) {
    final parts = input.split(' • ').map(translateJeebliArToEn).join(' • ');
    if (!_hasArabicRegex.hasMatch(parts)) return parts;
    return _fallbackPhraseReplace(parts);
  }

  // 5. Longest-first phrase replacement fallback
  return _fallbackPhraseReplace(input);
}

final RegExp _hasArabicRegex = RegExp(r'[\u0600-\u06FF]');

String? _translatePatterns(String s) {
  Match? m;

  // Time ranges: "25 - 35 دقيقة"
  m = RegExp(r'^(\d+)\s*-\s*(\d+)\s*دقيقة$').firstMatch(s);
  if (m != null) return '${m.group(1)} - ${m.group(2)} min';

  // Pure distance: "1.8 كم"
  m = RegExp(r'^([\d\.]+)\s*كم$').firstMatch(s);
  if (m != null) return '${m.group(1)} km';

  // Quantity prefix: "2× دبل تشيز برغر كلاسيك"
  m = RegExp(r'^(\d+×)\s+(.+)$').firstMatch(s);
  if (m != null) return '${m.group(1)} ${translateJeebliArToEn(m.group(2)!)}';

  // Order from store: "طلب من مطعم النخيل العراقي"
  m = RegExp(r'^طلب من\s+(.+)$').firstMatch(s);
  if (m != null) return 'Order from ${translateJeebliArToEn(m.group(1)!)}';

  // Scheduled range: "من 06:00 م إلى 07:00 م"
  m = RegExp(r'^من\s+(.+?)\s+إلى\s+(.+)$').firstMatch(s);
  if (m != null && !s.contains('نقطة')) {
    return 'From ${translateJeebliArToEn(m.group(1)!)} to ${translateJeebliArToEn(m.group(2)!)}';
  }

  // Day + Month: "27 نوفمبر"
  m = RegExp(r'^(\d+)\s+(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)$')
      .firstMatch(s);
  if (m != null) {
    const months = {
      'يناير': 'Jan', 'فبراير': 'Feb', 'مارس': 'Mar', 'أبريل': 'Apr',
      'مايو': 'May', 'يونيو': 'Jun', 'يوليو': 'Jul', 'أغسطس': 'Aug',
      'سبتمبر': 'Sep', 'أكتوبر': 'Oct', 'نوفمبر': 'Nov', 'ديسمبر': 'Dec',
    };
    return '${m.group(1)} ${months[m.group(2)]}';
  }

  // Direct transfer chat messages
  m = RegExp(r'^مرحباً فريق دعم جيبلي، أرغب بشحن محفظتي بمبلغ\s+(.+?)\s+عبر التحويل المباشر\.$').firstMatch(s);
  if (m != null) {
    return 'Hello Jeebli Support, I would like to top up my wallet with ${translateJeebliArToEn(m.group(1)!)} via direct transfer.';
  }

  m = RegExp(r'^تم استلام طلب شحن محفظتك بمبلغ\s+(.+?)\.$').firstMatch(s);
  if (m != null) {
    return 'We received your wallet top-up request for ${translateJeebliArToEn(m.group(1)!)}.';
  }

  // Store chat welcome
  m = RegExp(r'^أهلاً بك في\s+(.+?)! أرسل لنا جميع طلباتك والتفاصيل').firstMatch(s);
  if (m != null) {
    return 'Welcome to ${translateJeebliArToEn(m.group(1)!)}! Send us all your order details (text, photo, or up to 15s voice note), then tap "Done • Request Price Quote" to receive the full invoice.';
  }

  // Store detail description suffix
  m = RegExp(r'^(.+?)\.\s*يمكنك مراسلة المتجر مباشرة لإرسال صورة أو رسالة صوتية ومعرفة الأسعار والتكاليف قبل إرسال المندوب\.$')
      .firstMatch(s);
  if (m != null) {
    return '${translateJeebliArToEn(m.group(1)!)}. You can message the store directly with a photo or voice note to check prices before requesting a courier.';
  }

  // Past order support messages
  m = RegExp(r'^فريق دعم جيبلي متواجد لخدمتك على مدار الساعة بخصوص طلبك\s+(\S+)\. تم تسجيل تذكرة مساعدة وسنتواصل معك فوراً\.$')
      .firstMatch(s);
  if (m != null) {
    return 'Jeebli Support is available 24/7 for your order ${m.group(1)}. A support ticket has been logged and we will contact you shortly.';
  }

  m = RegExp(r'^تم إرسال طلب الدعم بنجاح بخصوص\s+(.+)$').firstMatch(s);
  if (m != null) return 'Support request submitted for ${m.group(1)}';

  // Store courier assigned
  m = RegExp(r'^تم تعيين أقرب مندوب للتوجه إلى\s+(.+?)\s+واستلام طلبك وتوصيله إلى عنوانك خلال\s+(.+?)\.$')
      .firstMatch(s);
  if (m != null) {
    return 'Nearest courier assigned to pick up from ${translateJeebliArToEn(m.group(1)!)} and deliver within ${translateJeebliArToEn(m.group(2)!)}.';
  }

  // Job application review message
  m = RegExp(r'^سيتم مراجعة طلبك من قبل\s+(.+?)\s+والتواصل معك عبر الرقم\s+(.+)$').firstMatch(s);
  if (m != null) {
    return 'Your application will be reviewed by ${translateJeebliArToEn(m.group(1)!)} and they will contact you at ${m.group(2)}';
  }

  // Misc dynamic labels
  m = RegExp(r'^فتح العرض الحصري:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Opened exclusive offer: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^تم اختيار:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Selected: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^تم إرفاق ملف PDF بنجاح:\s*(.+)$').firstMatch(s);
  if (m != null) return 'PDF attached successfully: ${m.group(1)}';

  m = RegExp(r'^تمت إضافة\s+(\d+×)\s+(.+?)\s+\((.+)\)$').firstMatch(s);
  if (m != null) {
    return 'Added ${m.group(1)} ${translateJeebliArToEn(m.group(2)!)} (${translateJeebliArToEn(m.group(3)!)})';
  }

  m = RegExp(r'^\+(\d+)\s+إضافات$').firstMatch(s);
  if (m != null) return '+${m.group(1)} add-ons';

  m = RegExp(r'^(\d+)\s+إزالات$').firstMatch(s);
  if (m != null) return '${m.group(1)} removals';

  m = RegExp(r'^رصيدك الحالي:\s*([\d,]+)\s*نقطة من الطلبات$').firstMatch(s);
  if (m != null) return 'Current balance: ${m.group(1)} pts from orders';

  m = RegExp(r'^موقع محدد\s*(\(.+\))$').firstMatch(s);
  if (m != null) return 'Pinned location ${m.group(1)}';

  m = RegExp(r'^اطلب من\s+(.+?)\s+عبر تطبيق جيبلي!?$').firstMatch(s);
  if (m != null) return 'Order from ${translateJeebliArToEn(m.group(1)!)} on Jeebli!';

  m = RegExp(r'^تم نسخ رابط\s+(.+?)\s+للمشاركة$').firstMatch(s);
  if (m != null) return '${translateJeebliArToEn(m.group(1)!)} link copied to share';

  m = RegExp(r'^متصل الآن • طلب\s+(.+)$').firstMatch(s);
  if (m != null) return 'Online now • Order ${m.group(1)}';

  m = RegExp(r'^طلب\s+(\S+)\s*•\s*شاركنا رأيك لتحسين خدمتنا$').firstMatch(s);
  if (m != null) return 'Order ${m.group(1)} • Share feedback to improve our service';

  m = RegExp(r'^الطلب:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Order: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^المكان:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Place: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^المتقدم:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Applicant: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^الوظيفة:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Job: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^العنوان:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Address: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^المرفق:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Attachment: ${m.group(1)}';

  m = RegExp(r'^الميزانية التقديرية:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Estimated Budget: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^بغداد،\s*(.+)$').firstMatch(s);
  if (m != null) return 'Baghdad, ${translateJeebliArToEn(m.group(1)!)}';

  // Pure IQD amount: "12,000 د.ع"
  m = RegExp(r'^([\d,\.]+)\s*د\.ع$').firstMatch(s);
  if (m != null) return '${m.group(1)} IQD';

  // Time with AM/PM: "06:00 م" / "10:00 ص"
  m = RegExp(r'^(\d{1,2}:\d{2})\s*([صم])$').firstMatch(s);
  if (m != null) return '${m.group(1)} ${m.group(2) == 'ص' ? 'AM' : 'PM'}';

  // "خصم X%"
  m = RegExp(r'^خصم\s*(\d+%)$').firstMatch(s);
  if (m != null) return '${m.group(1)} OFF';

  // "خصم X د.ع"
  m = RegExp(r'^خصم\s*([\d,]+)\s*د\.ع$').firstMatch(s);
  if (m != null) return '${m.group(1)} IQD OFF';

  // "خصم القسيمة (CODE)"
  m = RegExp(r'^خصم القسيمة \((.+)\)$').firstMatch(s);
  if (m != null) return 'Coupon Discount (${m.group(1)})';

  // "تم نسخ الكود CODE بنجاح!" / "تم نسخ كود الخصم CODE بنجاح!"
  m = RegExp(r'^تم نسخ (?:الكود|كود الخصم)\s+(.+?)\s*بنجاح!?$').firstMatch(s);
  if (m != null) return 'Code ${m.group(1)} copied successfully!';

  // "تمت إضافة X إلى السلة" / "تمت إضافة X للسلة"
  m = RegExp(r'^تمت إضافة\s+(.+?)\s+(?:إلى السلة|للسلة)!?$').firstMatch(s);
  if (m != null) return 'Added ${translateJeebliArToEn(m.group(1)!)} to cart!';

  // "تمت إضافة X إلى المفضلة"
  m = RegExp(r'^تمت إضافة\s+(.+?)\s+إلى المفضلة$').firstMatch(s);
  if (m != null) return 'Added ${translateJeebliArToEn(m.group(1)!)} to favorites';

  // "تمت إزالة X من المفضلة"
  m = RegExp(r'^تمت إزالة\s+(.+?)\s+من المفضلة$').firstMatch(s);
  if (m != null) return 'Removed ${translateJeebliArToEn(m.group(1)!)} from favorites';

  // "تمت إضافة عرض X إلى السلة!"
  m = RegExp(r'^تمت إضافة عرض\s+(.+?)\s+إلى السلة!?$').firstMatch(s);
  if (m != null) return 'Added ${translateJeebliArToEn(m.group(1)!)} offer to cart!';

  // "تمت إضافة أصناف X إلى سلة المشتريات"
  m = RegExp(r'^تمت إضافة أصناف\s+(.+?)\s+إلى سلة المشتريات$').firstMatch(s);
  if (m != null) return 'Added ${translateJeebliArToEn(m.group(1)!)} items to cart';

  // "تمت إعادة طلب X إلى السلة!"
  m = RegExp(r'^تمت إعادة طلب\s+(.+?)\s+إلى السلة!?$').firstMatch(s);
  if (m != null) return 'Reordered ${translateJeebliArToEn(m.group(1)!)} to cart!';

  // "تم حفظ طريقة الدفع: X"
  m = RegExp(r'^تم حفظ طريقة الدفع:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Payment method saved: ${translateJeebliArToEn(m.group(1)!)}';

  // "تم شحن X بنجاح في محفظة جيبلي!"
  m = RegExp(r'^تم شحن\s+(.+?)\s+بنجاح في محفظة جيبلي!?$').firstMatch(s);
  if (m != null) return '${translateJeebliArToEn(m.group(1)!)} added to Jeebli Wallet!';

  // "رصيدك المتاح: X" / "الرصيد المتاح: X"
  m = RegExp(r'^(?:رصيدك|الرصيد) المتاح:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Available balance: ${translateJeebliArToEn(m.group(1)!)}';

  // "رصيدك الحالي: X"
  m = RegExp(r'^رصيدك الحالي:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Current balance: ${translateJeebliArToEn(m.group(1)!)}';

  // "تم تطبيق قسيمة CODE بخصم AMT"
  m = RegExp(r'^تم تطبيق قسيمة\s+(\S+)\s+بخصم\s+(.+)$').firstMatch(s);
  if (m != null) {
    return 'Coupon ${m.group(1)} applied (${translateJeebliArToEn(m.group(2)!)} off)';
  }

  // "الطلبات الحالية (N)" / "السابقة (N)" / "نتائج البحث (N)"
  m = RegExp(r'^الطلبات الحالية \((\d+)\)$').firstMatch(s);
  if (m != null) return 'Current Orders (${m.group(1)})';

  m = RegExp(r'^السابقة \((\d+)\)$').firstMatch(s);
  if (m != null) return 'Past Orders (${m.group(1)})';

  m = RegExp(r'^نتائج البحث \((\d+)\)$').firstMatch(s);
  if (m != null) return 'Search Results (${m.group(1)})';

  // "تفاصيل الطلب ID"
  m = RegExp(r'^تفاصيل الطلب\s+(.+)$').firstMatch(s);
  if (m != null) return 'Order Details ${m.group(1)}';

  // "تقييم طلبك من X"
  m = RegExp(r'^تقييم طلبك من\s+(.+)$').firstMatch(s);
  if (m != null) return 'Rate your order from ${translateJeebliArToEn(m.group(1)!)}';

  // "شكراً لك! تم إرسال تقييمك (N نجوم)"
  m = RegExp(r'^شكراً لك! تم إرسال تقييمك \((\d+)\s*نجوم\)$').firstMatch(s);
  if (m != null) return 'Thank you! Your rating was submitted (${m.group(1)} stars)';

  // "شكراً لك! تم إرسال تقييم NAME (N نجوم)"
  m = RegExp(r'^شكراً لك! تم إرسال تقييم\s+(.+?)\s*\((\d+)\s*نجوم\)$').firstMatch(s);
  if (m != null) {
    return 'Thank you! Rating for ${translateJeebliArToEn(m.group(1)!)} submitted (${m.group(2)} stars)';
  }

  // "شكراً لتقييمك الكابتن (N نجوم)"
  m = RegExp(r'^شكراً لتقييمك الكابتن \((\d+)\s*نجوم\)$').firstMatch(s);
  if (m != null) return 'Thanks for rating the captain (${m.group(1)} stars)';

  // "تم حفظ تقييم الطلب (N نجوم)" / "تم حفظ تقييم الكابتن (N نجوم)"
  m = RegExp(r'^تم حفظ تقييم (الطلب|الكابتن) \((\d+)\s*نجوم\)$').firstMatch(s);
  if (m != null) {
    final target = m.group(1) == 'الطلب' ? 'Order' : 'Captain';
    return '$target rating saved (${m.group(2)} stars)';
  }

  // "تقييمك: N/5" / "N / 5 نجوم" / "تعديل (N★)"
  m = RegExp(r'^تقييمك:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Your rating: ${m.group(1)}';

  m = RegExp(r'^(\d+)\s*/\s*5\s*نجوم$').firstMatch(s);
  if (m != null) return '${m.group(1)} / 5 stars';

  m = RegExp(r'^تعديل \((.+)\)$').firstMatch(s);
  if (m != null) return 'Edit (${m.group(1)})';

  // "إدارة X"
  m = RegExp(r'^إدارة\s+(.+)$').firstMatch(s);
  if (m != null) return 'Manage ${translateJeebliArToEn(m.group(1)!)}';

  // "مرتبط • X" / "مرتبط وموثّق • X"
  m = RegExp(r'^مرتبط •\s*(.+)$').firstMatch(s);
  if (m != null) return 'Linked • ${m.group(1)}';

  m = RegExp(r'^مرتبط وموثّق •\s*(.+)$').firstMatch(s);
  if (m != null) return 'Linked & Verified • ${m.group(1)}';

  // "تم ربط حساب كوكل (EMAIL) بنجاح"
  m = RegExp(r'^تم ربط حساب كوكل \((.+)\) بنجاح$').firstMatch(s);
  if (m != null) return 'Google account (${m.group(1)}) linked successfully';

  // "تم التحقق عبر واتساب وربط الرقم PHONE بنجاح"
  m = RegExp(r'^تم التحقق عبر واتساب وربط الرقم\s+(.+?)\s+بنجاح$').firstMatch(s);
  if (m != null) return 'Verified via WhatsApp & linked ${m.group(1)} successfully';

  // "أدخل الرمز المرسل إلى X"
  m = RegExp(r'^أدخل الرمز المرسل إلى\s+(.+)$').firstMatch(s);
  if (m != null) return 'Enter the code sent to ${m.group(1)}';

  // "منتجات X" / "تقييمات X"
  m = RegExp(r'^منتجات\s+(.+)$').firstMatch(s);
  if (m != null) return '${translateJeebliArToEn(m.group(1)!)} Menu';

  m = RegExp(r'^تقييمات\s+(.+)$').firstMatch(s);
  if (m != null) return '${translateJeebliArToEn(m.group(1)!)} Reviews';

  m = RegExp(r'^طلب حديث من\s+(.+)$').firstMatch(s);
  if (m != null) return 'Recent order from ${translateJeebliArToEn(m.group(1)!)}';

  // "التوصيل: X" / "كلفة التوصيل: X" / "التكلفة الإجمالية: X" / "الإجمالي: X"
  m = RegExp(r'^التوصيل:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Delivery: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^كلفة التوصيل:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Delivery Fee: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^التكلفة الإجمالية:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Total Cost: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^الإجمالي:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Total: ${translateJeebliArToEn(m.group(1)!)}';

  // "إضافة للسلة  •  X"
  m = RegExp(r'^إضافة للسلة\s*•\s*(.+)$').firstMatch(s);
  if (m != null) return 'Add to Cart  •  ${translateJeebliArToEn(m.group(1)!)}';

  // "من X"
  m = RegExp(r'^من\s+(.+)$').firstMatch(s);
  if (m != null && !s.contains(' إلى ') && !s.contains(' فأكثر')) {
    return 'From ${translateJeebliArToEn(m.group(1)!)}';
  }

  // "عضوية X"
  m = RegExp(r'^عضوية\s+(.+)$').firstMatch(s);
  if (m != null) return '${translateJeebliArToEn(m.group(1)!)} Membership';

  // "تبقى N نقطة للترقية إلى مستوى X"
  m = RegExp(r'^تبقى\s+([\d,]+)\s+نقطة للترقية إلى مستوى\s+(.+)$').firstMatch(s);
  if (m != null) {
    return '${m.group(1)} pts left to upgrade to ${translateJeebliArToEn(m.group(2)!)}';
  }

  // "من A إلى B نقطة" / "من A نقطة فأكثر"
  m = RegExp(r'^من\s+([\d,]+)\s+إلى\s+([\d,]+)\s+نقطة$').firstMatch(s);
  if (m != null) return '${m.group(1)} to ${m.group(2)} pts';

  m = RegExp(r'^من\s+([\d,]+)\s+نقطة فأكثر$').firstMatch(s);
  if (m != null) return '${m.group(1)}+ pts';

  // Counts
  m = RegExp(r'^(\d+)\s+مطاعم ومتاجر وأكلات$').firstMatch(s);
  if (m != null) return '${m.group(1)} restaurants, stores & dishes';

  m = RegExp(r'^(\d+)\s+عناوين$').firstMatch(s);
  if (m != null) return '${m.group(1)} addresses';

  m = RegExp(r'^(\d+)\s+(?:أصناف|صنف)$').firstMatch(s);
  if (m != null) return '${m.group(1)} items';

  m = RegExp(r'^(\d+)\s+وظائف$').firstMatch(s);
  if (m != null) return '${m.group(1)} jobs';

  m = RegExp(r'^(\d+)\s+جديد$').firstMatch(s);
  if (m != null) return '${m.group(1)} new';

  m = RegExp(r'^(\d+)\s+عروض$').firstMatch(s);
  if (m != null) return '${m.group(1)} offers';

  m = RegExp(r'^(\d+)\s+مكان متاح$').firstMatch(s);
  if (m != null) return '${m.group(1)} places available';

  m = RegExp(r'^(\d+)\s+متجر$').firstMatch(s);
  if (m != null) return '${m.group(1)} stores';

  m = RegExp(r'^(\d+)\s+مطعم$').firstMatch(s);
  if (m != null) return '${m.group(1)} restaurants';

  m = RegExp(r'^(\+?)([\d,]+)\s+نقطة$').firstMatch(s);
  if (m != null) return '${m.group(1)}${m.group(2)} pts';

  m = RegExp(r'^([\d,]+)\s+تقييم موثق$').firstMatch(s);
  if (m != null) return '${m.group(1)} verified reviews';

  m = RegExp(r'^عرض المزيد \((\d+) متبقي\)$').firstMatch(s);
  if (m != null) return 'Show More (${m.group(1)} left)';

  m = RegExp(r'^مفيد \((\d+)\)$').firstMatch(s);
  if (m != null) return 'Helpful (${m.group(1)})';

  m = RegExp(r'^يصل خلال (\d+) د$').firstMatch(s);
  if (m != null) return 'Arrives in ${m.group(1)} min';

  m = RegExp(r'^تتبع حي • متبقي ([\d\.]+) كم$').firstMatch(s);
  if (m != null) return 'Live tracking • ${m.group(1)} km left';

  m = RegExp(r'^على بُعد ([\d\.]+) كم من\s+(.+)$').firstMatch(s);
  if (m != null) {
    return '${m.group(1)} km away from ${translateJeebliArToEn(m.group(2)!)}';
  }

  m = RegExp(r'^جاري تسجيل صوتك\.\.\.\s*(.+)$').firstMatch(s);
  if (m != null) return 'Recording voice... ${m.group(1)}';

  m = RegExp(r'^رسالة صوتية •\s*(.+)$').firstMatch(s);
  if (m != null) return 'Voice message • ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^الصور المحددة \((\d+)\)$').firstMatch(s);
  if (m != null) return 'Selected Photos (${m.group(1)})';

  m = RegExp(r'^إرسال (\d+) صور إلى المتجر$').firstMatch(s);
  if (m != null) return 'Send ${m.group(1)} Photos to Store';

  m = RegExp(r'^(\d+) صور مرفقة للطلب$').firstMatch(s);
  if (m != null) return '${m.group(1)} photos attached to order';

  m = RegExp(r'^لا توجد (?:نتائج|منتجات) مطابقة لـ "(.+)"$').firstMatch(s);
  if (m != null) return 'No matching results for "${m.group(1)}"';

  m = RegExp(r'^تم تحديد موقع التوصيل:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Delivery location set: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^تم تحديد «(.+)» كعنوان التوصيل الافتراضي$').firstMatch(s);
  if (m != null) {
    return '"${translateJeebliArToEn(m.group(1)!)}" set as default delivery address';
  }

  m = RegExp(r'^تم حفظ العنوان «(.+)» بنجاح$').firstMatch(s);
  if (m != null) {
    return 'Address "${translateJeebliArToEn(m.group(1)!)}" saved successfully';
  }

  m = RegExp(r'^تم حفظ العنوان «(.+)» في العناوين المسجلة$').firstMatch(s);
  if (m != null) {
    return 'Address "${translateJeebliArToEn(m.group(1)!)}" saved to your addresses';
  }

  m = RegExp(r'^طلب شحن مباشر •\s*(.+)$').firstMatch(s);
  if (m != null) return 'Direct top-up request • ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^تم التحقق من التحويل بنجاح وإضافة\s+(.+?)\s+إلى محفظة جيبلي الخاصة بك!?$').firstMatch(s);
  if (m != null) {
    return 'Transfer verified! ${translateJeebliArToEn(m.group(1)!)} added to your Jeebli Wallet!';
  }

  m = RegExp(r'^التكبير الحالي:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Current zoom: ${m.group(1)}';

  m = RegExp(r'^قرب\s+(.+)$').firstMatch(s);
  if (m != null) return 'Near ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^الموعد المحدد:\s*(.+)$').firstMatch(s);
  if (m != null) return 'Scheduled time: ${translateJeebliArToEn(m.group(1)!)}';

  m = RegExp(r'^(\d+) مطاعم جديدة و (\d+) متاجر وأسواق بعروض افتتاح حصرية$').firstMatch(s);
  if (m != null) {
    return '${m.group(1)} new restaurants & ${m.group(2)} stores with exclusive opening offers';
  }

  return null;
}

String _fallbackPhraseReplace(String input) {
  var result = input;
  for (final entry in _sortedPhraseEntries) {
    if (result.contains(entry.key)) {
      result = result.replaceAll(entry.key, entry.value);
      if (!_hasArabicRegex.hasMatch(result)) break;
    }
  }
  result = result.replaceAll('،', ',');
  result = result.replaceAll('؟', '?');
  return result;
}

final List<MapEntry<String, String>> _sortedPhraseEntries = () {
  final merged = <String, String>{}
    ..addAll(_exactArToEn)
    ..addAll(_extraPhraseReplacements);
  final entries = merged.entries.where((e) => e.key.length >= 2).toList()
    ..sort((a, b) => b.key.length.compareTo(a.key.length));
  return entries;
}();

const Map<String, String> _extraPhraseReplacements = {
  'د.ع': 'IQD',
  'دقيقة': 'min',
  'دقائق': 'min',
  'ساعات': 'hours',
  'ساعة': 'hour',
  'نجوم': 'stars',
  'نقطة': 'pts',
  'كم': 'km',
  'أصناف': 'items',
  'صنف': 'item',
  'عناوين': 'addresses',
  'وظائف': 'jobs',
  'عروض': 'offers',
  'مطاعم': 'restaurants',
  'مطعم': 'restaurant',
  'متاجر': 'stores',
  'متجر': 'store',
  'بغداد': 'Baghdad',
  'الكرادة': 'Karrada',
  'المنصور': 'Mansour',
  'الجادرية': 'Jadriya',
  'زيونة': 'Zayouna',
  'اليرموك': 'Yarmouk',
  'الأعظمية': 'Adhamiya',
  'الكاظمية': 'Kadhimiya',
  'الحارثية': 'Harthiya',
  'الدورة': 'Dora',
  'بغداد الجديدة': 'New Baghdad',
  'شارع فلسطين': 'Palestine St',
  'شارع 14 رمضان': '14 Ramadan St',
  'شارع 14': 'Street 14',
  'شارع الربيعي': 'Al-Rubai St',
  'شارع الأربع شوارع': 'Al-Arba Shaware St',
  'شارع الضباط': 'Al-Dhubat St',
  'ساحة كهرمانة': 'Kahramana Sq',
  'ساحة التحرير': 'Tahrir Sq',
  'ساحة عنتر': 'Antar Sq',
  'ساحة عدن': 'Aden Sq',
  'ساحة بيروت': 'Beirut Sq',
  'تقاطع الرواد': 'Al-Ruwad Intersection',
  'عرصات الهندية': 'Arasat Al-Hindiya',
  'الشارع العام': 'Main Street',
  'المتقدم:': 'Applicant:',
  'الوظيفة:': 'Job:',
  'العنوان:': 'Address:',
  'المرفق:': 'Attachment:',
  'المكان:': 'Place:',
  'الطلب:': 'Order:',
  'الميزانية التقديرية:': 'Estimated Budget:',
  'وقت التوصيل:': 'Delivery Time:',
  'طريقة الدفع:': 'Payment Method:',
  'المجموع الكلي:': 'Grand Total:',
  'الإجمالي:': 'Total:',
  'الرصيد:': 'Balance:',
  'الكمية': 'Qty',
  'السعر': 'Price',
  'جيبلي': 'Jeebli',
  'العراق': 'Iraq',
  'واتساب': 'WhatsApp',
  'فيسبوك': 'Facebook',
  'كوكل': 'Google',
  'زين كاش': 'ZainCash',
  'نقداً': 'Cash',
  'مجاني': 'Free',
  'مفتوح': 'Open',
  'مغلق': 'Closed',
  'توصيل': 'Delivery',
  'طلب': 'Order',
  'سلة': 'Cart',
  'من ': 'From ',
  'إلى ': 'to ',
  'في ': 'in ',
  'على ': 'on ',
  'مع ': 'with ',
  'بدون ': 'Without ',
  'و ': '& ',
  'أو ': 'or ',
};

/// Complete exact Arabic -> English dictionary covering all 41 UI screens & widgets.
const Map<String, String> _exactArToEn = {
  // === Navigation & Core Brand ===
  'الرئيسية': 'Home',
  'العروض': 'Offers',
  'الطلبات': 'Orders',
  'حسابي': 'Account',
  'سلة\nالمشتريات': 'Cart',
  'جيبلي | JEEBLI': 'Jeebli | JEEBLI',
  'كل ما تحتاجه .. نوصله إليك': 'Everything you need .. delivered to you',
  'منصة التوصيل الأسرع في العراق 🇮🇶': 'Iraq\'s Fastest Delivery Platform 🇮🇶',
  '© 2026 شركة جيبلي لخدمات التوصيل واللوجستيات': '© 2026 Jeebli Delivery & Logistics Co.',
  'أهلاً بك في جيبلي! التوصيل الأسرع 🛵': 'Welcome to Jeebli! Fastest Delivery 🛵',
  'جارٍ تشغيل تطبيق جيبلي...': 'Starting Jeebli app...',
  'التحقق من الاتصال والموقع...': 'Checking connection & location...',
  'تحميل المطاعم والأسواق القريبة...': 'Loading nearby restaurants & stores...',
  'مزامنة العروض الحصرية والخصومات...': 'Syncing exclusive offers & discounts...',

  // === Common Actions & Buttons ===
  'الكل': 'All',
  'مجاني': 'Free',
  'حفظ': 'Save',
  'إلغاء': 'Cancel',
  'إغلاق': 'Close',
  'رجوع': 'Back',
  'تغيير': 'Change',
  'تعديل': 'Edit',
  'حذف': 'Delete',
  'إرسال': 'Send',
  'نسخ': 'Copy',
  'تم النسخ': 'Copied',
  'تم النسخ ✓': 'Copied ✓',
  'نسخ السريع': 'Quick Copy',
  'نسخ الكود': 'Copy Code',
  'حسناً': 'OK',
  'موافق': 'OK',
  'حسناً، متابعة': 'OK, Continue',
  'المزيد': 'More',
  'عرض الكل': 'View All',
  'تصفح الكل': 'Browse All',
  'أضف': 'Add',
  'أضف +': 'Add +',
  'أضف للسلة': 'Add to Cart',
  'أضف المزيد': 'Add More',
  'بحث': 'Search',
  'مشاركة': 'Share',
  'مفضلة': 'Favorite',
  'اختياري': 'Optional',
  'تفعيل': 'Enable',
  'ليس الآن': 'Not Now',
  'تخطي الآن': 'Skip for now',
  'مسح الكل': 'Clear All',
  'قراءة الكل': 'Read All',
  'تأكيد وحفظ': 'Confirm & Save',
  'تبديل': 'Swap',
  'مراسلة': 'Message',
  'اطلب الآن': 'Order Now',
  'شارك الآن': 'Join Now',
  'قدّم الآن': 'Apply Now',
  'قدّم للعمل': 'Apply for Job',
  'اكتشف الجديد': 'Discover New',
  'جرّب مجاناً': 'Try Free',
  'استفد الآن': 'Claim Now',
  'اطلب العرض': 'Order Offer',
  'اطلب العرض الآن': 'Order Offer Now',
  'افتح المطعم': 'Open Restaurant',
  'عرض جميع المنتجات': 'Show All Products',
  'العودة للرئيسية': 'Back to Home',
  'عرض طلبك': 'View Your Order',
  'حفظ التغييرات': 'Save Changes',
  'ربط': 'Link',
  'خروج': 'Logout',

  // === Account Screen ===
  'الملف الشخصي': 'Profile',
  'أحمد العراقي': 'Ahmed Al-Iraqi',
  'أحمد': 'Ahmed',
  'العراقي': 'Al-Iraqi',
  'أبو مصطفى': 'Abu Mustafa',
  'عضو جيبلي الذهبي': 'Jeebli Gold Member',
  'المحفظة': 'Wallet',
  'نقاط جيبلي': 'Jeebli Points',
  'طلباتي': 'My Orders',
  'محفظة جيبلي': 'Jeebli Wallet',
  'متاح للدفع الفوري في جميع الطلبات': 'Available for instant payment on all orders',
  'شحن الرصيد +': 'Top Up +',
  'حسابي وتفضيلاتي': 'My Account & Preferences',
  'عناوين التوصيل': 'Delivery Addresses',
  'المفضلة': 'Favorites',
  'طرق الدفع': 'Payment Methods',
  'المكافآت والهدايا': 'Rewards & Gifts',
  '1,650 نقطة • نطاق الترقية والمكافآت': '1,650 pts • Upgrade Tier & Rewards',
  'الإعدادات والدعم': 'Settings & Support',
  'الإشعارات والعروض': 'Notifications & Offers',
  'تنبيهات الخصومات وحالة الطلبات': 'Discount alerts & order status updates',
  'تم تفعيل الإشعارات': 'Notifications enabled',
  'تم إيقاف الإشعارات': 'Notifications disabled',
  'لغة التطبيق': 'App Language',
  'العربية': 'العربية',
  'المساعدة والدعم الفني': 'Help & Technical Support',
  'متاح 24/7 لخدمتك': 'Available 24/7 to help you',
  'عن تطبيق جيبلي': 'About Jeebli App',
  'الإصدار 1.0.0': 'Version 1.0.0',
  'تطبيق جيبلي | منصة التوصيل الأسرع في العراق': 'Jeebli App | Iraq\'s Fastest Delivery Platform',
  'تسجيل الخروج': 'Log Out',
  'هل أنت متأكد من رغبتك في تسجيل الخروج من حسابك؟': 'Are you sure you want to log out of your account?',
  'تم تسجيل الخروج بنجاح': 'Logged out successfully',
  'اختر لغتك المفضلة للتطبيق': 'Choose your preferred app language',
  'اللغة العربية (من اليمين إلى اليسار)': 'Arabic (Right-to-Left)',
  'تم تحويل لغة التطبيق إلى العربية': 'App language switched to Arabic',
  'فريق خدمة عملاء جيبلي جاهز لمساعدتك 24/7': 'Jeebli Customer Support is ready to help you 24/7',
  'المحادثة المباشرة': 'Live Chat',
  'دردشة فورية مع فريق الدعم المباشر': 'Instant chat with our live support team',
  'اتصال مباشر': 'Direct Call',
  'الاتصال عبر الهاتف بمركز خدمة العملاء (6008)': 'Call our customer care center (6008)',
  'جاري الاتصال المباشر بمركز دعم جيبلي: 6008': 'Calling Jeebli Support Center: 6008...',

  // === Profile Screen ===
  'بياناتك الشخصية والحسابات المرتبطة وإعدادات الأمان': 'Personal details, linked accounts & security settings',
  'بيانات العميل': 'Customer Information',
  'الاسم الأول': 'First Name',
  'اسم العائلة': 'Last Name',
  'اللقب': 'Nickname',
  'تاريخ الميلاد': 'Date of Birth',
  'تحديد الجنس': 'Gender',
  'ذكر': 'Male',
  'أنثى': 'Female',
  'يرجى إدخال الاسم الأول': 'Please enter your first name',
  'تم حفظ بيانات الملف الشخصي بنجاح': 'Profile details saved successfully',
  'تغيير كلمة المرور': 'Change Password',
  'كلمة المرور الحالية': 'Current Password',
  'كلمة المرور الجديدة': 'New Password',
  'تأكيد كلمة المرور الجديدة': 'Confirm New Password',
  'يجب أن تكون كلمة المرور 8 أحرف على الأقل': 'Password must be at least 8 characters',
  'كلمتا المرور غير متطابقتين': 'Passwords do not match',
  'تم تغيير كلمة المرور بنجاح': 'Password changed successfully',
  'حفظ كلمة المرور': 'Save Password',
  'حذف الحساب': 'Delete Account',
  'هل أنت متأكد من رغبتك في حذف حسابك نهائياً؟ سيتم فقدان سجل طلباتك، عناوينك المسجلة، ونقاط العضوية الخاصة بك ولا يمكن التراجع عن هذا الإجراء.':
      'Are you sure you want to permanently delete your account? Your order history, saved addresses, and loyalty points will be lost and cannot be undone.',
  'تأكيد حذف الحساب': 'Confirm Account Deletion',
  'تم تعطيل الحساب وإبطال جميع الجلسات بنجاح': 'Account deactivated and all sessions revoked successfully',

  // === Wallet Top-Up & Payment Methods ===
  'شحن محفظة جيبلي': 'Top Up Jeebli Wallet',
  'أدخل مبلغ الشحن': 'Enter Top-Up Amount',
  'مثال: 15,000': 'e.g. 15,000',
  'د.ع': 'IQD',
  'طريقة الدفع': 'Payment Method',
  'اختيار طريقة الدفع': 'Select Payment Method',
  'حدد طريقة الدفع الافتراضية لطلباتك': 'Choose your default payment method for orders',
  'نقداً عند الاستلام': 'Cash on Delivery',
  'الدفع عند الاستلام': 'Cash on Delivery',
  'نقد': 'Cash',
  'ادفع للمندوب نقداً فور استلام طلبك': 'Pay the courier in cash upon receiving your order',
  'الدفع نقداً للمندوب عند استلام الطلب': 'Pay cash to courier upon order delivery',
  'الدفع نقداً للمندوب عند التوصيل': 'Pay cash to courier upon delivery',
  'عن طريق محفظة جيبلي': 'Via Jeebli Wallet',
  'الدفع عن طريق محفظة جيبلي': 'Pay via Jeebli Wallet',
  'زين كاش': 'ZainCash',
  'الدفع الفوري عبر بوابة زين كاش العراق': 'Instant payment via ZainCash Iraq Gateway',
  'الدفع الإلكتروني السريع عبر محفظة زين كاش': 'Fast electronic payment via ZainCash Wallet',
  'تحويل مباشر': 'Direct Transfer',
  'تواصل مباشر مع فريق دعم جيبلي لإكمال الشحن': 'Direct chat with Jeebli support to complete top-up',
  'تأكيد الشحن': 'Confirm Top-Up',
  'يرجى إدخال مبلغ صحيح (الحد الأدنى 1,000 د.ع)': 'Please enter a valid amount (minimum 1,000 IQD)',
  'بوابة دفع زين كاش العراق': 'ZainCash Iraq Payment Gateway',
  'بوابة دفع آمنة ومشفّرة 100%': '100% Secure & Encrypted Payment Gateway',
  'المبلغ المطلوب شحنه في محفظة جيبلي': 'Amount to top up in Jeebli Wallet',
  'التاجر المستفيد': 'Merchant',
  'منصة جيبلي — العراق': 'Jeebli Platform — Iraq',
  'رقم محفظة زين كاش': 'ZainCash Wallet Number',
  'يرجى إدخال رقم محفظة زين كاش صحيح': 'Please enter a valid ZainCash wallet number',
  'الرمز السري لمحفظة زين كاش (PIN)': 'ZainCash Wallet PIN',
  'يرجى إدخال رمز المحفظة السري (4 أرقام)': 'Please enter your 4-digit wallet PIN',
  'جارٍ تنفيذ الدفع...': 'Processing payment...',
  'إتمام الدفع عبر زين كاش': 'Complete Payment via ZainCash',
  'فريق دعم منصة جيبلي': 'Jeebli Platform Support',
  'راسل فريق دعم جيبلي لإكمال الشحن...': 'Message Jeebli support to complete top-up...',
  'أهلاً بك في فريق دعم منصة جيبلي!': 'Welcome to Jeebli Platform Support!',
  'يرجى إرسال صورة إيصال التحويل أو رقم العملية هنا وسنقوم بإضافة الرصيد إلى محفظتك فوراً.':
      'Please send a photo of your transfer receipt or transaction ID here and we will credit your wallet immediately.',
  'شكراً لتواصلك! فريق الدعم يراجع رسالتك الآن، يمكنك إرفاق صورة الإيصال من أيقونة الصورة لإضافة الرصيد مباشرةً.':
      'Thanks for reaching out! Our support team is reviewing your message. You can attach the receipt photo via the image icon to add your balance immediately.',
  'تم إرفاق صورة إيصال التحويل المباشر': 'Direct transfer receipt photo attached',
  'المحادثة المباشرة — دعم جيبلي': 'Live Chat — Jeebli Support',
  'متصل الآن • خدمة العملاء 24/7': 'Online now • Customer Care 24/7',
  'اكتب رسالتك لفريق الدعم...': 'Write your message to support...',
  'أهلاً بك في الدعم الفني المباشر لتطبيق جيبلي!': 'Welcome to Jeebli Live Support!',
  'كيف يمكننا مساعدتك اليوم؟ يمكنك اختيار موضوع سريع أو كتابة استفسارك مباشرةً.':
      'How can we help you today? Pick a quick topic or type your question directly.',
  'مشكلة في طلب حالي': 'Issue with current order',
  'استفسار عن المحفظة والرصيد': 'Wallet & balance inquiry',
  'تعديل عنوان التوصيل': 'Update delivery address',
  'اقتراح أو شكوى': 'Suggestion or complaint',
  'شكراً لتواصلك مع فريق دعم جيبلي! أحد موظفي الدعم يراجع رسالتك الآن وسيرد عليك خلال لحظات.':
      'Thank you for contacting Jeebli Support! An agent is reviewing your message and will reply shortly.',
  'يرجى تزويدنا برقم الطلب (مثل #JB-4829) وسنتابعه مع المطعم والكابتن فوراً.':
      'Please share your order number (e.g. #JB-4829) and we will follow up with the restaurant and captain immediately.',
  'بخصوص محفظة جيبلي، يمكنك إرسال تفاصيل العملية أو صورة الإيصال وسنتحقق منها فوراً.':
      'Regarding Jeebli Wallet, please send the transaction details or receipt image and we will verify it immediately.',
  'تم إرفاق صورة توضيحية': 'Photo attached',
  'تم استلام رسالتك الصوتية بنجاح، فريق دعم جيبلي يستمع إليها الآن وسيرد عليك خلال لحظات.':
      'Your voice message was received! Jeebli Support is listening now and will reply shortly.',
  'إيقاف وإرسال الرسالة الصوتية': 'Stop & send voice message',
  'إرسال رسالة صوتية': 'Send voice message',

  // === Delivery Addresses & Location Sheet ===
  'إضافة عنوان جديد': 'Add New Address',
  'العناوين المسجلة': 'Saved Addresses',
  'أضف عناوينك أو اختر عنوان التوصيل الافتراضي': 'Add your addresses or choose default delivery address',
  'حدد الموقع على الخريطة وأكمل تفاصيل عنوانك': 'Pin location on map & complete address details',
  'لا توجد عناوين مسجلة بعد': 'No saved addresses yet',
  'اضغط على «إضافة عنوان جديد» لحفظ عنوان التوصيل الخاص بك.': 'Tap "Add New Address" to save your delivery address.',
  'الافتراضي': 'Default',
  'المنزل': 'Home',
  'منزل': 'Home',
  'بيت': 'Home',
  'بيت العائلة': 'Family Home',
  'العمل': 'Work',
  'عمل': 'Work',
  'المكتب': 'Office',
  'مكتب': 'Office',
  'الشقة': 'Apartment',
  'شقة': 'Apartment',
  'المجمع السكني': 'Residential Complex',
  'مجمع': 'Complex',
  'الفندق': 'Hotel',
  'فندق': 'Hotel',
  'المحل': 'Shop',
  'محل': 'Shop',
  'أخرى': 'Other',
  'إلى أين يجب توصيل طلبك': 'Where should we deliver your order?',
  'استخدام الموقع الحالي': 'Use Current Location',
  'تحديد موقعك تلقائياً عبر GPS': 'Detect your location automatically via GPS',
  'خدمات الموقع مغلقة على جهازك': 'Location services are disabled on your device',
  'تفعيل موقع الجهاز': 'Enable Device Location',
  'لخدمة توصيل أسرع وأكثر دقة من جيبلي': 'For faster & more accurate delivery from Jeebli',
  'يحتاج تطبيق جيبلي إلى الوصول إلى موقعك الجغرافي لعرض أقرب المطاعم والمتاجر المتاحة حولك، وحساب وقت وتكلفة التوصيل بدقة، ومساعدة المندوب في الوصول إليك بأسرع وقت.':
      'Jeebli needs access to your location to show nearby restaurants and stores, calculate delivery time & fees accurately, and guide the courier straight to your door.',
  'إظهار أقرب المطاعم والأسواق والصيدليات لموقعك تلقائياً': 'Automatically show nearest restaurants, markets & pharmacies',
  'توجيه المندوب بدقة إلى باب منزلك دون تأخير': 'Guide the courier accurately to your doorstep without delay',
  'خصوصيتك محمية بالكامل ويُستخدم موقعك للتوصيل فقط': 'Your privacy is protected; location is used for delivery only',
  'تفعيل الموقع الآن': 'Enable Location Now',
  'توصيل طلبك لمكان ثاني': 'Deliver to Another Location',
  'اختر مدينة أخرى أو حدد موقعاً آخر على الخريطة': 'Choose another city or pin a location on the map',
  'اختر المحافظة أو المدينة': 'Select Governorate or City',
  'تحديد موقع آخر على الخريطة': 'Pin another location on map',
  'حدد على الخريطة واختر نوع عنوانك وأكمل التفاصيل': 'Pin on map, pick address type & complete details',
  'لا توجد عناوين مسجلة بعد. اضغط على «إضافة عنوان جديد» لحفظ عنوانك الأول.':
      'No saved addresses yet. Tap "Add New Address" to save your first address.',
  'تمت إضافة العنوان الجديد وحفظه بنجاح': 'New address added and saved successfully',
  'تم تحديث العنوان بنجاح': 'Address updated successfully',
  'تم تحديث بيانات العنوان': 'Address details updated',
  'تم حذف العنوان': 'Address deleted',
  'تم حذف العنوان من القائمة': 'Address removed from list',
  'تعديل العنوان': 'Edit Address',
  'تفاصيل العنوان': 'Address Details',
  'تحديث العنوان': 'Update Address',
  'حذف العنوان': 'Delete Address',
  'تعديل الدبوس على الخريطة': 'Adjust Pin on Map',
  'حدد نوع عنوانك': 'Select Your Address Type',
  'إكمال تفاصيل العنوان': 'Complete Address Details',
  'إضافة عنوان استلام جديد': 'Add New Pickup Address',
  'إضافة عنوان تسليم جديد': 'Add New Drop-off Address',
  'تعديل عنوان استلام طلبك': 'Edit Pickup Address',
  'تعديل عنوان تسليم طلبك': 'Edit Drop-off Address',
  'عنوان استلام طلبك': 'Pickup Address',
  'عنوان تسليم طلبك': 'Drop-off Address',
  'الموقع': 'Location',
  'نوع العنوان': 'Address Type',
  'نوع عنوانك': 'Your Address Type',
  'نوع / اسم العنوان': 'Address Type / Label',
  'نوع / اسم العنوان (بيت، محل، شقة)': 'Address Label (Home, Shop, Apt)',
  'مثال: بيت، محل، شقة...': 'e.g. Home, Shop, Apartment...',
  'المنطقة / الشارع': 'Area / Street',
  'المنطقة والشارع': 'Area & Street',
  'مثال: بغداد، الكرادة، شارع 14': 'e.g. Baghdad, Karrada, Street 14',
  'اسم أو رقم المبنى': 'Building Name or Number',
  'مثال: بناية النور أو دار رقم 24': 'e.g. Al-Noor Bldg or House 24',
  'رقم الطابق أو العنوان': 'Floor or Unit Number',
  'مثال: الطابق الثاني، شقة 5': 'e.g. 2nd Floor, Apt 5',
  'ساعد المندوب بالوصول': 'Help Courier Find You',
  'معالم قريبة أو نقطة دالة أو ملاحظات التوصيل...': 'Nearby landmarks or delivery notes...',
  'رقم الهاتف': 'Phone Number',
  'إضافة صورة': 'Add Photo',
  'إضافة صورة للموقع أو المبنى': 'Add Building or Location Photo',
  'تغيير الصورة المرفقة': 'Change Attached Photo',
  'التفاصيل': 'Details',
  'فتح الكاميرا': 'Open Camera',
  'فتح المعرض': 'Open Gallery',
  'شقة سكنية داخل عمارة أو بناية': 'Residential apartment inside a building',
  'دار أو منزل مستقل': 'Independent house or villa',
  'مجمع سكني مغلق أو أبراج سكنية': 'Gated residential complex or towers',
  'مقر عمل، شركة، أو مكتب تجاري': 'Workplace, company, or commercial office',
  'فندق أو شقق فندقية': 'Hotel or serviced apartments',
  'محل، مستشفى، جامعة، أو موقع آخر': 'Shop, hospital, university, or other',
  'البحث المتقدم في الخريطة': 'Advanced Map Search',
  'ابحث عن منطقة، شارع، أو معلم في بغداد والعراق...': 'Search area, street, or landmark in Baghdad & Iraq...',
  'ابحث عن منطقة أو شارع': 'Search area or street',
  'تحديد الموقع بدقة على الخريطة': 'Pin exact location on map',
  'تحديد نقطة استلام': 'Select Pickup Point',
  'تحديد نقطة تسليم': 'Select Drop-off Point',
  'تأكيد نقطة استلام': 'Confirm Pickup Point',
  'تأكيد نقطة تسليم': 'Confirm Drop-off Point',
  'نقطة الاستلام': 'Pickup Point',
  'نقطة التسليم': 'Drop-off Point',
  'تم التكبير بدقة — يمكنك تأكيد النقطة الآن': 'Zoomed accurately — you can confirm the pin now',
  'يجب تكبير الخريطة لتحديد موقع التوصيل بدقة': 'Please zoom in on the map to pin accurately',
  'تكبير الآن': 'Zoom In Now',
  'تم تحديد موقعك الحالي على الخريطة بدقة': 'Your current location pinned on map',
  'يرجى تفعيل صلاحية الموقع — تم التركيز على موقعك الافتراضي في بغداد': 'Enable location permission — centered on Baghdad',
  'خدمة الموقع (GPS) غير مفعلة — تم التركيز على بغداد': 'GPS is disabled — centered on Baghdad',
  'تم تكبير الخريطة تلقائياً — حرّك الدبوس بدقة ثم اضغط تأكيد': 'Map zoomed in — adjust pin & tap confirm',
  'لا توجد عناوين مسجلة بعد — اضغط إضافة عنوان جديد': 'No saved addresses yet — tap Add New Address',
  'اختر رمز الدولة': 'Select Country Code',
  'ابحث باسم الدولة أو الرمز (مثل: العراق أو 964)...': 'Search country name or code (e.g. Iraq or 964)...',
  'جميع الدول العربية والعالمية': 'All Arab & International Countries',
  'لا توجد دولة مطابقة للبحث': 'No matching country found',

  // === Favorites Screen ===
  'جميع المطاعم والمتاجر والأكلات التي أحببتها': 'All restaurants, stores & dishes you loved',
  'المطاعم': 'Restaurants',
  'المتاجر والأسواق': 'Stores & Markets',
  'الأكلات والمنتجات': 'Dishes & Products',
  'مطعم': 'Restaurant',
  'متجر': 'Store',
  'أكلة': 'Dish',
  'لا توجد عناصر في هذا القسم حالياً': 'No items in this section yet',
  'اضغط على أيقونة القلب في أي مطعم أو متجر أو وجبة لإضافتها هنا والوصول إليها بسرعة.':
      'Tap the heart icon on any restaurant, store, or dish to save it here for quick access.',
  'إزالة من المفضلة': 'Remove from Favorites',
  'تمت الإزالة من المفضلة': 'Removed from Favorites',

  // === Home Screen & Tabs ===
  'ابحث عن ': 'Search for ',
  'ابحث عن مطعم او متجر او عصير..': 'Search restaurant, store, or juice..',
  'مطاعم': 'Restaurants',
  'طلب\nمندوب': 'Courier\nOrder',
  'الأسواق\nوالمتاجر': 'Markets\n& Stores',
  'طلبات\nمتنوعة': 'Custom\nOrders',
  'توصيل مجاني': 'Free Delivery',
  'خصم 50%': '50% OFF',
  'الأعلى تقييماً': 'Top Rated',
  'جديد': 'New',
  'جديد وحصري': 'New & Exclusive',
  'توصيل سريع': 'Fast Delivery',
  'حصري': 'Exclusive',
  'أضيف اليوم': 'Added Today',
  'المكافآت': 'Rewards',
  'جديدنا': 'New Today',
  'مسابقات': 'Contests',
  'مندوب سريع': 'Fast Courier',
  'توظيف': 'Jobs',
  'كوبونات': 'Coupons',
  'كوبون': 'Coupon',
  'كوبونات اليوم الجاهزة': 'Today\'s Ready Coupons',
  'فرص التوظيف ومسابقات جيبلي': 'Jeebli Jobs & Contests',
  'توظيف فوري': 'Instant Hiring',
  'مطلوب موظفين': 'Now Hiring',
  'المطاعم والمتاجر': 'Restaurants & Stores',
  'مسابقة كبرى': 'Grand Contest',
  'سحب جيبلي الأسبوعي': 'Jeebli Weekly Raffle',
  'اربح آيفون وجوائز نقدية': 'Win iPhone & Cash Prizes',
  'مشارك بالسحب': 'Entered Raffle',
  'ادخل السحب': 'Enter Raffle',
  'المطاعم القريبة': 'Nearby Restaurants',
  'لا توجد مطاعم مطابقة لبحثك حالياً': 'No restaurants match your search right now',
  'أسواق ومتاجر انضمت حديثاً': 'Newly Joined Markets & Stores',
  'بطاقة جيبلي بلس VIP': 'Jeebli Plus VIP Card',
  'توصيل مجاني غير محدود ومضاعفة النقاط': 'Unlimited free delivery & double points',
  'ادعُ صديقك واربح 5,000 د.ع': 'Invite a Friend & Win 5,000 IQD',
  'ادعُ صديقك واربح': 'Invite a Friend & Win',
  'شارك كود الدعوة واربح توصيل مجاناً': 'Share invite code & win free delivery',
  'شارك كود الدعوة JEEBLI-VIP مع أصدقائك': 'Share referral code JEEBLI-VIP with friends',
  'كافة المطاعم والمتاجر': 'All Restaurants & Stores',
  'لا توجد نتائج مطابقة للبحث أو الفلتر المحدد': 'No results match your search or filter',
  'متاجر وأسواق': 'Stores & Markets',
  'متاجر والأسواق': 'Stores & Markets',
  'متجر وسوق': 'Store & Market',
  'جارٍ تحميل المزيد من المطاعم والمتاجر...': 'Loading more restaurants & stores...',
  'تم عرض جميع المطاعم والمتاجر المتاحة في منطقتك': 'All available restaurants & stores in your area are shown',
  'خصومات تصل إلى': 'Discounts up to',
  'مسابقة جيبلي الكبرى': 'Jeebli Grand Contest',
  'مسابقة جيبلي الأسبوعية الكبرى': 'Jeebli Weekly Grand Contest',
  'اربح آيفون 16 برو ومليون دينار': 'Win iPhone 16 Pro & 1M IQD',
  'ادخل السحب على آيفون 16 برو + 1,000,000 دينار عراقي وجوائز رصيد مجاني مع كل طلب!':
      'Enter the draw to win iPhone 16 Pro + 1,000,000 IQD and free wallet credits on every order!',
  'تم تسجيلك في مسابقة جيبلي الأسبوعية بنجاح!': 'Successfully entered Jeebli Weekly Contest!',
  'أنت مشارك حالياً في السحب': 'You are entered in the raffle',
  'تأكيد المشاركة المجانية الآن': 'Confirm Free Entry Now',
  'عضوية جيبلي بلس VIP': 'Jeebli Plus VIP Membership',
  'تم تفعيل التجربة المجانية لجيبلي بلس لمدة 14 يوماً!': 'Jeebli Plus 14-day free trial activated!',
  'ابدأ التجربة المجانية 14 يوماً': 'Start 14-Day Free Trial',
  'تم تفعيل عرض خصم 50%!': '50% OFF offer activated!',
  'إعلان توظيف': 'Job Opening',
  'مطلوب مندوبين توصيل بدخل مجزٍ': 'Delivery Couriers Wanted — Great Income',
  'كوبونات خصم فورية': 'Instant Discount Coupons',
  'استخدم كود JEEBLI50 لخصم 50%': 'Use code JEEBLI50 for 50% OFF',
  'مطاعم وأسواق جديدة بتوصيل مجاني': 'New restaurants & markets with free delivery',

  // === Restaurants Tab, Stores Tab, Courier Tab, Custom Orders Tab ===
  'جميع المطاعم': 'All Restaurants',
  'عروض وخصومات': 'Offers & Discounts',
  'لا توجد مطاعم مطابقة للتصفية الحالية': 'No restaurants match the current filter',
  'برغر': 'Burgers',
  'بيتزا': 'Pizza',
  'سوشي': 'Sushi',
  'كباب': 'Kebab',
  'مشويات وعراقي': 'Grills & Iraqi',
  'وجبات سريعة': 'Fast Food',
  'الأسواق والمتاجر': 'Markets & Stores',
  'سوبر ماركت': 'Supermarket',
  'سوبرماركت': 'Supermarket',
  'أسواق': 'Markets',
  'صيدليات': 'Pharmacies',
  'صيدلية': 'Pharmacy',
  'بقالة': 'Grocery',
  'بقالة وخضار': 'Grocery & Produce',
  'إلكترونيات': 'Electronics',
  'مخابز وألبان': 'Bakery & Dairy',
  'مكتبات وطباعة': 'Books & Print',
  'غسل وكوي': 'Laundry & Ironing',
  'توصيل الأسواق الطازجة خلال 20 دقيقة': 'Fresh market delivery in 20 minutes',
  'اضغط هنا لنسخ كود MARKET25 لخصم 25%': 'Tap to copy code MARKET25 for 25% OFF',
  'تم نسخ كود الأسواق MARKET25!': 'Market code MARKET25 copied!',
  'مسار الاستلام والتسليم': 'Pickup & Drop-off Route',
  'استلام': 'Pickup',
  'تسليم': 'Drop-off',
  'اضغط لتحديد عنوان استلام طلبك': 'Tap to select your pickup address',
  'اضغط لتحديد عنوان تسليم طلبك': 'Tap to select your drop-off address',
  'يرجى تحديد عنوان الاستلام أولاً': 'Please select a pickup address first',
  'يرجى تحديد عنوان التسليم أولاً': 'Please select a drop-off address first',
  'تم إتمام طلب المندوب بنجاح!': 'Courier order placed successfully!',
  'اكتب تفاصيل الطلب والملاحظات للمندوب...': 'Write order details & notes for courier...',
  'الدفع': 'Payment',
  'أضف قسيمة': 'Add Coupon',
  'المجموع الجزئي': 'Subtotal',
  'تكلفة التوصيل': 'Delivery Fee',
  'كلفة التوصيل': 'Delivery Fee',
  'رسوم الخدمة': 'Service Fee',
  'الرصيد النقدي لدى جيبلي': 'Jeebli Cash Balance',
  'خصم الرصيد النقدي': 'Cash Balance Discount',
  'قسيمة الخصم': 'Discount Coupon',
  'المجموع': 'Total',
  'المجموع الكلي': 'Grand Total',
  'الإجمالي': 'Total',
  'إتمام الطلب': 'Place Order',
  'إتمام الشراء': 'Checkout',
  'تأكيد الطلب': 'Confirm Order',
  'خدمات متنوعة وخاصة': 'Custom & Special Services',
  'ورود وهدايا': 'Flowers & Gifts',
  'محل ورود وتنسيق هدايا قريب': 'Nearby flower & gift shop',
  'صيدلية ووصفات': 'Pharmacy & Prescriptions',
  'أقرب صيدلية مناوبة': 'Nearest 24/7 pharmacy',
  'مطبعة ومكتبة جامعية': 'Print shop & university bookstore',
  'غسيل وكي': 'Laundry & Ironing',
  'مغسلة ملابس ومكواة بخار': 'Laundry & steam pressing',
  'مفاتيح وصيانة': 'Keys & Maintenance',
  'محل نسخ مفاتيح ومستلزمات': 'Key copying & hardware shop',
  'اطلب أي شيء': 'Order Anything',
  'أي محل تحدده أنت': 'Any shop you choose',
  'أقرب متجر مناسب': 'Nearest suitable store',
  'اطلب أي شيء من أي محل': 'Order anything from any shop',
  'اسم المحل أو المنطقة (مثال: مكتبة المتنبي)': 'Shop name or area (e.g. Mutanabbi Bookstore)',
  'اكتب تفاصيل طلبك بالكامل ليشتريه المندوب ويوصلّه لك...': 'Write full order details for the courier to buy & deliver...',
  'الميزانية التقديرية للمشتريات:': 'Estimated Purchase Budget:',
  'أقل من 15 ألف': 'Under 15K',
  '15 - 50 ألف': '15K - 50K',
  'أكثر من 50 ألف': 'Over 50K',
  'أرسل الطلب للمندوب الآن': 'Send Order to Courier Now',
  'تم إرسال طلبك المتنوع للمندوب!': 'Your custom order was sent to a courier!',
  'سيتصل بك المندوب خلال دقائق لتأكيد التفاصيل': 'The courier will call you in minutes to confirm details',

  // === Orders Screen, Tracking, Rating & Past Order Detail ===
  'تابع طلباتك لحظة بلحظة أو أعد الطلب بضغطة زر': 'Track orders live or reorder with one tap',
  '1 طلب نشط': '1 active order',
  'لا توجد طلبات نشطة': 'No active orders',
  'لا توجد طلبات حالية الآن': 'No current orders right now',
  'تم نقل طلباتك المكتملة إلى تبويب «السابقة» بنجاح.': 'Completed orders have been moved to "Past Orders".',
  'إعادة عرض تتبع الطلب المباشر': 'Replay Live Order Tracking',
  'بانتظار التأكيد': 'Awaiting Confirmation',
  'بالانتظار': 'Pending',
  'تم التأكيد': 'Confirmed',
  'قيد التحضير': 'Preparing',
  'مع المندوب': 'With Courier',
  'في الطريق إليك': 'On the Way',
  'في الطريق': 'On the Way',
  'تم التوصيل': 'Delivered',
  'تم التوصيل بنجاح': 'Delivered Successfully',
  'ملغي': 'Cancelled',
  'يتم تأكيد الطلب...': 'Confirming order...',
  'التحضير خلال 8 دقائق': 'Preparing in 8 min',
  'الوصول خلال 12 دقيقة': 'Arriving in 12 min',
  'وصل الطلب بالسلامة!': 'Order delivered safely!',
  'الكابتن مصطفى كريم': 'Captain Mustafa Kareem',
  '4.9 • دراجة جيبلي السريعة': '4.9 • Jeebli Express Bike',
  'تتبع على الخريطة': 'Track on Map',
  'تتبع المندوب مباشرة': 'Live Courier Tracking',
  'موقعك (الكرادة)': 'Your Location (Karrada)',
  'تفاصيل الطلب': 'Order Details',
  'تفاصيل الطلب #JB-4829': 'Order Details #JB-4829',
  'برغر لاند • الكرادة، شارع 14': 'Burger Land • Karrada, St 14',
  'الوقت المتوقع': 'Estimated Time',
  'خلال 12 دقيقة': 'In 12 minutes',
  'الأصناف المطلوبة': 'Ordered Items',
  'أجور التوصيل (الكرادة)': 'Delivery Fee (Karrada)',
  'الإجمالي للدفع': 'Total to Pay',
  'إعادة الطلب': 'Reorder',
  'اطلب مجدداً': 'Order Again',
  'تقييم الطلب': 'Rate Order',
  'تقييم الكابتن': 'Rate Captain',
  'قيّم الآن': 'Rate Now',
  'لم يُقيّم بعد': 'Not rated yet',
  'إرسال التقييم': 'Submit Rating',
  'إرسال تقييم الكابتن': 'Submit Captain Rating',
  'ما مدى رضاك عن جودة الطعام وسرعة التوصيل؟': 'How satisfied are you with food quality & delivery speed?',
  'ما الذي أعجبك في الطلب؟': 'What did you like about the order?',
  'كيف كانت تجربتك مع الكابتن؟': 'How was your experience with the captain?',
  'أضف ملاحظة أو تعليقاً عن تجربتك (اختياري)...': 'Add a note or comment about your experience (optional)...',
  'أضف ملاحظة أو كلمة شكر للكابتن (اختياري)...': 'Add a note or thank you for the captain (optional)...',
  'طعام لذيذ وطازج': 'Delicious & fresh food',
  'تغليف ممتاز': 'Great packaging',
  'تعامل رائع من الكابتن': 'Great captain attitude',
  'السعر مناسب': 'Fair price',
  'سريع بالوصول': 'Fast arrival',
  'تعامل راقٍ ومحترم': 'Polite & respectful',
  'حافظ على سلامة الطلب': 'Kept order safe',
  'التزم بموقع التوصيل': 'Accurate drop-off',
  'مظهر وأناقة ممتازة': 'Neat & professional',
  'ممتاز جداً! تجربة رائعة': 'Excellent! Amazing experience',
  'ممتاز جداً! كابتن محترف': 'Excellent! Professional captain',
  'جيد جداً': 'Very Good',
  'جيد جداً • شكراً للكابتن': 'Very Good • Thanks Captain',
  'جيد': 'Good',
  'توصيل جيد': 'Good delivery',
  'مقبول، يحتاج تحسين': 'Fair, needs improvement',
  'غير راضٍ، نعتذر عن ذلك': 'Not satisfied, we apologize',
  'تجربة غير مرضية': 'Unsatisfactory experience',
  'تم توصيل طلبك #JB-4829 بنجاح ونقله إلى الطلبات السابقة': 'Order #JB-4829 delivered & moved to Past Orders',
  'جاري الاتصال بالكابتن مصطفى كريم...': 'Calling Captain Mustafa Kareem...',
  'جارٍ الاتصال بالكابتن مصطفى كريم...': 'Calling Captain Mustafa Kareem...',
  'اضغط لعرض صفحة المتجر': 'Tap to view store page',
  'اضغط لعرض صفحة المطعم والقائمة': 'Tap to view restaurant & menu',
  'عنوان العميل': 'Customer Address',
  'الدعم': 'Support',
  'طلبك': 'Your Order',
  'دفع عبر': 'Paid via',
  'دعم جيبلي للطلبات': 'Jeebli Order Support',
  'السلام عليكم، استلمت طلبك #JB-4829 من برغر لاند وأنا الآن في الطريق إليك إلى الكرادة، شارع 14.':
      'Hello! I picked up your order #JB-4829 from Burger Land and I\'m on my way to Karrada, Street 14.',
  'أنا بانتظارك عند الباب': 'I\'m waiting at the door',
  'اتصل بي عند الوصول': 'Call me on arrival',
  'أين وصلت الآن؟': 'Where are you now?',
  'شكراً لك كابتن': 'Thank you captain',
  'تم الاستلام، سأكون عندك خلال دقائق إن شاء الله.': 'Got it, I\'ll be there in a few minutes.',
  'أنا الآن قريب من تقاطع الكرادة، باقي تقريباً 5 دقائق وأصل إليك.': 'I\'m near Karrada intersection, about 5 minutes away.',
  'تمام ممتاز، لحظات وأصل عند الباب.': 'Great, I\'ll be at the door in a moment.',
  'أكيد، أول ما أوصل للشارع راح أتصل بيك مباشرةً.': 'Sure, I\'ll call you as soon as I reach your street.',
  'سمعت رسالتك الصوتية، تمام ولا يهمك أنا قريب جداً منك.': 'Heard your voice note, no worries I\'m very close.',
  'اكتب رسالة للكابتن...': 'Write a message to captain...',

  // === Cart & Checkout ===
  'سلة المشتريات': 'Shopping Cart',
  'راجع طلباتك قبل إتمام الشراء': 'Review your items before checkout',
  'سلة المشتريات فارغة حالياً': 'Your cart is currently empty',
  'تصفح المطاعم والمتاجر وأضف أصنافك المفضلة إلى السلة': 'Browse restaurants & stores and add your favorite items',
  'الطلب من': 'Ordering from',
  'وقت طلبك': 'Order Time',
  'الآن': 'Now',
  'توصيل بغير وقت': 'Schedule Delivery',
  'تحديد تاريخ ووقت': 'Pick Date & Time',
  'حدد موعد التوصيل': 'Schedule Delivery Time',
  'اليوم': 'Today',
  'غداً': 'Tomorrow',
  'أمس': 'Yesterday',
  'التاريخ': 'Date',
  'الوقت (من — إلى)': 'Time (From — To)',
  'من': 'From',
  'إلى': 'To',
  'تأكيد موعد التوصيل': 'Confirm Delivery Time',
  'عنوان طلبك': 'Delivery Address',
  'حدد عنوان طلبك': 'Select Delivery Address',
  'اضغط لاختيار أو إضافة عنوان على الخريطة': 'Tap to pick or add an address on the map',
  'يرجى تحديد عنوان طلبك أولاً': 'Please select your delivery address first',
  'تم إرسال طلبك بنجاح!': 'Your order was placed successfully!',
  'العروض الخاصة': 'Special Offers',
  'أدخل قسيمة الخصم أو اختر من العروض المتاحة': 'Enter coupon code or choose from available offers',
  'اكتب كود قسيمة الخصم هنا...': 'Enter coupon code here...',
  'قسائم جاهزة للاستخدام السريع': 'Ready-to-use Quick Coupons',

  // === Offers, Notifications, Rewards, Jobs, New Today, Global Search ===
  'العروض والخصومات': 'Offers & Discounts',
  'أقوى الخصومات والكوبونات الحصرية في بغداد': 'Best exclusive discounts & coupons in Baghdad',
  '12 عرض نشط': '12 active offers',
  'عرض الساعة الساخن': 'Hot Hourly Deal',
  'تم تفعيل عرض الساعة الساخن!': 'Hot hourly deal activated!',
  'كوبونات الخصم': 'Discount Coupons',
  'أقوى عروض اليوم': 'Today\'s Best Deals',
  'الإشعارات': 'Notifications',
  'آخر التحديثات والعروض والمكافآت': 'Latest updates, offers & rewards',
  'نطاق الترقية والمكافآت': 'Upgrade Tier & Rewards',
  'اجمع نقاط العضوية مع كل طلب لترقية مستواك': 'Earn loyalty points with every order to level up',
  'مستوى عضويتك الحالي': 'Your Current Membership Tier',
  'نقاط العضوية': 'Membership Points',
  'سجل النقاط': 'Points History',
  'تهانينا! لقد وصلت إلى أعلى مستوى (VIP)': 'Congrats! You reached the highest tier (VIP)',
  'مستويات نطاق الترقية': 'Membership Upgrade Tiers',
  'يتغير مستوى ولون أيقونة العضوية تلقائياً عند وصولك إلى الحد المطلوب من نقاط الطلبات':
      'Your tier and badge color upgrade automatically when you reach the required points',
  'مستواك الحالي': 'Current Tier',
  'عادي': 'Standard',
  'فضي': 'Silver',
  'ذهبي': 'Gold',
  'مكافأة أسبوعية': 'Weekly Bonus',
  'فرص التوظيف': 'Job Opportunities',
  'وظائف شاغرة لدى المطاعم والمتاجر والشركاء': 'Open jobs at partner restaurants & stores',
  'ابحث عن وظيفة، مطعم، متجر أو منطقة...': 'Search job, restaurant, store, or area...',
  'لا توجد إعلانات وظيفية مطابقة للبحث حالياً': 'No job listings match your search right now',
  'تقديم مفتوح': 'Open to Apply',
  'الراتب الشهري': 'Monthly Salary',
  'نوع الدوام': 'Work Type',
  'الخبرة المطلوبة': 'Experience',
  'تفاصيل الإعلان الوظيفي': 'Job Details',
  'المتطلبات والشروط:': 'Requirements:',
  'المميزات:': 'Benefits:',
  'نموذج التقديم على الوظيفة': 'Job Application Form',
  'الاسم الثلاثي': 'Full Name',
  'اكتب اسمك الثلاثي الكامل': 'Enter your full name',
  'عنوان السكن': 'Home Address',
  'الملاحظات أو الوصف': 'Notes or Summary',
  'اكتب نبذة مختصرة عن خبرتك أو أي ملاحظات إضافية...': 'Write a brief summary of your experience...',
  'إضافة ملف PDF أو صورة': 'Attach PDF or Photo',
  'اضغط لرفع السيرة الذاتية PDF أو صورة': 'Tap to upload CV (PDF or image)',
  'إرسال طلب التوظيف': 'Submit Job Application',
  'إرفاق السيرة الذاتية أو صورة': 'Attach CV or Photo',
  'إرفاق ملف PDF (السيرة الذاتية)': 'Attach PDF File (CV)',
  'فتح ملفات الجهاز لاختيار ملف PDF': 'Browse device files to pick a PDF',
  'اختيار صورة من المعرض': 'Choose Photo from Gallery',
  'فتح معرض الصور لإرفاق السيرة الذاتية أو الهوية': 'Open photo gallery to attach CV or ID',
  'تصوير صورة بالكاميرا': 'Take Photo with Camera',
  'التقاط صورة مباشرة وإرفاقها بالطلب': 'Capture a photo directly to attach',
  'تم إرسال طلب التوظيف بنجاح!': 'Job application submitted successfully!',
  'العودة إلى فرص التوظيف': 'Back to Job Opportunities',
  'تم حفظ الإعلان الوظيفي': 'Job saved',
  'تمت الإزالة من المحفوظات': 'Removed from saved jobs',
  'تم نسخ تفاصيل الوظيفة للمشاركة': 'Job details copied to share',
  'دوام كامل': 'Full-time',
  'عمل مرن': 'Flexible',
  'شفت صباحي': 'Morning Shift',
  'شفت مسائي': 'Evening Shift',
  '8 ساعات يومياً': '8 hours/day',
  'سنة فأكثر': '1+ year',
  '6 أشهر': '6 months',
  'لا يشترط': 'No experience required',
  'مطاعم وطهاة': 'Restaurants & Chefs',
  'متاجر وكاشير': 'Stores & Cashiers',
  'توصيل ومندوبين': 'Delivery & Couriers',
  'جديدنا اليوم': 'New Today',
  'المطاعم والمتاجر المضافة اليوم في جيبلي': 'Restaurants & stores added today on Jeebli',
  'ابحث في المطاعم والمتاجر المضافة اليوم...': 'Search places added today...',
  'لا توجد مطاعم أو متاجر مطابقة للبحث': 'No matching restaurants or stores',
  'انضمت اليوم إلى عائلة جيبلي': 'Joined the Jeebli family today',
  'ابحث عن مطعم، صيدلية، سوبر ماركت، وجبة...': 'Search restaurant, pharmacy, market, meal...',
  'عمليات البحث الأخيرة': 'Recent Searches',
  'الأكثر بحثاً في جيبلي': 'Trending on Jeebli',
  'استكشف جميع الأقسام': 'Explore All Categories',
  'أصناف ووجبات': 'Dishes & Meals',
  'توظيف وعروض': 'Jobs & Offers',

  // === Restaurant & Store Detail, Chat & Sheets ===
  'مفتوح الآن': 'Open Now',
  'مفتوح 24 ساعة': 'Open 24/7',
  'وقت التوصيل': 'Delivery Time',
  'التقييمات': 'Reviews',
  'ابحث داخل قائمة المطعم (كباب، قوزي، مقبلات...)': 'Search menu (kebab, quzi, appetizers...)',
  'الطلبات الشائعة': 'Popular Items',
  'الأصناف حسب التصنيف': 'Items by Category',
  'عرض السلة وإتمام الطلب': 'View Cart & Checkout',
  'الأكثر طلباً': 'Most Popular',
  'المشويات والكباب': 'Grills & Kebab',
  'الأطباق الرئيسية والقوزي': 'Main Dishes & Quzi',
  'المقبلات والشوربات': 'Appetizers & Soups',
  'المشروبات والحلويات': 'Drinks & Desserts',
  'أضف تقييمك': 'Add Your Review',
  'شارك تجربتك مع الطعام وسرعة التوصيل...': 'Share your experience with food & delivery...',
  'نشر التقييم الآن': 'Post Review Now',
  '5 نجوم': '5 Stars',
  '4 نجوم': '4 Stars',
  'تحضير 15 - 20 د': 'Prep 15 - 20 min',
  'الإضافات': 'Add-ons',
  'إزالة مكونات من المنتج': 'Remove Ingredients',
  'بدون تكلفة': 'No extra cost',
  'ملاحظات على المنتج': 'Item Notes',
  'اكتب أي ملاحظات إضافية للمطبخ (مثال: استواء كامل، تغليف منفصل...)':
      'Add kitchen notes (e.g. well-done, separate packaging...)',
  'عنوان المتجر': 'Store Address',
  'تفاصيل المتجر والخدمات': 'Store Details & Services',
  'تواصل مع المتجر قبل الطلب': 'Message Store Before Ordering',
  'أرسل صورة أو رسالة صوتية (15 ثانية) للمتجر ليعرض لك الأسعار والتكاليف، أو اطلب المندوب مباشرة.':
      'Send a photo or 15s voice note to get instant pricing, or request a courier directly.',
  'طلب المندوب': 'Request Courier',
  'طلب مندوب': 'Request Courier',
  'مراسلة المتجر': 'Chat with Store',
  'متصل الآن • يرد بالأسعار والتكاليف': 'Online now • Replies with pricing',
  'انتهيت • طلب عرض السعر والتكلفة من المتجر': 'Done • Request Price Quote from Store',
  'اكتب تفاصيل طلبك للمتجر...': 'Write your order details for the store...',
  'عرض السعر والتكلفة': 'Price Quote & Cost',
  'المنتج': 'Item',
  'الكمية': 'Qty',
  'السعر': 'Price',
  'التكلفة الإجمالية': 'Total Cost',
  'طلب مندوب بهذه التكلفة': 'Request Courier at This Price',
  'المتجر يكتب الآن...': 'Store is typing...',
  'صورة مرفقة': 'Attached Photo',
  'صورة مرفقة للطلب': 'Order photo attached',
  'إرسال صورة إلى المتجر': 'Send Photo to Store',
  'تصوير أخرى': 'Take Another',
  'المعرض': 'Gallery',
  'أضف ملاحظة مع الصور (اختياري)...': 'Add a note with photos (optional)...',
  'طلب مندوب للمتجر': 'Store Courier Order',
  'نقطة الاستلام (المتجر)': 'Pickup Point (Store)',
  'عنوان التوصيل (موقعك)': 'Delivery Address (Your Location)',
  'اكتب عنوانك بالتفصيل...': 'Enter your detailed address...',
  'رقم الهاتف للتواصل': 'Contact Phone Number',
  'تفاصيل الطلب للمندوب': 'Order Details for Courier',
  'اكتب الأغراض المطلوبة من المتجر أو الاتفاق الذي تم في المحادثة...':
      'List requested items or what was agreed in store chat...',
  'إرفاق صورة للطلب أو الوصفة (اختياري)': 'Attach Order or Prescription Photo (Optional)',
  'كلفة التوصيل المتوقعة': 'Estimated Delivery Fee',
  'الوقت المتوقع للوصول': 'Estimated Arrival Time',
  'تأكيد طلب المندوب الآن': 'Confirm Courier Order Now',
  'تم إرسال طلب المندوب بنجاح!': 'Courier request sent successfully!',
  'تسعير فوري عبر الدردشة': 'Instant pricing via chat',
  'فاتورة رسمية من المتجر': 'Official store receipt',
  'إرسال صور أو رسالة صوتية': 'Send photos or voice notes',
  'توصيل سريع عبر مندوب جيبلي': 'Fast delivery via Jeebli courier',

  // === Jeebli AI Assistant Overlay ===
  'مساعد جيبلي الذكي': 'Jeebli AI Assistant',
  'دليلك للمطاعم، الأسعار، ومميزات التطبيق': 'Your guide to restaurants, prices & app features',
  'تصغير إلى فقاعة عائمة': 'Minimize to floating bubble',
  'إغلاق نهائي': 'Close completely',
  'اسأل عن أكلة، مطعم، سعر، أو ميزة...': 'Ask about a dish, restaurant, price, or feature...',
  'مساعد جيبلي يكتب...': 'Jeebli AI is typing...',
  'اترك للإغلاق': 'Release to close',
  'اسحب هنا للإغلاق': 'Drag here to close',
  'أريد كنتاكي': 'I want fried chicken',
  'المطاعم القريبة عليّ': 'Nearby restaurants',
  'أسماء المتاجر والأسواق': 'Stores & markets',
  'الوظائف الجديدة': 'New job openings',
  'المحافظات التي يعمل فيها التطبيق': 'Supported cities & areas',
  'اشرح لي مميزات التطبيق': 'Explain app features',
  'أهلاً بك في مساعد جيبلي الذكي!': 'Welcome to Jeebli AI Assistant!',
  'اسألني عن أي شيء يخص استخدامك لتطبيق جيبلي:': 'Ask me anything about using Jeebli:',
  '• أي أكلة تريدها (مثل: كنتاكي، كباب، قوزي، بيتزا، برغر، عصير) لأعرض لك المطاعم والأسعار والصور':
      '• Any dish you crave (fried chicken, kebab, quzi, pizza, burger, juice) with prices & photos',
  '• المطاعم القريبة عليك، المتاجر والأسواق والصيدليات':
      '• Nearby restaurants, stores, supermarkets & pharmacies',
  '• الوظائف الجديدة والمحافظات التي يعمل فيها التطبيق':
      '• Latest job openings & supported governorates',
  '• شرح جميع مميزات التطبيق وتكاليف التوصيل والعروض':
      '• App features, delivery fees & exclusive offers',
  'عذراً، أنا مساعد تطبيق جيبلي المخصص لخدمة الزبائن فقط.':
      'Sorry, I am the Jeebli Customer Assistant.',
  'لا يمكنني الإجابة عن أي تفاصيل تقنية أو داخلية للنظام، أو الشؤون الإدارية والمالية الخاصة بالتعامل مع المطاعم والمتاجر.':
      'I cannot answer internal system, admin, or merchant financial questions.',
  'يسعدني جداً مساعدتك في اختيار أفضل المطاعم والأكلات، معرفة الأسعار وتكاليف التوصيل، أو شرح أي ميزة في التطبيق!':
      'I would love to help you find the best restaurants, dishes, prices, delivery fees, or app features!',

  // === Places, Dishes & Cities ===
  'مطعم النخيل العراقي': 'Al-Nakheel Iraqi Restaurant',
  'مطعم النخيل': 'Al-Nakheel Restaurant',
  'مشويات عراقية أصيلة • مسكوف • قوزي لحم': 'Authentic Iraqi Grills • Masgouf • Lamb Quzi',
  'برغر لاند': 'Burger Land',
  'برغر مشوي على اللهب • بطاطا مقرمشة': 'Flame-Grilled Burgers • Crispy Fries',
  'برغر فاكتوري بغداد': 'Burger Factory Baghdad',
  'بيتزا هت': 'Pizza Hut',
  'بيتزا إيطالية أصلية • معجنات طازجة': 'Authentic Italian Pizza • Fresh Pastries',
  'سوشي تايم': 'Sushi Time',
  'سوشي ياباني فاخر • سالمون طازج': 'Premium Japanese Sushi • Fresh Salmon',
  'قوزي الباشا الملكي': 'Royal Al-Pasha Quzi',
  'قوزي لحم • برياني بغدادي • دولمة': 'Lamb Quzi • Baghdadi Biryani • Dolma',
  'أسواق العائلة المركزية': 'Al-Aila Central Market',
  'أسواق العائلة': 'Al-Aila Market',
  'كارفور هايبرماركت': 'Carrefour Hypermarket',
  'كارفور': 'Carrefour',
  'هايبر بلس المركزي': 'Hyper Plus Central',
  'بقالة الرافدين الطازجة': 'Al-Rafidain Fresh Grocery',
  'صيدليات بغداد 24/7': 'Baghdad Pharmacies 24/7',
  'صيدليات بغداد': 'Baghdad Pharmacies',
  'صيدلية الشفاء السريعة': 'Al-Shifa Express Pharmacy',
  'تك زون للإلكترونيات': 'Tech Zone Electronics',
  'تك زون': 'Tech Zone',
  'مكتبة وطباعة الرشيد': 'Al-Rasheed Print & Books',
  'مغسلة وكوي الأناقة': 'Al-Anaqa Laundry & Press',
  'شاورما الشام السريعة': 'Al-Sham Express Shawarma',
  'مشويات دجلة الأصيلة': 'Dijlah Authentic Grills',
  'بيتزا روما الحطب': 'Roma Wood-Fired Pizza',
  'بيتزا روما الإيطالية': 'Roma Italian Pizza',
  'طوكيو سوشي لاونج': 'Tokyo Sushi Lounge',
  'سمارت برغر هاوس': 'Smart Burger House',
  'كباب أربيل الأصلي': 'Original Erbil Kebab',
  'مسكوف دجلة الفاخر': 'Dijlah Premium Masgouf',
  'مطبخ الدولمة البغدادية': 'Baghdadi Dolma Kitchen',
  'متجر سمارت تك': 'Smart Tech Store',
  'مخبز وألبان الخير': 'Al-Khair Bakery & Dairy',
  'كباب عراقي مشوي على الفحم': 'Charcoal-Grilled Iraqi Kebab',
  'كباب عراقي': 'Iraqi Kebab',
  'قوزي النخيل الملكي بالزعفران': 'Royal Saffron Lamb Quzi',
  'قوزي لحم عراقي فاخر': 'Premium Iraqi Lamb Quzi',
  'صينية مشاوي النخيل المشكلة': 'Al-Nakheel Mixed Grill Platter',
  'تكة لحم غنم بالليمون والسماق': 'Lamb Tikka with Lemon & Sumac',
  'برياني بغدادي باللحم والمكسرات': 'Baghdadi Lamb & Nuts Biryani',
  'دولمة عراقية ساخنة': 'Hot Iraqi Dolma',
  'تشكيلة مقبلات النخيل (6 أصناف)': 'Al-Nakheel Mezze Platter (6 items)',
  'شوربة عدس عراقية بالليمون': 'Iraqi Lentil Soup with Lemon',
  'شنينة عراقية مثلجة بالنعناع': 'Chilled Iraqi Ayran with Mint',
  'بقلاوة بالفستق الحلبي (قطعتان)': 'Pistachio Baklava (2 pcs)',
  'دبل تشيز برغر كلاسيك': 'Classic Double Cheeseburger',
  'بطاطا مقرمشة كبيرة': 'Large Crispy Fries',
  'كولا باردة': 'Chilled Cola',
  'بيتزا بيبروني كلاسيك': 'Classic Pepperoni Pizza',
  'بغداد': 'Baghdad',
  'الفلوجة': 'Fallujah',
  'الأنبار': 'Anbar',
  'أربيل': 'Erbil',
  'البصرة': 'Basra',
  'النجف الأشرف': 'Najaf',
  'كربلاء المقدسة': 'Karbala',
  'الموصل': 'Mosul',
  'السليمانية': 'Sulaymaniyah',
  'بغداد، الكرادة، شارع 14': 'Baghdad, Karrada, Street 14',
  'بغداد، المنصور، شارع 14 رمضان': 'Baghdad, Mansour, 14 Ramadan St',
  'بغداد، زيونة، شارع الربيعي': 'Baghdad, Zayouna, Al-Rubai St',
  'بغداد، الكرادة، قرب ساحة كهرمانة': 'Baghdad, Karrada, near Kahramana Sq',
  'بغداد، اليرموك، شارع الأربع شوارع': 'Baghdad, Yarmouk, Al-Arba Shaware St',
  'بغداد، الأعظمية، شارع الضباط': 'Baghdad, Adhamiya, Al-Dhubat St',
  'بغداد، المنصور، تقاطع الرواد': 'Baghdad, Mansour, Al-Ruwad Intersection',
  'بغداد، الكرادة، الشارع العام': 'Baghdad, Karrada, Main Street',
  'بغداد، الكرادة، شارع 14 • المنزل': 'Baghdad, Karrada, Street 14 • Home',
  'العراق': 'Iraq',
  'الإمارات العربية المتحدة': 'United Arab Emirates',
  'المملكة العربية السعودية': 'Saudi Arabia',
  'الأردن': 'Jordan',
  'الكويت': 'Kuwait',
  'قطر': 'Qatar',
  'البحرين': 'Bahrain',
  'سلطنة عمان': 'Oman',
  'مصر': 'Egypt',
  'لبنان': 'Lebanon',
  'سوريا': 'Syria',
  'فلسطين': 'Palestine',
  'اليمن': 'Yemen',
  'المغرب': 'Morocco',
  'الجزائر': 'Algeria',
  'تونس': 'Tunisia',
  'ليبيا': 'Libya',
  'السودان': 'Sudan',
  'تركيا': 'Turkey',
  'الولايات المتحدة': 'United States',
  'كندا': 'Canada',
  'المملكة المتحدة': 'United Kingdom',
  'ألمانيا': 'Germany',
  'فرنسا': 'France',
  'إيطاليا': 'Italy',
  'إسبانيا': 'Spain',

  // === Add-ons & Removals ===
  'خبز تنور حار إضافي': 'Extra Hot Tannour Bread',
  'صوص ثومية أو طحينة إضافي': 'Extra Garlic or Tahini Sauce',
  'بطاطا مقرمشة جانبية': 'Side Crispy Fries',
  'سماق وبصل مشوي إضافي': 'Extra Sumac & Grilled Onion',
  'إزالة الخس': 'Remove Lettuce',
  'إزالة الطماطة': 'Remove Tomato',
  'إزالة البصل': 'Remove Onion',
  'إزالة الطرشي والمخلل': 'Remove Pickles',
  'إزالة السماق': 'Remove Sumac',
  'بدون صوص أو ثومية': 'No Sauce or Garlic',
  'وجبة': 'Meal',
  'صورة': 'Photo',
  'رسالة صوتية': 'Voice Message',
  'ضمان أصلي': 'Original Warranty',
  'توصية الشيف': 'Chef\'s Choice',
  'توصية جيبلي': 'Jeebli Pick',
  'طازج يومياً': 'Fresh Daily',
  'طازج الآن': 'Fresh Now',
  'أكل بيتي': 'Home Cooked',
  'وجبات اقتصادية': 'Value Meals',
  'توصيل فوري': 'Instant Delivery',
  'عرض 1+1': '1+1 Offer',
  'سوق جديد': 'New Market',
  'متجر جديد': 'New Store',
  'جديد اليوم': 'New Today',
  'حصرياً في جيبلي': 'Exclusive on Jeebli',
  'طباعة فورية': 'Instant Print',
  'استلام وتسليم': 'Pickup & Delivery',
  '24 ساعة': '24 Hours',
  'توصيل فوري مجاني': 'Free Instant Delivery',
  'عروض يومية طازجة': 'Fresh Daily Offers',
  'إلكترونيات وإكسسوارات': 'Electronics & Accessories',
  'منذ ساعتين': '2 hours ago',
  'منذ 5 ساعات': '5 hours ago',
  'منذ ساعة': '1 hour ago',
  'منذ 15 د': '15m ago',
  'منذ يومين': '2 days ago',
  'منذ 3 أيام': '3 days ago',
  'منذ 4 أيام': '4 days ago',
  'منذ 5 أيام': '5 days ago',
  'منذ أسبوع': '1 week ago',
  'منذ 10 أيام': '10 days ago',
  'أضيف قبل ساعة': 'Added 1h ago',
  'أضيف قبل ساعتين': 'Added 2h ago',
  'أضيف قبل 3 ساعات': 'Added 3h ago',
  'أضيف قبل 4 ساعات': 'Added 4h ago',

  // === Animated Search Placeholders ===
  '"مطعم"': '"Restaurant"',
  '"صيدلية"': '"Pharmacy"',
  '"سوبر ماركت"': '"Supermarket"',
  '"بقالة"': '"Grocery"',
  '"أسواق"': '"Markets"',
  '"متجر"': '"Store"',

  // === All Remaining Countries ===
  'موريتانيا': 'Mauritania',
  'الصومال': 'Somalia',
  'جيبوتي': 'Djibouti',
  'جزر القمر': 'Comoros',
  'إيران': 'Iran',
  'هولندا': 'Netherlands',
  'بلجيكا': 'Belgium',
  'السويد': 'Sweden',
  'النرويج': 'Norway',
  'الدنمارك': 'Denmark',
  'فنلندا': 'Finland',
  'سويسرا': 'Switzerland',
  'النمسا': 'Austria',
  'اليونان': 'Greece',
  'البرتغال': 'Portugal',
  'بولندا': 'Poland',
  'رومانيا': 'Romania',
  'أوكرانيا': 'Ukraine',
  'روسيا': 'Russia',
  'أذربيجان': 'Azerbaijan',
  'جورجيا': 'Georgia',
  'أرمينيا': 'Armenia',
  'قبرص': 'Cyprus',
  'الصين': 'China',
  'اليابان': 'Japan',
  'كوريا الجنوبية': 'South Korea',
  'الهند': 'India',
  'باكستان': 'Pakistan',
  'بنغلاديش': 'Bangladesh',
  'أفغانستان': 'Afghanistan',
  'ماليزيا': 'Malaysia',
  'إندونيسيا': 'Indonesia',
  'تايلاند': 'Thailand',
  'سنغافورة': 'Singapore',
  'الفلبين': 'Philippines',
  'فيتنام': 'Vietnam',
  'أستراليا': 'Australia',
  'نيوزيلندا': 'New Zealand',
  'البرازيل': 'Brazil',
  'الأرجنتين': 'Argentina',
  'المكسيك': 'Mexico',
  'جنوب أفريقيا': 'South Africa',
  'نيجيريا': 'Nigeria',
  'كينيا': 'Kenya',
  'إثيوبيا': 'Ethiopia',

  // === Map Landmarks & Cities ===
  'مول المنصور': 'Al-Mansour Mall',
  'الكرادة داخل': 'Karrada Dakhil',
  'المركز والشارع القديم': 'Center & Old Street',
  'الرمادي': 'Ramadi',
  'مركز المدينة': 'City Center',
  'قلعة أربيل': 'Erbil Citadel',
  'العشار': 'Al-Ashar',
  'منطقة العشار': 'Al-Ashar District',
  'شارع الكوفة': 'Kufa Street',
  'حي الحسين': 'Al-Hussein District',
  'الساحل الأيسر': 'Left Bank',
  'نينوى، الموصل، المجموعة الثقافية': 'Nineveh, Mosul, Cultural Group',
  'شارع سالم': 'Salim Street',
  'الحلة': 'Hilla',
  'مركز بابل': 'Babylon Center',
  'بابل، الحلة، شارع 60': 'Babylon, Hilla, Street 60',
  'كركوك': 'Kirkuk',
  'كركوك، شارع الجمهورية': 'Kirkuk, Al-Jumhuriya St',
  'شارع الجامعة': 'University Street',
  'بغداد، الجادرية، قرب جامعة بغداد': 'Baghdad, Jadriya, near Baghdad Univ.',
  'بغداد، زيونة، شارع الربيعي الرئيسي': 'Baghdad, Zayouna, Main Al-Rubai St',
  'بغداد، شارع فلسطين، ساحة بيروت': 'Baghdad, Palestine St, Beirut Sq',
  'وسط بغداد': 'Central Baghdad',
  'بغداد، الباب الشرقي، ساحة التحرير': 'Baghdad, Bab Al-Sharqi, Tahrir Sq',
  'مول بغداد': 'Baghdad Mall',
  'بغداد، الحارثية، شارع الكندي': 'Baghdad, Harthiya, Al-Kindi St',
  'بغداد، بغداد الجديدة، قرب المسبح': 'Baghdad, New Baghdad, near Al-Masbah',
  'شارع المصافي': 'Al-Masafi Street',
  'بغداد، الدورة، قرب تقاطع المصافي': 'Baghdad, Dora, near Al-Masafi Intersection',
  'بغداد، الكاظمية المقدسة': 'Baghdad, Kadhimiya',
  'الأنبار، الفلوجة، الشارع القديم': 'Anbar, Fallujah, Old Street',
  'الأنبار، الرمادي': 'Anbar, Ramadi',
  'بغداد، الجادرية، الشارع العام': 'Baghdad, Jadriya, Main Street',
  'بغداد، الكرادة داخل، ساحة كهرمانة': 'Baghdad, Karrada Dakhil, Kahramana Sq',
  'بغداد، المنصور، شارع الأميرات': 'Baghdad, Mansour, Al-Amirat St',
  'بغداد، الكرادة، عرصات الهندية': 'Baghdad, Karrada, Arasat Al-Hindiya',
  'بغداد، الجادرية، مول بغداد': 'Baghdad, Jadriya, Baghdad Mall',
  'بغداد، الكرادة داخل، قرب ساحة كهرمانة': 'Baghdad, Karrada Dakhil, near Kahramana Sq',
  'بغداد، شارع المتنبي • فرع الكرادة': 'Baghdad, Mutanabbi St • Karrada Branch',
  'بغداد، شارع الصناعة، مجمع التك': 'Baghdad, Al-Sinaa St, Tech Complex',
  'بغداد وجميع المحافظات': 'Baghdad & All Governorates',

  // === Place Subtitles, Menu Descriptions & Offers ===
  'أضف عنوان التوصيل': 'Add delivery address',
  'تعذر فتح الكاميرا أو المعرض': 'Unable to open camera or gallery',
  'تعذر الوصول إلى الكاميرا أو المعرض': 'Unable to access camera or gallery',
  'تسوق مباشرة أو راسل المتجر للحصول على تسعيرة فورية وتوصيل سريع عبر جيبلي.':
      'Shop directly or message the store for instant pricing and fast Jeebli delivery.',
  'مواد غذائية': 'Groceries',
  'فواكه طازجة': 'Fresh Fruits',
  'تسوق شهري متكامل': 'Monthly Shopping',
  'عروض يومية': 'Daily Offers',
  'خضروات يومية': 'Daily Vegetables',
  'فواكه محلية ومستوردة': 'Local & Imported Fruits',
  'طباعة ملونة وليزر': 'Color & Laser Printing',
  'قرطاسية': 'Stationery',
  'ملازم جامعية': 'University Notes',
  'ملازم وكتب جامعية': 'University Books & Notes',
  'مكتبة وطباعة': 'Books & Print',
  'غسل جاف وبخار': 'Dry Cleaning & Steam',
  'كوي ملابس وبطانيات': 'Clothes & Blankets Pressing',
  'كوي ملابس رسمية وبطانيات': 'Suits & Blankets Pressing',
  'شواحن أصلية': 'Original Chargers',
  'سماعات': 'Headphones',
  'إكسسوارات هواتف': 'Phone Accessories',
  'إكسسوارات': 'Accessories',
  'متجر إلكترونيات': 'Electronics Store',
  'أدوية': 'Medicines',
  'عناية بالبشرة': 'Skincare',
  'مستلزمات أطفال': 'Baby Care',
  'مستلزمات طبية': 'Medical Supplies',
  'فيتامينات': 'Vitamins',
  'عناية': 'Personal Care',
  'أدوية ومستلزمات طبية': 'Medicines & Medical Supplies',
  'أدوية ومستلزمات طبية وتجميل': 'Medicines, Medical & Beauty',
  'خضار وفواكه ومواد غذائية': 'Produce & Groceries',
  'برغر لحم أنغوس': 'Angus Beef Burgers',
  'بطاطا مقرمشة': 'Crispy Fries',
  'مشروبات': 'Beverages',
  'كباب مشوي': 'Grilled Kebab',
  'تكة لحم': 'Lamb Tikka',
  'مقبلات عراقية': 'Iraqi Mezze',
  'قص دجاج ولحم': 'Chicken & Beef Shawarma',
  'صاج مقرمش': 'Crispy Saj',
  'سمك مسكوف على الحطب': 'Wood-Fired Masgouf',
  'خبز تنور': 'Tannour Bread',
  'منظفات': 'Detergents',
  'ألبان طازجة': 'Fresh Dairy',
  'ألبان ومنظفات': 'Dairy & Detergents',
  'دولمة ساخنة': 'Hot Dolma',
  'كبّة حلب': 'Halab Kubba',
  'أكلات بيتية': 'Home-Cooked Meals',
  'بيتزا حطب': 'Wood-Fired Pizza',
  'باستا': 'Pasta',
  'لازانيا': 'Lasagna',
  'لازانيا طازجة': 'Fresh Lasagna',
  'أجهزة ذكية': 'Smart Devices',
  'باوربانك': 'Power Banks',
  'مأكولات يابانية': 'Japanese Cuisine',
  'سوشي طازج': 'Fresh Sushi',
  'برغر مشوي': 'Grilled Burgers',
  'بيتزا إيطالية': 'Italian Pizza',
  'بيتزا إيطالية على الحطب': 'Wood-Fired Italian Pizza',
  'معجنات': 'Pastries',
  'سماش برغر مشوي': 'Grilled Smash Burgers',
  'بطاطا بالجبن': 'Loaded Cheese Fries',
  'صوصات خاصة': 'Signature Sauces',
  'نودلز آسيوي': 'Asian Noodles',
  'صمون ساخن': 'Hot Samoon',
  'أجبان': 'Cheeses',
  'قشطة عربية': 'Arabic Cream',
  'تسوق شهري متكامل بأفضل الأسعار': 'Complete Monthly Shopping at Best Prices',
  'مشتريات خاصة حسب التواصل': 'Custom purchases per chat',
  'مع خبز تنور ومقبلات': 'With Tannour Bread & Mezze',
  'مع تمن مكسرات ومرق': 'With Nut Rice & Stew',
  'جبن موزاريلا طازج': 'Fresh Mozzarella Cheese',
  'فرص التوظيف في المطاعم والمتاجر': 'Jobs at Restaurants & Stores',
  'شيف مشاوي': 'Grill Chef',
  'مندوبين توصيل': 'Delivery Couriers',
  'كاشير': 'Cashier',
  'مساعد صيدلي': 'Pharmacy Assistant',
  'كوبون خصم 50% (JEEBLI50)': '50% OFF Coupon (JEEBLI50)',
  'خصم فوري على المطاعم المختارة اليوم': 'Instant discount on selected restaurants today',
  'كوبون التوصيل المجاني (FREEIRAQ)': 'Free Delivery Coupon (FREEIRAQ)',
  'توصيل مجاني للطلبات فوق 15,000 د.ع': 'Free delivery on orders over 15,000 IQD',
  'على المطاعم المختارة اليوم': 'On selected restaurants today',
  'للطلبات فوق 15,000 د.ع': 'For orders over 15,000 IQD',
  'للمتاجر والأسواق الجديدة': 'For new stores & markets',
  'بوكس السلمون الملكي الجديد': 'New Royal Salmon Box',
  'توصيل المقاضي خلال 20 دقيقة': 'Grocery delivery in 20 minutes',
  'توصيل 1,000 د.ع': '1,000 IQD Delivery',
  'تربل سماش تشيز الحصري': 'Exclusive Triple Smash Cheese',
  'عرض العائلة + مشروبات مجانية': 'Family Offer + Free Drinks',
  'خصم 25% الافتتاح': '25% Opening Discount',
  'عرض الافتتاح 1+1': 'Opening 1+1 Offer',
  'خصم الافتتاح 30%': '30% Opening Discount',
  '• توصيل مجاني غير محدود من جميع المطاعم والأسواق.': '• Unlimited free delivery from all restaurants & stores.',
  '• مضاعفة نقاط جيبلي على كل طلب.': '• Double Jeebli Points on every order.',
  '• أولوية في التوصيل السريع ودعم VIP فوري.': '• Priority fast delivery & instant VIP support.',
  'خصم 50% حتى 10,000 د.ع': '50% OFF up to 10,000 IQD',
  'للمطاعم المختارة': 'For selected restaurants',
  'توصيل مجاني بالكامل': '100% Free Delivery',
  'خصم 25% في أسواق العائلة': '25% OFF at Al-Aila Market',
  'صالح اليوم فقط': 'Valid today only',
  'وجبة دبل برغر + بطاطا + كولا': 'Double Burger Meal + Fries + Cola',
  'عرض بيتزا عائلية + مقبلات': 'Family Pizza Deal + Appetizers',
  'بوكس سوشي مكس 16 قطعة': 'Mixed Sushi Box 16 pcs',
  'سلة المقاضي الأسبوعية الطازجة': 'Fresh Weekly Grocery Basket',
  'خصم فوري على منتجات العناية': 'Instant discount on skincare products',
  'بيتزا بيبروني كبيرة': 'Large Pepperoni Pizza',
  'أجنحة دجاج': 'Chicken Wings',
  'بوكس سوشي سالمون أفوكادو': 'Salmon Avocado Sushi Box',
  'صويا صوص': 'Soy Sauce',
  'حليب طازج': 'Fresh Milk',
  'خضروات موسمية': 'Seasonal Vegetables',
  'خبز عراقي': 'Iraqi Bread',
  'أسواق ومواد غذائية': 'Markets & Groceries',
  'تشكيلة طازجة يومياً من المواد الغذائية والخضار ومستلزمات المنزل مع توصيل سريع.':
      'Daily fresh selection of groceries, produce & home essentials with fast delivery.',
  'وجبات طازجة': 'Fresh Meals',
  'توصيل سريع عبر جيبلي': 'Fast Delivery via Jeebli',
  'وجبة الطلب': 'Order Meal',
  'بدون بصل': 'No Onion',
  'خبز تنور ساخن': 'Hot Tannour Bread',

  // === Menu Item Descriptions & Restaurant Promos ===
  '3 أسياخ كباب لحم غنم عراقي طازج مع طماطم وبصل مشوي وخبز حار':
      '3 skewers of fresh Iraqi lamb kebab with grilled tomato, onion & hot bread',
  '3 أسياخ كباب لحم غنم عراقي طازج مع خبز حار':
      '3 skewers of fresh Iraqi lamb kebab with hot bread',
  'تشكيلة كباب وتكة لحم ومعلاق وشيش طاووق مع مقبلات وسماق':
      'Assorted kebab, lamb tikka, liver & shish tawook with mezze & sumac',
  'قطع لحم غنم متبلة على الطريقة البغدادية الأصيلة مع خبز تنور':
      'Authentic Baghdadi marinated lamb pieces with tannour bread',
  'زند لحم غنم مطهو ببطء فوق تمن زعفران باللوز والكشمش ومرق فاصوليا':
      'Slow-cooked lamb shank over saffron rice with almonds, raisins & bean stew',
  'زند لحم غنم مطهو ببطء فوق تمن زعفران باللوز':
      'Slow-cooked lamb shank over saffron rice with almonds',
  'تمن برياني فاخر بالتوابل العراقية مع قطع لحم ومكسرات محمصة':
      'Spiced Iraqi biryani rice with tender lamb chunks & roasted nuts',
  'ورق عنب وبصل وباذنجان محشي باللحم والرز والتمر هندي':
      'Grape leaves, onions & eggplant stuffed with spiced rice, meat & tamarind',
  'حمص بطحينة، متبل، بابا غنوج، تبولة، جاجيك، وطرشي عراقي':
      'Hummus, mutabbal, baba ghanoush, tabbouleh, tzatziki & Iraqi pickles',
  'شوربة عدس دافئة مع خبز محمص وشرائح ليمون طازج':
      'Warm lentil soup with toasted bread & fresh lemon slices',
  'لبن عراقي طازج بارد مع رشة نعناع مجفف منعش':
      'Chilled fresh Iraqi yogurt drink with refreshing dried mint',
  'بقلاوة مقرمشة محشوة بالفستق الحلبي الفاخر وشيرة خفيفة':
      'Crispy baklava filled with premium Aleppo pistachios & light syrup',
  'مع ملاحظة': 'With note',
  'قوزي': 'Quzi',
  'مشاوي': 'Grills',
  'برياني': 'Biryani',
  'مقبلات': 'Appetizers',
  'بقلاوة': 'Baklava',
  'طباعة': 'Print',
  'عرض حصري للمطعم': 'Exclusive Restaurant Offer',
  'خصم 30% على جميع المشاوي العائلية': '30% OFF all family grill platters',
  'استخدم كود NAKHEEL30 عند الطلب اليوم': 'Use code NAKHEEL30 when ordering today',
  'تم نسخ كود الخصم NAKHEEL30!': 'Discount code NAKHEEL30 copied!',
  'هدية من المطعم': 'Gift from Restaurant',
  'مقبلات عراقية مجانية للطلبات فوق 20 ألف': 'Free Iraqi mezze on orders over 20K IQD',
  'تُضاف تلقائياً مع طلبك + توصيل مجاني': 'Added automatically + Free Delivery',
  'العرض مفعّل تلقائياً لطلباتك فوق 20,000 د.ع': 'Offer auto-applied on orders above 20,000 IQD',
  'وجبة اليوم الملكية': 'Today\'s Royal Meal',
  'قوزي النخيل بالزعفران + شنينة باردة': 'Saffron Lamb Quzi + Chilled Ayran',
  'بسعر خاص 18,500 د.ع بدلاً من 21,000 د.ع': 'Special price 18,500 IQD instead of 21,000 IQD',

  // === Special Coupons, Store Chat & Store Courier ===
  'خصم 500 د.ع على طلب المندوب': '500 IQD off courier order',
  'صالح لجميع مشاوير التوصيل داخل المدينة': 'Valid for all in-city courier trips',
  'خصم 1,000 د.ع فوري': 'Instant 1,000 IQD OFF',
  'عرض خاص للطلبات السريعة اليوم': 'Special offer for express orders today',
  'خصم 1,500 د.ع لعملاء جيبلي': '1,500 IQD OFF for Jeebli customers',
  'قسيمة حصرية على تكلفة التوصيل والخدمة': 'Exclusive coupon on delivery & service fees',
  'السلام عليكم': 'Hello',
  'هل الطلب متوفر لديكم الآن؟': 'Is this item available now?',
  'أرسل لي تفاصيل الأسعار': 'Send me price details',
  'كم مدة تجهيز الطلب؟': 'How long to prepare the order?',
  'هل يوجد توصيل الآن؟': 'Is delivery available now?',
  'وعليكم السلام بماذا يمكنني مساعدتك يمكنك إرسال جميع طلباتك وسوف يتم الرد عليكم بأسرع وقت ممكن':
      'Hello! How can I help you? Send all your items and we will reply as soon as possible.',
  'نعم متوفر لدينا الآن يمكنك الطلب أي شيء': 'Yes, it is available right now. Feel free to order anything!',
  'باراسيتامول 500 ملغ': 'Paracetamol 500mg',
  'فيتامين C فوار': 'Effervescent Vitamin C',
  'طباعة ملزمة ملونة (50 ورقة)': 'Color Booklet Print (50 pages)',
  'تغليف حراري سبايرول': 'Spiral Thermal Binding',
  'غسل وكوي بدلة رسمية': 'Suit Dry Clean & Press',
  'كوي قميص بالبخار': 'Shirt Steam Pressing',
  'كيبل شحن أصلي سريع': 'Original Fast Charging Cable',
  'شاحن جداري 25 واط': '25W Wall Charger',
  'انتهيت من إرسال جميع التفاصيل والطلبات، أرجو إرسال عرض السعر والتكلفة الكلية.':
      'I finished sending all details. Please send the price quote and total cost.',
  'اختر فتح الكاميرا للتصوير أو فتح المعرض لإرفاق صورة أو أكثر':
      'Open camera to capture or gallery to attach one or more photos',
  'تصوير صورة أو أكثر وإرسالها مباشرة': 'Take one or more photos and send directly',
  'اختيار صورة أو عدة صور من معرض الجهاز': 'Pick one or more photos from your gallery',
  'تعذر فتح الكاميرا، يرجى التحقق من صلاحية الكاميرا': 'Could not open camera; check permissions',
  'تعذر فتح معرض الصور، يرجى التحقق من صلاحية الصور': 'Could not open gallery; check permissions',
  'أرسل كامل تفاصيلك (نص، صورة، أو صوت حتى 15 ثانية) ثم اطلب التسعيرة النهائية':
      'Send all details (text, photo, or 15s voice note) then request final quote',
  'إرفاق صورة للمندوب': 'Attach Photo for Courier',
  'صورة القائمة أو الفاتورة': 'List or Receipt Photo',
  'صورة_الطلب_للمندوب.jpg': 'courier_order_photo.jpg',
  'صورة وصفة طبية أو مستند': 'Prescription or Document Photo',
  'صورة_الوصفة_أو_المستند.jpg': 'prescription_or_doc.jpg',
  'يرجى إدخال عنوان التوصيل أولاً': 'Please enter delivery address first',
  'يرجى كتابة تفاصيل الطلب للمندوب': 'Please enter order details for courier',
  'مفتوح يومياً • 8:00 ص - 12:00 م': 'Open daily • 8:00 AM - 12:00 PM',
  'تمت إزالة المتجر من المفضلة': 'Store removed from favorites',
  'تم نسخ تفاصيل المتجر للمشاركة': 'Store details copied to share',

  // === Notifications, Membership Perks & Reviews ===
  'خصم 50% على وجبات اليوم!': '50% OFF Today\'s Meals!',
  'اطلب الآن من أفضل المطاعم القريبة منك واستمتع بخصم فوري يصل إلى 50%.':
      'Order now from top nearby restaurants and enjoy up to 50% instant discount.',
  'تمت إضافة +120 نقطة إلى عضويتك': '+120 Points Added to Your Membership',
  'مبارك! حصلت على 120 نقطة جديدة بعد إتمام طلبك من مطعم النخيل العراقي.':
      'Congrats! You earned 120 points after completing your order from Al-Nakheel Iraqi Restaurant.',
  'توصيل مجاني من بيتزا هت': 'Free Delivery from Pizza Hut',
  'عرض محدود لغاية الساعة 12 منتصف الليل عند استخدام كود FREEIRAQ.':
      'Limited offer until midnight using code FREEIRAQ.',
  'تم تسليم طلبك بنجاح': 'Your Order Was Delivered!',
  'شكراً لاستخدامك جيبلي! يمكنك تقييم تجربتك مع المندوب والمتجر الآن.':
      'Thanks for using Jeebli! You can now rate your experience with the courier and store.',
  'اقتربت من الترقية إلى عضوية VIP': 'Almost Ready for VIP Membership!',
  'استمر بالطلب لتجمع النقاط وتفتح مزايا التوصيل المجاني الدائم والأولوية القصوى.':
      'Keep ordering to earn points and unlock permanent free delivery & top priority.',
  'اكسب 10 نقاط مع كل طلب توصيل أو مطعم': 'Earn 10 points on every delivery or restaurant order',
  'كوبونات خصم أسبوعية على المطاعم والمتاجر': 'Weekly discount coupons for restaurants & stores',
  'خصم 10% على كلفة التوصيل في جميع الطلبات': '10% off delivery fees on all orders',
  'أولوية في خدمة العملاء والدعم الفوري': 'Priority customer care & instant support',
  'نقاط مضاعفة في عطلة نهاية الأسبوع': 'Double points on weekends',
  'توصيل مجاني مرتين كل أسبوع': 'Free delivery twice every week',
  'عروض حصرية وخصومات تصل إلى 40% للمشتركين': 'Exclusive deals & up to 40% off for members',
  'أولوية تعيين أقرب مندوب لطلباتك': 'Priority assignment of nearest courier',
  'توصيل مجاني دائم على جميع الطلبات': 'Permanent free delivery on all orders',
  'أولوية قصوى للمندوب وتجهيز فوري للطلبات': 'Top courier priority & instant order handling',
  'هدايا شهرية ورصيد نقدي مجاني في محفظة جيبلي': 'Monthly gifts & free Jeebli Wallet credits',
  'طلب مندوب خاص (استلام وتسليم)': 'Private Courier Order (Pickup & Drop-off)',
  'مكافأة إتمام 5 طلبات هذا الأسبوع': 'Bonus for completing 5 orders this week',
  'علي المنصور': 'Ali Al-Mansour',
  'الكباب العراقي وصل ساخن جداً والطعم أصلي وممتاز والتغليف مرتب بشكل احترافي.':
      'The Iraqi kebab arrived piping hot, authentic taste and very neat packaging.',
  'نور الهدى': 'Noor Al-Huda',
  'القوزي يذوب بالفم والكمية وفيرة جداً تكفي شخصين، والتوصيل كان أسرع من المتوقع.':
      'The quzi melts in your mouth, generous portion for two, and faster delivery than expected.',
  'مصطفى الكرادي': 'Mustafa Al-Karradi',
  'المشاوي ممتازة جداً والخبز حار، أتمنى زيادة كمية السماق والمقبلات قليلاً.':
      'Excellent grills and hot bread! Would love a bit more sumac and appetizers.',
  'سارة بغداد': 'Sara Baghdad',
  'تشكيلة مقبلات النخيل': 'Al-Nakheel Mezze Platter',
  'أفضل مطعم مشويات في الكرادة، نظافة وطعم رائع ومندوب جيبلي محترم جداً.':
      'Best grill restaurant in Karrada—clean, delicious, and very polite Jeebli courier.',

  // === Jobs Listings ===
  'مطلوب شيف مشاوي ومساعد مطبخ': 'Grill Chef & Kitchen Assistant Wanted',
  'يعلن مطعم النخيل العراقي عن حاجته إلى شيف مشاوي عراقي محترف ومساعد مطبخ للعمل ضمن فريقنا في فرع الكرادة ببيئة عمل راقية ورواتب مجزية.':
      'Al-Nakheel Iraqi Restaurant is hiring a skilled Iraqi grill chef and kitchen assistant at our Karrada branch with great pay.',
  'خبرة عملية في شواء الكباب والتكة العراقية لا تقل عن سنة.': 'At least 1 year experience grilling Iraqi kebab & tikka.',
  'الالتزام التام بمعايير النظافة وسلامة الغذاء.': 'Strict commitment to hygiene and food safety standards.',
  'القدرة على العمل ضمن فريق وتحمل ضغط الطلبات.': 'Team player able to handle peak order volume.',
  'يفضل من سكنة الكرادة أو المناطق القريبة منها.': 'Preferably residing in or near Karrada.',
  'وجبة طعام يومية': 'Daily meal',
  'مكافآت شهرية': 'Monthly bonuses',
  'إجازة أسبوعية': 'Weekly day off',
  'بيئة عمل احترافية': 'Professional environment',
  'مطلوب مندوبين توصيل (دراجة / سيارة)': 'Delivery Couriers Wanted (Bike / Car)',
  'أسطول جيبلي للتوصيل': 'Jeebli Delivery Fleet',
  'انضم إلى أسطول جيبلي الأسرع في العراق وحقق دخلاً يومياً وأسبوعياً مجزياً مع مرونة كاملة في اختيار أوقات العمل ومكافآت على عدد الطلبات.':
      'Join Iraq\'s fastest delivery fleet and earn rewarding daily & weekly income with flexible hours and order bonuses.',
  'امتلاك دراجة نارية أو سيارة بحالة جيدة مع أوراق رسمية.': 'Own a motorcycle or car in good condition with valid papers.',
  'هاتف ذكي بنظام أندرويد أو آيفون واتصال إنترنت.': 'Android or iPhone smartphone with internet connection.',
  'معرفة جيدة بمناطق وشوارع المدينة واللباقة مع العملاء.': 'Good knowledge of city areas and polite customer service.',
  'دخل يومي فوري': 'Instant daily income',
  'مكافآت أسبوعية': 'Weekly bonuses',
  'أوقات عمل حرة': 'Flexible hours',
  'صندوق وتجهيزات مجانية': 'Free delivery box & gear',
  'مطلوب كاشير وموظف مبيعات': 'Cashier & Sales Associate Wanted',
  'تعلن أسواق العائلة المركزية عن توفر شواغر لوظيفة كاشير وموظف تجهيز طلبات العملاء داخل الفرع الرئيسي في المنصور.':
      'Al-Aila Central Market has openings for cashier and order packing staff at our Mansour main branch.',
  'إجادة استخدام الحاسوب ونظام الكاشير.': 'Proficiency with computers and POS cashier systems.',
  'الأمانة والدقة في الحسابات وحسن التعامل مع الزبائن.': 'Honesty, accuracy in billing, and friendly customer manner.',
  'العمر بين 20 و 35 سنة.': 'Age between 20 and 35 years.',
  'راتب ثابت': 'Fixed salary',
  'حوافز مبيعات': 'Sales incentives',
  'تطوير وظيفي': 'Career growth',
  'إجازة مدفوعة': 'Paid leave',
  'مطلوب موظف استقبال وتحضير طلبات': 'Order Reception & Prep Staff Wanted',
  'نبحث عن شباب نشيطين للعمل في استقبال وتغليف طلبات التوصيل وتحضير الوجبات السريعة في فرع برغر لاند الجادرية.':
      'Seeking energetic staff to receive, pack delivery orders, and prep fast food at Burger Land Jadriya.',
  'السرعة والدقة في تجهيز طلبات التوصيل.': 'Speed and accuracy in preparing delivery orders.',
  'المظهر المرتب والالتزام بمواعيد الدوام.': 'Neat appearance and punctuality.',
  'تدريب مجاني': 'Free training',
  'وجبة يومية': 'Daily meal',
  'زي عمل رسمي': 'Official uniform',
  'مطلوب مساعد صيدلي (شفت مسائي)': 'Pharmacy Assistant Wanted (Evening Shift)',
  'تعلن سلسلة صيدليات بغداد عن حاجتها لمساعد صيدلي أو خريج معهد طبي للعمل في الشفت المسائي وتجهيز طلبات التوصيل.':
      'Baghdad Pharmacies is hiring a pharmacy assistant or medical institute graduate for the evening shift.',
  'شهادة جامعية أو دبلوم في الصيدلة أو التمريض أو التحليلات.': 'Degree or diploma in pharmacy, nursing, or lab sciences.',
  'خبرة جيدة بأسماء الأدوية ومستحضرات العناية.': 'Good knowledge of medications and personal care products.',
  'راتب مجزٍ': 'Competitive salary',
  'عمولات شهرية': 'Monthly commissions',
  'بيئة طبية راقية': 'Upscale medical environment',
  'مطلوب مشرف مخزن وتجهيز طلبات': 'Warehouse & Order Fulfillment Supervisor',
  'فرصة للانضمام إلى فريق كارفور هايبرماركت للإشراف على جرد المنتجات وتجهيز سلات الطلبات السريعة.':
      'Join Carrefour Hypermarket to supervise inventory and rapid order basket fulfillment.',
  'خبرة في إدارة المخازن أو السوبرماركت.': 'Experience in warehouse or supermarket management.',
  'مهارة في التنظيم واستخدام أنظمة الجرد.': 'Strong organization and inventory system skills.',
  'تأمين صحي': 'Health insurance',
  'حوافز أداء': 'Performance incentives',
  'خصم خاص للموظفين': 'Staff discount',
  'تعذر فتح ملفات الجهاز، يرجى التحقق من الصلاحيات': 'Could not open device files; check permissions',
  'تم إرفاق الصورة بنجاح': 'Photo attached successfully',
  'تعذر فتح المعرض أو الكاميرا، يرجى التحقق من الصلاحيات': 'Could not open gallery or camera; check permissions',
  'يرجى كتابة الاسم الثلاثي أولاً': 'Please enter your full name first',
  'يرجى كتابة عنوان السكن': 'Please enter your home address',
  'يرجى إدخال رقم الهاتف للتواصل': 'Please enter your contact phone number',
  'مثال: بغداد، الكرادة، قرب ساحة كهرمانة': 'e.g. Baghdad, Karrada, near Kahramana Sq',
};
