export interface PaginationMeta {
  count: number;
  next: string | null;
  previous: string | null;
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: {
    currency?: string;
    timezone?: string;
    pagination?: PaginationMeta;
  };
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface AuthTokens {
  access: string;
  refresh: string;
  session_id: string;
  expires_in_seconds: number;
}

export interface AdminUser {
  id: string;
  phone: string;
  email: string | null;
  full_name: string;
  preferred_language: "ar" | "en";
  is_superuser?: boolean;
  is_platform_owner?: boolean;
  mfa_enabled?: boolean;
  is_active?: boolean;
  roles: string[];
  permissions?: string[];
  rider_status?: string | null;
  merchant_status?: string | null;
  created_at: string;
}

export interface StaffUserRecord {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  preferred_language: "ar" | "en";
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  mfa_enabled: boolean;
  roles: string[];
  roles_ar: string[];
  permissions: string[];
  custom_overrides_count: number;
  active_sessions_count: number;
  audit_actions_count: number;
  last_login: string | null;
  created_at: string;
}

export interface StaffStatsRecord {
  total_staff: number;
  active_staff: number;
  suspended_staff: number;
  mfa_enabled_staff: number;
  active_sessions_count: number;
  audit_logs_today: number;
  audit_logs_total: number;
  by_role: Record<string, { count: number; label_ar: string }>;
}

export interface StaffWritePayload {
  full_name: string;
  phone: string;
  email?: string | null;
  password?: string;
  preferred_language?: "ar" | "en";
  is_active?: boolean;
  roles: string[];
  permission_codes?: string[];
}

export interface PermissionCatalogModule {
  module: string;
  label_ar: string;
  permissions: Array<{
    code: string;
    description_ar: string;
    description_en: string;
  }>;
}

export interface UserPermissionsPayload {
  user_id: string;
  full_name: string;
  phone: string;
  roles: string[];
  roles_ar: string[];
  is_superuser: boolean;
  role_baseline_permissions: string[];
  overrides: Array<{ code: string; is_granted: boolean }>;
  effective_permissions: string[];
  catalog: PermissionCatalogModule[];
}

export interface RolePermissionMatrixItem {
  code: string;
  name_ar: string;
  name_en: string;
  users_count: number;
  permission_codes: string[];
}

export interface RolePermissionsMatrixResponse {
  roles: RolePermissionMatrixItem[];
  catalog: PermissionCatalogModule[];
}

export interface AdminGlobalSessionRecord {
  id: string;
  user_id: string;
  user_name: string;
  user_phone: string;
  device_id: string;
  device_platform: string;
  ip_address: string;
  created_at: string;
  expires_at: string;
}

export type RiderDocumentType =
  | "NATIONAL_ID_FRONT"
  | "NATIONAL_ID_BACK"
  | "RESIDENCE_CARD"
  | "DRIVING_LICENSE"
  | "VEHICLE_REGISTRATION"
  | "PERSONAL_PHOTO"
  | "OTHER";

export type RiderDocumentStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface RiderDocumentRecord {
  id: string;
  rider_id: string;
  rider_name: string;
  rider_phone: string;
  rider_status: RiderRecord["status"];
  doc_type: RiderDocumentType;
  doc_type_ar: string;
  title: string;
  file_url: string;
  file_name: string;
  is_image: boolean;
  document_number: string;
  expires_at: string | null;
  status: RiderDocumentStatus;
  status_ar: string;
  review_note: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  uploaded_by_app: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface RiderVehicleTypeItem {
  code: string;
  label_ar: string;
}

export interface RiderRecord {
  id: string;
  user_id: string;
  phone: string;
  email: string | null;
  full_name: string;
  user_is_active: boolean;
  status: "NEW" | "PENDING_REVIEW" | "ACTIVE" | "REJECTED" | "SUSPENDED";
  vehicle_type: string;
  plate_number: string;
  city_name: string;
  working_areas: string[];
  working_zone_ids?: string[];
  national_id_number: string;
  admin_notes: string;
  avatar_url?: string;
  is_online: boolean;
  rating_avg: string | number;
  last_seen_at: string | null;
  rejection_reason: string;
  appeal_note: string;
  deliveries_count: number;
  completed_deliveries_count: number;
  active_deliveries_count: number;
  wallet_id: string | null;
  wallet_balance_iqd: number;
  documents_count: number;
  approved_documents_count: number;
  pending_documents_count: number;
  rejected_documents_count: number;
  active_sessions_count: number;
  created_at: string;
  updated_at: string;
}

export interface RiderDetailRecord extends RiderRecord {
  documents: RiderDocumentRecord[];
  recent_orders: Array<{
    id: string;
    order_number: string;
    order_type: string;
    status: string;
    customer_name: string;
    store_name: string | null;
    delivery_fee_iqd: number;
    total_iqd: number;
    created_at: string;
  }>;
  wallet: {
    id: string | null;
    available_balance_iqd: number;
    held_balance_iqd: number;
    recent_ledger: Array<{
      id: string;
      entry_type: string;
      amount_iqd: number;
      balance_after_iqd: number;
      description: string;
      created_at: string;
    }>;
  };
  sessions: UserSessionRecord[];
  notifications: Array<{
    id: string;
    channel: string;
    event_type: string;
    title_ar: string;
    body_ar: string;
    status: string;
    created_at: string;
  }>;
}

export interface RiderStatsRecord {
  total_riders: number;
  active_riders: number;
  online_riders: number;
  pending_review_riders: number;
  suspended_riders: number;
  rejected_riders: number;
  total_documents: number;
  pending_documents: number;
  approved_documents: number;
  rejected_documents: number;
  total_completed_deliveries: number;
  total_wallet_balance_iqd: number;
}

export interface RiderWritePayload {
  full_name: string;
  phone: string;
  email?: string | null;
  password?: string;
  vehicle_type: string;
  plate_number?: string;
  city_name?: string;
  working_areas?: string[];
  working_zone_ids?: string[];
  national_id_number?: string;
  admin_notes?: string;
  status?: RiderRecord["status"];
  rejection_reason?: string;
  is_online?: boolean;
  is_active?: boolean;
}

export interface RiderDocumentArchiveResponse {
  documents: RiderDocumentRecord[];
  required_types: Array<{ code: RiderDocumentType; label_ar: string }>;
  all_types: Array<{ code: RiderDocumentType; label_ar: string }>;
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
  };
}

export interface StoreBranch {
  id: string;
  store: string;
  city: string;
  city_name_ar: string;
  district: string | null;
  district_name_ar: string | null;
  name: string;
  address_text: string;
  lat: string;
  lng: string;
  prep_time_minutes: number;
  min_order_iqd: number;
  delivery_fee_iqd: number;
  is_paused: boolean;
}

export interface MerchantStore {
  id: string;
  merchant: string;
  store_type: "RESTAURANT" | "MARKET" | "SUPERMARKET" | "GROCERY" | "OTHER";
  name_ar: string;
  name_en: string;
  description_ar: string;
  is_active: boolean;
  is_featured: boolean;
  rating_avg: string | number;
  branches: StoreBranch[];
  created_at: string;
}

export interface ProductRecord {
  id: string;
  store: string;
  category: string;
  category_name_ar: string;
  name_ar: string;
  name_en: string;
  sku: string;
  base_price_iqd: number;
  sale_price_iqd: number | null;
  is_available: boolean;
}

export interface AuditLogRecord {
  id: string;
  actor: string | null;
  actor_phone: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json: Record<string, unknown>;
  after_json: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface UserSessionRecord {
  id: string;
  device_id: string;
  device_platform: string;
  ip_address: string | null;
  revoked_at: string | null;
  expires_at: string;
  is_valid: boolean;
  created_at: string;
}

export interface DashboardAnalytics {
  kpis: {
    total_users: number;
    total_customers: number;
    total_riders: number;
    active_riders: number;
    online_riders: number;
    pending_riders: number;
    active_stores: number;
    total_branches: number;
    total_products: number;
    total_orders: number;
    total_revenue_iqd: number;
    wallet_balance_iqd: number;
    open_complaints: number;
    commission_rate_percent: number;
    avg_rating: number;
  };
  store_distribution: Array<{
    store_type: string;
    label_ar: string;
    count: number;
    percent: number;
  }>;
  top_stores: Array<{
    id: string;
    name_ar: string;
    name_en: string;
    store_type: string;
    store_type_ar: string;
    rating_avg: number;
    branch_count: number;
    product_count: number;
    is_featured: boolean;
  }>;
  map_markers: {
    branches: MapBranchMarker[];
    riders: MapRiderMarker[];
    customers?: MapCustomerMarker[];
  };
  recent_activity: Array<{
    id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    actor: string;
    created_at: string;
  }>;
  recent_orders: Array<{
    id: string;
    order_number: string;
    customer_name: string;
    order_type: string;
    order_type_ar: string;
    status: string;
    status_ar: string;
    total_iqd: number;
    created_at: string;
  }>;
  daily_revenue: Array<{
    date: string;
    label: string;
    amount_iqd: number;
  }>;
  platform_health: {
    status: "healthy" | "degraded";
    uptime_percent: number;
    database_connected: boolean;
    environment: string;
    currency: string;
    timezone: string;
  };
}

export interface OrderMonitorMeta {
  stage_elapsed_minutes: number;
  total_elapsed_minutes: number;
  severity: "NONE" | "WARNING" | "CRITICAL";
  alert_code: string;
  alert_label_ar: string;
  needs_attention: boolean;
  can_reassign_rider: boolean;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  order_type: "PARTNER_STORE" | "PRIVATE_RIDER" | "NON_PARTNER_PURCHASE";
  customer: string;
  customer_phone: string;
  customer_name: string;
  branch?: string | null;
  store_name: string | null;
  branch_name: string | null;
  branch_address?: string | null;
  merchant_phone?: string | null;
  rider: string | null;
  rider_name: string | null;
  rider_phone: string | null;
  rider_vehicle_type?: string | null;
  rider_is_online?: boolean;
  status: string;
  pickup_address_snapshot?: Record<string, unknown>;
  dropoff_address_snapshot?: Record<string, unknown>;
  task_description: string;
  estimated_budget_iqd: number | null;
  subtotal_iqd: number;
  delivery_fee_iqd: number;
  discount_iqd?: number;
  total_iqd: number;
  payment_method: string;
  pricing_rule_snapshot: Record<string, unknown>;
  monitor?: OrderMonitorMeta;
  open_disputes_count?: number;
  open_complaints_count?: number;
  cancellation?: {
    reason_code: string;
    reason_text: string;
    cancelled_by_role: string;
    stage_at_cancellation: string;
    penalty_iqd: number;
    refund_iqd: number;
    created_at: string;
  } | null;
  items: Array<{
    id: string;
    item_name_snapshot: string;
    quantity: number;
    unit_price_iqd: number;
    is_shopping_list_item: boolean;
  }>;
  status_history: Array<{
    id: string;
    from_status: string;
    to_status: string;
    actor_name: string | null;
    actor_role: string;
    note: string;
    created_at: string;
  }>;
  created_at: string;
  updated_at?: string;
}

export interface OrderMonitorSummaryRecord {
  total_orders: number;
  active_auto_count: number;
  delayed_count: number;
  problems_count: number;
  cancelled_count: number;
  completed_count: number;
  needs_rider_reassign_count: number;
}

export interface OrderChatMessageRecord {
  id: string;
  sender_name: string;
  sender_phone: string;
  sender_role: string;
  message_type: string;
  body: string;
  created_at: string;
}

export interface OrderReassignRiderOption {
  id: string;
  name: string;
  phone: string;
  city_name: string;
  vehicle_type: string;
  plate_number: string;
  is_online: boolean;
  rating_avg: number;
  active_orders_count: number;
}

export interface OrderMonitorDetailRecord {
  order: OrderRecord;
  chat_messages: OrderChatMessageRecord[];
  disputes: Array<{
    id: string;
    status: string;
    disputed_amount_iqd: number;
    decision: string;
    created_at: string;
  }>;
  complaints: Array<{
    id: string;
    against_type: string;
    description: string;
    status: string;
    resolution_note: string;
    created_at: string;
  }>;
  available_riders: OrderReassignRiderOption[];
}

export interface WalletRecord {
  id: string;
  wallet_type: string;
  owner_user?: string | null;
  owner_phone: string | null;
  owner_store?: string | null;
  owner_name: string;
  currency: string;
  available_balance_iqd: number;
  held_balance_iqd: number;
  allow_credit: boolean;
  credit_limit_iqd?: number;
  updated_at: string;
}

export interface WalletLedgerRecord {
  id: string;
  wallet: string;
  wallet_type?: string;
  owner_name?: string;
  entry_type: string;
  amount_iqd: number;
  balance_after_iqd: number;
  reference_type: string;
  reference_id: string;
  idempotency_key: string;
  description: string;
  created_by_phone: string | null;
  created_at: string;
}

export interface TopUpRecord {
  id: string;
  wallet: string;
  wallet_type: string;
  owner_phone: string | null;
  owner_name: string | null;
  owner_store_name?: string | null;
  amount_iqd: number;
  method: string;
  method_label?: string;
  channel_source?: string;
  channel_source_label?: string;
  transfer_reference?: string;
  sender_phone_or_card?: string;
  receipt_url: string;
  receipt_display_url?: string;
  reference_note: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface FinanceSettingsRecord {
  zaincash_enabled: boolean;
  zaincash_wallet_number: string;
  zaincash_account_name: string;
  mastercard_enabled: boolean;
  mastercard_card_number: string;
  mastercard_holder_name: string;
  whatsapp_enabled: boolean;
  whatsapp_finance_phone: string;
  website_transfer_enabled: boolean;
  cash_office_enabled: boolean;
  cash_office_address: string;
  min_topup_iqd: number;
  max_topup_iqd: number;
  min_rider_balance_iqd: number;
  default_rider_credit_limit_iqd: number;
  default_commission_percent: number;
  auto_notify_on_topup: boolean;
  transfer_instructions_ar: string;
}

export interface FinanceSummaryRecord {
  platform_revenue_iqd: number;
  platform_escrow_iqd: number;
  total_riders_balance_iqd: number;
  total_merchants_balance_iqd: number;
  total_customers_balance_iqd: number;
  total_held_balance_iqd: number;
  wallets_count: number;
  pending_topups_count: number;
  pending_topups_amount_iqd: number;
  approved_topups_today_iqd: number;
  approved_topups_month_iqd: number;
  pending_settlements_count: number;
  pending_settlements_amount_iqd: number;
  active_subscriptions_count: number;
  subscriptions_revenue_iqd: number;
  total_commissions_iqd: number;
  topups_by_method: Array<{ method: string; count: number; total_iqd: number }>;
}

export interface SettlementRecord {
  id: string;
  wallet: string;
  wallet_type: string;
  owner_name: string;
  owner_phone: string | null;
  period_start: string;
  period_end: string;
  total_iqd: number;
  status: "PENDING" | "COMPLETED" | "CANCELLED";
  reference_no: string;
  approved_by_name: string | null;
  created_at: string;
}

export interface SubscriptionPaymentRecord {
  id: string;
  amount_iqd: number;
  method: string;
  channel_source: string;
  transfer_reference: string;
  reference_note: string;
  receipt_display_url: string;
  status: "PENDING" | "PAID" | "FAILED";
  paid_at: string | null;
  created_at: string;
}

export interface RiderSubscriptionRecord {
  id: string;
  rider: string;
  rider_name: string;
  rider_phone: string;
  plan: string;
  plan_name_ar: string;
  plan_price_iqd: number;
  plan_duration_days: number;
  status: "PENDING" | "ACTIVE" | "EXPIRED" | "CANCELLED";
  starts_at: string;
  ends_at: string;
  days_remaining: number;
  auto_renew: boolean;
  latest_payment: SubscriptionPaymentRecord | null;
  created_at: string;
}

export interface ReconciliationRecord {
  id: string;
  run_date: string;
  total_credits_iqd: number;
  total_debits_iqd: number;
  discrepancy_iqd: number;
  status: "BALANCED" | "MISMATCH";
  report_json: Record<string, unknown>;
  created_at: string;
}

export interface SubscriptionPlanRecord {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  price_iqd: number;
  duration_days: number;
  requires_wallet_topup: boolean;
  charges_order_commission: boolean;
  min_wallet_balance_iqd: number;
  max_concurrent_orders: number;
  benefits_json: string[];
  is_active: boolean;
}

export interface CommissionRuleRecord {
  id: string;
  name: string;
  order_type: string;
  store_type: string;
  fee_type: string;
  percent_rate: string;
  fixed_iqd: number;
  is_active: boolean;
}

export interface NotificationTemplateRecord {
  id: string;
  code: string;
  event_type: string;
  channel: "PUSH" | "SMS" | "IN_APP";
  title_ar: string;
  body_ar: string;
  title_en?: string;
  body_en?: string;
  is_active: boolean;
}

export interface NotificationRecord {
  id: string;
  user?: string;
  user_phone: string;
  user_name: string;
  campaign?: string | null;
  channel: string;
  event_type: string;
  title_ar: string;
  body_ar: string;
  priority?: "NORMAL" | "HIGH" | "URGENT" | string;
  action_url?: string;
  status: "QUEUED" | "SENT" | "FAILED" | "READ" | string;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationStatsRecord {
  total_notifications: number;
  sent_count: number;
  read_count: number;
  failed_count: number;
  unread_count: number;
  read_rate_percent: number;
  sent_today_count: number;
  sent_last_7_days_count: number;
  total_templates: number;
  active_templates: number;
  total_campaigns: number;
  active_device_tokens?: number;
  by_channel: Record<string, number>;
  audience_counts: Record<string, number>;
}

export interface NotificationCampaignRecord {
  id: string;
  batch_id: string;
  title_ar: string;
  body_ar: string;
  channel: "PUSH" | "SMS" | "IN_APP";
  audience_segment: string;
  audience_label: string;
  city_filter: string;
  priority: "NORMAL" | "HIGH" | "URGENT" | string;
  action_url: string;
  sent_count: number;
  failed_count: number;
  read_count: number;
  read_rate_percent: number;
  created_by_name: string;
  created_at: string;
}

export interface NotificationRecipientOption {
  id: string;
  full_name: string;
  phone: string;
  roles: string[];
}

export interface NotificationSettingsRecord {
  push_enabled: boolean;
  in_app_enabled: boolean;
  sms_enabled: boolean;
  sms_sender_id: string;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  auto_notify_order_status: boolean;
  auto_notify_wallet_topup: boolean;
  auto_notify_subscription_expiry: boolean;
  auto_notify_rider_docs: boolean;
  auto_notify_delayed_order: boolean;
}

export interface NotificationBroadcastPayload {
  target_role?: string;
  audience_segment?: string;
  user_ids?: string[];
  city_name?: string;
  channel: "PUSH" | "SMS" | "IN_APP";
  priority?: "NORMAL" | "HIGH" | "URGENT";
  action_url?: string;
  title_ar: string;
  body_ar: string;
}

export interface SupportTicketMessageRecord {
  id: string;
  ticket: string;
  sender: string | null;
  sender_name: string;
  sender_phone: string;
  is_admin_sender: boolean;
  body: string;
  is_internal_note: boolean;
  created_at: string;
}

export interface SupportTicketRecord {
  id: string;
  user?: string;
  user_phone: string;
  user_name: string;
  order?: string | null;
  order_number?: string;
  category: string;
  subject: string;
  description: string;
  priority: string;
  priority_ar?: string;
  status: string;
  status_ar?: string;
  assigned_admin?: string | null;
  assigned_admin_name?: string;
  resolution_note: string;
  messages_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface ComplaintRecord {
  id: string;
  order?: string | null;
  order_number?: string;
  complainant?: string;
  complainant_phone: string;
  complainant_name: string;
  against_type: string;
  against_type_ar?: string;
  description: string;
  status: string;
  status_ar?: string;
  resolution_note: string;
  created_at: string;
  updated_at?: string;
}

export interface DisputeRecord {
  id: string;
  order: string;
  order_number: string;
  opened_by?: string;
  opened_by_name?: string;
  opened_by_phone: string;
  disputed_amount_iqd: number;
  status: string;
  status_ar?: string;
  decision: string;
  resolved_by?: string | null;
  resolved_by_name?: string;
  resolved_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CouponRecord {
  id: string;
  code: string;
  store?: string | null;
  store_name_ar?: string;
  discount_type: "PERCENT" | "FIXED";
  discount_value: number;
  max_discount_iqd?: number | null;
  min_order_iqd: number;
  usage_limit?: number | null;
  used_count: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

export interface SupportCannedReply {
  id: string;
  title: string;
  body: string;
}

export interface SupportDeskSettingsRecord {
  support_phone: string;
  support_whatsapp: string;
  support_email: string;
  working_hours_ar: string;
  auto_reply_ar: string;
  sla_urgent_minutes: number;
  sla_normal_hours: number;
  max_instant_refund_iqd: number;
  auto_notify_on_reply: boolean;
  auto_notify_on_resolve: boolean;
  canned_replies: SupportCannedReply[];
}

export interface SupportStatsRecord {
  open_tickets: number;
  urgent_tickets: number;
  in_progress_tickets: number;
  resolved_tickets: number;
  total_tickets: number;
  open_complaints: number;
  investigating_complaints: number;
  resolved_complaints: number;
  total_complaints: number;
  open_disputes: number;
  open_disputes_amount_iqd: number;
  resolved_refund_amount_iqd: number;
  total_disputes: number;
  active_coupons: number;
  total_coupon_usages: number;
  published_faqs: number;
  total_faqs: number;
  sla_breached_count: number;
  admins: Array<{ id: string; full_name: string; phone: string }>;
  recent_orders: Array<{
    id: string;
    order_number: string;
    customer_name: string;
    total_iqd: number;
    status: string;
  }>;
}

export interface OrderChatMessageRecord {
  id: string;
  message_type: string;
  body: string;
  sender: string;
  sender_phone: string;
  sender_name: string;
  created_at: string;
}

export interface CMSPageRecord {
  id: string;
  slug: string;
  page_type?: "LEGAL" | "GUIDE" | "ABOUT" | "PARTNER" | "CUSTOM";
  page_type_ar?: string;
  title_ar: string;
  title_en?: string;
  body_ar: string;
  body_en?: string;
  show_in_footer?: boolean;
  show_in_app_menu?: boolean;
  version?: number;
  is_published: boolean;
  created_at?: string;
  updated_at: string;
}

export interface FAQRecord {
  id: string;
  category_ar: string;
  target_audience?: "ALL" | "CUSTOMER" | "RIDER" | "MERCHANT";
  target_audience_ar?: string;
  question_ar: string;
  answer_ar: string;
  sort_order: number;
  is_published: boolean;
}

export interface PromotionBannerRecord {
  id: string;
  title_ar: string;
  title_en: string;
  subtitle_ar: string;
  store: string | null;
  store_name_ar: string;
  banner_image: string | null;
  banner_url: string;
  banner_display_url: string;
  placement: "HOME_SLIDER" | "STORES_TOP" | "POPUP_MODAL" | "CHECKOUT_PROMO";
  placement_ar: string;
  target_audience: "ALL" | "CUSTOMER" | "RIDER" | "MERCHANT";
  target_audience_ar: string;
  action_type: "NONE" | "STORE" | "COUPON" | "SCREEN" | "EXTERNAL_URL";
  action_type_ar: string;
  action_value: string;
  sort_order: number;
  views_count: number;
  clicks_count: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  is_live_now: boolean;
  created_at: string;
}

export interface CmsAnnouncementConfig {
  enabled: boolean;
  message_ar: string;
  message_en: string;
  tone: "PROMO" | "INFO" | "WARNING" | "DANGER";
  action_label_ar: string;
  action_url: string;
  maintenance_mode: boolean;
  maintenance_message_ar: string;
}

export interface CmsOnboardingSlide {
  id: string;
  title_ar: string;
  subtitle_ar: string;
  title_en: string;
  subtitle_en: string;
  image_url: string;
  badge_ar: string;
  target_app: "CUSTOMER" | "RIDER" | "MERCHANT";
  is_active: boolean;
}

export interface CmsBrandLinksConfig {
  app_tagline_ar: string;
  app_tagline_en: string;
  android_customer_url: string;
  ios_customer_url: string;
  android_rider_url: string;
  ios_rider_url: string;
  website_url: string;
  instagram_url: string;
  facebook_url: string;
  tiktok_url: string;
  whatsapp_channel_url: string;
  min_app_version_android: string;
  min_app_version_ios: string;
  force_update_enabled: boolean;
}

export interface CmsAppConfigRecord {
  announcement: CmsAnnouncementConfig;
  onboarding_slides: CmsOnboardingSlide[];
  brand_links: CmsBrandLinksConfig;
}

export interface CmsOverviewRecord {
  total_pages: number;
  published_pages: number;
  total_promotions: number;
  active_promotions: number;
  live_now_promotions: number;
  total_faqs: number;
  published_faqs: number;
  onboarding_slides_count: number;
  announcement_active: boolean;
  maintenance_mode: boolean;
  stores: Array<{ id: string; name_ar: string }>;
  coupons: Array<{ id: string; code: string }>;
}

export interface FeatureFlagRecord {
  id: string;
  key: string;
  is_enabled: boolean;
  description: string;
  is_security_protected: boolean;
}

export interface SystemSettingRecord {
  id: string;
  key: string;
  value_json: Record<string, unknown>;
  description: string;
  is_public: boolean;
}

export interface PlatformExpenseRecord {
  id: string;
  title: string;
  category:
    | "MARKETING"
    | "SALARIES"
    | "SERVERS_TECH"
    | "OFFICE_RENT"
    | "RIDER_INCENTIVES"
    | "COMPENSATION_LOSS"
    | "SUPPORT_OPS"
    | "OTHER";
  category_ar: string;
  amount_iqd: number;
  expense_date: string;
  payment_channel: "CASH" | "ZAIN_CASH" | "MASTERCARD" | "BANK_TRANSFER" | "OTHER";
  payment_channel_ar: string;
  reference_no: string;
  notes: string;
  created_by_name: string;
  created_at: string;
}

export interface PlatformExpensePayload {
  title: string;
  category: PlatformExpenseRecord["category"];
  amount_iqd: number;
  expense_date: string;
  payment_channel: PlatformExpenseRecord["payment_channel"];
  reference_no?: string;
  notes?: string;
}

export interface ReportsResponse {
  summary: {
    total_orders: number;
    completed_orders: number;
    cancelled_orders: number;
    gross_sales_iqd: number;
    total_commissions_iqd: number;
    delivered_orders: number;
    successful_orders: number;
    active_orders: number;
    failed_orders: number;
    disputed_orders: number;
    completed_gmv_iqd: number;
    subtotal_volume_iqd: number;
    delivery_fee_volume_iqd: number;
    service_fee_volume_iqd: number;
    total_discounts_iqd: number;
    average_order_value_iqd: number;
    completion_rate_percent: number;
    cancellation_rate_percent: number;
    failure_rate_percent: number;
    total_revenues_iqd: number;
    total_direct_losses_iqd: number;
    total_operating_expenses_iqd: number;
    total_expenses_and_losses_iqd: number;
    gross_profit_iqd: number;
    net_profit_iqd: number;
    profit_margin_percent: number;
    take_rate_percent: number;
    is_profitable: boolean;
  };
  pnl: {
    revenues: {
      order_commissions_iqd: number;
      service_fees_iqd: number;
      subscription_revenue_iqd: number;
      cancellation_penalties_iqd: number;
      other_platform_credits_iqd: number;
      total_revenues_iqd: number;
    };
    losses: {
      order_discounts_iqd: number;
      wallet_refunds_iqd: number;
      dispute_losses_iqd: number;
      platform_debit_adjustments_iqd: number;
      total_direct_losses_iqd: number;
      operating_expenses_iqd: number;
      total_expenses_and_losses_iqd: number;
    };
    opportunity_losses: {
      cancelled_gmv_iqd: number;
      failed_gmv_iqd: number;
      total_lost_gmv_iqd: number;
      avg_commission_rate_percent: number;
      estimated_lost_commission_iqd: number;
      open_disputes_count: number;
      open_disputes_exposure_iqd: number;
    };
    net: {
      gross_profit_iqd: number;
      net_profit_iqd: number;
      profit_margin_percent: number;
      take_rate_percent: number;
      is_profitable: boolean;
    };
  };
  comparison: {
    has_comparison: boolean;
    prev_date_from?: string;
    prev_date_to?: string;
    prev_orders?: number;
    prev_gmv_iqd?: number;
    prev_revenues_iqd?: number;
    prev_losses_iqd?: number;
    prev_net_profit_iqd?: number;
    orders_delta_pct?: number | null;
    gmv_delta_pct?: number | null;
    revenues_delta_pct?: number | null;
    losses_delta_pct?: number | null;
    net_profit_delta_pct?: number | null;
  };
  daily_series: Array<{
    date: string;
    label: string;
    orders: number;
    completed_orders: number;
    cancelled_orders: number;
    gmv_iqd: number;
    revenues_iqd: number;
    losses_iqd: number;
    expenses_iqd: number;
    net_profit_iqd: number;
  }>;
  cashflow: {
    topups_approved_count: number;
    topups_approved_iqd: number;
    topups_pending_count: number;
    topups_pending_iqd: number;
    topups_by_method: Array<{ method: string; label_ar: string; count: number; amount_iqd: number }>;
    topups_by_channel: Array<{ channel_source: string; label_ar: string; count: number; amount_iqd: number }>;
    subscriptions_paid_count: number;
    subscriptions_paid_iqd: number;
    subscriptions_active_count: number;
    subscriptions_by_method: Array<{ method: string; label_ar: string; count: number; amount_iqd: number }>;
    settlements_completed_iqd: number;
    settlements_pending_iqd: number;
    merchant_payouts_paid_iqd: number;
    merchant_payouts_pending_iqd: number;
    wallet_balances_by_type: Array<{
      wallet_type: string;
      label_ar: string;
      count: number;
      available_iqd: number;
      held_iqd: number;
    }>;
    latest_reconciliation: {
      run_date: string;
      status: string;
      status_ar: string;
      total_credits_iqd: number;
      total_debits_iqd: number;
      discrepancy_iqd: number;
    } | null;
  };
  by_type: Array<{
    order_type: string;
    label_ar: string;
    count: number;
    total_iqd: number;
    completed: number;
    cancelled: number;
    commissions_iqd: number;
    percent: number;
  }>;
  by_status: Array<{
    status: string;
    label_ar: string;
    count: number;
    total_iqd: number;
    percent: number;
  }>;
  by_payment_method: Array<{
    payment_method: string;
    label_ar: string;
    count: number;
    total_iqd: number;
    percent: number;
  }>;
  by_governorate: Array<{
    city_name: string;
    orders_count: number;
    completed_count: number;
    cancelled_count: number;
    completion_rate: number;
    gmv_iqd: number;
    delivery_fees_iqd: number;
    commissions_iqd: number;
  }>;
  top_stores: Array<{
    store_id: string;
    name_ar: string;
    store_type: string;
    store_type_ar: string;
    city: string;
    orders_count: number;
    completed_count: number;
    cancelled_count: number;
    completion_rate: number;
    gross_sales_iqd: number;
    commissions_iqd: number;
    discounts_iqd: number;
    rating_avg: number;
    wallet_balance_iqd: number;
  }>;
  top_riders: Array<{
    rider_id: string;
    full_name: string;
    phone: string;
    vehicle_type: string;
    orders_count: number;
    completed_count: number;
    cancelled_count: number;
    completion_rate: number;
    delivery_fees_iqd: number;
    gross_handled_iqd: number;
    rating_avg: number;
    wallet_balance_iqd: number;
    has_active_subscription: boolean;
  }>;
  top_customers: Array<{
    customer_id: string;
    full_name: string;
    phone: string;
    loyalty_tier: string;
    orders_count: number;
    completed_count: number;
    cancelled_count: number;
    total_spent_iqd: number;
    avg_order_iqd: number;
  }>;
  cancellation_reasons: Array<{
    reason_code: string;
    reason_ar: string;
    cancelled_by_role: string;
    role_ar: string;
    count: number;
    refund_iqd: number;
    penalty_iqd: number;
  }>;
  support_risk: {
    open_complaints: number;
    open_tickets: number;
    open_disputes: number;
    open_disputes_exposure_iqd: number;
    avg_rating: number;
    total_ratings: number;
  };
  expenses_by_category: Array<{
    category: string;
    label_ar: string;
    count: number;
    amount_iqd: number;
    percent: number;
  }>;
  expenses: PlatformExpenseRecord[];
  rows: Array<{
    order_number: string;
    order_type: string;
    order_type_ar: string;
    status: string;
    status_ar: string;
    customer: string;
    store: string;
    rider: string;
    subtotal_iqd: number;
    delivery_fee_iqd: number;
    discount_iqd: number;
    service_fee_iqd: number;
    commission_iqd: number;
    total_iqd: number;
    payment_method: string;
    payment_method_ar: string;
    city: string;
    created_at: string;
  }>;
  filters_applied: {
    date_from: string;
    date_to: string;
    order_type: string;
    status: string;
    payment_method: string;
    city_id: string;
    city_name: string;
    scoped_warning: boolean;
  };
}

export interface SettlementChannelsConfig {
  settlement_cycle: "WEEKLY" | "MONTHLY";
  rider_cash_limit_iqd: number;
  auto_block_on_cash_limit: boolean;
  default_merchant_cycle: "WEEKLY" | "MONTHLY";
  office: {
    enabled: boolean;
    address: string;
    working_hours: string;
    phone: string;
  };
  whatsapp: {
    enabled: boolean;
    phone: string;
    message_template: string;
  };
  zaincash: {
    enabled: boolean;
    mode: "MANUAL_RECEIPT" | "API_AUTO";
    wallet_number: string;
    wallet_holder_name: string;
    merchant_id: string;
    is_live: boolean;
    min_deposit_iqd: number;
    max_deposit_iqd: number;
  };
}

export interface RiderCashDueRecord {
  rider_id: string;
  full_name: string;
  phone: string;
  status: string;
  pay_mode: "PER_ORDER" | "MONTHLY_SALARY" | "HYBRID";
  monthly_salary_iqd: number;
  cash_limit_iqd: number;
  completed_cod_orders: number;
  cash_collected_iqd: number;
  rider_delivery_earnings_iqd: number;
  deposited_iqd: number;
  cash_due_iqd: number;
  utilization_percent: number;
  limit_exceeded: boolean;
}

export interface MerchantPayableRecord {
  store_id: string;
  name_ar: string;
  store_type: string;
  owner_name: string;
  owner_phone: string;
  completed_orders: number;
  gross_sales_iqd: number;
  paid_out_iqd: number;
  payable_balance_iqd: number;
}

export interface SettlementDepositEntry {
  id: string;
  rider_id: string;
  rider_name: string;
  rider_phone: string;
  amount_iqd: number;
  method: string;
  reference: string;
  note: string;
  recorded_by: string;
  created_at: string;
}

export interface SettlementMerchantPayoutEntry {
  id: string;
  store_id: string;
  store_name: string;
  owner_phone: string;
  amount_iqd: number;
  method: string;
  reference: string;
  note: string;
  recorded_by: string;
  created_at: string;
}

export interface SettlementHubPayload {
  config: SettlementChannelsConfig;
  summary: {
    total_rider_cash_due_iqd: number;
    riders_over_limit_count: number;
    total_rider_deposited_iqd: number;
    total_merchant_payable_iqd: number;
    total_merchant_paid_iqd: number;
  };
  rider_dues: RiderCashDueRecord[];
  merchant_payables: MerchantPayableRecord[];
  recent_deposits: SettlementDepositEntry[];
  recent_merchant_payouts: SettlementMerchantPayoutEntry[];
}

export interface DeliveryPricingConfig {
  enabled: boolean;
  base_distance_km: number;
  base_fee_iqd: number;
  per_km_fee_iqd: number;
  road_factor: number;
  round_step_iqd: number;
  min_fee_iqd: number;
  max_fee_iqd: number;
  max_delivery_distance_km: number;
  rider_payout_percent: number;
  surge_enabled: boolean;
  surge_extra_iqd: number;
}

export interface DispatchZoneRecord {
  id: string;
  name_ar: string;
  city_name: string;
  shape?: "circle" | "polygon";
  polygon?: Array<[number, number]>;
  center_lat: number;
  center_lng: number;
  radius_km: number;
  is_active: boolean;
}

export interface DeliveryPricingAndZonesPayload {
  pricing: DeliveryPricingConfig;
  zones: DispatchZoneRecord[];
}

export interface MapBranchMarker {
  id: string;
  store_id: string;
  kind: string;
  name: string;
  branch_name: string;
  store_name: string;
  store_name_en: string;
  store_type: "RESTAURANT" | "MARKET" | "SUPERMARKET" | "GROCERY" | "OTHER";
  store_type_ar: string;
  city_id: string;
  city: string;
  district_id: string | null;
  district: string | null;
  address: string;
  lat: number;
  lng: number;
  delivery_fee_iqd: number;
  min_order_iqd: number;
  prep_time_minutes: number;
  is_paused: boolean;
  is_active: boolean;
}

export interface CityRecord {
  id: string;
  name_ar: string;
  name_en: string;
  governorate_ar: string;
  is_active: boolean;
}

export interface DistrictRecord {
  id: string;
  city: string;
  city_name_ar: string;
  name_ar: string;
  name_en: string;
  is_active: boolean;
}

export interface MapsConfigRecord {
  provider: "google" | "leaflet_satellite";
  google_api_key: string;
  has_google_key: boolean;
}

export interface MapRiderMarker {
  id: string;
  kind: string;
  name: string;
  phone: string;
  status: string;
  is_online: boolean;
  is_busy: boolean;
  city_name: string;
  vehicle_type: string;
  plate_number: string;
  rating_avg: number;
  lat: number;
  lng: number;
  has_live_gps: boolean;
  heading: number;
  speed_kmh: number;
  last_updated_at: string | null;
  active_order_number: string | null;
  active_order_status: string | null;
  trail: Array<[number, number]>;
}

export interface MapCustomerMarker {
  id: string;
  kind: string;
  name: string;
  phone: string;
  city_name: string;
  address: string;
  loyalty_tier: CustomerLoyaltyTier;
  is_active: boolean;
  is_verified: boolean;
  lat: number;
  lng: number;
}

export interface MapSearchPlaceResult {
  id: string;
  title: string;
  subtitle: string;
  display_name: string;
  category: string;
  type: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface MapSearchResponse {
  query: string;
  coordinates: MapSearchPlaceResult[];
  branches: MapBranchMarker[];
  riders: MapRiderMarker[];
  customers?: MapCustomerMarker[];
  places: MapSearchPlaceResult[];
}

export interface ReverseGeocodeResult {
  display_name: string;
  address_short: string;
  city: string;
  lat: number;
  lng: number;
}

export type CustomerLoyaltyTier = "STANDARD" | "SILVER" | "GOLD" | "VIP";

export interface TierProgressRecord {
  current_tier: CustomerLoyaltyTier;
  next_tier: CustomerLoyaltyTier | null;
  next_tier_label_ar: string | null;
  range_min: number;
  range_max: number;
  orders_count: number;
  orders_remaining: number;
  progress_percent: number;
}

export interface LoyaltyTierRule {
  code: CustomerLoyaltyTier;
  label_ar: string;
  min_orders: number;
  max_orders: number;
  discount_percent: number;
  discount_days: number;
}

export interface CustomerRecord {
  id: string;
  phone: string;
  email: string | null;
  full_name: string;
  preferred_language: "ar" | "en";
  is_active: boolean;
  roles: string[];
  loyalty_tier: CustomerLoyaltyTier;
  marketing_opt_in: boolean;
  city_name: string;
  default_address: string;
  default_lat: number | null;
  default_lng: number | null;
  has_location: boolean;
  admin_notes: string;
  push_devices_count?: number;
  push_status?: "READY" | "NEEDS_ACTION" | "NO_DEVICE";
  is_verified: boolean;
  orders_count: number;
  valid_orders_count: number;
  completed_orders_count: number;
  cancelled_orders_count: number;
  total_spent_iqd: number;
  last_order_at: string | null;
  tier_promoted_at: string | null;
  tier_discount_percent: number;
  tier_discount_expires_at: string | null;
  has_active_tier_discount: boolean;
  tier_discount_remaining_hours: number;
  tier_progress: TierProgressRecord;
  wallet_id: string | null;
  wallet_balance_iqd: number;
  loyalty_points: number;
  open_tickets_count: number;
  active_sessions_count: number;
  created_at: string;
  updated_at: string;
}

export interface CustomerDetailRecord extends CustomerRecord {
  recent_orders: Array<{
    id: string;
    order_number: string;
    order_type: string;
    status: string;
    store_name: string | null;
    total_iqd: number;
    payment_method: string;
    created_at: string;
  }>;
  wallet: {
    id: string | null;
    available_balance_iqd: number;
    held_balance_iqd: number;
    recent_ledger: Array<{
      id: string;
      entry_type: string;
      amount_iqd: number;
      balance_after_iqd: number;
      description: string;
      created_at: string;
    }>;
  };
  loyalty: {
    points_balance: number;
    lifetime_points: number;
    recent_transactions: Array<{
      id: string;
      points_delta: number;
      reason: string;
      created_at: string;
    }>;
  };
  support_tickets: Array<{
    id: string;
    category: string;
    subject: string;
    priority: string;
    status: string;
    created_at: string;
  }>;
  complaints: Array<{
    id: string;
    against_type: string;
    description: string;
    status: string;
    created_at: string;
  }>;
  sessions: UserSessionRecord[];
  notifications: Array<{
    id: string;
    channel: string;
    event_type: string;
    title_ar: string;
    body_ar: string;
    status: string;
    created_at: string;
  }>;
}

export interface CustomerStatsRecord {
  total_customers: number;
  active_customers: number;
  suspended_customers: number;
  vip_gold_customers: number;
  active_discount_customers: number;
  tier_counts: Record<CustomerLoyaltyTier, number>;
  tier_rules: LoyaltyTierRule[];
  new_last_30_days: number;
  total_customer_orders: number;
  total_customer_revenue_iqd: number;
  total_wallet_balance_iqd: number;
}

export interface CustomerWritePayload {
  full_name: string;
  phone: string;
  email?: string | null;
  preferred_language?: "ar" | "en";
  is_active?: boolean;
  loyalty_tier?: CustomerLoyaltyTier;
  marketing_opt_in?: boolean;
  city_name?: string;
  default_address?: string;
  default_lat?: number | null;
  default_lng?: number | null;
  admin_notes?: string;
  is_verified?: boolean;
}

export interface StoreHourRecord {
  id: string;
  branch: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

export interface AdminStoreBranchRecord extends StoreBranch {
  store_name_ar?: string;
  store_name_en?: string;
  store_type?: string;
  store_is_active?: boolean;
  is_open_override?: boolean | null;
  hours?: StoreHourRecord[];
}

export interface CategoryRecord {
  id: string;
  store: string | null;
  parent: string | null;
  name_ar: string;
  name_en: string;
  sort_order: number;
  is_active: boolean;
}

export interface MerchantStaffRecord {
  id: string;
  store: string;
  branch: string | null;
  user: string;
  user_phone: string;
  user_name: string;
  staff_role: "MANAGER" | "CATALOG_EDITOR" | "ORDER_OPERATOR";
  is_active: boolean;
}

export interface AdminMerchantStoreRecord {
  id: string;
  merchant: string;
  store_type: MerchantStore["store_type"];
  section_key?: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  phone: string;
  logo_url: string;
  cover_url: string;
  logo_display_url: string;
  cover_display_url: string;
  commission_rate_percent: string | number | null;
  sales_markup_enabled?: boolean;
  sales_markup_percent?: string | number | null;
  is_active: boolean;
  is_featured: boolean;
  is_accepting_orders: boolean;
  admin_notes: string;
  suspension_reason: string;
  rating_avg: string | number;
  owner_user_id: string;
  owner_name: string;
  owner_phone: string;
  owner_email: string | null;
  owner_is_active: boolean;
  merchant_status: "PENDING_REVIEW" | "ACTIVE" | "REJECTED" | "SUSPENDED";
  license_ref: string;
  verified_at: string | null;
  branches_count: number;
  active_branches_count: number;
  products_count: number;
  orders_count: number;
  completed_orders_count: number;
  total_sales_iqd: number;
  wallet_balance_iqd: number;
  staff_count: number;
  branches: AdminStoreBranchRecord[];
  created_at: string;
  updated_at: string;
}

export interface AdminMerchantStoreDetailRecord extends AdminMerchantStoreRecord {
  products: Array<ProductRecord & { description_ar?: string }>;
  categories: CategoryRecord[];
  staff: MerchantStaffRecord[];
  wallet: {
    id: string | null;
    available_balance_iqd: number;
    held_balance_iqd: number;
    recent_ledger: Array<{
      id: string;
      entry_type: string;
      amount_iqd: number;
      balance_after_iqd: number;
      description: string;
      created_at: string;
    }>;
  };
  recent_orders: Array<{
    id: string;
    order_number: string;
    status: string;
    customer_name: string;
    branch_name: string;
    rider_name: string | null;
    total_iqd: number;
    delivery_fee_iqd: number;
    created_at: string;
  }>;
  sessions: UserSessionRecord[];
  notifications: Array<{
    id: string;
    channel: string;
    event_type: string;
    title_ar: string;
    body_ar: string;
    status: string;
    created_at: string;
  }>;
}

export interface AdminMerchantStatsRecord {
  total_stores: number;
  active_stores: number;
  suspended_stores: number;
  featured_stores: number;
  pending_review_stores: number;
  accepting_orders_stores: number;
  total_branches: number;
  paused_branches: number;
  total_products: number;
  total_orders: number;
  total_sales_iqd: number;
  total_wallet_balance_iqd: number;
  by_type: Record<string, number>;
}

export interface AdminMerchantWritePayload {
  store_type: MerchantStore["store_type"];
  section_key?: string;
  name_ar: string;
  name_en?: string;
  description_ar?: string;
  phone?: string;
  commission_rate_percent?: number | string | null;
  sales_markup_enabled?: boolean;
  sales_markup_percent?: number | string | null;
  is_active?: boolean;
  is_featured?: boolean;
  is_accepting_orders?: boolean;
  admin_notes?: string;
  suspension_reason?: string;
  owner_name?: string;
  owner_phone: string;
  owner_email?: string | null;
  owner_password?: string;
  owner_is_active?: boolean;
  license_ref?: string;
  merchant_status?: "PENDING_REVIEW" | "ACTIVE" | "REJECTED" | "SUSPENDED";
  branch_city?: string | null;
  branch_name?: string;
  branch_address?: string;
  branch_lat?: string;
  branch_lng?: string;
  branch_delivery_fee_iqd?: number;
  branch_min_order_iqd?: number;
  branch_prep_time_minutes?: number;
}

export type PlatformInboxCategory =
  | "REPORTS"
  | "ORDERS"
  | "WALLETS"
  | "SUBSCRIPTIONS"
  | "RIDERS";

export interface PlatformInboxAlert {
  alert_key: string;
  category: PlatformInboxCategory;
  category_ar: string;
  severity: "URGENT" | "HIGH" | "INFO";
  requires_action: boolean;
  title_ar: string;
  body_ar: string;
  actor_name: string;
  actor_phone: string;
  target_nav: string;
  entity_type: string;
  entity_id: string;
  status: string;
  status_ar: string;
  amount_iqd: number | null;
  created_at: string;
  is_read: boolean;
}

export interface PlatformInboxSummary {
  total_count: number;
  unread_count: number;
  action_required_count: number;
  urgent_count: number;
  by_category: Record<
    PlatformInboxCategory,
    { total: number; unread: number; action_required: number }
  >;
}

export interface PlatformInboxResponse {
  summary: PlatformInboxSummary;
  items: PlatformInboxAlert[];
  pagination?: PaginationMeta;
}

export interface PlatformGeneralConfig {
  platform_name_ar: string;
  platform_name_en: string;
  company_legal_name: string;
  commercial_reg_no: string;
  tax_number: string;
  default_currency: string;
  currency_symbol: string;
  timezone: string;
  default_language: string;
  country_code: string;
  default_city: string;
  support_phone: string;
  support_whatsapp: string;
  support_email: string;
  hq_address_ar: string;
  working_hours_ar: string;
}

export interface PlatformServerConfig {
  public_api_url: string;
  websocket_url: string;
  admin_panel_url: string;
  sms_provider: "console" | "local_iraq_sms" | "twilio" | "whatsapp_otp";
  sms_sender_id: string;
  maps_provider: "leaflet_satellite" | "google";
  google_maps_api_key: string;
  smtp_host: string;
  smtp_port: number;
  smtp_from_email: string;
  webhook_orders_url: string;
  cors_origins_text: string;
  request_timeout_sec: number;
}

export interface PlatformMobileAppConfig {
  customer_android_version: string;
  customer_ios_version: string;
  rider_android_version: string;
  rider_ios_version: string;
  merchant_android_version: string;
  force_update_customer: boolean;
  force_update_rider: boolean;
  maintenance_mode: boolean;
  maintenance_message_ar: string;
  allow_guest_browsing: boolean;
  allow_cod_payment: boolean;
  allow_wallet_payment: boolean;
  allow_online_payment: boolean;
  enable_private_rider_orders: boolean;
  enable_non_partner_purchase: boolean;
  enable_order_chat: boolean;
  enable_live_tracking: boolean;
  location_ping_interval_sec: number;
  otp_expiry_seconds: number;
  otp_max_attempts: number;
  play_store_customer_url: string;
  app_store_customer_url: string;
  play_store_rider_url: string;
}

export interface PlatformInvoiceConfig {
  company_title_ar: string;
  company_title_en: string;
  logo_url: string;
  invoice_prefix: string;
  paper_size: "A4" | "THERMAL_80MM" | "THERMAL_58MM";
  accent_color: string;
  show_logo: boolean;
  show_qr_code: boolean;
  show_tax_number: boolean;
  show_customer_address: boolean;
  show_rider_info: boolean;
  show_store_info: boolean;
  show_payment_method: boolean;
  show_delivery_breakdown: boolean;
  tax_rate_percent: number;
  header_note_ar: string;
  footer_note_ar: string;
  terms_note_ar: string;
}

export interface PlatformOperationsConfig {
  default_delivery_fee_iqd: number;
  min_order_amount_iqd: number;
  max_cod_order_iqd: number;
  default_commission_percent: number;
  auto_dispatch_enabled: boolean;
  dispatch_radius_km: number;
  rider_accept_timeout_sec: number;
  merchant_accept_timeout_min: number;
  free_cancel_window_min: number;
  max_concurrent_rider_orders: number;
  auto_complete_after_hours: number;
}

export interface PlatformBackupPolicyConfig {
  auto_backup_enabled: boolean;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY";
  backup_time: string;
  day_of_week?: number;
  day_of_month?: number;
  retention_count: number;
  default_format: "json" | "sqlite";
  last_auto_backup_at?: string | null;
  last_auto_backup_status?: "ok" | "error" | null;
  last_auto_backup_file?: string;
  last_auto_backup_error?: string;
  next_scheduled_run_at?: string | null;
}

export interface PlatformLiveChatConfig {
  enabled: boolean;
  show_topbar_button: boolean;
  allow_customers: boolean;
  allow_riders: boolean;
  allow_restaurants: boolean;
  allow_markets: boolean;
  working_hours_enabled: boolean;
  working_hours_start: string;
  working_hours_end: string;
  offline_auto_reply_ar: string;
  auto_welcome_enabled: boolean;
  welcome_message_ar: string;
  closing_message_ar?: string;
  allow_attachments: boolean;
  allow_images_only: boolean;
  allow_voice_messages?: boolean;
  max_voice_duration_sec?: number;
  max_attachment_mb: number;
  max_message_length: number;
  reuse_open_thread: boolean;
  notify_user_on_admin_reply: boolean;
  auto_assign_on_reply: boolean;
  sla_first_response_minutes: number;
  auto_close_inactive_hours: number;
  allow_internal_notes: boolean;
  allow_ticket_escalation: boolean;
  page_title_ar: string;
  chat_accent_color: string;
  polling_interval_sec: number;
  sound_alerts_enabled: boolean;
  show_user_context_by_default: boolean;
  show_read_receipts: boolean;
  canned_replies: string[];
}

export interface PlatformSystemConfigRecord {
  general: PlatformGeneralConfig;
  server: PlatformServerConfig;
  mobile_app: PlatformMobileAppConfig;
  invoice: PlatformInvoiceConfig;
  operations: PlatformOperationsConfig;
  backup: PlatformBackupPolicyConfig;
  live_chat?: PlatformLiveChatConfig;
  updated_at?: string | null;
}

export interface ServerStatusRecord {
  runtime: {
    python_version: string;
    django_version: string;
    os_platform: string;
    hostname: string;
    app_env: string;
    debug: boolean;
    timezone: string;
    currency: string;
    server_time_iso: string;
  };
  cloud?: {
    provider: string;
    instance_name: string;
    region: string;
    instance_type: string;
    public_ip: string;
    https_enforced: boolean;
    hsts_seconds: number;
    mfa_required: boolean;
    allowed_hosts: string[];
    cors_allowed_origins: string[];
    active_urls: {
      public_site: string;
      api: string;
      websocket: string;
      admin: string;
      portal: string;
    };
  };
  memory?: {
    mem_total_mb: number;
    mem_used_mb: number;
    mem_available_mb: number;
    mem_used_percent: number;
    swap_total_mb: number;
    swap_used_mb: number;
  } | null;
  cache?: {
    backend: string;
    status: "ok" | "warn" | "error";
    latency_ms: number;
    detail_ar: string;
  };
  scheduler?: {
    status: "ok" | "warn" | "unknown";
    dispatch_last_heartbeat_at: string | null;
    backup_last_checked_at: string | null;
    heartbeat_age_seconds: number | null;
    detail_ar: string;
  };
  database: {
    engine: string;
    vendor: string;
    status: string;
    latency_ms: number;
    size_bytes: number;
    sqlite_backup_supported: boolean;
  };
  storage: {
    disk_total_gb: number;
    disk_used_gb: number;
    disk_free_gb: number;
    disk_used_percent: number;
    media_size_bytes: number;
    backups_count: number;
    backups_size_bytes: number;
    last_backup_at: string | null;
    backups_dir?: string;
  };
  counts: {
    users: number;
    orders: number;
    stores: number;
    riders: number;
    wallets: number;
    audit_logs: number;
    active_sessions: number;
  };
  security: {
    jwt_access_minutes: number;
    jwt_refresh_days: number;
    otp_expiry_seconds: number;
    otp_max_attempts: number;
    sms_provider: string;
    maps_provider: string;
    has_google_maps_key: boolean;
    admin_mfa_required?: boolean;
  };
}

export interface ConnectionTestCheck {
  key: string;
  label_ar: string;
  status: "ok" | "warn" | "error";
  latency_ms: number;
  detail_ar: string;
}

export interface ConnectionTestResult {
  overall_status: "ok" | "warn" | "error";
  checked_at: string;
  checks: ConnectionTestCheck[];
}

export interface DatabaseBackupRecord {
  filename: string;
  format: "json" | "sqlite";
  size_bytes: number;
  created_at: string;
  note: string;
  created_by: string;
  source?: "manual" | "scheduled" | string;
  record_count: number | null;
}

export interface BackupsListResponse {
  backups: DatabaseBackupRecord[];
  sqlite_supported: boolean;
  backup_config: PlatformBackupPolicyConfig;
}

export type LiveChatParticipantType =
  | "CUSTOMER"
  | "RIDER"
  | "RESTAURANT"
  | "SUPERMARKET"
  | "MARKET"
  | "GROCERY"
  | "MERCHANT";

export interface LiveChatThreadRecord {
  id: string;
  user_id: string;
  user_name: string;
  user_phone: string;
  participant_type: LiveChatParticipantType;
  participant_type_ar: string;
  store_id: string | null;
  store_name: string;
  order_id: string | null;
  order_number: string;
  subject: string;
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  status_ar: string;
  priority: "NORMAL" | "HIGH" | "URGENT";
  priority_ar: string;
  assigned_admin_id: string | null;
  assigned_admin_name: string;
  last_message_preview: string;
  last_message_at: string;
  unread_admin_count: number;
  unread_user_count: number;
  tags_json: string[];
  resolved_at: string | null;
  created_at: string;
}

export interface LiveChatMessageRecord {
  id: string;
  thread_id: string;
  sender_id: string | null;
  sender_name: string;
  sender_side: "USER" | "ADMIN" | "SYSTEM";
  message_type: "TEXT" | "IMAGE" | "FILE" | "AUDIO" | "SYSTEM";
  body: string;
  attachment_url: string;
  attachment_name: string;
  attachment_duration_seconds?: number | null;
  is_internal_note: boolean;
  client_msg_id: string;
  read_at: string | null;
  created_at: string;
}

export interface LiveChatSummaryRecord {
  total_unread_messages: number;
  unread_threads_count: number;
  open_count: number;
  pending_count: number;
  urgent_count: number;
  resolved_today_count: number;
  by_participant_type: Record<string, number>;
  recent_threads: LiveChatThreadRecord[];
  chat_settings?: PlatformLiveChatConfig;
}

export interface LiveChatContactRecord {
  user_id: string;
  full_name: string;
  phone: string;
  participant_type: LiveChatParticipantType;
  participant_type_ar: string;
  store_id: string | null;
  store_name: string;
  is_active: boolean;
}

export interface LiveChatUserContext {
  user: {
    id: string;
    full_name: string;
    phone: string;
    email: string;
    is_active: boolean;
    roles: string[];
    joined_at: string;
  };
  store: {
    id: string;
    name_ar: string;
    store_type: string;
    is_active: boolean;
    branches_count: number;
  } | null;
  rider: {
    id: string;
    status: string;
    is_online: boolean;
    vehicle_type: string;
    plate_number: string;
    city_name: string;
  } | null;
  wallet: {
    available_balance_iqd: number;
    held_balance_iqd: number;
  };
  recent_orders: Array<{
    id: string;
    order_number: string;
    status: string;
    total_iqd: number;
    created_at: string;
  }>;
  open_tickets_count: number;
  open_complaints_count: number;
}

export interface LiveChatThreadDetailResponse {
  thread: LiveChatThreadRecord;
  messages: LiveChatMessageRecord[];
  user_context: LiveChatUserContext;
}
