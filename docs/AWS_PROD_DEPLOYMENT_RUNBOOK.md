# دليل النشر الإنتاجي لمنصة جيبلي (JEEBLI) على AWS (`jeebli-prod`)

هذا الدليل مخصص للنشر الإنتاجي للتجربة المغلقة (Closed Pilot) على خادم **AWS EC2 `jeebli-prod`** (`t3.small` — 2GB RAM + 2GB Swap، Ubuntu 24.04 LTS، `eu-north-1`، Elastic IP: `13.63.29.131`) عبر **AWS Systems Manager (SSM)** فقط، دون SSH عام ودون إنشاء أي موارد AWS إضافية.

---

## 1. معمارية الخدمات وميزانية الذاكرة (2GB RAM + 2GB Swap)

جميع الخدمات تعمل داخل Docker على شبكة داخلية معزولة (`jeebli_internal`)، ولا يُكشف للإنترنت إلا المنفذان `80` و`443` عبر `reverse_proxy` (Caddy):

| الخدمة | الحاوية | حد الذاكرة (`mem_limit`) | الشبكة / المنافذ |
| :--- | :--- | :---: | :--- |
| PostgreSQL 16 | `jeebli_prod_postgres` | `320m` | داخلية فقط (`5432` غير مكشوف) |
| Redis 7 | `jeebli_prod_redis` | `128m` | داخلية فقط (`6379` غير مكشوف) |
| Django API (Gunicorn) | `jeebli_prod_backend` | `450m` | داخلية فقط (`8000` غير مكشوف) |
| Celery Worker | `jeebli_prod_worker` | `256m` | داخلية فقط |
| Celery Beat (Scheduler) | `jeebli_prod_scheduler` | `160m` | داخلية فقط |
| Admin UI + بوابة المطعم | `jeebli_prod_web` | `64m` | داخلية فقط (`8080` غير مكشوف) |
| Reverse Proxy (Caddy 2) | `jeebli_prod_proxy` | `96m` | `0.0.0.0:80`, `0.0.0.0:443`, `127.0.0.1:8080` (محلي فقط) |
| **الإجمالي الأقصى للحاويات** | — | **`1474m`** | يترك ~570MB لنظام Ubuntu + Docker + SSM مع 2GB Swap |

- **تدوير السجلات:** كل حاوية مضبوطة بـ `json-file` (`max-size: 10m`, `max-file: 5`, `compress: true`).
- **الخصوصية في السجلات:** Django يستخدم `PrivacyRedactingJSONFormatter` لتنقيح التوكنات وأرقام الهواتف والإحداثيات الدقيقة تلقائياً.

---

## 2. المرحلة الأولى — التنفيذ عبر AWS Systems Manager

### الخطوة 1: فتح جلسة SSM على الخادم `jeebli-prod`
من **AWS Console** → **Systems Manager** → **Fleet Manager / Session Manager** → اختر `jeebli-prod` → **Start session**، ثم نفّذ:

```bash
sudo -i
mkdir -p /opt/jeebli
cd /opt/jeebli
```

انقل الكود إلى `/opt/jeebli` (عبر `git clone` من مستودعك الخاص، أو بسحب التحديثات إذا كان المستودع موجوداً مسبقاً):
```bash
# مثال في حال كان المستودع مستنسخاً مسبقاً:
cd /opt/jeebli && git pull
# اجعل سكربتات الإنتاج قابلة للتنفيذ:
chmod +x scripts/prod/*.sh
```

### الخطوة 2: توليد `.env.prod` ومفتاح تشفير النسخ الاحتياطي على الخادم نفسه
```bash
bash scripts/prod/generate-env-prod.sh
```
- يولّد كلمات مرور قوية عشوائية (`DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `PAYMENT_WEBHOOK_SECRET`) في `.env.prod` بصلاحية `0600`.
- يولّد مفتاح تشفير النسخ الاحتياطي في `/etc/jeebli/backup.key` بصلاحية `0600`.
- **لا يطبع أي سر على الشاشة.**

### الخطوة 3: تشغيل النشر الإنتاجي للمرحلة الأولى
```bash
bash scripts/prod/deploy-phase1.sh
```
يقوم السكربت تلقائياً بما يلي:
1. التحقق من أن `DJANGO_DEBUG=False`.
2. بناء صور `backend` و`admin_web`.
3. تشغيل `postgres` و`redis` والانتظار حتى يصبحا `healthy`.
4. تنفيذ `migrate --noinput` و`collectstatic --noinput` و`enforce_pilot_scope` (تفعيل COD والمطاعم الشريكة فقط وإطفاء المحفظة والشحن اليدوي وغير الشركاء والمندوب الخاص والدفع الإلكتروني وPush، بدون أي بيانات وهمية).
5. تشغيل كافة الخدمات وضبط مهمة Cron يومية للنسخ الاحتياطي المشفر الساعة `03:15` بتوقيت بغداد مع `logrotate`.

### الخطوة 4: إنشاء حساب الإدارة الأولي (`ADMIN_SUPER`) بأمان
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend \
  python manage.py bootstrap_prod_admin \
    --phone "+9647XXXXXXXXX" \
    --full-name "JEEBLI Super Admin" \
    --mfa-out-file /tmp/admin_mfa.txt
```
- سيطلب منك إدخال كلمة مرور قوية (مخفية تماماً، 12 حرفاً على الأقل) ولن يطبعها أبداً.
- احفظ رمز TOTP MFA من `/tmp/admin_mfa.txt` في تطبيق المصادقة لديك ثم احذف الملف فوراً:
```bash
cat /tmp/admin_mfa.txt
shred -u /tmp/admin_mfa.txt
```

### الخطوة 5: تنفيذ النسخ الاحتياطي المشفر + اختبار الاستعادة الفعلي
```bash
sudo bash scripts/prod/backup-encrypted.sh
sudo bash scripts/prod/test-restore.sh
```
- مكان النسخ المشفر: `/var/backups/jeebli/db/` و`/var/backups/jeebli/media/` (على قرص gp3 المشفر، بتشفير إضافي `AES-256-CBC PBKDF2` مع فحص `SHA-256` والاحتفاظ لآخر 14 يوماً — **بدون إنشاء S3 bucket**).
- `test-restore.sh` يفك تشفير آخر نسخة ويستعيدها فعلياً في قاعدة PostgreSQL مؤقتة نظيفة، يتحقق من الجداول والهجرات وإعدادات النطاق التجريبي، يقيس زمن الاستعادة بالثواني، ثم يحذف القاعدة المؤقتة.

> **ملاحظة حول النسخ الخارجي (Off-site S3):** لم يتم إنشاء أي S3 bucket احتراماً لقاعدة عدم إنشاء موارد AWS إضافية. إذا رغبت لاحقاً بإضافة نسخة خارجية على S3، ننتظر موافقتك الصريحة أولاً.

### الخطوة 6: تشغيل التحقق الداخلي الشامل (بدون تلويث قاعدة الإنتاج)
```bash
bash scripts/prod/verify-prod.sh
```
يتحقق من:
- حالة وصحة جميع الحاويات الـ 7 واستهلاك RAM/Swap والقرص.
- أن المنفذ العام `13.63.29.131:80` يعرض `/health/live/` فقط (`200`) ويعيد `404` لكل من `/`, `/admin/`, `/api/docs/`, `/api/schema/`, `/health/ready/`, `/restaurant-portal`.
- جاهزية `/health/ready/` داخلياً (`database: connected`, `queue_cache: connected`, `scheduler_stale: false`, `fcm_configured: false`).
- استجابة `celery_worker` و`celery_beat`.
- اختبار طلبيات داخل `transaction.atomic()` يُلغى تلقائياً (`set_rollback(True)`):
  - نجاح طلب COD لمطعم شريك + منع التكرار عبر `Idempotency-Key`.
  - رفض الدفع بالمحفظة، الشحن اليدوي، غير الشركاء، المندوب الخاص، والدفع الإلكتروني.

### الخطوة 7: الوصول الآمن للوحة الإدارة وبوابة المطعم في المرحلة الأولى (SSM Port Forwarding)
من جهازك المحلي (بعد تسجيل دخولك المصرّح به في AWS CLI):
```bash
aws ssm start-session \
  --region eu-north-1 \
  --target <INSTANCE_ID_OF_JEEBLI_PROD> \
  --document-name AWS-StartPortForwardingSession \
  --parameters '{"portNumber":["8080"],"localPortNumber":["8080"]}'
```
ثم افتح في متصفحك المحلي:
- **لوحة الإدارة:** `http://127.0.0.1:8080/`
- **بوابة المطعم:** `http://127.0.0.1:8080/restaurant-portal`
- **فحص الجاهزية الداخلي:** `http://127.0.0.1:8080/health/ready/`

---

## 3. المرحلة الثانية — بعد تسجيل النطاق `jeebli.iq`

1. أنشئ سجلات `DNS A` التالية نحو الـ IP الثابت `13.63.29.131`:
   - `api.jeebli.iq` → `13.63.29.131`
   - `admin.jeebli.iq` → `13.63.29.131`
   - `portal.jeebli.iq` → `13.63.29.131`
2. بعد انتشار DNS، نفّذ عبر SSM على الخادم:
   ```bash
   cd /opt/jeebli
   bash scripts/prod/deploy-phase2-domain.sh
   ```
   سيقوم السكربت بالتحقق من DNS، تحديث `ALLOWED_HOSTS` و`CORS` و`CSRF_TRUSTED_ORIGINS` وتفعيل `SECURE_SSL_REDIRECT=True` و`Caddyfile.phase2` لإصدار شهادات Let's Encrypt وتجديدها تلقائياً مع ترويسات `HSTS`, `CSP`, `Permissions-Policy` وحجب `/admin/`, `/api/docs/`, `/api/schema/` عن العامة.
3. بعد نجاح HTTPS، حدّث `API_BASE_URL` في نسخ Release لتطبيقات Flutter إلى `https://api.jeebli.iq/api/v1` ونفّذ طلب COD حقيقي كامل (عميل → مطعم شريك → مندوب → تسليم بإثبات → ترحيل مالي) مع اختبار انقطاع الشبكة وعدم تكرار الطلب عبر `Idempotency-Key`.
