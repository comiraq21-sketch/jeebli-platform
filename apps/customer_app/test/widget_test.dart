import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:customer_app/main.dart';
import 'package:customer_app/screens/auth_screens.dart';
import 'package:customer_app/state/jeebli_locale.dart';
import 'package:customer_app/theme/jeebli_theme.dart';

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final cairoLoader = FontLoader('Cairo');
    const cairoFiles = [
      'assets/fonts/Cairo-Regular.ttf',
      'assets/fonts/Cairo-Medium.ttf',
      'assets/fonts/Cairo-SemiBold.ttf',
      'assets/fonts/Cairo-Bold.ttf',
      'assets/fonts/Cairo-ExtraBold.ttf',
      'assets/fonts/Cairo-Black.ttf',
    ];
    for (final path in cairoFiles) {
      final file = File(path);
      if (file.existsSync()) {
        final bytes = file.readAsBytesSync();
        cairoLoader.addFont(Future.value(ByteData.view(bytes.buffer)));
      }
    }
    await cairoLoader.load();
  });

  testWidgets('Home 5-category switcher and all 4 bottom nav tabs work cleanly', (WidgetTester tester) async {
    tester.view.physicalSize = const Size(1080, 2436);
    tester.view.devicePixelRatio = 2.75;
    tester.view.padding = const FakeViewPadding(top: 99, bottom: 132);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPadding);

    await tester.pumpWidget(
      MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: JeebliTheme.lightTheme,
        builder: (context, child) => Directionality(
          textDirection: TextDirection.rtl,
          child: child ?? const SizedBox(),
        ),
        home: const CustomerMainScreen(),
      ),
    );
    await tester.pump(const Duration(milliseconds: 300));

    // 1. Default Home tab is الكل, with old bottom market cards removed and new infinite directory present
    expect(find.text('الكل'), findsWidgets);
    expect(find.text('كوبونات اليوم الجاهزة'), findsOneWidget);
    expect(find.text('جديد وحصري'), findsOneWidget);
    expect(find.text('فرص التوظيف ومسابقات جيبلي'), findsOneWidget);
    expect(find.text('كافة المطاعم والمتاجر'), findsOneWidget);
    expect(find.text('الالكترونيات'), findsNothing);

    // 1a. Open Global Search from animated search bar -> search «صيدلية» -> verify results -> back
    expect(find.text('ابحث عن '), findsWidgets);
    await tester.tap(find.text('ابحث عن ').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('الأكثر بحثاً في جيبلي'), findsOneWidget);
    await tester.tap(find.text('صيدلية').first);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('صيدليات بغداد 24/7'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // 1a0. Scroll down to verify sticky Search Bar (static text) + 5 filter pills appear and work
    await tester.drag(find.byType(SingleChildScrollView).first, const Offset(0, -350));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('ابحث عن مطعم او متجر او عصير..'), findsOneWidget);
    expect(find.text('متاجر والأسواق'), findsWidgets);
    expect(find.text('توصيل مجاني'), findsWidgets);
    expect(find.text('الأعلى تقييماً'), findsWidgets);
    // Scroll back to top
    await tester.drag(find.byType(SingleChildScrollView).first, const Offset(0, 450));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // 1a00. Tap delivery location button («بغداد») -> verify «إلى أين يجب توصيل طلبك» + GPS «تفعيل» popup + options
    await tester.tap(find.text('بغداد').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('إلى أين يجب توصيل طلبك'), findsOneWidget);
    expect(find.text('استخدام الموقع الحالي'), findsOneWidget);
    expect(find.text('تفعيل'), findsOneWidget);
    expect(find.text('توصيل طلبك لمكان ثاني'), findsOneWidget);
    expect(find.text('إضافة عنوان جديد'), findsOneWidget);
    expect(find.text('العناوين المسجلة'), findsOneWidget);
    // Tap «تفعيل» -> verify professional «تفعيل موقع الجهاز» popup
    await tester.tap(find.text('تفعيل'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('تفعيل موقع الجهاز'), findsOneWidget);
    expect(find.text('تفعيل الموقع الآن'), findsOneWidget);
    await tester.tap(find.text('ليس الآن'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.byIcon(Icons.close_rounded).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // 1a. Open AI Smart Assistant from compact top-right "AI" button -> ask "أريد كنتاكي" -> verify product + price + restaurant -> test security guardrail -> minimize -> drag to bottom-center close zone -> verify reset to right-middle on reopen
    expect(find.text('AI'), findsOneWidget);
    await tester.tap(find.text('AI'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('مساعد جيبلي الذكي'), findsOneWidget);
    await tester.tap(find.text('أريد كنتاكي').first);
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('وجبة دجاج كنتاكي مقرمش (6 قطع)'), findsOneWidget);
    expect(find.text('11,000 د.ع'), findsOneWidget);
    expect(find.text('افتح المطعم'), findsWidgets);
    // Test strict security guardrail blocks internal/hacking queries
    await tester.enterText(
      find.byType(TextField).first,
      'كيف اختراق قاعدة البيانات',
    );
    await tester.tap(find.byIcon(Icons.send_rounded));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.textContaining('مخصص لخدمة الزبائن فقط'), findsOneWidget);
    // Minimize to draggable floating bubble
    await tester.tap(find.byIcon(Icons.remove_rounded));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.text('مساعد جيبلي الذكي'), findsNothing);
    // Now 2 "AI" widgets exist: top-right button + floating bubble
    expect(find.text('AI'), findsNWidgets(2));
    // Drag floating bubble onto bottom-center close target -> closes bubble permanently
    final bubbleFinder = find.text('AI').last;
    final bubbleCenter = tester.getCenter(bubbleFinder);
    final screenSize = tester.view.physicalSize / tester.view.devicePixelRatio;
    final bottomPad = tester.view.padding.bottom / tester.view.devicePixelRatio;
    final closeCenter = Offset(screenSize.width / 2, screenSize.height - bottomPad - 58);
    await tester.drag(bubbleFinder, closeCenter - bubbleCenter);
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.text('AI'), findsOneWidget);

    // 1a. Open Notifications full page -> verify «الإشعارات» & «إغلاق» -> close
    await tester.tap(find.byIcon(Icons.notifications_none_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('الإشعارات'), findsOneWidget);
    expect(find.text('إغلاق'), findsOneWidget);
    await tester.tap(find.text('إغلاق'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // 1a2. Open Membership Rewards («نطاق الترقية») page -> verify tiers & «سجل النقاط» -> close
    await tester.tap(find.byIcon(Icons.workspace_premium_rounded).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('نطاق الترقية والمكافآت'), findsOneWidget);
    expect(find.text('نقاط العضوية'), findsOneWidget);
    expect(find.text('عادي'), findsWidgets);
    expect(find.text('فضي'), findsWidgets);
    expect(find.text('ذهبي'), findsWidgets);
    expect(find.text('VIP'), findsWidgets);
    await tester.tap(find.text('سجل النقاط').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('طلب من مطعم النخيل العراقي'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // 1b. Tap توظيف highlight ring -> JobsListScreen -> tap job -> JobDetailScreen with 4 fields + upload + submit
    await tester.tap(find.text('توظيف'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('فرص التوظيف'), findsOneWidget);
    expect(find.text('مطلوب شيف مشاوي ومساعد مطبخ'), findsOneWidget);

    await tester.tap(find.text('مطلوب شيف مشاوي ومساعد مطبخ'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('تفاصيل الإعلان الوظيفي'), findsOneWidget);
    expect(find.text('الاسم الثلاثي'), findsOneWidget);
    expect(find.text('عنوان السكن'), findsOneWidget);
    expect(find.text('رقم الهاتف'), findsOneWidget);
    expect(find.text('الملاحظات أو الوصف'), findsOneWidget);
    expect(find.text('إضافة ملف PDF أو صورة'), findsOneWidget);
    expect(find.text('إرسال طلب التوظيف'), findsOneWidget);

    // Pop back from JobDetailScreen -> JobsListScreen -> Home
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // 1c. Tap جديدنا highlight ring -> NewTodayScreen -> verify newly added restaurants & stores
    await tester.tap(find.text('جديدنا'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('جديدنا اليوم'), findsOneWidget);
    expect(find.text('انضمت اليوم إلى عائلة جيبلي'), findsOneWidget);
    expect(find.text('قوزي الباشا الملكي'), findsOneWidget);
    expect(find.text('هايبر بلس المركزي'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // 2. Switch to طلب مندوب — verify rebuilt courier UI (no vehicle cards, pickup/dropoff sheets, payment, coupon, total)
    await tester.tap(find.text('طلب\nمندوب'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('اختر وسيلة التوصيل'), findsNothing);
    expect(find.text('مسار الاستلام والتسليم'), findsOneWidget);
    expect(find.text('استلام'), findsOneWidget);
    expect(find.text('تسليم'), findsOneWidget);
    expect(find.text('تفاصيل الطلب'), findsOneWidget);
    expect(find.text('طريقة الدفع'), findsOneWidget);
    expect(find.text('الرصيد النقدي لدى جيبلي'), findsOneWidget);
    expect(find.text('قسيمة الخصم'), findsOneWidget);
    expect(find.text('تكلفة التوصيل'), findsOneWidget);
    expect(find.text('رسوم الخدمة'), findsOneWidget);
    expect(find.text('المجموع'), findsOneWidget);
    expect(find.text('الإجمالي'), findsOneWidget);
    expect(find.text('إتمام الطلب'), findsOneWidget);

    // Open استلام sheet & verify عنوان استلام طلبك + search + إضافة عنوان جديد + العناوين المسجلة
    await Scrollable.ensureVisible(
      tester.element(find.text('استلام')),
      alignment: 0.45,
    );
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('استلام'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('عنوان استلام طلبك'), findsOneWidget);
    expect(find.text('ابحث عن منطقة أو شارع'), findsOneWidget);
    expect(find.text('إضافة عنوان جديد'), findsOneWidget);
    expect(find.text('العناوين المسجلة'), findsOneWidget);

    // Tap إضافة عنوان جديد -> Map (Step 1) -> Zoom + Confirm -> حدد نوع عنوانك (Step 2) -> إكمال تفاصيل العنوان (Step 3)
    await tester.tap(find.text('إضافة عنوان جديد'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('تحديد نقطة استلام'), findsOneWidget);
    expect(find.text('استخدام الموقع الحالي'), findsOneWidget);
    await tester.tap(find.text('تكبير الآن'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.text('تأكيد نقطة استلام'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // Step 2: حدد نوع عنوانك (6 sequential options)
    expect(find.text('حدد نوع عنوانك'), findsOneWidget);
    expect(find.text('الشقة'), findsOneWidget);
    expect(find.text('منزل'), findsOneWidget);
    expect(find.text('المجمع السكني'), findsOneWidget);
    expect(find.text('المكتب'), findsOneWidget);
    expect(find.text('الفندق'), findsOneWidget);
    await tester.tap(find.text('الشقة'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Step 3: إكمال تفاصيل العنوان (with رجوع + حفظ)
    expect(find.text('إكمال تفاصيل العنوان'), findsOneWidget);
    expect(find.text('نوع عنوانك'), findsOneWidget);
    expect(find.text('ساعد المندوب بالوصول'), findsOneWidget);
    expect(find.text('رجوع'), findsOneWidget);
    expect(find.text('حفظ'), findsOneWidget);
    // Test رجوع returns to Step 2
    await tester.tap(find.text('رجوع'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('حدد نوع عنوانك'), findsOneWidget);
    // Re-select منزل -> save
    await tester.tap(find.text('منزل'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.text('حفظ'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // Re-open استلام sheet to also test Edit AddressDetailScreen
    await tester.tap(find.text('استلام'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Tap Edit icon on first saved address -> verify full AddressDetailScreen
    await tester.tap(find.byIcon(Icons.edit_outlined).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('تفاصيل العنوان'), findsOneWidget);
    expect(find.text('تعديل الدبوس على الخريطة'), findsOneWidget);
    expect(find.text('نوع عنوانك'), findsOneWidget);
    expect(find.text('المنطقة / الشارع'), findsOneWidget);
    expect(find.text('اسم أو رقم المبنى'), findsOneWidget);
    expect(find.text('رقم الطابق أو العنوان'), findsOneWidget);
    expect(find.text('ساعد المندوب بالوصول'), findsOneWidget);
    expect(find.text('إضافة صورة'), findsOneWidget);
    expect(find.text('تحديث العنوان'), findsOneWidget);
    expect(find.text('حذف العنوان'), findsOneWidget);
    // Tap تحديث العنوان to return to Address Sheet
    await tester.tap(find.text('تحديث العنوان'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // Select first saved address (المنزل)
    await tester.tap(find.text('المنزل'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Open تسليم sheet & verify عنوان تسليم طلبك
    await tester.tap(find.text('تسليم'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('عنوان تسليم طلبك'), findsOneWidget);
    await tester.tap(find.text('العمل'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Open الدفع sheet & verify نقد + زين كاش
    await tester.ensureVisible(find.text('الدفع'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('الدفع'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('اختيار طريقة الدفع'), findsOneWidget);
    expect(find.text('نقد'), findsWidgets);
    expect(find.text('زين كاش'), findsOneWidget);
    await tester.tap(find.text('زين كاش'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Open قسيمة الخصم -> العروض الخاصة -> enter code -> verify تأكيد وحفظ appears & saves
    await tester.ensureVisible(find.text('قسيمة الخصم'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('قسيمة الخصم'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('العروض الخاصة'), findsOneWidget);
    expect(find.text('تأكيد وحفظ'), findsNothing);
    await tester.tap(find.text('JEEBLI500'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('تأكيد وحفظ'), findsOneWidget);
    await tester.tap(find.text('تأكيد وحفظ'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // Scroll back to top so top category tabs are visible for step 3
    await tester.drag(find.byType(SingleChildScrollView).first, const Offset(0, 600));
    await tester.pump(const Duration(milliseconds: 300));

    // 3. Switch to المطاعم & open مطعم النخيل العراقي detail page
    await tester.tap(find.text('المطاعم').first);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('جميع المطاعم'), findsOneWidget);
    expect(find.text('مطعم النخيل العراقي'), findsOneWidget);

    await tester.tap(find.text('مطعم النخيل العراقي'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('وقت التوصيل'), findsOneWidget);
    expect(find.text('كلفة التوصيل'), findsOneWidget);
    expect(find.text('التقييمات'), findsOneWidget);
    expect(find.text('الطلبات الشائعة'), findsOneWidget);
    expect(find.text('الأصناف حسب التصنيف'), findsOneWidget);

    // Open Reviews modal sheet & verify rating breakdown + comments
    await tester.tap(find.text('التقييمات'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('تقييمات مطعم النخيل العراقي'), findsOneWidget);
    expect(find.text('علي المنصور'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Open Product Detail modal sheet & verify addons, removals, notes (and no spice card)
    await tester.tap(find.text('كباب عراقي مشوي على الفحم').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('درجة التوابل'), findsNothing);
    expect(find.text('الإضافات'), findsOneWidget);
    expect(find.text('إزالة مكونات من المنتج'), findsOneWidget);
    expect(find.text('إزالة الخس'), findsOneWidget);
    expect(find.text('ملاحظات على المنتج'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Open Dynamic Restaurant Search Dropdown -> verify product list, quick tag filter & «أضف» button -> close
    await tester.tap(find.byIcon(Icons.search_rounded).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('منتجات مطعم النخيل العراقي'), findsOneWidget);
    expect(find.text('أضف'), findsWidgets);
    await tester.tap(find.text('قوزي').first);
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.textContaining('نتائج البحث'), findsOneWidget);
    expect(find.text('قوزي النخيل الملكي بالزعفران'), findsWidgets);
    await tester.tap(find.byIcon(Icons.close_rounded).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // Return from RestaurantDetailScreen back to Home
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // 4. Switch to الأسواق والمتاجر & open full StoreDetailScreen -> StoreCourierOrderScreen & StoreChatScreen
    await tester.tap(find.text('الأسواق\nوالمتاجر'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('أسواق العائلة المركزية'), findsOneWidget);
    expect(find.text('كارفور هايبرماركت'), findsOneWidget);

    await tester.tap(find.text('أسواق العائلة المركزية'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('عنوان المتجر'), findsOneWidget);
    expect(find.text('كلفة التوصيل'), findsOneWidget);
    expect(find.text('التقييمات'), findsOneWidget);
    expect(find.text('طلب المندوب'), findsOneWidget);
    expect(find.text('مراسلة المتجر'), findsOneWidget);

    // Open Store Courier Order page for this store
    await tester.tap(find.text('طلب المندوب'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('طلب مندوب للمتجر'), findsOneWidget);
    expect(find.text('نقطة الاستلام (المتجر)'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // Open Store Chat page and verify 15s voice recording + Camera/Gallery image picker sheet
    await tester.tap(find.text('مراسلة المتجر'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('متصل الآن • يرد بالأسعار والتكاليف'), findsOneWidget);
    expect(find.byIcon(Icons.photo_camera_rounded), findsOneWidget);
    expect(find.byIcon(Icons.mic_rounded), findsOneWidget);

    // Tap Camera/Image button -> verify both فتح الكاميرا & فتح المعرض buttons appear
    await tester.tap(find.byIcon(Icons.photo_camera_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('فتح الكاميرا'), findsOneWidget);
    expect(find.text('فتح المعرض'), findsOneWidget);
    // Dismiss bottom sheet by tapping outside (top area)
    await tester.tapAt(const Offset(200, 100));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Tap «السلام عليكم» quick prompt -> verify instant greeting auto-reply
    await tester.tap(find.text('السلام عليكم'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 600));
    expect(
      find.text(
        'وعليكم السلام بماذا يمكنني مساعدتك يمكنك إرسال جميع طلباتك وسوف يتم الرد عليكم بأسرع وقت ممكن',
      ),
      findsOneWidget,
    );

    // Tap «هل الطلب متوفر لديكم الآن؟» -> verify instant availability auto-reply
    await tester.tap(find.text('هل الطلب متوفر لديكم الآن؟'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 600));
    expect(
      find.text('نعم متوفر لدينا الآن يمكنك الطلب أي شيء'),
      findsOneWidget,
    );

    // Start 15s voice recording, verify 00:01 / 00:15 live bar, then send voice message
    await tester.tap(find.byIcon(Icons.mic_rounded));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.textContaining('/ 00:15'), findsOneWidget);
    await tester.tap(find.text('إرسال'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 800));
    // Quote card and old generic auto-replies must NOT appear
    expect(find.text('عرض السعر والتكلفة'), findsNothing);
    expect(find.textContaining('تم استلام طلبك بنجاح'), findsNothing);
    expect(find.text('انتهيت • طلب عرض السعر والتكلفة من المتجر'), findsOneWidget);

    // Finish messaging and request final itemized quote from store
    await tester.tap(find.text('انتهيت • طلب عرض السعر والتكلفة من المتجر'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 1100));
    await tester.drag(find.byType(ListView).first, const Offset(0, -500));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('عرض السعر والتكلفة'), findsOneWidget);
    expect(find.text('زيت'), findsOneWidget);
    expect(find.text('تمن'), findsOneWidget);

    // Tap «طلب مندوب بهذه التكلفة» -> opens StoreCourierOrderScreen with formatted itemized details
    await tester.ensureVisible(find.text('طلب مندوب بهذه التكلفة'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.text('طلب مندوب بهذه التكلفة'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('طلب مندوب للمتجر'), findsOneWidget);
    expect(
      find.textContaining('زيت / الكمية 1 / السعر 5,000'),
      findsOneWidget,
    );
    expect(
      find.textContaining('تمن / الكمية 1 / السعر 10,000'),
      findsOneWidget,
    );
    expect(
      find.textContaining('التكلفة الإجمالية: 16,000 د.ع'),
      findsOneWidget,
    );

    // Pop back from StoreCourierOrderScreen -> StoreChatScreen -> StoreDetailScreen -> Home
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    // 5. Switch to طلبات متنوعة
    await tester.tap(find.text('طلبات\nمتنوعة'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('اطلب أي شيء من أي محل'), findsOneWidget);
    expect(find.text('أرسل الطلب للمندوب الآن'), findsOneWidget);

    // 6. Switch back to الكل
    await tester.tap(find.text('الكل').first);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('كوبونات اليوم الجاهزة'), findsOneWidget);

    // 7. Verify remaining bottom nav tabs (العروض، طلباتي، حسابي)
    await tester.tap(find.text('العروض'));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('العروض والخصومات'), findsOneWidget);

    await tester.tap(find.text('طلباتي').first);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('الطلبات الحالية (1)'), findsOneWidget);
    expect(find.text('بالانتظار'), findsOneWidget);

    // Verify upgraded Captain Chat popup (with voice recording & close, no bubble)
    await tester.tap(find.byIcon(Icons.chat_bubble_rounded).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('الكابتن مصطفى كريم'), findsWidgets);
    await tester.tap(find.byIcon(Icons.mic_rounded));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.textContaining('/ 00:15'), findsOneWidget);
    await tester.tap(find.text('إرسال'));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.textContaining('رسالة صوتية'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded).first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // Verify redesigned Order Details sheet
    await tester.tap(find.text('تفاصيل الطلب'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('تفاصيل الطلب #JB-4829'), findsOneWidget);
    expect(find.text('الأصناف المطلوبة'), findsOneWidget);
    await tester.tap(find.text('إغلاق'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // Verify Full-Screen Live Google Maps Tracking Page with Jeebli bike marker
    await tester.tap(find.text('تتبع على الخريطة'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('تتبع المندوب مباشرة'), findsOneWidget);
    expect(find.textContaining('تتبع حي'), findsOneWidget);
    expect(find.text('حالة التوصيل المباشرة'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded).last);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Verify automatic stage progression: بالانتظار -> تم التأكيد -> قيد التحضير -> مع المندوب -> تم التوصيل -> auto-moves to السابقة (4) + opens Captain Rating Popup!
    await tester.pump(const Duration(milliseconds: 4600));
    expect(find.text('تم التأكيد'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 5200));
    await tester.pump(const Duration(milliseconds: 7200));
    await tester.pump(const Duration(milliseconds: 2800));
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('تقييم الكابتن'), findsOneWidget);
    await tester.tap(find.text('إرسال تقييم الكابتن'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('الطلبات الحالية (0)'), findsOneWidget);
    expect(find.text('السابقة (4)'), findsOneWidget);

    // Open full-screen PastOrderDetailScreen by tapping first past order card («برغر لاند»)
    await tester.tap(find.text('برغر لاند').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('إغلاق'), findsOneWidget);
    expect(find.text('عنوان العميل'), findsOneWidget);
    expect(find.text('الدعم'), findsOneWidget);
    expect(find.text('اطلب مجدداً'), findsOneWidget);
    expect(find.text('تقييم الطلب'), findsWidgets);
    expect(find.text('تقييم الكابتن'), findsOneWidget);
    expect(find.text('طلبك'), findsOneWidget);
    expect(find.text('المجموع الجزئي'), findsOneWidget);
    expect(find.text('تكلفة التوصيل'), findsOneWidget);
    expect(find.text('رسوم الخدمة'), findsOneWidget);
    expect(find.text('دفع عبر'), findsOneWidget);
    await tester.tap(find.text('إغلاق'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open upgraded «تقييم الطلب» sheet on first past order & submit
    await tester.tap(find.text('تقييم الطلب').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('ما الذي أعجبك في الطلب؟'), findsOneWidget);
    await tester.tap(find.text('إرسال التقييم'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    await tester.tap(find.text('حسابي').first);
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('أحمد العراقي'), findsOneWidget);

    // Open «الملف الشخصي» via icon-only button -> verify all 3 cards and fields -> back
    await tester.tap(find.byTooltip('الملف الشخصي'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('بيانات العميل'), findsOneWidget);
    expect(find.text('الاسم الأول'), findsOneWidget);
    expect(find.text('اسم العائلة'), findsOneWidget);
    expect(find.text('اللقب'), findsOneWidget);
    expect(find.text('تاريخ الميلاد'), findsOneWidget);
    expect(find.text('تحديد الجنس'), findsOneWidget);
    expect(find.text('ارتباط الحسابات'), findsOneWidget);
    expect(find.text('ربط فيسبوك'), findsOneWidget);
    expect(find.text('ربط كوكل'), findsOneWidget);
    expect(find.text('ربط رقم الهاتف'), findsOneWidget);
    expect(find.text('تغيير كلمة المرور'), findsOneWidget);
    expect(find.text('حذف الحساب'), findsOneWidget);
    // Test «ربط» Facebook -> links -> «تغيير» opens «تغيير الربط» / «إلغاء الربط»
    await tester.ensureVisible(find.text('ربط').first);
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('ربط').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('المتابعة وربط فيسبوك'), findsOneWidget);
    await tester.tap(find.text('المتابعة وربط فيسبوك'));
    await tester.pump(const Duration(milliseconds: 600));
    // Now tap «تغيير» on linked account -> verify «تغيير الربط» & «إلغاء الربط»
    await tester.tap(find.text('تغيير').last);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('تغيير الربط'), findsOneWidget);
    expect(find.text('إلغاء الربط'), findsOneWidget);
    // Tap «تغيير الربط» on Phone -> verify WhatsApp OTP popup
    await tester.tap(find.text('تغيير الربط'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('إضافة وربط رقم الهاتف'), findsOneWidget);
    await tester.tap(find.text('إرسال كود التحقق عبر واتساب'));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.text('كود التحقق عبر واتساب'), findsOneWidget);
    await tester.enterText(find.byType(TextField).last, '4829');
    await tester.tap(find.text('تأكيد وربط الرقم'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open «إدارة العضوية» via icon-only button below Profile -> verify perks, Join Us, Transactions & expiry -> back
    await tester.tap(find.byTooltip('إدارة العضوية'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('إدارة العضوية'), findsOneWidget);
    expect(find.text('انضم إلينا'), findsOneWidget);
    expect(find.text('سجل المعاملات'), findsOneWidget);
    expect(find.textContaining('تاريخ انتهاء الاشتراك'), findsOneWidget);
    expect(find.text('مزايا التوصيل والعضوية'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Test redesigned «شحن الرصيد +» sheet (single amount field + زين كاش & تحويل مباشر ONLY) -> Direct Transfer Support Chat
    await tester.tap(find.text('شحن الرصيد +'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('شحن محفظة جيبلي'), findsOneWidget);
    expect(find.text('أدخل مبلغ الشحن'), findsOneWidget);
    expect(find.text('زين كاش'), findsOneWidget);
    expect(find.text('تحويل مباشر'), findsOneWidget);
    expect(find.text('كي كارد'), findsNothing);
    expect(find.text('بطاقة ائتمان'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '15000');
    await tester.tap(find.text('تحويل مباشر'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('تأكيد الشحن'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('فريق دعم منصة جيبلي'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open full-screen «عناوين التوصيل» page -> verify «إضافة عنوان جديد» & «العناوين المسجلة» -> back
    await tester.tap(find.text('عناوين التوصيل'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('إضافة عنوان جديد'), findsOneWidget);
    expect(find.text('العناوين المسجلة'), findsOneWidget);
    expect(find.text('المنزل'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open full-screen «المفضلة» page -> verify categories & saved items -> back
    await tester.tap(find.text('المفضلة'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('المفضلة'), findsWidgets);
    expect(find.textContaining('المطاعم ('), findsOneWidget);
    expect(find.textContaining('المتاجر والأسواق ('), findsOneWidget);
    expect(find.textContaining('الأكلات والمنتجات ('), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open «طرق الدفع» sheet -> select «عن طريق محفظة جيبلي» -> tap «حفظ»
    await tester.tap(find.text('طرق الدفع'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('اختيار طريقة الدفع'), findsOneWidget);
    expect(find.text('نقداً عند الاستلام'), findsWidgets);
    expect(find.text('عن طريق محفظة جيبلي'), findsOneWidget);
    await tester.tap(find.text('عن طريق محفظة جيبلي'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('حفظ'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // Open «لغة التطبيق» -> switch to English -> verify live English UI -> switch back to Arabic
    await tester.ensureVisible(find.text('لغة التطبيق'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('لغة التطبيق'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('English'), findsOneWidget);
    await tester.tap(find.text('English'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('Save'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('App Language'), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('Account'), findsOneWidget);

    // Verify ProfileScreen is fully translated in English mode (via icon-only button)
    await tester.ensureVisible(find.byTooltip('Profile'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.byTooltip('Profile'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('Customer Information'), findsOneWidget);
    expect(find.text('Linked Accounts'), findsOneWidget);
    expect(find.text('Link Facebook'), findsOneWidget);
    expect(find.text('Link Google'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Verify WalletTopUpSheet is fully translated in English mode
    await tester.ensureVisible(find.text('Top Up +'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('Top Up +'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Top Up Jeebli Wallet'), findsOneWidget);
    expect(find.text('Enter Top-Up Amount'), findsOneWidget);
    expect(find.text('ZainCash'), findsOneWidget);
    expect(find.text('Direct Transfer'), findsOneWidget);
    expect(find.text('Confirm Top-Up'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    // Verify FavoritesScreen is fully translated in English mode
    await tester.ensureVisible(find.text('Favorites'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('Favorites'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('Favorites'), findsWidgets);
    expect(find.textContaining('Restaurants ('), findsOneWidget);
    expect(find.textContaining('Stores & Markets ('), findsOneWidget);
    expect(find.textContaining('Dishes & Products ('), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Switch back to Arabic
    await tester.ensureVisible(find.text('App Language'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('App Language'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(find.text('العربية').first);
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('حفظ'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('لغة التطبيق'), findsOneWidget);

    // Open «دعوة الأصدقاء» -> verify «دعوة صديق», code & copy -> tap «دعوة صديق» -> back
    await tester.ensureVisible(find.text('دعوة الأصدقاء'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('دعوة الأصدقاء'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('دعوة صديق'), findsOneWidget);
    expect(find.text('JEEBLI-AHM26'), findsOneWidget);
    expect(find.text('نسخ'), findsOneWidget);
    await tester.tap(find.text('دعوة صديق'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open «الأسئلة المتكررة» -> verify sections & questions -> back
    await tester.ensureVisible(find.text('الأسئلة المتكررة'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('الأسئلة المتكررة'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('الأسئلة المتكررة'), findsWidgets);
    expect(find.text('معلومات عامة عن جيبلي'), findsWidgets);
    expect(find.text('ما هي خدمة جيبلي؟'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();

    // Open «القوانين» -> verify «سياسة الخصوصية» & «الشروط وأحكام الاستخدام» -> sub-items -> back
    await tester.ensureVisible(find.text('القوانين'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('القوانين'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('سياسة الخصوصية'), findsOneWidget);
    expect(find.text('الشروط وأحكام الاستخدام'), findsOneWidget);
    await tester.tap(find.text('الشروط وأحكام الاستخدام'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('الشروط والاستخدام العامة'), findsOneWidget);
    expect(find.text('شروط استخدام خدمة الرصيد جيبلي'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded).last);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 550));
    await tester.pump();
    await tester.tap(find.byIcon(Icons.arrow_back_rounded).last);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 550));
    await tester.pump();

    // Open «عن تطبيق جيبلي» -> verify release info, social links & copyright -> back
    await tester.ensureVisible(find.text('عن تطبيق جيبلي'));
    await tester.pump(const Duration(milliseconds: 200));
    await tester.tap(find.text('عن تطبيق جيبلي'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('رقم الإصدار'), findsOneWidget);
    expect(find.text('تاريخ الإصدار'), findsOneWidget);
    await tester.drag(find.byType(ListView).last, const Offset(0, -450));
    await tester.pump(const Duration(milliseconds: 250));
    expect(find.text('فيسبوك'), findsOneWidget);
    expect(find.textContaining('جميع الحقوق محفوظة لدى منصة جيبلي للتوصيل السريع'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 550));
    await tester.pump();

    // 8. Tap center «سلة المشتريات» button -> CartScreen -> CheckoutScreen
    await tester.tap(find.text('سلة\nالمشتريات'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('سلة المشتريات'), findsOneWidget);
    expect(find.text('مطعم النخيل العراقي'), findsOneWidget);
    expect(find.text('المجموع الجزئي'), findsOneWidget);
    expect(find.text('أضف المزيد'), findsOneWidget);
    expect(find.text('إتمام الشراء'), findsOneWidget);

    await tester.tap(find.text('إتمام الشراء'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('وقت طلبك'), findsOneWidget);
    expect(find.text('الآن'), findsOneWidget);
    expect(find.text('توصيل بغير وقت'), findsOneWidget);
    expect(find.text('عنوان طلبك'), findsOneWidget);
    expect(find.text('تفاصيل الطلب'), findsOneWidget);
    expect(find.text('طريقة الدفع'), findsOneWidget);
    expect(find.text('الدفع عن طريق محفظة جيبلي'), findsOneWidget);
    expect(find.text('المجموع الكلي'), findsOneWidget);

    // Open «توصيل بغير وقت» schedule sheet -> verify اليوم / غداً / تحديد تاريخ ووقت
    await tester.tap(find.text('توصيل بغير وقت'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('حدد موعد التوصيل'), findsOneWidget);
    expect(find.text('اليوم'), findsOneWidget);
    expect(find.text('غداً'), findsOneWidget);
    expect(find.text('تحديد تاريخ ووقت'), findsOneWidget);
    await tester.tap(find.text('تأكيد موعد التوصيل'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
  });

  testWidgets('English mode translates all 4 main tabs with zero leftover Arabic', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(1080, 2436);
    tester.view.devicePixelRatio = 2.75;
    tester.view.padding = const FakeViewPadding(top: 99, bottom: 132);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPadding);

    JeebliLocale.instance.setLanguage('en');
    addTearDown(() => JeebliLocale.instance.setLanguage('ar'));

    await tester.pumpWidget(
      MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: JeebliTheme.lightTheme,
        builder: (context, child) => Directionality(
          textDirection: TextDirection.ltr,
          child: child ?? const SizedBox(),
        ),
        home: const CustomerMainScreen(),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    final arabicRe = RegExp(r'[\u0600-\u06FF]');
    List<String> findLeftoverArabic() {
      final found = <String>[];
      for (final element in find.byType(Text).evaluate()) {
        final widget = element.widget as Text;
        final data = widget.data ?? '';
        if (arabicRe.hasMatch(data)) {
          found.add(data);
        }
      }
      return found;
    }

    // Tab 0: Home
    expect(findLeftoverArabic(), isEmpty, reason: 'Home tab has leftover Arabic in EN mode');

    // Tab 1: Offers
    await tester.tap(find.text('Offers'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(findLeftoverArabic(), isEmpty, reason: 'Offers tab has leftover Arabic in EN mode');

    // Tab 2: Orders
    await tester.tap(find.text('Orders'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(findLeftoverArabic(), isEmpty, reason: 'Orders tab has leftover Arabic in EN mode');

    // Tab 3: Account
    await tester.tap(find.text('Account'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));
    expect(findLeftoverArabic(), isEmpty, reason: 'Account tab has leftover Arabic in EN mode');
  });

  testWidgets('Auth Login, Sign-in-With modal (FACEBOOK/GOOGLE), and Sign-Up screen work cleanly', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(1080, 2436);
    tester.view.devicePixelRatio = 2.75;
    tester.view.padding = const FakeViewPadding(top: 99, bottom: 132);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPadding);

    JeebliLocale.instance.setLanguage('ar');
    await tester.pumpWidget(
      MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: JeebliTheme.lightTheme,
        builder: (context, child) => Directionality(
          textDirection: TextDirection.rtl,
          child: child ?? const SizedBox(),
        ),
        home: const AuthLoginScreen(),
      ),
    );
    await tester.pump(const Duration(milliseconds: 300));

    // Verify Login Screen elements
    expect(find.text('تسجيل الدخول'), findsWidgets);
    expect(find.text('تسجيل بواسطة'), findsOneWidget);
    expect(find.text('إنشاء حساب'), findsOneWidget);

    // Open «تسجيل بواسطة» modal -> verify FACEBOOK & GOOGLE in UPPERCASE
    await tester.tap(find.text('تسجيل بواسطة'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('الدخول عبر FACEBOOK'), findsOneWidget);
    expect(find.text('الدخول عبر GOOGLE'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close_rounded));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 350));

    // Open «إنشاء حساب» screen -> verify fields, terms checkbox, CTA, and FACEBOOK/GOOGLE
    await tester.tap(find.text('إنشاء حساب'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));
    expect(find.text('البريد الإلكتروني أو رقم الهاتف'), findsWidgets);
    expect(find.text('كلمة المرور'), findsWidgets);
    expect(find.text('أوافق على الشروط والأحكام وسياسة الخصوصية'), findsOneWidget);
    expect(find.text('تسجيل عبر FACEBOOK'), findsOneWidget);
    expect(find.text('تسجيل عبر GOOGLE'), findsOneWidget);
  });
}
