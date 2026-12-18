# مخطط قاعدة البيانات والكيانات — منصة جيبلي (JEEBLI)

توثّق هذه الوثيقة التصميم العلائقي المطبّع (Normalized Relational Schema) لقاعدة بيانات **PostgreSQL**، شاملاً جميع الكيانات المذكورة في البند 12 من الوثيقة المرجعية مع المفاتيح الأساسية والخارجية وقيود التفرد والفهارس وسياسات الاحتفاظ.

> **قواعد التصميم العامة:**
> - المفتاح الأساسي لجميع الجداول الرئيسية هو `UUID` (`id`).
> - جميع الطوابع الزمنية بتوقيت UTC في قاعدة البيانات (`TIMESTAMPTZ`) وتُعرض افتراضياً بتوقيت `Asia/Baghdad`.
> - جميع المبالغ المالية بالعملة الافتراضية `IQD` كأعداد صحيحة (`BIGINT`) لتجنب أخطاء التقريب العشري.

---

## 1. مخططات العلاقات (Mermaid ERD)

### 1.1 الهوية، الصلاحيات، الجغرافيا، والمتاجر
```mermaid
erDiagram
    Users ||--o{ UserRoles : "has"
    Roles ||--o{ UserRoles : "assigned_to"
    Roles ||--o{ RolePermissions : "grants"
    Permissions ||--o{ RolePermissions : "included_in"
    Users ||--o{ UserSessions : "opens"
    Users ||--o{ OTPRequests : "requests"
    Users ||--o| CustomerProfiles : "has"
    Users ||--o| RiderProfiles : "has"
    Users ||--o| MerchantProfiles : "has"

    Cities ||--o{ Districts : "contains"
    Districts ||--o{ Geofences : "defines"
    Cities ||--o{ Addresses : "located_in"
    Users ||--o{ Addresses : "owns"
    Users ||--o{ SavedLocations : "saves"

    MerchantProfiles ||--o{ MerchantStores : "owns"
    MerchantStores ||--o{ StoreBranches : "operates"
    StoreBranches ||--o{ StoreHours : "has"
    StoreBranches ||--o{ ServiceAreas : "covers"
    MerchantStores ||--o{ MerchantStaff : "employs"
```

### 1.2 الكتالوج، الطلبات، التوزيع، والتواصل
```mermaid
erDiagram
    MerchantStores ||--o{ Categories : "organizes"
    Categories ||--o{ Products : "contains"
    Products ||--o{ ProductImages : "has"
    Products ||--o{ ProductVariants : "has"
    Products ||--o{ ProductOptions : "has"
    StoreBranches ||--o{ Inventory : "tracks"
    Products ||--o{ Inventory : "stocked_in"
    Inventory ||--o{ StockMovements : "logs"

    Users ||--o{ Orders : "places"
    StoreBranches ||--o{ Orders : "receives"
    Orders ||--o{ OrderItems : "contains"
    Orders ||--o{ OrderStatusHistory : "tracks"
    Orders ||--o{ OrderAssignments : "assigns"
    RiderProfiles ||--o{ OrderAssignments : "accepts"
    Orders ||--o{ DeliveryTasks : "requires"
    DeliveryTasks ||--o{ DeliveryProofs : "verified_by"
    Orders ||--o{ Cancellations : "may_have"
    RiderProfiles ||--o{ LocationUpdates : "emits"

    Orders ||--o| Chats : "opens"
    Chats ||--o{ Messages : "contains"
    Messages ||--o{ MessageAttachments : "has"
    Orders ||--o{ Calls : "logs"
```

### 1.3 الاشتراكات، المحافظ، العمولات، المالية، والدعم
```mermaid
erDiagram
    SubscriptionPlans ||--o{ Subscriptions : "defines"
    RiderProfiles ||--o{ Subscriptions : "subscribes"
    Subscriptions ||--o{ SubscriptionPayments : "paid_via"

    Users ||--o{ Wallets : "owns"
    Wallets ||--o{ WalletLedger : "records"
    Orders ||--o{ CommissionEntries : "generates"
    CommissionRules ||--o{ CommissionEntries : "applied_by"

    Orders ||--o{ Payments : "paid_by"
    Payments ||--o{ Refunds : "may_refund"
    Orders ||--o{ Receipts : "issues"
    Wallets ||--o{ Settlements : "settled_in"
    MerchantStores ||--o{ MerchantPayouts : "receives"
    FinancialReconciliation ||--o{ WalletLedger : "audits"

    Coupons ||--o{ Orders : "applied_to"
    Promotions ||--o{ MerchantStores : "boosts"
    CustomerProfiles ||--o| LoyaltyAccounts : "holds"
    LoyaltyAccounts ||--o{ LoyaltyTransactions : "logs"
    Orders ||--o{ Ratings : "rated_with"
    Ratings ||--o| Reviews : "details"

    Users ||--o{ Notifications : "receives"
    Users ||--o{ SupportTickets : "opens"
    Orders ||--o{ Complaints : "about"
    Orders ||--o{ Disputes : "escalates"
    Users ||--o{ AdminAuditLogs : "audited_by"
```

---

## 2. قاموس الكيانات الكامل (جميع الكيانات الـ 62 المطلوبة + الجداول الداعمة)

### 2.1 الحسابات، الصلاحيات، والملفات الشخصية (`accounts`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `Users` | `id (UUID PK)`, `phone (unique)`, `email (nullable unique)`, `password_hash`, `full_name`, `preferred_language (ar/en)`, `is_active`, `mfa_enabled`, `mfa_secret_encrypted`, `created_at` | `UNIQUE(phone)`، فهرس على `phone`, `email` |
| `Roles` | `id`, `code (CUSTOMER, RIDER, MERCHANT_OWNER, MERCHANT_STAFF, ADMIN_SUPER, ADMIN_OPS, ADMIN_FINANCE, ADMIN_SUPPORT)`, `name_ar`, `name_en` | `UNIQUE(code)` |
| `Permissions` | `id`, `code`, `module`, `description_ar`, `description_en` | `UNIQUE(code)` |
| `UserRoles` / `RolePermissions` | جداول ربط مطبّعة بين المستخدمين والأدوار والصلاحيات | `UNIQUE(user_id, role_id)`، `UNIQUE(role_id, permission_id)` |
| `UserSessions` | `id`, `user_id (FK)`, `refresh_token_hash`, `device_id`, `device_platform`, `ip_address`, `revoked_at`, `expires_at` | فهرس على `(user_id, revoked_at)` |
| `OTPRequests` | `id`, `phone`, `purpose`, `otp_hash`, `attempts`, `max_attempts`, `expires_at`, `verified_at`, `created_at` | فهرس على `(phone, created_at)`؛ لا يُخزن الـ OTP كنص مكشوف |
| `CustomerProfiles` | `id`, `user_id (FK unique)`, `default_address_id`, `marketing_opt_in`, `loyalty_tier` | `UNIQUE(user_id)` |
| `RiderProfiles` | `id`, `user_id (FK unique)`, `status (NEW/PENDING_REVIEW/ACTIVE/REJECTED/SUSPENDED)`, `rejection_reason`, `vehicle_type`, `plate_number`, `city_id`, `working_district_ids`, `is_online`, `rating_avg`, `last_seen_at` | `UNIQUE(user_id)`، فهرس مركب `(status, is_online, city_id)` |
| `RiderDocuments` | `id`, `rider_id (FK)`, `doc_type`, `file_key`, `status`, `expires_at`, `reviewed_by`, `review_note` | فهرس على `(rider_id, status)` |
| `MerchantProfiles` | `id`, `user_id (FK unique)`, `business_name`, `status`, `tax_or_license_ref`, `verified_at` | `UNIQUE(user_id)` |

### 2.2 المتاجر، الفروع، والمواقع (`merchants` & `dispatch`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `MerchantStores` | `id`, `merchant_id (FK)`, `store_type (RESTAURANT/MARKET/SUPERMARKET/GROCERY/OTHER)`, `name_ar`, `name_en`, `description_ar`, `logo_key`, `cover_key`, `is_active`, `is_featured`, `rating_avg`, `commission_rule_id` | فهرس على `(store_type, is_active, is_featured)` |
| `StoreBranches` | `id`, `store_id (FK)`, `city_id (FK)`, `district_id (FK)`, `name`, `address_text`, `lat`, `lng`, `prep_time_minutes`, `min_order_iqd`, `is_open_override`, `is_paused` | فهرس مكاني/مركب `(store_id, city_id, is_paused)` |
| `MerchantStaff` | `id`, `store_id (FK)`, `branch_id (FK nullable)`, `user_id (FK)`, `staff_role`, `is_active` | `UNIQUE(store_id, user_id)` |
| `StoreHours` | `id`, `branch_id (FK)`, `day_of_week (0..6)`, `open_time`, `close_time`, `is_closed` | `UNIQUE(branch_id, day_of_week)` |
| `ServiceAreas` | `id`, `branch_id (FK nullable)`, `geofence_id (FK)`, `delivery_fee_override_iqd`, `is_active` | فهرس على `(branch_id, is_active)` |
| `Cities` | `id`, `name_ar`, `name_en`, `governorate_ar`, `is_active` | `UNIQUE(name_en)` |
| `Districts` | `id`, `city_id (FK)`, `name_ar`, `name_en`, `is_active` | فهرس على `(city_id, is_active)` |
| `Geofences` | `id`, `city_id (FK)`, `district_id (FK nullable)`, `name`, `polygon_geojson`, `is_active` | فهرس على `(city_id, is_active)` |
| `Addresses` | `id`, `user_id (FK)`, `city_id (FK)`, `district_id (FK)`, `label`, `street`, `building`, `floor`, `notes`, `lat`, `lng`, `is_default` | فهرس على `(user_id, is_default)` |
| `SavedLocations` | `id`, `user_id (FK)`, `title`, `lat`, `lng`, `formatted_address`, `place_ref` | فهرس على `user_id` |

### 2.3 الكتالوج والمخزون (`catalog`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `Categories` | `id`, `store_id (FK nullable — للتصنيفات العامة أو الخاصة بالمتجر)`, `parent_id (FK nullable)`, `name_ar`, `name_en`, `sort_order`, `is_active` | فهرس على `(store_id, sort_order)` |
| `Products` | `id`, `store_id (FK)`, `category_id (FK)`, `name_ar`, `name_en`, `description_ar`, `sku`, `barcode`, `base_price_iqd`, `sale_price_iqd`, `is_available`, `sort_order` | فهرس على `(store_id, category_id, is_available)` |
| `ProductImages` | `id`, `product_id (FK)`, `image_key`, `is_primary`, `sort_order` | فهرس على `product_id` |
| `ProductVariants` | `id`, `product_id (FK)`, `name_ar`, `name_en`, `sku`, `price_delta_iqd`, `is_available` | فهرس على `product_id` |
| `ProductOptions` | `id`, `product_id (FK)`, `group_name_ar`, `option_name_ar`, `is_required`, `max_select`, `price_delta_iqd`, `is_available` | فهرس على `product_id` |
| `Inventory` | `id`, `branch_id (FK)`, `product_id (FK)`, `variant_id (FK nullable)`, `quantity_on_hand`, `low_stock_threshold`, `track_inventory` | `UNIQUE(branch_id, product_id, variant_id)` |
| `StockMovements` | `id`, `inventory_id (FK)`, `delta`, `reason (ORDER/ADJUSTMENT/IMPORT/RETURN)`, `reference_id`, `actor_user_id (FK)`, `created_at` | سجل غير قابل للتعديل، فهرس على `(inventory_id, created_at)` |

### 2.4 الطلبات والتوزيع والتوصيل (`orders` & `dispatch`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `Orders` | `id`, `order_number (unique)`, `order_type (PARTNER_STORE/PRIVATE_RIDER/NON_PARTNER_PURCHASE)`, `customer_id (FK)`, `branch_id (FK nullable)`, `rider_id (FK nullable)`, `status`, `scheduled_for`, `pickup_address_snapshot`, `dropoff_address_snapshot`, `task_description`, `estimated_budget_iqd`, `subtotal_iqd`, `delivery_fee_iqd`, `discount_iqd`, `service_fee_iqd`, `total_iqd`, `payment_method`, `pricing_rule_snapshot (JSONB)`, `idempotency_key (unique)`, `created_at` | `UNIQUE(order_number)`, `UNIQUE(customer_id, idempotency_key)`, فهرس `(status, created_at)`, `(rider_id, status)`, `(branch_id, status)` |
| `OrderItems` | `id`, `order_id (FK)`, `product_id (FK nullable)`, `variant_id (FK nullable)`, `item_name_snapshot`, `quantity`, `unit_price_iqd`, `options_snapshot (JSONB)`, `notes`, `is_shopping_list_item` | فهرس على `order_id` |
| `OrderStatusHistory` | `id`, `order_id (FK)`, `from_status`, `to_status`, `actor_user_id (FK)`, `actor_role`, `lat`, `lng`, `note`, `created_at` | غير قابل للتعديل، فهرس على `(order_id, created_at)` |
| `OrderAssignments` | `id`, `order_id (FK)`, `rider_id (FK)`, `status (OFFERED/ACCEPTED/REJECTED/EXPIRED/REASSIGNED)`, `offered_at`, `expires_at`, `responded_at` | **فهرس تفرد جزئي:** `UNIQUE(order_id) WHERE status = 'ACCEPTED'` لمنع التعيين المزدوج نهائياً |
| `DeliveryTasks` | `id`, `order_id (FK)`, `task_sequence`, `task_type (PURCHASE/PICKUP/DROPOFF)`, `lat`, `lng`, `address_text`, `status`, `completed_at` | فهرس على `(order_id, task_sequence)` |
| `DeliveryProofs` | `id`, `delivery_task_id (FK)`, `proof_type (OTP/PHOTO/SIGNATURE/RECEIPT)`, `otp_verified`, `file_key`, `captured_by_user_id`, `lat`, `lng`, `created_at` | فهرس على `delivery_task_id` |
| `Cancellations` | `id`, `order_id (FK unique)`, `cancelled_by_user_id`, `cancelled_by_role`, `reason_code`, `reason_text`, `stage_at_cancellation`, `penalty_iqd`, `refund_iqd`, `created_at` | `UNIQUE(order_id)` |
| `LocationUpdates` | `id`, `rider_id (FK)`, `order_id (FK nullable)`, `lat`, `lng`, `accuracy_m`, `speed_mps`, `recorded_at`, `received_at` | فهرس على `(order_id, recorded_at DESC)` و`(rider_id, recorded_at DESC)` |

### 2.5 المحادثات والاتصالات (`messaging`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `Chats` | `id`, `order_id (FK unique)`, `is_locked`, `created_at`, `closed_at` | `UNIQUE(order_id)` |
| `Messages` | `id`, `chat_id (FK)`, `sender_id (FK)`, `message_type (TEXT/IMAGE/AUDIO/SYSTEM)`, `body`, `client_msg_id`, `delivered_at`, `read_at`, `created_at` | `UNIQUE(chat_id, sender_id, client_msg_id)`، فهرس `(chat_id, created_at)` |
| `MessageAttachments` | `id`, `message_id (FK)`, `attachment_type`, `file_key`, `mime_type`, `size_bytes`, `duration_seconds` | فهرس على `message_id` |
| `Calls` | `id`, `order_id (FK)`, `caller_id (FK)`, `callee_id (FK)`, `provider`, `provider_call_sid`, `masked_number`, `status`, `duration_seconds`, `started_at` | فهرس على `(order_id, started_at)` |

### 2.6 الاشتراكات، المحافظ، العمولات، والمدفوعات (`wallets` & `billing`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `SubscriptionPlans` | `id`, `code`, `name_ar`, `name_en`, `price_iqd (25000/50000/75000...)`, `duration_days`, `requires_wallet_topup (bool)`, `charges_order_commission (bool)`, `min_wallet_balance_iqd`, `max_concurrent_orders`, `benefits_json`, `is_active` | `UNIQUE(code)` |
| `Subscriptions` | `id`, `rider_id (FK)`, `plan_id (FK)`, `status (PENDING/ACTIVE/EXPIRED/CANCELLED)`, `starts_at`, `ends_at`, `auto_renew` | فهرس على `(rider_id, status, ends_at)` |
| `SubscriptionPayments` | `id`, `subscription_id (FK)`, `amount_iqd`, `method`, `status`, `receipt_file_key`, `verified_by`, `idempotency_key (unique)`, `paid_at` | `UNIQUE(idempotency_key)` |
| `Wallets` | `id`, `owner_user_id (FK nullable)`, `owner_store_id (FK nullable)`, `wallet_type (CUSTOMER/RIDER/MERCHANT/PLATFORM_REVENUE/PLATFORM_ESCROW)`, `currency (IQD)`, `available_balance_iqd`, `held_balance_iqd`, `allow_credit`, `credit_limit_iqd`, `updated_at` | `CHECK(allow_credit OR available_balance_iqd >= 0)`، فهرس فريد `(wallet_type, owner_user_id, owner_store_id)` |
| `WalletLedger` | `id`, `wallet_id (FK)`, `entry_type (TOPUP/HOLD/RELEASE/DEBIT/CREDIT/COMMISSION/SETTLEMENT/REFUND/ADJUSTMENT)`, `amount_iqd (signed)`, `balance_after_iqd`, `reference_type`, `reference_id`, `idempotency_key (unique)`, `description`, `created_by_id`, `created_at` | **جدول إضافة فقط (Append-Only)**؛ `UNIQUE(idempotency_key)`؛ فهرس `(wallet_id, created_at DESC)` |
| `CommissionRules` | `id`, `name`, `order_type`, `store_type`, `city_id`, `fee_type (PERCENT/FIXED/HYBRID)`, `percent_rate`, `fixed_iqd`, `effective_from`, `is_active` | فهرس على `(order_type, store_type, is_active)` |
| `CommissionEntries` | `id`, `order_id (FK unique)`, `rule_id (FK)`, `rider_id (FK nullable)`, `store_id (FK nullable)`, `gross_amount_iqd`, `commission_iqd`, `ledger_entry_id (FK)`, `idempotency_key (unique)`, `created_at` | `UNIQUE(order_id)` أو `(order_id, party_type)` لمنع احتساب العمولة مرتين |
| `Payments` | `id`, `order_id (FK)`, `payer_user_id (FK)`, `provider`, `method`, `amount_iqd`, `status`, `external_ref`, `idempotency_key (unique)`, `confirmed_at` | `UNIQUE(idempotency_key)` |
| `Refunds` | `id`, `payment_id (FK)`, `order_id (FK)`, `amount_iqd`, `reason`, `status`, `approved_by_id`, `idempotency_key (unique)`, `processed_at` | `UNIQUE(idempotency_key)` |
| `Settlements` | `id`, `wallet_id (FK)`, `period_start`, `period_end`, `total_iqd`, `status`, `reference_no`, `approved_by_id`, `created_at` | فهرس على `(wallet_id, status)` |
| `MerchantPayouts` | `id`, `store_id (FK)`, `settlement_id (FK)`, `amount_iqd`, `bank_or_wallet_ref`, `status`, `paid_at` | فهرس على `(store_id, status)` |
| `Receipts` | `id`, `order_id (FK)`, `receipt_type (CUSTOMER_INVOICE/MERCHANT_PURCHASE_RECEIPT)`, `receipt_number`, `file_key`, `amount_iqd`, `issued_at` | فهرس على `order_id` |
| `FinancialReconciliation` | `id`, `run_date`, `total_credits_iqd`, `total_debits_iqd`, `discrepancy_iqd`, `status (BALANCED/MISMATCH)`, `report_json`, `created_at` | `UNIQUE(run_date)` |

### 2.7 العروض، التقييم، الإشعارات، الدعم، والحوكمة (`support` & `notifications`)
| الكيان | الوصف والحقول الأساسية | القيود والفهارس |
| :--- | :--- | :--- |
| `Coupons` | `id`, `code (unique)`, `store_id (FK nullable)`, `discount_type (PERCENT/FIXED)`, `discount_value`, `max_discount_iqd`, `min_order_iqd`, `usage_limit`, `starts_at`, `ends_at`, `is_active` | `UNIQUE(code)` |
| `Promotions` | `id`, `title_ar`, `title_en`, `store_id (FK nullable)`, `banner_key`, `starts_at`, `ends_at`, `is_active` | فهرس `(is_active, starts_at, ends_at)` |
| `LoyaltyAccounts` | `id`, `customer_id (FK unique)`, `points_balance`, `lifetime_points`, `updated_at` | `UNIQUE(customer_id)` |
| `LoyaltyTransactions` | `id`, `loyalty_account_id (FK)`, `order_id (FK nullable)`, `points_delta`, `reason`, `expires_at`, `created_at` | فهرس `(loyalty_account_id, created_at DESC)` |
| `Ratings` / `Reviews` | `Ratings(id, order_id, rater_id, target_type, target_id, score 1..5)` + `Reviews(id, rating_id unique, comment, is_visible)` | `UNIQUE(order_id, rater_id, target_type)` |
| `Notifications` | `id`, `user_id (FK)`, `channel (PUSH/SMS/IN_APP)`, `event_type`, `dedup_key (unique)`, `title_ar`, `body_ar`, `status`, `provider_response`, `read_at`, `created_at` | `UNIQUE(dedup_key)` لمنع الإشعار المكرر |
| `SupportTickets` | `id`, `user_id (FK)`, `order_id (FK nullable)`, `category`, `priority`, `status`, `assigned_admin_id`, `created_at` | فهرس `(status, priority)` |
| `Complaints` | `id`, `order_id (FK)`, `complainant_id (FK)`, `against_type`, `description`, `status`, `resolution_note` | فهرس `(status, created_at)` |
| `Disputes` | `id`, `order_id (FK)`, `opened_by_id (FK)`, `disputed_amount_iqd`, `status`, `decision`, `resolved_by_id`, `resolved_at` | فهرس `(status, order_id)` |
| `AdminAuditLogs` | `id`, `actor_user_id (FK)`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip_address`, `user_agent`, `created_at` | **غير قابل للحذف أو التعديل** عبر التطبيق |
| `FeatureFlags` | `id`, `key (unique)`, `is_enabled`, `description`, `updated_by_id`, `updated_at` | `UNIQUE(key)`؛ لا يُسمح بتعطيل قيود الأمان أو سلامة المحفظة |
| `SystemSettings` | `id`, `key (unique)`, `value_json`, `value_type`, `is_public`, `updated_by_id`, `updated_at` | `UNIQUE(key)`؛ يحفظ العملة، التوقيت، العتبات، والمُهجّر |

---

## 3. سياسات الاحتفاظ بالبيانات وحماية السلامة

| الجدول | سياسة الاحتفاظ | آلية الحماية |
| :--- | :--- | :--- |
| `LocationUpdates` | يُحتفظ بالتفاصيل عالية التردد لمدة **90 يوماً** بعد إغلاق الطلب ثم تُؤرشف/تُختزل، مع استبقاء النقاط الرئيسية للنزاعات المفتوحة. | مهمة Celery دورية |
| `OTPRequests` | تُنظف السجلات المنتهية الأقدم من **30 يوماً**. | مهمة Celery يومية |
| `UserSessions` | تُنظف الجلسات الملغاة/المنتهية الأقدم من **90 يوماً**. | مهمة Celery أسبوعية |
| `WalletLedger` و`AdminAuditLogs` | **احتفاظ دائم** (لا يُحذف أبداً من التطبيق). | قيود DB + صلاحيات مقتصرة على INSERT/SELECT |
