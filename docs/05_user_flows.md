# تدفقات الاستخدام ودورة الطلب — منصة جيبلي (JEEBLI)

توثّق هذه الوثيقة آلة الحالات الموحدة للطلبات (`Order State Machine`) وتدفقات التفاعل الرئيسية بين العميل والمندوب والتاجر والإدارة والخلفية.

---

## 1. آلة حالات الطلب الموحدة (Order State Machine)

تُمنع الانتقالات العشوائية؛ كل انتقال يتحقق من الصلاحية والدور والحالة السابقة ويُوثّق في `OrderStatusHistory`.

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> CREATED : "تأكيد إرسال الطلب"

    CREATED --> PENDING_MERCHANT : "مسار (أ) متجر مشترك"
    CREATED --> SEARCHING_RIDER : "مسار (ب) أو (ج) مندوب مباشر"

    PENDING_MERCHANT --> MERCHANT_ACCEPTED : "قبول التاجر"
    PENDING_MERCHANT --> CANCELLED : "رفض التاجر مع سبب / إلغاء"

    MERCHANT_ACCEPTED --> PREPARING : "بدء التجهيز"
    PREPARING --> READY_FOR_PICKUP : "جاهز للاستلام"
    READY_FOR_PICKUP --> SEARCHING_RIDER : "طرح للمندوبين"

    SEARCHING_RIDER --> RIDER_ASSIGNED : "قفل وقبول مندوب واحد ذرياً"
    SEARCHING_RIDER --> CANCELLED : "انتهاء المهلة أو إلغاء العميل"

    RIDER_ASSIGNED --> EN_ROUTE_TO_PICKUP : "توجه للاستلام / الشراء"
    EN_ROUTE_TO_PICKUP --> ARRIVED_AT_PICKUP : "وصول لنقطة الاستلام"
    ARRIVED_AT_PICKUP --> PICKED_UP : "استلام الطلب / إرفاق إيصال الشراء"
    PICKED_UP --> EN_ROUTE_TO_CUSTOMER : "في الطريق للعميل"
    EN_ROUTE_TO_CUSTOMER --> DELIVERED : "إثبات التسليم (OTP/صورة/توقيع)"
    DELIVERED --> COMPLETED : "اعتماد الإغلاق واحتساب العمولة"

    RIDER_ASSIGNED --> FAILED : "تعذر التنفيذ"
    EN_ROUTE_TO_PICKUP --> CANCELLED : "إلغاء وفق السياسة"
    EN_ROUTE_TO_CUSTOMER --> FAILED : "تعذر التسليم للعميل"
    DELIVERED --> DISPUTED : "فتح نزاع"
    FAILED --> DISPUTED : "تحويل للنزاعات"
```

---

## 2. تدفق المصادقة (OTP + MFA)

```mermaid
sequenceDiagram
    actor U as "المستخدم (عميل/مندوب/تاجر)"
    participant App as "تطبيق Flutter"
    participant API as "Django REST API"
    participant SMS as "محول SMS OTP"
    participant DB as "PostgreSQL"

    U->>App: "إدخال رقم الهاتف وطلب رمز التحقق"
    App->>API: "POST /api/v1/auth/otp/request"
    API->>DB: "تخزين OTPRequests (otp_hash + expiry)"
    API->>SMS: "إرسال الرمز عبر Celery/Provider"
    API-->>App: "200 OK (مرجع الطلب ومدة الانتظار)"
    U->>App: "إدخال الرمز (6 أرقام)"
    App->>API: "POST /api/v1/auth/otp/verify"
    API->>DB: "التحقق من otp_hash وعدد المحاولات"
    API->>DB: "إنشاء UserSessions"
    API-->>App: "200 OK (Access JWT + Refresh Token + الدور)"
```

> **ملاحظة للأمن:** بالنسبة لحسابات الإدارة في `admin-web`، يتبع تسجيل الدخول بكلمة المرور خطوة إجبارية للتحقق عبر `TOTP MFA` قبل منح صلاحيات الجلسة الإدارية.

---

## 3. المسار (أ): طلب متجر أو مطعم مشترك

```mermaid
sequenceDiagram
    actor C as "العميل"
    actor M as "التاجر"
    actor R as "المندوب"
    participant API as "النظام الخلفي (Orders/Dispatch/Wallets)"
    participant WS as "Django Channels"

    C->>API: "إنشاء الطلب (Idempotency-Key + حفظ pricing_rule_snapshot)"
    API->>M: "إشعار + بث WS لطلب جديد"
    M->>API: "قبول الطلب وتحديد وقت التحضير"
    API-->>WS: "تحديث الحالة -> PREPARING ثم READY_FOR_PICKUP"
    API->>R: "عرض الطلب للمندوبين المؤهلين مع مهلة زمنية"
    R->>API: "POST /dispatch/offers/{id}/accept"
    Note over API: "قفل صف الطلب + قيد التفرد الجزئي لمنع التعيين المزدوج"
    API-->>WS: "إغلاق العرض للبقية وبث RIDER_ASSIGNED"
    R->>API: "تحديث الحالات + بث الموقع النشط"
    R->>API: "تأكيد التسليم (DeliveryProof)"
    Note over API: "معاملة ذرية: قيد عمولة واحدة في WalletLedger + مستحق التاجر"
```

---

## 4. المساران (ب) و(ج): طلب مندوب خاص أو شراء من متجر غير مشترك

```mermaid
sequenceDiagram
    actor C as "العميل"
    actor R as "المندوب"
    participant API as "Orders & Messaging API"
    participant WS as "WebSocket Chat"

    C->>API: "إرسال طلب (وصف المهمة أو قائمة المشتريات + صور مرجعية + ميزانية اختيارية)"
    API->>R: "عرض تفاصيل الطلب المقدرة قبل القبول"
    R->>API: "قبول الطلب (قفل فوري لمنع قبول ثانٍ)"
    API->>API: "تفعيل المحادثة الآمنة المرتبطة بالطلب"
    C<<->>WS: "تبادل التفاصيل الإضافية والصور والتسجيلات الصوتية"
    R->>API: "في المسار (ج): رفع صورة إيصال الشراء + القيمة الفعلية"
    R->>API: "تسليم الطلب مع إثبات التسليم"
    API->>API: "تسوية الأجرة والعمولة مرة واحدة في WalletLedger"
```

---

## 5. تدفق اشتراك المندوب وشحن المحفظة

```mermaid
sequenceDiagram
    actor R as "المندوب"
    actor Admin as "المالية / الإدارة"
    participant API as "Billing & Wallets API"
    participant Ledger as "WalletLedger"

    R->>API: "تسجيل الحساب ورفع المستمسكات"
    Admin->>API: "مراجعة واعتماد الحساب (ACTIVE)"
    R->>API: "استعراض الباقات (25k / 50k / 75k IQD) وشروطها"
    R->>API: "اختيار الباقة ودفع الاشتراك (بوابة دفع أو إيصال)"
    API->>API: "تفعيل الاشتراك وفق requires_wallet_topup و charges_order_commission"
    R->>API: "طلب شحن محفظة (بوابة دفع أو رفع إيصال تحويل)"
    alt "شحن عبر بوابة دفع"
        API->>Ledger: "قيد TOPUP بعد تأكيد Webhook + idempotency_key"
    else "تحويل يدوي بإيصال"
        Admin->>API: "مراجعة واعتماد الشحن + سجل تدقيق"
        API->>Ledger: "قيد TOPUP وتحديث الرصيد المتاح"
    end
```

---

## 6. تدفق الإلغاء والاسترداد والنزاعات

```mermaid
sequenceDiagram
    actor U as "العميل / التاجر / المندوب"
    actor Admin as "فريق الدعم / المالية"
    participant API as "Orders, Support & Wallets"

    U->>API: "طلب إلغاء مع سبب أو فتح شكوى/نزاع"
    API->>API: "التحقق من المرحلة الحالية للطلب وسياسة الإلغاء"
    alt "إلغاء تلقائي قبل التجهيز/الاستلام"
        API->>API: "تسجيل Cancellations + إعادة حجز/استرداد تلقائي"
    else "إلغاء متأخر أو نزاع مالي"
        API->>Admin: "إنشاء تذكرة Dispute للتدقيق"
        Admin->>API: "اعتماد قرار التسوية أو الاسترداد الجزئي/الكلي"
        API->>API: "تسجيل قيد REFUND/ADJUSTMENT في WalletLedger + AdminAuditLogs"
    end
```
