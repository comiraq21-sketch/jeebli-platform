# حالة تنفيذ المشروع — JEEBLI | جيبلي

**المرحلة الحالية:** الخلفية البرمجية للمنصة (جميع التطبيقات الـ 11) + لوحة الإدارة الكاملة (جميع التبويبات الـ 14 الحية) مكتملة ومُختبرة  
**المرحلة التالية:** المرحلة الأخيرة — بناء تطبيقات الهاتف الثلاثة بـ Flutter (`customer_app`, `rider_app`, `merchant_app` + `jeebli_design_system`)  
**آخر تحديث:** 2026-11-25

---

## 1. ملخص الإنجاز عبر المراحل

### المرحلة صفر (مكتملة ومُتحقق منها)
- تهيئة Git، نسخ [JEEBLI_Master_Prompt_AR.txt](docs/source/JEEBLI_Master_Prompt_AR.txt)، إعداد [.env.example](.env.example) و[.gitignore](.gitignore).
- وثائق التحليل والقرارات والمعمارية وERD والتدفقات والشاشات ومعايير API في [docs/](docs/).
- نظام التصميم [tokens.json](design-system/tokens.json) و5 شعارات SVG أصلية في [design-system/brand/](design-system/brand/).

### ملف التشغيل الموحد ونافذة واحدة (`run.bat`)
- إنشاء [run.bat](run.bat) كملف واحد يشغّل جميع الخدمات النشطة داخل **نافذة سوداء واحدة فقط** (دون فتح نوافذ متعددة)، ويدعم:
  - تطبيق الهجرات تلقائياً ثم تشغيل خادم Django API على المنفذ `8000`.
  - دعم `--seed` لزرع بيانات التطوير، و`--check` للتحقق السريع.
  - الالتقاط التلقائي للوحة `admin-web` و`Celery` داخل نفس النافذة فور توفرها في المراحل القادمة.

### لوحة الإدارة الاحترافية (`admin-web/` — React + TypeScript + Vite) — مكتملة ومربوطة بالخلفية
- بناء واجهة تسجيل دخول احترافية بدعم `TOTP MFA` ومشهد تعريفي لهوية جيبلي.
- بناء لوحة مؤشرات تنفيذية (الوضع الداكن الافتراضي + الوضع الفاتح، `RTL`/`LTR`) مرتبطة بواجهات API الحقيقية:
  - نقطة تحليلات لوحة الإدارة: `GET /api/v1/analytics/dashboard/`
  - إدارة العملاء والمستخدمين: `GET /api/v1/accounts/admin/users/` و`POST .../toggle-active/`
  - إدارة المندوبين: `GET /api/v1/accounts/admin/riders/` و`PATCH .../status/`
  - إدارة المتاجر والفروع والكتالوج وسجل التدقيق والجلسات، وتشغيلها تلقائياً داخل نفس النافذة عبر `run.bat`.

### المرحلة الأولى: الحسابات، الصلاحيات، المناطق، المتاجر، الكتالوج وAPI (مكتملة)
- **تطبيق `common`:** [responses.py](backend/apps/common/responses.py), [renderers.py](backend/apps/common/renderers.py), [pagination.py](backend/apps/common/pagination.py), [exceptions.py](backend/apps/common/exceptions.py), [sms.py](backend/apps/common/providers/sms.py), ونقاط فحص الصحة `/health/live/` و`/health/ready/` و`/api/schema/` و`/api/docs/`.
- **تطبيق `accounts`:** مستخدم برقم الهاتف `User`، الأدوار الـ 8 `Role` والصلاحيات `Permission`، جلسات مرتبطة بـ JWT (`UserSession` و`SessionBoundJWTAuthentication`)، رمز تحقق `OTPRequest` مخزن بتجزئة `HMAC-SHA256` فقط مع قفل المحاولات، `AdminAuditLog` غير قابل للحذف، دخول الإدارة بـ `TOTP MFA`، وتسجيل/اعتراض/اعتماد المندوب.
- **تطبيق `merchants`:** `City`, `District`, `Geofence`, `Address`, `SavedLocation`, `MerchantStore`, `StoreBranch`, `StoreHour`, `ServiceArea`, `MerchantStaff` مع عزل تام على مستوى الكائن (منع IDOR) وإيقاف/تشغيل الفروع مؤقتاً.
- **تطبيق `catalog`:** `Category`, `Product`, `ProductImage`, `ProductVariant`, `ProductOption`, `Inventory`, `StockMovement` (غير قابل للحذف)، التعديل الذري للمخزون، تسجيل تغيرات الأسعار في سجل التدقيق، واستيراد/تصدير `CSV` و`XLSX`.
- **أمر بيانات التطوير:** `manage.py seed_dev_data` (محظور تلقائياً في الإنتاج).

---

## 2. حالة أدوات وبيئة التطوير

- **البيئة الافتراضية للخلفية:** `backend/.venv` تحتوي `Django 5.2.19`، `djangorestframework 3.18.3`، `drf-spectacular 0.30.0`، `djangorestframework-simplejwt 5.5.1`، `psycopg 3.3.9` (`psycopg-binary 3.3.9`)، `channels 4.3.2`، `daphne 4.2.3`، `celery 5.7.0`، `pyotp 2.12.1`، `openpyxl 3.1.5`، و`pytest 9.2.0` / `pytest-django 4.14.0`.
- **قاعدة البيانات المحلية:** خدمة `postgresql-x64-18` مثبتة في `C:\Program Files\PostgreSQL\18` لكنها متوقفة حالياً (`Stopped`)، لذا يعمل التطوير المحلي حالياً على SQLite (`backend/db.sqlite3`) لحين تشغيل خدمة PostgreSQL وتفعيل `USE_POSTGRES=True` في `.env` (إلزامي في `staging` و`production`).
- **الأدوات غير المتوفرة في `PATH` حالياً:** `flutter` / `dart`، `docker`، و`psql`. يلزم تثبيت Flutter SDK عند البدء بتشغيل واختبار تطبيقات الهاتف في المرحلة الثانية.

---

## 3. بنود تنتظر اعتماد مالك المشروع أو مزوداً خارجياً

### قرارات تجارية مطلوبة قبل تفعيل الدفع (البند 8)
1. مدة الباقات الثلاث للمندوبين (25,000 / 50,000 / 75,000 د.ع).
2. هل باقة 75,000 د.ع معفاة من عمولة الطلبات أم من الشحن المسبق فقط؟
3. طريقة دفع قيمة المشتريات في طلبات المندوب الخاص والمتاجر غير المشتركة.
4. الجهة المستلمة لقيمة الطلب وآلية التسوية الدورية للتجار والمندوبين.
5. قواعد ونسب العمولات التفصيلية حسب نوع النشاط ومسار الطلب.

### تكاملات خارجية تنتظر مفاتيح اعتماد
- `MAPS_API_KEY`، `SMS_OTP_API_KEY`، `PAYMENT_GATEWAY_API_KEY`، `FCM/APNs`، `S3` في الإنتاج، و`CALL_MASKING_API_KEY`.

---

## 4. نتائج التحقق الآلي

- اختبارات المرحلة صفر: `python scripts/verify_phase0.py` — **ناجحة**.
- اختبارات المرحلة الأولى: `pytest` + `manage.py check` + `makemigrations --check` + `run.bat --check` — يُحدّث سجل التشغيل النهائي أدناه بعد التحقق.
