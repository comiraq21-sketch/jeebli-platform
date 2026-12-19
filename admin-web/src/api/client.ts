import type {
  AdminGlobalSessionRecord,
  AdminMerchantStatsRecord,
  AdminMerchantStoreDetailRecord,
  AdminMerchantStoreRecord,
  AdminMerchantWritePayload,
  AdminUser,
  ApiEnvelope,
  AuditLogRecord,
  AuthTokens,
  BackupsListResponse,
  CategoryRecord,
  CityRecord,
  CmsAppConfigRecord,
  CmsOverviewRecord,
  CMSPageRecord,
  CommissionRuleRecord,
  ComplaintRecord,
  ConnectionTestResult,
  CouponRecord,
  CustomerDetailRecord,
  CustomerRecord,
  CustomerStatsRecord,
  CustomerWritePayload,
  DashboardAnalytics,
  DatabaseBackupRecord,
  DeliveryPricingAndZonesPayload,
  DisputeRecord,
  DistrictRecord,
  FAQRecord,
  FeatureFlagRecord,
  FinanceSettingsRecord,
  FinanceSummaryRecord,
  LiveChatContactRecord,
  LiveChatMessageRecord,
  LiveChatSummaryRecord,
  LiveChatThreadDetailResponse,
  LiveChatThreadRecord,
  MapsConfigRecord,
  MapRiderMarker,
  MapSearchResponse,
  SettlementChannelsConfig,
  SettlementHubPayload,
  MerchantStaffRecord,
  MerchantStore,
  NotificationBroadcastPayload,
  NotificationCampaignRecord,
  NotificationRecipientOption,
  NotificationRecord,
  NotificationSettingsRecord,
  NotificationStatsRecord,
  NotificationTemplateRecord,
  OrderChatMessageRecord,
  OrderMonitorDetailRecord,
  OrderMonitorSummaryRecord,
  OrderRecord,
  PaginatedResult,
  PaginationMeta,
  PlatformSystemConfigRecord,
  ServerStatusRecord,
  PlatformExpensePayload,
  PlatformExpenseRecord,
  PlatformInboxResponse,
  ProductRecord,
  PromotionBannerRecord,
  ReconciliationRecord,
  ReportsResponse,
  ReverseGeocodeResult,
  RiderDetailRecord,
  RiderDocumentArchiveResponse,
  RiderDocumentRecord,
  RiderDocumentStatus,
  RiderRecord,
  RiderStatsRecord,
  RiderSubscriptionRecord,
  RiderVehicleTypeItem,
  RiderWritePayload,
  RolePermissionsMatrixResponse,
  SettlementRecord,
  StaffStatsRecord,
  StaffUserRecord,
  StaffWritePayload,
  StoreBranch,
  StoreHourRecord,
  SubscriptionPlanRecord,
  SupportDeskSettingsRecord,
  SupportStatsRecord,
  SupportTicketMessageRecord,
  SupportTicketRecord,
  SystemSettingRecord,
  TopUpRecord,
  UserPermissionsPayload,
  UserSessionRecord,
  WalletLedgerRecord,
  WalletRecord,
} from "../types/api";
import { emitActionFeedback, inferMutationFeedback } from "../utils/feedbackBus";
import type {
  AdminLandingBundle,
  AdminMaintenanceBundle,
  LandingConfig,
  LandingContactMessageRecord,
  MaintenanceConfig,
  PublicSitePageDraft,
  PublicSitePageRecord,
  SeoAdminBundle,
  SeoAuditReport,
  SeoConfig,
  SeoNotFoundLogRecord,
  SeoRedirectRecord,
  SeoSitemapEntry,
} from "../types/landing";

const STORAGE_KEY = "jeebli_admin_auth";

export interface StoredAuth {
  access: string;
  refresh: string;
  remember: boolean;
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(message: string, code = "API_ERROR", status = 400, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}:${rand}`;
}

const PENDING_IDEM_STORAGE_KEY = "jeebli_admin_pending_idem_keys_v1";
const inFlightFinancialIntents = new Set<string>();

function readPendingIdemMap(): Record<string, string> {
  try {
    const raw = sessionStorage.getItem(PENDING_IDEM_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writePendingIdemMap(map: Record<string, string>): void {
  try {
    sessionStorage.setItem(PENDING_IDEM_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Guarantees a stable Idempotency-Key per financial operation intent across
 * dropped responses / retries, and blocks duplicate concurrent clicks.
 */
export async function runIdempotentFinancial<T>(
  prefix: string,
  intentSignature: string,
  executor: (idempotencyKey: string) => Promise<T>,
  explicitKey?: string
): Promise<T> {
  const sig = `${prefix}:${intentSignature}`;
  if (inFlightFinancialIntents.has(sig)) {
    throw new ApiClientError("العملية المالية قيد التنفيذ حالياً، يرجى الانتظار وعدم تكرار الضغط.", "IN_FLIGHT", 409);
  }
  const map = readPendingIdemMap();
  const idemKey = explicitKey?.trim() || map[sig] || makeIdempotencyKey(prefix);
  if (!explicitKey) {
    map[sig] = idemKey;
    writePendingIdemMap(map);
  }
  inFlightFinancialIntents.add(sig);
  try {
    const result = await executor(idemKey);
    const updated = readPendingIdemMap();
    delete updated[sig];
    writePendingIdemMap(updated);
    return result;
  } catch (err) {
    if (err instanceof ApiClientError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
      const updated = readPendingIdemMap();
      delete updated[sig];
      writePendingIdemMap(updated);
    }
    throw err;
  } finally {
    inFlightFinancialIntents.delete(sig);
  }
}

export function getStoredAuth(): StoredAuth | null {
  const raw = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredAuth;
  } catch {
    return null;
  }
}

export function setStoredAuth(auth: StoredAuth | null): void {
  localStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);
  if (!auth) return;
  const target = auth.remember ? localStorage : sessionStorage;
  target.setItem(STORAGE_KEY, JSON.stringify(auth));
}

async function refreshAccessToken(current: StoredAuth): Promise<string | null> {
  const res = await fetch("/api/v1/auth/token/refresh/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: current.refresh }),
  });
  if (!res.ok) {
    setStoredAuth(null);
    return null;
  }
  const payload = (await res.json()) as ApiEnvelope<{ access: string }>;
  const updated: StoredAuth = { ...current, access: payload.data.access };
  setStoredAuth(updated);
  return updated.access;
}

async function requestEnvelope<T>(
  path: string,
  init: RequestInit = {},
  retryAuth = true
): Promise<ApiEnvelope<T>> {
  const auth = getStoredAuth();
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (!headers.has("Content-Type") && init.body && !isFormData) {
    headers.set("Content-Type", "application/json");
  }
  if (auth?.access && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${auth.access}`);
  }

  const res = await fetch(path, { ...init, headers });

  if (res.status === 401 && retryAuth && auth?.refresh && !path.includes("/auth/admin/login/")) {
    const newAccess = await refreshAccessToken(auth);
    if (newAccess) {
      headers.set("Authorization", `Bearer ${newAccess}`);
      return requestEnvelope<T>(path, { ...init, headers }, false);
    }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const errObj = json?.error;
    throw new ApiClientError(
      errObj?.message || "تعذر إتمام الطلب، يرجى التحقق والمحاولة مجدداً.",
      errObj?.code || "API_ERROR",
      res.status,
      errObj?.details && typeof errObj.details === "object" ? errObj.details : undefined
    );
  }

  // Trigger luxury global feedback popup on successful mutations across the entire Admin Dashboard
  const inferred = inferMutationFeedback(init.method || "GET", path);
  if (inferred) {
    emitActionFeedback({ ...inferred, priority: "auto" });
  }

  return json as ApiEnvelope<T>;
}

async function request<T>(path: string, init: RequestInit = {}, retryAuth = true): Promise<T> {
  const env = await requestEnvelope<T>(path, init, retryAuth);
  return env.data;
}

async function requestPaginated<T>(path: string, init: RequestInit = {}): Promise<PaginatedResult<T>> {
  const env = await requestEnvelope<T[]>(path, init);
  const items = Array.isArray(env.data) ? env.data : [];
  const p: PaginationMeta = env.meta?.pagination ?? {
    count: items.length,
    next: null,
    previous: null,
    page: 1,
    page_size: items.length || 20,
    total_items: items.length,
    total_pages: 1,
  };
  return { items, pagination: p };
}

export interface AdminMfaSetupPayload {
  mfa_setup_required: true;
  issuer: string;
  account_label: string;
  totp_secret: string;
  totp_uri: string;
  qr_svg_data_uri: string;
}

export type AdminLoginResult =
  | { mfa_setup_required?: false; tokens: AuthTokens; user: AdminUser }
  | AdminMfaSetupPayload;

export const api = {
  async adminLogin(
    identifier: string,
    password: string,
    totp_code: string,
    remember: boolean
  ): Promise<AdminLoginResult> {
    const data = await request<AdminLoginResult>(
      "/api/v1/auth/admin/login/",
      {
        method: "POST",
        body: JSON.stringify({ identifier, password, totp_code, device_id: "admin-web-browser" }),
      },
      false
    );
    if ("mfa_setup_required" in data && data.mfa_setup_required) {
      return data;
    }
    setStoredAuth({
      access: data.tokens.access,
      refresh: data.tokens.refresh,
      remember,
    });
    return data;
  },

  async logout() {
    try {
      await request("/api/v1/auth/logout/", { method: "POST", body: JSON.stringify({}) }, false);
    } finally {
      setStoredAuth(null);
    }
  },

  getMe: () => request<AdminUser>("/api/v1/accounts/me/"),
  updateMe: (payload: { full_name?: string; email?: string | null; preferred_language?: "ar" | "en" }) =>
    request<AdminUser>("/api/v1/accounts/me/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  changeMyPassword: (payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }) =>
    request<{ updated: boolean; message: string }>("/api/v1/accounts/me/change-password/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMfaSettings: () =>
    request<{ mfa_enabled: boolean; has_secret: boolean; mfa_enforced_by_policy?: boolean }>(
      "/api/v1/accounts/me/mfa/"
    ),
  setMfaEnabled: (enabled: boolean) =>
    request<{ mfa_enabled: boolean; has_secret: boolean; mfa_enforced_by_policy?: boolean }>(
      "/api/v1/accounts/me/mfa/",
      {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      }
    ),
  startMfaRotation: (current_password: string, current_totp_code: string) =>
    request<AdminMfaSetupPayload & { rotation_started: boolean; expires_in_seconds: number }>(
      "/api/v1/accounts/me/mfa/",
      {
        method: "POST",
        body: JSON.stringify({ action: "start_rotation", current_password, current_totp_code }),
      }
    ),
  confirmMfaRotation: (new_totp_code: string) =>
    request<{ rotated: boolean; mfa_enabled: boolean; has_secret: boolean; mfa_enforced_by_policy?: boolean }>(
      "/api/v1/accounts/me/mfa/",
      {
        method: "POST",
        body: JSON.stringify({ action: "confirm_rotation", new_totp_code }),
      }
    ),
  getDashboardAnalytics: () => request<DashboardAnalytics>("/api/v1/analytics/dashboard/"),

  getAdminUsers: (params = "") =>
    request<AdminUser[]>(`/api/v1/accounts/admin/users/${params ? `?${params}` : ""}`),
  toggleUserActive: (userId: string) =>
    request<AdminUser>(`/api/v1/accounts/admin/users/${userId}/toggle-active/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  getAdminRiders: (params = "") =>
    request<RiderRecord[]>(`/api/v1/accounts/admin/riders/${params ? `?${params}` : ""}`),
  getRiderVehicleTypes: () =>
    request<RiderVehicleTypeItem[]>("/api/v1/accounts/admin/riders/vehicle-types/"),
  saveRiderVehicleTypes: (items: RiderVehicleTypeItem[]) =>
    request<RiderVehicleTypeItem[]>("/api/v1/accounts/admin/riders/vehicle-types/", {
      method: "PUT",
      body: JSON.stringify({ items }),
    }),
  uploadRiderAvatar: (riderId: string, file: File) => {
    const fd = new FormData();
    fd.append("avatar", file);
    return request<RiderRecord>(`/api/v1/accounts/admin/riders/${riderId}/avatar/`, {
      method: "POST",
      body: fd,
    });
  },
  deleteRiderAvatar: (riderId: string) =>
    request<RiderRecord>(`/api/v1/accounts/admin/riders/${riderId}/avatar/`, {
      method: "DELETE",
    }),
  getRiderStats: () => request<RiderStatsRecord>("/api/v1/accounts/admin/riders/stats/"),
  getRiderDetail: (riderId: string) =>
    request<RiderDetailRecord>(`/api/v1/accounts/admin/riders/${riderId}/`),
  createRider: (payload: RiderWritePayload) =>
    request<RiderRecord>("/api/v1/accounts/admin/riders/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateRider: (riderId: string, payload: Partial<RiderWritePayload>) =>
    request<RiderRecord>(`/api/v1/accounts/admin/riders/${riderId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteRider: (riderId: string) =>
    request<{ deleted: boolean; mode: string; message: string }>(
      `/api/v1/accounts/admin/riders/${riderId}/`,
      { method: "DELETE" }
    ),
  updateRiderStatus: (riderId: string, status: string, rejection_reason = "") =>
    request<RiderRecord>(`/api/v1/accounts/admin/riders/${riderId}/status/`, {
      method: "PATCH",
      body: JSON.stringify({ status, rejection_reason }),
    }),
  toggleRiderAccount: (riderId: string) =>
    request<RiderRecord>(`/api/v1/accounts/admin/riders/${riderId}/toggle-active/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  resetRiderPassword: (riderId: string, new_password: string, revoke_sessions = true) =>
    request<{ updated: boolean; revoked_sessions: number; message: string }>(
      `/api/v1/accounts/admin/riders/${riderId}/reset-password/`,
      {
        method: "POST",
        body: JSON.stringify({ new_password, revoke_sessions }),
      }
    ),
  bulkUpdateRiderStatus: (rider_ids: string[], status: "ACTIVE" | "SUSPENDED" | "REJECTED", rejection_reason = "") =>
    request<{ updated_count: number; status: string }>("/api/v1/accounts/admin/riders/bulk-status/", {
      method: "POST",
      body: JSON.stringify({ rider_ids, status, rejection_reason }),
    }),
  adjustRiderWallet: (
    riderId: string,
    payload: { entry_type: string; amount_iqd: number; description: string }
  ) =>
    runIdempotentFinancial("rider-adj", `${riderId}:${JSON.stringify(payload)}`, (idemKey) =>
      request<{
        wallet_id: string;
        available_balance_iqd: number;
        entry: {
          id: string;
          entry_type: string;
          amount_iqd: number;
          balance_after_iqd: number;
          description: string;
          created_at: string;
        };
      }>(`/api/v1/accounts/admin/riders/${riderId}/wallet-adjust/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  sendRiderNotification: (
    riderId: string,
    payload: { channel: string; title_ar: string; body_ar: string }
  ) =>
    request<{
      id: string;
      channel: string;
      event_type: string;
      title_ar: string;
      body_ar: string;
      status: string;
      created_at: string;
    }>(`/api/v1/accounts/admin/riders/${riderId}/send-notification/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeRiderSessions: (riderId: string) =>
    request<{ revoked_count: number }>(
      `/api/v1/accounts/admin/riders/${riderId}/revoke-sessions/`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  approveAllRiderDocuments: (riderId: string) =>
    request<{ rider: RiderRecord; documents: RiderDocumentRecord[]; approved_count: number }>(
      `/api/v1/accounts/admin/riders/${riderId}/approve-all-documents/`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  getRiderDocumentArchive: (params = "") =>
    request<RiderDocumentArchiveResponse>(
      `/api/v1/accounts/admin/riders/documents/${params ? `?${params}` : ""}`
    ),
  uploadAdminRiderDocument: (formData: FormData) =>
    request<RiderDocumentRecord>("/api/v1/accounts/admin/riders/documents/", {
      method: "POST",
      body: formData,
    }),
  reviewRiderDocument: (
    docId: string,
    payload: {
      status?: RiderDocumentStatus;
      review_note?: string;
      title?: string;
      document_number?: string;
      expires_at?: string | null;
    }
  ) =>
    request<RiderDocumentRecord>(`/api/v1/accounts/admin/riders/documents/${docId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteRiderDocument: (docId: string) =>
    request<{ deleted: boolean; id: string }>(`/api/v1/accounts/admin/riders/documents/${docId}/`, {
      method: "DELETE",
    }),
  async downloadRidersCsv(params = "") {
    const auth = getStoredAuth();
    const res = await fetch(
      `/api/v1/accounts/admin/riders/export/${params ? `?${params}` : ""}`,
      {
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      }
    );
    if (!res.ok) throw new ApiClientError("تعذر تصدير قائمة المندوبين.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeebli-riders.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getStores: (params = "") =>
    request<MerchantStore[]>(`/api/v1/merchants/stores/${params ? `?${params}` : ""}`),
  getAdminStores: (params = "") =>
    request<AdminMerchantStoreRecord[]>(
      `/api/v1/merchants/admin/stores/${params ? `?${params}` : ""}`
    ),
  getAdminStoreStats: () =>
    request<AdminMerchantStatsRecord>("/api/v1/merchants/admin/stores/stats/"),
  getAdminStoreDetail: (storeId: string) =>
    request<AdminMerchantStoreDetailRecord>(`/api/v1/merchants/admin/stores/${storeId}/`),
  createAdminStore: (payload: AdminMerchantWritePayload) =>
    request<AdminMerchantStoreRecord>("/api/v1/merchants/admin/stores/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAdminStore: (storeId: string, payload: Partial<AdminMerchantWritePayload>) =>
    request<AdminMerchantStoreRecord>(`/api/v1/merchants/admin/stores/${storeId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAdminStore: (storeId: string) =>
    request<{ deleted: boolean; mode: string; message: string }>(
      `/api/v1/merchants/admin/stores/${storeId}/`,
      { method: "DELETE" }
    ),
  uploadStoreLogo: (storeId: string, file: File, kind: "logo" | "cover" = "logo") => {
    const fd = new FormData();
    fd.append(kind, file);
    return request<AdminMerchantStoreRecord>(`/api/v1/merchants/admin/stores/${storeId}/logo/`, {
      method: "POST",
      body: fd,
    });
  },
  deleteStoreLogo: (storeId: string, kind: "logo" | "cover" = "logo") =>
    request<AdminMerchantStoreRecord>(
      `/api/v1/merchants/admin/stores/${storeId}/logo/?kind=${kind}`,
      { method: "DELETE" }
    ),
  toggleStoreActive: (
    storeId: string,
    payload: { scope?: "store" | "account" | "both"; is_active?: boolean; reason?: string } = {}
  ) =>
    request<AdminMerchantStoreRecord>(
      `/api/v1/merchants/admin/stores/${storeId}/toggle-active/`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  bulkUpdateStores: (
    store_ids: string[],
    action: "ACTIVATE" | "SUSPEND" | "FEATURE" | "UNFEATURE" | "OPEN_ORDERS" | "CLOSE_ORDERS",
    reason = ""
  ) =>
    request<{ updated_count: number; action: string }>("/api/v1/merchants/admin/stores/bulk-status/", {
      method: "POST",
      body: JSON.stringify({ store_ids, action, reason }),
    }),
  resetStoreOwnerPassword: (storeId: string, new_password: string, revoke_sessions = true) =>
    request<{ updated: boolean; revoked_sessions: number; message: string }>(
      `/api/v1/merchants/admin/stores/${storeId}/reset-password/`,
      {
        method: "POST",
        body: JSON.stringify({ new_password, revoke_sessions }),
      }
    ),
  adjustStoreWallet: (
    storeId: string,
    payload: { entry_type: string; amount_iqd: number; description: string }
  ) =>
    runIdempotentFinancial("store-adj", `${storeId}:${JSON.stringify(payload)}`, (idemKey) =>
      request<{
        wallet_id: string;
        available_balance_iqd: number;
        entry: {
          id: string;
          entry_type: string;
          amount_iqd: number;
          balance_after_iqd: number;
          description: string;
          created_at: string;
        };
      }>(`/api/v1/merchants/admin/stores/${storeId}/wallet-adjust/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  sendStoreNotification: (
    storeId: string,
    payload: { channel: string; title_ar: string; body_ar: string }
  ) =>
    request<{
      id: string;
      channel: string;
      event_type: string;
      title_ar: string;
      body_ar: string;
      status: string;
      created_at: string;
    }>(`/api/v1/merchants/admin/stores/${storeId}/send-notification/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeStoreSessions: (storeId: string) =>
    request<{ revoked_count: number }>(
      `/api/v1/merchants/admin/stores/${storeId}/revoke-sessions/`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  addStoreStaff: (
    storeId: string,
    payload: {
      full_name: string;
      phone: string;
      password?: string;
      staff_role: "MANAGER" | "CATALOG_EDITOR" | "ORDER_OPERATOR";
      branch?: string | null;
    }
  ) =>
    request<MerchantStaffRecord>(`/api/v1/merchants/admin/stores/${storeId}/staff/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateMerchantStaff: (
    staffId: string,
    payload: Partial<{
      staff_role: "MANAGER" | "CATALOG_EDITOR" | "ORDER_OPERATOR";
      branch: string | null;
      is_active: boolean;
    }>
  ) =>
    request<MerchantStaffRecord>(`/api/v1/merchants/staff/${staffId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteMerchantStaff(staffId: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/merchants/staff/${staffId}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) {
      throw new ApiClientError("تعذر حذف الموظف.", "DELETE_ERROR", res.status);
    }
  },
  saveBranchHours: (
    branchId: string,
    hours: Array<{ day_of_week: number; open_time: string; close_time: string; is_closed: boolean }>
  ) =>
    request<StoreHourRecord[]>(`/api/v1/merchants/admin/branches/${branchId}/hours/`, {
      method: "PUT",
      body: JSON.stringify({ hours }),
    }),
  async downloadAdminStoresCsv(params = "") {
    const auth = getStoredAuth();
    const res = await fetch(
      `/api/v1/merchants/admin/stores/export/${params ? `?${params}` : ""}`,
      {
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      }
    );
    if (!res.ok) throw new ApiClientError("تعذر تصدير قائمة المتاجر.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeebli-merchants.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  toggleBranchPause: (branchId: string) =>
    request<StoreBranch>(`/api/v1/merchants/branches/${branchId}/toggle-pause/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  getCategories: (params = "") =>
    request<CategoryRecord[]>(`/api/v1/catalog/categories/${params ? `?${params}` : ""}`),
  createCategory: (payload: { store?: string | null; name_ar: string; name_en?: string }) =>
    request<CategoryRecord>("/api/v1/catalog/categories/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getProducts: (params = "") =>
    request<ProductRecord[]>(`/api/v1/catalog/products/${params ? `?${params}` : ""}`),
  createProduct: (payload: {
    store: string;
    category: string;
    name_ar: string;
    name_en?: string;
    description_ar?: string;
    sku?: string;
    base_price_iqd: number;
    sale_price_iqd?: number | null;
    is_available?: boolean;
  }) =>
    request<ProductRecord>("/api/v1/catalog/products/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProduct: (
    productId: string,
    payload: Partial<{
      category: string;
      name_ar: string;
      name_en: string;
      description_ar: string;
      sku: string;
      base_price_iqd: number;
      sale_price_iqd: number | null;
      is_available: boolean;
    }>
  ) =>
    request<ProductRecord>(`/api/v1/catalog/products/${productId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteProduct(productId: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/catalog/products/${productId}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) {
      throw new ApiClientError("تعذر حذف المنتج.", "DELETE_ERROR", res.status);
    }
  },

  // Staff Management, User Permissions, Role RBAC, Global Sessions & Audit Logs
  getStaffStats: () => request<StaffStatsRecord>("/api/v1/accounts/admin/staff/stats/"),
  getStaffUsers: (params = "") =>
    request<StaffUserRecord[]>(`/api/v1/accounts/admin/staff/${params ? `?${params}` : ""}`),
  createStaffUser: (payload: StaffWritePayload) =>
    request<StaffUserRecord>("/api/v1/accounts/admin/staff/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getStaffUserDetail: (id: string) =>
    request<{
      staff: StaffUserRecord;
      sessions: UserSessionRecord[];
      recent_audit_logs: AuditLogRecord[];
    }>(`/api/v1/accounts/admin/staff/${id}/`),
  updateStaffUser: (id: string, payload: Partial<StaffWritePayload>) =>
    request<StaffUserRecord>(`/api/v1/accounts/admin/staff/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteStaffUser: (id: string) =>
    request<{ removed: boolean; id: string }>(`/api/v1/accounts/admin/staff/${id}/`, {
      method: "DELETE",
    }),
  resetStaffPassword: (id: string, new_password: string, revoke_sessions = true) =>
    request<{ updated: boolean; revoked_sessions: number }>(
      `/api/v1/accounts/admin/staff/${id}/reset-password/`,
      {
        method: "POST",
        body: JSON.stringify({ new_password, revoke_sessions }),
      }
    ),
  revokeStaffSessions: (id: string) =>
    request<{ revoked_count: number }>(`/api/v1/accounts/admin/staff/${id}/revoke-sessions/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  getUserPermissions: (id: string) =>
    request<UserPermissionsPayload>(`/api/v1/accounts/admin/staff/${id}/permissions/`),
  updateUserPermissions: (
    id: string,
    payload: { permission_codes?: string[]; reset_to_role_defaults?: boolean }
  ) =>
    request<UserPermissionsPayload>(`/api/v1/accounts/admin/staff/${id}/permissions/`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getRolesPermissionsMatrix: () =>
    request<RolePermissionsMatrixResponse>("/api/v1/accounts/admin/roles/permissions/"),
  updateRolePermissions: (role_code: string, permission_codes: string[]) =>
    request<RolePermissionsMatrixResponse>("/api/v1/accounts/admin/roles/permissions/", {
      method: "PUT",
      body: JSON.stringify({ role_code, permission_codes }),
    }),
  getAdminGlobalSessions: () =>
    request<AdminGlobalSessionRecord[]>("/api/v1/accounts/admin/sessions/"),
  revokeAdminGlobalSession: (id: string) =>
    request<{ revoked: boolean; id: string }>(`/api/v1/accounts/admin/sessions/${id}/revoke/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  getAuditLogs: (params = "") =>
    request<AuditLogRecord[]>(`/api/v1/accounts/admin/audit-logs/${params ? `?${params}` : ""}`),
  async downloadAuditLogsCsv(params = "") {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/accounts/admin/audit-logs/export/${params ? `?${params}` : ""}`, {
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر تصدير سجل التدقيق.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeebli-audit-logs.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getSessions: () => request<UserSessionRecord[]>("/api/v1/auth/sessions/"),
  revokeSession: (sessionId: string) =>
    request<{ revoked: boolean }>(`/api/v1/auth/sessions/${sessionId}/`, { method: "DELETE" }),

  getHealthReady: () =>
    request<{ status: string; database: string; currency: string; timezone: string }>("/health/ready/"),

  // Orders & Automatic Remote Monitoring / Mediation
  getOrders: (params = "") =>
    request<OrderRecord[]>(`/api/v1/orders/${params ? `?${params}` : ""}`),
  getOrderMonitorSummary: () =>
    request<OrderMonitorSummaryRecord>("/api/v1/orders/monitor-summary/"),
  getOrderMonitorDetail: (orderId: string) =>
    request<OrderMonitorDetailRecord>(`/api/v1/orders/${orderId}/monitor-detail/`),
  reassignOrderRider: (orderId: string, rider_id: string, reason = "") =>
    request<OrderRecord>(`/api/v1/orders/${orderId}/reassign-rider/`, {
      method: "POST",
      body: JSON.stringify({ rider_id, reason }),
    }),
  mediateOrder: (
    orderId: string,
    payload: {
      target_party: "CUSTOMER" | "RIDER" | "MERCHANT" | "ALL";
      channel: "PUSH" | "SMS" | "EMAIL";
      title_ar: string;
      message_ar: string;
      post_to_order_chat?: boolean;
    }
  ) =>
    request<{ notified_count: number; targets: string[]; message_posted: boolean }>(
      `/api/v1/orders/${orderId}/mediate/`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  transitionOrder: (orderId: string, status: string, note = "") =>
    request<OrderRecord>(`/api/v1/orders/${orderId}/transition/`, {
      method: "POST",
      body: JSON.stringify({ status, note }),
    }),
  assignOrderRider: (orderId: string, riderId: string) =>
    request<OrderRecord>(`/api/v1/orders/${orderId}/assign-rider/`, {
      method: "POST",
      body: JSON.stringify({ rider_id: riderId }),
    }),
  cancelOrder: (orderId: string, reason_code: string, reason_text = "") =>
    request<OrderRecord>(`/api/v1/orders/${orderId}/cancel/`, {
      method: "POST",
      body: JSON.stringify({ reason_code, reason_text }),
    }),

  // Wallets & Reconciliation & Finance Settings
  getWallets: (params = "") =>
    request<WalletRecord[]>(`/api/v1/wallets/${params ? `?${params}` : ""}`),
  getWalletLedger: (walletId: string) =>
    request<WalletLedgerRecord[]>(`/api/v1/wallets/${walletId}/ledger/`),
  adjustWallet: (walletId: string, payload: { entry_type: string; amount_iqd: number; description: string }) =>
    runIdempotentFinancial("wallet-adj", `${walletId}:${JSON.stringify(payload)}`, (idemKey) =>
      request<{ wallet: WalletRecord; ledger_entry: WalletLedgerRecord }>(`/api/v1/wallets/${walletId}/adjust/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  updateWalletSettings: (walletId: string, payload: { allow_credit: boolean; credit_limit_iqd: number }) =>
    request<WalletRecord>(`/api/v1/wallets/admin/wallets/${walletId}/settings/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getTopUps: (params = "") =>
    request<TopUpRecord[]>(`/api/v1/wallets/topups/${params ? `?${params}` : ""}`),
  createManualTopUp: (formData: FormData) => {
    const existing = formData.get("idempotency_key");
    const explicitKey = typeof existing === "string" && existing.trim() ? existing.trim() : undefined;
    const sig = [
      formData.get("wallet_id") ?? "",
      formData.get("customer_id") ?? "",
      formData.get("rider_id") ?? "",
      formData.get("target_type") ?? "",
      formData.get("target_id") ?? "",
      formData.get("amount_iqd") ?? "",
      formData.get("method") ?? "",
      formData.get("reference_note") ?? "",
      formData.get("transfer_reference") ?? "",
      formData.get("submit_as_pending") ?? "",
    ].join(":");
    return runIdempotentFinancial(
      "manual-topup",
      sig,
      (idemKey) => {
        formData.set("idempotency_key", idemKey);
        return request<{ topup: TopUpRecord; wallet: WalletRecord; ledger_entry: WalletLedgerRecord }>(
          "/api/v1/wallets/admin/manual-topup/",
          { method: "POST", headers: { "Idempotency-Key": idemKey }, body: formData }
        );
      },
      explicitKey
    );
  },
  approveTopUp: (id: string) =>
    runIdempotentFinancial(`approve-topup-${id}`, id, (idemKey) =>
      request<TopUpRecord>(`/api/v1/wallets/topups/${id}/approve/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify({}),
      })
    ),
  rejectTopUp: (id: string, note = "") =>
    runIdempotentFinancial(`reject-topup-${id}`, `${id}:${note}`, (idemKey) =>
      request<TopUpRecord>(`/api/v1/wallets/topups/${id}/reject/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify({ note }),
      })
    ),
  getFinanceSummary: () =>
    request<FinanceSummaryRecord>("/api/v1/wallets/admin/summary/"),
  getFinanceSettings: () =>
    request<FinanceSettingsRecord>("/api/v1/wallets/admin/finance-settings/"),
  updateFinanceSettings: (payload: Partial<FinanceSettingsRecord>) =>
    request<FinanceSettingsRecord>("/api/v1/wallets/admin/finance-settings/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getGlobalLedger: (params = "") =>
    request<WalletLedgerRecord[]>(`/api/v1/wallets/admin/ledger/${params ? `?${params}` : ""}`),
  async downloadLedgerCsv(params = "") {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/wallets/admin/ledger/export/${params ? `?${params}` : ""}`, {
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر تصدير دفتر القيود المالية.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeebli-ledger.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getSettlements: (params = "") =>
    request<SettlementRecord[]>(`/api/v1/wallets/admin/settlements/${params ? `?${params}` : ""}`),
  createSettlement: (payload: {
    wallet: string;
    period_start: string;
    period_end: string;
    total_iqd: number;
    reference_no: string;
  }) =>
    runIdempotentFinancial("settlement", JSON.stringify(payload), (idemKey) =>
      request<SettlementRecord>("/api/v1/wallets/admin/settlements/", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  completeSettlement: (id: string) =>
    runIdempotentFinancial(`complete-settlement-${id}`, id, (idemKey) =>
      request<SettlementRecord>(`/api/v1/wallets/admin/settlements/${id}/complete/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify({}),
      })
    ),
  cancelSettlement: (id: string) =>
    runIdempotentFinancial(`cancel-settlement-${id}`, id, (idemKey) =>
      request<SettlementRecord>(`/api/v1/wallets/admin/settlements/${id}/cancel/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify({}),
      })
    ),
  getReconciliations: () => request<ReconciliationRecord[]>("/api/v1/wallets/reconcile/"),
  runReconciliation: () =>
    request<ReconciliationRecord>("/api/v1/wallets/reconcile/", { method: "POST", body: JSON.stringify({}) }),

  // Billing: Subscription Plans, Manual Subscriptions & Commission Rules
  getPlans: () => request<SubscriptionPlanRecord[]>("/api/v1/billing/plans/"),
  createPlan: (payload: Partial<SubscriptionPlanRecord>) =>
    request<SubscriptionPlanRecord>("/api/v1/billing/plans/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePlan: (id: string, payload: Partial<SubscriptionPlanRecord>) =>
    request<SubscriptionPlanRecord>(`/api/v1/billing/plans/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deletePlan(id: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/billing/plans/${id}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر حذف الباقة.", "DELETE_ERROR", res.status);
  },
  getSubscriptions: (params = "") =>
    request<RiderSubscriptionRecord[]>(`/api/v1/billing/subscriptions/${params ? `?${params}` : ""}`),
  manualActivateSubscription: (formData: FormData) =>
    request<RiderSubscriptionRecord>("/api/v1/billing/subscriptions/manual-activate/", {
      method: "POST",
      body: formData,
    }),
  approveSubscription: (id: string) =>
    request<RiderSubscriptionRecord>(`/api/v1/billing/subscriptions/${id}/approve/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  cancelSubscription: (id: string) =>
    request<RiderSubscriptionRecord>(`/api/v1/billing/subscriptions/${id}/cancel/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  getCommissionRules: () => request<CommissionRuleRecord[]>("/api/v1/billing/commission-rules/"),
  createCommissionRule: (payload: Partial<CommissionRuleRecord>) =>
    request<CommissionRuleRecord>("/api/v1/billing/commission-rules/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCommissionRule: (id: string, payload: Partial<CommissionRuleRecord>) =>
    request<CommissionRuleRecord>(`/api/v1/billing/commission-rules/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteCommissionRule(id: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/billing/commission-rules/${id}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر حذف قاعدة العمولة.", "DELETE_ERROR", res.status);
  },

  // Notifications & Campaigns Studio
  getNotificationTemplates: () =>
    request<NotificationTemplateRecord[]>("/api/v1/notifications/templates/"),
  createNotificationTemplate: (payload: Partial<NotificationTemplateRecord>) =>
    request<NotificationTemplateRecord>("/api/v1/notifications/templates/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateNotificationTemplate: (id: string, payload: Partial<NotificationTemplateRecord>) =>
    request<NotificationTemplateRecord>(`/api/v1/notifications/templates/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteNotificationTemplate(id: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/notifications/templates/${id}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر حذف القالب.", "DELETE_ERROR", res.status);
  },
  getNotifications: (params = "") =>
    request<NotificationRecord[]>(`/api/v1/notifications/items/${params ? `?${params}` : ""}`),
  broadcastNotification: (payload: NotificationBroadcastPayload) =>
    request<{ batch_id: string; sent_count: number; campaign_id?: string }>(
      "/api/v1/notifications/items/broadcast/",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  markNotificationRead: (id: string) =>
    request<NotificationRecord>(`/api/v1/notifications/items/${id}/mark-read/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  retryNotification: (id: string) =>
    request<NotificationRecord>(`/api/v1/notifications/admin/items/${id}/retry/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  deleteNotification: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/v1/notifications/admin/items/${id}/`, {
      method: "DELETE",
    }),
  markAllNotificationsRead: () =>
    request<{ marked_count: number }>("/api/v1/notifications/admin/items/mark-all-read/", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  async downloadNotificationsCsv(params = "") {
    const auth = getStoredAuth();
    const res = await fetch(
      `/api/v1/notifications/admin/items/export/${params ? `?${params}` : ""}`,
      {
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      }
    );
    if (!res.ok) throw new ApiClientError("تعذر تصدير سجل الإشعارات.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeebli-notifications.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getNotificationStats: () =>
    request<NotificationStatsRecord>("/api/v1/notifications/admin/stats/"),
  getNotificationCampaigns: () =>
    request<NotificationCampaignRecord[]>("/api/v1/notifications/admin/campaigns/"),
  resendNotificationCampaign: (id: string) =>
    request<{ batch_id: string; sent_count: number; campaign_id: string }>(
      `/api/v1/notifications/admin/campaigns/${id}/resend/`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  getNotificationRecipients: (search = "") =>
    request<NotificationRecipientOption[]>(
      `/api/v1/notifications/admin/recipients/${search ? `?search=${encodeURIComponent(search)}` : ""}`
    ),
  getNotificationSettings: () =>
    request<NotificationSettingsRecord>("/api/v1/notifications/admin/settings/"),
  updateNotificationSettings: (payload: Partial<NotificationSettingsRecord>) =>
    request<NotificationSettingsRecord>("/api/v1/notifications/admin/settings/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getPlatformInbox: (params = "") =>
    request<PlatformInboxResponse>(
      `/api/v1/notifications/admin/inbox/${params ? `?${params}` : ""}`
    ),
  markPlatformInboxRead: (alert_keys: string[]) =>
    request<{ marked_count: number; unread_count: number }>(
      "/api/v1/notifications/admin/inbox/mark-read/",
      {
        method: "POST",
        body: JSON.stringify({ alert_keys }),
      }
    ),
  markAllPlatformInboxRead: () =>
    request<{ marked_count: number; unread_count: number }>(
      "/api/v1/notifications/admin/inbox/mark-all-read/",
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    ),

  // Support, Complaints, Disputes, Coupons, FAQs, Order Chat & SLA Settings
  getSupportStats: () => request<SupportStatsRecord>("/api/v1/support/admin/stats/"),
  getSupportSettings: () => request<SupportDeskSettingsRecord>("/api/v1/support/admin/settings/"),
  updateSupportSettings: (payload: Partial<SupportDeskSettingsRecord>) =>
    request<SupportDeskSettingsRecord>("/api/v1/support/admin/settings/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getTickets: (params = "") =>
    request<SupportTicketRecord[]>(`/api/v1/support/tickets/${params ? `?${params}` : ""}`),
  createTicket: (payload: {
    user_id?: string;
    order?: string | null;
    category?: string;
    subject: string;
    description: string;
    priority?: string;
  }) =>
    request<SupportTicketRecord>("/api/v1/support/tickets/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTicket: (id: string, payload: Partial<SupportTicketRecord>) =>
    request<SupportTicketRecord>(`/api/v1/support/tickets/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getTicketMessages: (ticketId: string) =>
    request<SupportTicketMessageRecord[]>(`/api/v1/support/tickets/${ticketId}/messages/`),
  replyTicket: (
    ticketId: string,
    payload: {
      body: string;
      is_internal_note?: boolean;
      status?: string;
      priority?: string;
      assigned_admin?: string | null;
      notify_user?: boolean;
    }
  ) =>
    request<{ message: SupportTicketMessageRecord; ticket: SupportTicketRecord }>(
      `/api/v1/support/tickets/${ticketId}/reply/`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  getComplaints: (params = "") =>
    request<ComplaintRecord[]>(`/api/v1/support/complaints/${params ? `?${params}` : ""}`),
  updateComplaint: (id: string, payload: Partial<ComplaintRecord>) =>
    request<ComplaintRecord>(`/api/v1/support/complaints/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  resolveComplaint: (
    id: string,
    payload: {
      status: "INVESTIGATING" | "RESOLVED" | "DISMISSED";
      resolution_note?: string;
      compensation_iqd?: number;
      notify_complainant?: boolean;
    }
  ) =>
    runIdempotentFinancial(`complaint-${id}`, JSON.stringify(payload), (idemKey) =>
      request<{
        complaint: ComplaintRecord;
        wallet_credited_iqd: number;
        wallet_balance_after_iqd: number | null;
      }>(`/api/v1/support/complaints/${id}/resolve/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  getDisputes: (params = "") =>
    request<DisputeRecord[]>(`/api/v1/support/disputes/${params ? `?${params}` : ""}`),
  updateDispute: (id: string, payload: Partial<DisputeRecord>) =>
    request<DisputeRecord>(`/api/v1/support/disputes/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  resolveDispute: (
    id: string,
    payload: {
      status: "UNDER_REVIEW" | "RESOLVED_REFUND" | "RESOLVED_REJECTED";
      decision?: string;
      refund_amount_iqd?: number;
      execute_wallet_refund?: boolean;
      notify_user?: boolean;
    }
  ) =>
    runIdempotentFinancial(`dispute-${id}`, JSON.stringify(payload), (idemKey) =>
      request<{
        dispute: DisputeRecord;
        wallet_refunded_iqd: number;
        refund_created: boolean;
        wallet_balance_after_iqd: number | null;
      }>(`/api/v1/support/disputes/${id}/resolve/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  getOrderChatMessages: (orderId: string) =>
    request<{ chat_id: string; is_locked: boolean; messages: OrderChatMessageRecord[] }>(
      `/api/v1/messaging/orders/${orderId}/messages/`
    ),
  postOrderChatMessage: (orderId: string, body: string) =>
    request<OrderChatMessageRecord>(`/api/v1/messaging/orders/${orderId}/messages/`, {
      method: "POST",
      body: JSON.stringify({ message_type: "TEXT", body }),
    }),
  async downloadSupportCsv(section: "tickets" | "complaints" | "disputes") {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/support/admin/export/?section=${encodeURIComponent(section)}`, {
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر تصدير بيانات الدعم.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jeebli-${section}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getCoupons: () => request<CouponRecord[]>("/api/v1/support/coupons/"),
  createCoupon: (payload: Partial<CouponRecord>) =>
    request<CouponRecord>("/api/v1/support/coupons/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCoupon: (id: string, payload: Partial<CouponRecord>) =>
    request<CouponRecord>(`/api/v1/support/coupons/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteCoupon(id: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/support/coupons/${id}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر حذف الكوبون.", "DELETE_ERROR", res.status);
  },

  // CMS, Banners/Promotions, FAQs, Onboarding & Brand Config
  getCmsOverview: () => request<CmsOverviewRecord>("/api/v1/support/cms/overview/"),
  getCmsConfig: () => request<CmsAppConfigRecord>("/api/v1/support/cms/config/"),
  updateCmsConfig: (payload: Partial<CmsAppConfigRecord>) =>
    request<CmsAppConfigRecord>("/api/v1/support/cms/config/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getPublicContentBundle: (audience = "") =>
    request<{
      announcement: CmsAppConfigRecord["announcement"];
      brand_links: CmsAppConfigRecord["brand_links"];
      onboarding_slides: CmsAppConfigRecord["onboarding_slides"];
      active_banners: PromotionBannerRecord[];
      active_coupons?: Array<{
        id: string;
        code: string;
        discount_type: string;
        discount_value: number;
        min_order_iqd: number;
        is_active: boolean;
      }>;
      pages: CMSPageRecord[];
      faqs: FAQRecord[];
    }>(`/api/v1/support/public/content-bundle/${audience ? `?audience=${encodeURIComponent(audience)}` : ""}`),
  getPromotions: (params = "") =>
    request<PromotionBannerRecord[]>(`/api/v1/support/promotions/${params ? `?${params}` : ""}`),
  createPromotion: (payload: FormData | Record<string, unknown>) =>
    request<PromotionBannerRecord>("/api/v1/support/promotions/", {
      method: "POST",
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  updatePromotion: (id: string, payload: FormData | Record<string, unknown>) =>
    request<PromotionBannerRecord>(`/api/v1/support/promotions/${id}/`, {
      method: "PATCH",
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  async deletePromotion(id: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/support/promotions/${id}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر حذف البنر الإعلاني.", "DELETE_ERROR", res.status);
  },
  getCmsPages: () => request<CMSPageRecord[]>("/api/v1/support/cms-pages/"),
  seedDefaultCmsPages: () =>
    request<{ created_count: number; total_pages: number }>("/api/v1/support/cms-pages/seed-defaults/", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  createCmsPage: (payload: Partial<CMSPageRecord>) =>
    request<CMSPageRecord>("/api/v1/support/cms-pages/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCmsPage: (slug: string, payload: Partial<CMSPageRecord>) =>
    request<CMSPageRecord>(`/api/v1/support/cms-pages/${slug}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteCmsPage(slug: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/support/cms-pages/${slug}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر حذف الصفحة.", "DELETE_ERROR", res.status);
  },
  getFaqs: () => request<FAQRecord[]>("/api/v1/support/faqs/"),
  createFaq: (payload: Partial<FAQRecord>) =>
    request<FAQRecord>("/api/v1/support/faqs/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateFaq: (id: string, payload: Partial<FAQRecord>) =>
    request<FAQRecord>(`/api/v1/support/faqs/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteFaq: (id: string) =>
    fetch(`/api/v1/support/faqs/${id}/`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${getStoredAuth()?.access ?? ""}` },
    }),

  // Feature Flags & System Settings
  getFeatureFlags: () => request<FeatureFlagRecord[]>("/api/v1/support/feature-flags/"),
  toggleFeatureFlag: (id: string, is_enabled: boolean) =>
    request<FeatureFlagRecord>(`/api/v1/support/feature-flags/${id}/`, {
      method: "PATCH",
      body: JSON.stringify({ is_enabled }),
    }),
  getSystemSettings: () => request<SystemSettingRecord[]>("/api/v1/support/system-settings/"),

  // Reports + Multi-Section CSV download + Platform Expenses
  getReports: (params = "") =>
    request<ReportsResponse>(`/api/v1/analytics/reports/${params ? `?${params}` : ""}`),
  async downloadReportsCsv(
    params = "",
    section: "orders" | "pnl" | "stores" | "riders" | "governorates" | "expenses" = "orders"
  ) {
    const auth = getStoredAuth();
    const sep = params ? `&` : "";
    const res = await fetch(
      `/api/v1/analytics/reports/?${params}${sep}export_format=csv&report_section=${encodeURIComponent(section)}`,
      {
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      }
    );
    if (!res.ok) throw new ApiClientError("تعذر تصدير التقرير.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      section === "pnl" ? "jeebli-pnl-statement.csv" : `jeebli-${section}-report.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getPlatformExpenses: (params = "") =>
    request<PlatformExpenseRecord[]>(`/api/v1/analytics/expenses/${params ? `?${params}` : ""}`),
  createPlatformExpense: (payload: PlatformExpensePayload) =>
    request<PlatformExpenseRecord>("/api/v1/analytics/expenses/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePlatformExpense: (id: string, payload: Partial<PlatformExpensePayload>) =>
    request<PlatformExpenseRecord>(`/api/v1/analytics/expenses/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deletePlatformExpense: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/v1/analytics/expenses/${id}/`, {
      method: "DELETE",
    }),

  // Regions, Stores, Branches & Maps Config
  getCities: () => request<CityRecord[]>("/api/v1/regions/cities/?page_size=100"),
  getDistricts: (cityId = "") =>
    request<DistrictRecord[]>(`/api/v1/regions/districts/${cityId ? `?city=${encodeURIComponent(cityId)}` : ""}`),
  createStore: (payload: {
    store_type: string;
    name_ar: string;
    name_en?: string;
    description_ar?: string;
    is_active?: boolean;
    is_featured?: boolean;
  }) =>
    request<MerchantStore>("/api/v1/merchants/stores/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateStore: (id: string, payload: Partial<MerchantStore>) =>
    request<MerchantStore>(`/api/v1/merchants/stores/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createBranch: (payload: {
    store: string;
    city: string;
    district?: string | null;
    name: string;
    address_text: string;
    lat: string;
    lng: string;
    prep_time_minutes: number;
    min_order_iqd: number;
    delivery_fee_iqd: number;
  }) =>
    request<StoreBranch>("/api/v1/merchants/branches/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateBranch: (id: string, payload: Record<string, unknown>) =>
    request<StoreBranch>(`/api/v1/merchants/branches/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  async deleteBranch(id: string) {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/merchants/branches/${id}/`, {
      method: "DELETE",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) {
      throw new ApiClientError("تعذر حذف الفرع.", "DELETE_ERROR", res.status);
    }
  },
  getMapsConfig: () => request<MapsConfigRecord>("/api/v1/support/maps-config/"),
  updateMapsConfig: (payload: { provider: "google" | "leaflet_satellite"; google_api_key?: string }) =>
    request<MapsConfigRecord>("/api/v1/support/maps-config/", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getLiveRiders: () => request<MapRiderMarker[]>("/api/v1/dispatch/live-riders/"),
  updateRiderLocation: (
    riderId: string,
    payload: { lat: number; lng: number; is_online?: boolean }
  ) =>
    request<MapRiderMarker>(`/api/v1/dispatch/riders/${riderId}/location/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  searchMap: (
    q: string,
    scope: "all" | "places" | "branches" | "riders" | "customers" = "all"
  ) =>
    request<MapSearchResponse>(
      `/api/v1/support/maps-search/?q=${encodeURIComponent(q)}&scope=${encodeURIComponent(scope)}`
    ),
  reverseGeocode: (lat: number, lng: number) =>
    request<ReverseGeocodeResult>(
      `/api/v1/support/maps-reverse/?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`
    ),

  // Customers CRM
  getCustomers: (params = "") =>
    request<CustomerRecord[]>(
      `/api/v1/accounts/admin/customers/${params ? `?${params}` : ""}`
    ),
  getCustomerStats: () => request<CustomerStatsRecord>("/api/v1/accounts/admin/customers/stats/"),
  getCustomerDetail: (id: string) =>
    request<CustomerDetailRecord>(`/api/v1/accounts/admin/customers/${id}/`),
  createCustomer: (payload: CustomerWritePayload) =>
    request<CustomerRecord>("/api/v1/accounts/admin/customers/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCustomer: (id: string, payload: Partial<CustomerWritePayload>) =>
    request<CustomerRecord>(`/api/v1/accounts/admin/customers/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCustomer: (id: string) =>
    request<{ deleted: boolean; mode: string; message: string }>(
      `/api/v1/accounts/admin/customers/${id}/`,
      { method: "DELETE" }
    ),
  bulkUpdateCustomerStatus: (customer_ids: string[], is_active: boolean) =>
    request<{ updated_count: number; is_active: boolean }>(
      "/api/v1/accounts/admin/customers/bulk-status/",
      {
        method: "POST",
        body: JSON.stringify({ customer_ids, is_active }),
      }
    ),
  adjustCustomerWallet: (
    id: string,
    payload: { entry_type: string; amount_iqd: number; description: string }
  ) =>
    runIdempotentFinancial("cust-adj", `${id}:${JSON.stringify(payload)}`, (idemKey) =>
      request<{
        wallet_id: string;
        available_balance_iqd: number;
        entry: {
          id: string;
          entry_type: string;
          amount_iqd: number;
          balance_after_iqd: number;
          description: string;
          created_at: string;
        };
      }>(`/api/v1/accounts/admin/customers/${id}/wallet-adjust/`, {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  adjustCustomerLoyalty: (id: string, payload: { points_delta: number; reason: string }) =>
    request<{
      points_balance: number;
      lifetime_points: number;
      transaction: {
        id: string;
        points_delta: number;
        reason: string;
        created_at: string;
      };
    }>(`/api/v1/accounts/admin/customers/${id}/loyalty-adjust/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  sendCustomerNotification: (
    id: string,
    payload: { channel: string; title_ar: string; body_ar: string }
  ) =>
    request<{
      id: string;
      channel: string;
      event_type: string;
      title_ar: string;
      body_ar: string;
      status: string;
      created_at: string;
    }>(`/api/v1/accounts/admin/customers/${id}/send-notification/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeCustomerSessions: (id: string) =>
    request<{ revoked_count: number }>(
      `/api/v1/accounts/admin/customers/${id}/revoke-sessions/`,
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    ),
  resetCustomerPassword: (
    id: string,
    payload: { admin_password?: string; admin_totp_code?: string; new_password?: string }
  ) =>
    request<{
      reset: boolean;
      customer_id: string;
      temporary_password: string;
      revoked_sessions: number;
      must_change_on_next_login: boolean;
    }>(`/api/v1/accounts/admin/customers/${id}/reset-password/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  async downloadCustomersCsv(params = "") {
    const auth = getStoredAuth();
    const res = await fetch(
      `/api/v1/accounts/admin/customers/export/${params ? `?${params}` : ""}`,
      {
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      }
    );
    if (!res.ok) throw new ApiClientError("تعذر تصدير قائمة العملاء.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeebli-customers.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Audited Explicit Phone Reveal (requires customers.view_phone)
  revealUserPhone: (userId: string) =>
    request<{ user_id: string; phone: string }>(`/api/v1/accounts/admin/users/${userId}/reveal-phone/`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  // General Settings, Server Diagnostics, Real DB Backups, Invoice Designer & Mobile Config
  getPlatformSystemConfig: () =>
    request<PlatformSystemConfigRecord>("/api/v1/support/system/config/"),
  savePlatformSystemConfig: (
    payload: Partial<PlatformSystemConfigRecord> & { expected_updated_at?: string | null }
  ) =>
    request<PlatformSystemConfigRecord>("/api/v1/support/system/config/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  async uploadInvoiceLogo(file: File) {
    const auth = getStoredAuth();
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/v1/support/system/invoice-logo/", {
      method: "POST",
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      body: form,
    });
    const json = (await res.json().catch(() => null)) as
      | { data?: { logo_url: string; invoice: PlatformSystemConfigRecord["invoice"] }; error?: { message?: string } }
      | null;
    if (!res.ok || !json?.data) {
      throw new ApiClientError(json?.error?.message || "تعذر رفع شعار الفاتورة.", "UPLOAD_ERROR", res.status);
    }
    return json.data;
  },
  getServerStatus: () => request<ServerStatusRecord>("/api/v1/support/system/server-status/"),
  runConnectionTest: () =>
    request<ConnectionTestResult>("/api/v1/support/system/connection-test/", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  getSystemBackups: () => request<BackupsListResponse>("/api/v1/support/system/backups/"),
  createSystemBackup: (payload: { format: "json" | "sqlite"; note?: string }) =>
    request<{ backup: DatabaseBackupRecord; pruned_count: number }>("/api/v1/support/system/backups/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  async downloadSystemBackup(filename: string) {
    const auth = getStoredAuth();
    const res = await fetch(
      `/api/v1/support/system/backups/${encodeURIComponent(filename)}/download/`,
      {
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
      }
    );
    if (!res.ok) {
      throw new ApiClientError("تعذر تنزيل ملف النسخة الاحتياطية.", "DOWNLOAD_ERROR", res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  deleteSystemBackup: (filename: string) =>
    request<{ deleted: boolean; filename: string }>(
      `/api/v1/support/system/backups/${encodeURIComponent(filename)}/`,
      { method: "DELETE" }
    ),
  getRiderAppConfig: () =>
    request<{ config: Record<string, unknown>; updated_at: string | null }>("/api/v1/support/rider-app/config/"),
  saveRiderAppConfig: (config: Record<string, unknown>) =>
    request<{ config: Record<string, unknown>; updated_at: string }>("/api/v1/support/rider-app/config/", {
      method: "PUT",
      body: JSON.stringify({ config }),
    }),
  getTestDataStatus: () =>
    request<{ active: boolean; seeded_at?: string; purged_at?: string; counts: Record<string, number> }>(
      "/api/v1/support/test-data/status/"
    ),
  seedTestData: () =>
    request<{ active: boolean; seeded_at: string; counts: Record<string, number> }>(
      "/api/v1/support/test-data/seed/",
      { method: "POST", body: JSON.stringify({}) }
    ),
  purgeTestData: () =>
    request<{ purged: boolean; deleted: Record<string, number> }>(
      "/api/v1/support/test-data/purge/",
      { method: "POST", body: JSON.stringify({}) }
    ),
  getPublicMobileConfig: () => request<Record<string, unknown>>("/api/v1/support/public/mobile-config/"),
  getCustomerAppConfig: () =>
    request<{ id: string; key: string; config: Record<string, unknown>; updated_at: string | null }>(
      "/api/v1/support/customer-app-config/"
    ),
  saveCustomerAppConfig: (
    config: Record<string, unknown>,
    expectedUpdatedAt?: string | null
  ) =>
    request<{ id: string; key: string; config: Record<string, unknown>; updated_at: string | null }>(
      "/api/v1/support/customer-app-config/",
      {
        method: "PUT",
        body: JSON.stringify({
          config,
          ...(expectedUpdatedAt ? { expected_updated_at: expectedUpdatedAt } : {}),
        }),
      }
    ),
  uploadCustomerAppMedia: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ url: string; relative_url: string; path: string; size: number }>(
      "/api/v1/support/customer-app-media/",
      {
        method: "POST",
        body: fd,
      }
    );
  },
  updateSystemSetting: (
    id: string,
    payload: { value_json: Record<string, unknown>; description?: string; is_public?: boolean }
  ) =>
    request<SystemSettingRecord>(`/api/v1/support/system-settings/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Live Support Chat (Topbar Quick Chat + Independent Browser Tab)
  getLiveChatSummary: () =>
    request<LiveChatSummaryRecord>("/api/v1/messaging/live-chat/admin/summary/"),
  getLiveChatThreads: (params = "") =>
    request<LiveChatThreadRecord[]>(
      `/api/v1/messaging/live-chat/admin/threads/${params ? `?${params}` : ""}`
    ),
  getLiveChatContacts: (params = "") =>
    request<LiveChatContactRecord[]>(
      `/api/v1/messaging/live-chat/admin/contacts/${params ? `?${params}` : ""}`
    ),
  startAdminLiveChat: (payload: {
    user_id?: string;
    phone?: string;
    subject?: string;
    priority?: "NORMAL" | "HIGH" | "URGENT";
    initial_message?: string;
  }) =>
    request<{ thread: LiveChatThreadRecord; created: boolean }>(
      "/api/v1/messaging/live-chat/admin/threads/start/",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  getAdminLiveChatDetail: (threadId: string, peek = false) =>
    request<LiveChatThreadDetailResponse>(
      `/api/v1/messaging/live-chat/admin/threads/${threadId}/${peek ? "?peek=1" : ""}`
    ),
  updateAdminLiveChatThread: (
    threadId: string,
    payload: Partial<{
      status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
      priority: "NORMAL" | "HIGH" | "URGENT";
      assigned_admin: string | null;
      subject: string;
      tags_json: string[];
    }>
  ) =>
    request<LiveChatThreadRecord>(`/api/v1/messaging/live-chat/admin/threads/${threadId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  markLiveChatRead: (threadId: string) =>
    request<{ thread_id: string; unread_admin_count: number }>(
      `/api/v1/messaging/live-chat/admin/threads/${threadId}/mark-read/`,
      { method: "POST", body: JSON.stringify({}) }
    ),
  convertLiveChatToTicket: (threadId: string, payload?: { subject?: string }) =>
    request<{ ticket_id: string; subject: string; status: string }>(
      `/api/v1/messaging/live-chat/admin/threads/${threadId}/convert-ticket/`,
      { method: "POST", body: JSON.stringify(payload || {}) }
    ),
  endAdminLiveChat: (threadId: string, closing_message?: string) =>
    request<{ thread: LiveChatThreadRecord; closing_message: LiveChatMessageRecord }>(
      `/api/v1/messaging/live-chat/admin/threads/${threadId}/end/`,
      { method: "POST", body: JSON.stringify(closing_message ? { closing_message } : {}) }
    ),
  async sendLiveChatMessage(
    threadId: string,
    payload: {
      body?: string;
      is_internal_note?: boolean;
      attachment?: File | null;
      client_msg_id?: string;
      duration_seconds?: number | null;
    }
  ) {
    if (payload.attachment) {
      const auth = getStoredAuth();
      const form = new FormData();
      if (payload.body) form.append("body", payload.body);
      if (payload.is_internal_note) form.append("is_internal_note", "true");
      if (payload.client_msg_id) form.append("client_msg_id", payload.client_msg_id);
      if (payload.duration_seconds != null) {
        form.append("duration_seconds", String(payload.duration_seconds));
      }
      form.append("attachment", payload.attachment);
      const res = await fetch(`/api/v1/messaging/live-chat/threads/${threadId}/messages/`, {
        method: "POST",
        headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
        body: form,
      });
      const json = (await res.json().catch(() => null)) as
        | { data?: { message: LiveChatMessageRecord; thread: LiveChatThreadRecord }; error?: { message?: string } }
        | null;
      if (!res.ok || !json?.data) {
        throw new ApiClientError(json?.error?.message || "تعذر إرسال الرسالة.", "SEND_ERROR", res.status);
      }
      return json.data;
    }
    return request<{ message: LiveChatMessageRecord; thread: LiveChatThreadRecord }>(
      `/api/v1/messaging/live-chat/threads/${threadId}/messages/`,
      {
        method: "POST",
        body: JSON.stringify({
          body: payload.body || "",
          is_internal_note: Boolean(payload.is_internal_note),
          client_msg_id: payload.client_msg_id || "",
        }),
      }
    );
  },
  getDeliveryPricingAndZones: () =>
    request<DeliveryPricingAndZonesPayload>("/api/v1/dispatch/admin/pricing-and-zones/"),
  saveDeliveryPricingAndZones: (payload: Partial<DeliveryPricingAndZonesPayload>) =>
    request<DeliveryPricingAndZonesPayload>("/api/v1/dispatch/admin/pricing-and-zones/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getSettlementHub: () =>
    request<SettlementHubPayload>("/api/v1/billing/admin/settlement-hub/"),
  saveSettlementHub: (payload: {
    config?: SettlementChannelsConfig;
    rider_override?: {
      rider_id: string;
      pay_mode: "PER_ORDER" | "MONTHLY_SALARY" | "HYBRID";
      monthly_salary_iqd: number;
      cash_limit_iqd: number;
    };
  }) =>
    request<SettlementHubPayload>("/api/v1/billing/admin/settlement-hub/", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  recordRiderDeposit: (payload: {
    rider_id: string;
    amount_iqd: number;
    method: "CASH_OFFICE" | "WHATSAPP" | "ZAIN_CASH" | "BANK_TRANSFER";
    reference?: string;
    note?: string;
  }) =>
    runIdempotentFinancial("rider-dep", JSON.stringify(payload), (idemKey) =>
      request<{ hub: SettlementHubPayload }>("/api/v1/billing/admin/rider-deposits/", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),
  recordMerchantPayout: (payload: {
    store_id: string;
    amount_iqd: number;
    method: "CASH_OFFICE" | "ZAIN_CASH" | "BANK_TRANSFER" | "WHATSAPP";
    reference?: string;
    note?: string;
  }) =>
    runIdempotentFinancial("merchant-payout", JSON.stringify(payload), (idemKey) =>
      request<{ hub: SettlementHubPayload }>("/api/v1/billing/admin/merchant-payouts/", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),

  // Paginated list helpers (returning items + total count & pages)
  getOrdersPage: (params = "") =>
    requestPaginated<OrderRecord>(`/api/v1/orders/${params ? `?${params}` : ""}`),
  getCustomersPage: (params = "") =>
    requestPaginated<CustomerRecord>(`/api/v1/accounts/admin/customers/${params ? `?${params}` : ""}`),
  getAdminRidersPage: (params = "") =>
    requestPaginated<RiderRecord>(`/api/v1/accounts/admin/riders/${params ? `?${params}` : ""}`),
  getAdminStoresPage: (params = "") =>
    requestPaginated<AdminMerchantStoreRecord>(`/api/v1/merchants/admin/stores/${params ? `?${params}` : ""}`),
  getGlobalLedgerPage: (params = "") =>
    requestPaginated<WalletLedgerRecord>(`/api/v1/wallets/admin/ledger/${params ? `?${params}` : ""}`),
  getSupportTicketsPage: (params = "") =>
    requestPaginated<SupportTicketRecord>(`/api/v1/support/tickets/${params ? `?${params}` : ""}`),
  getAuditLogsPage: (params = "") =>
    requestPaginated<AuditLogRecord>(`/api/v1/accounts/admin/audit-logs/${params ? `?${params}` : ""}`),
  getNotificationCampaignsPage: (params = "") =>
    requestPaginated<NotificationCampaignRecord>(
      `/api/v1/notifications/admin/campaigns/${params ? `?${params}` : ""}`
    ),
  getNotificationsPage: (params = "") =>
    requestPaginated<NotificationRecord>(
      `/api/v1/notifications/items/${params ? `?${params}` : ""}`
    ),
  getComplaintsPage: (params = "") =>
    requestPaginated<ComplaintRecord>(
      `/api/v1/support/complaints/${params ? `?${params}` : ""}`
    ),
  getDisputesPage: (params = "") =>
    requestPaginated<DisputeRecord>(
      `/api/v1/support/disputes/${params ? `?${params}` : ""}`
    ),
  getWalletsPage: (params = "") =>
    requestPaginated<WalletRecord>(
      `/api/v1/wallets/${params ? `?${params}` : ""}`
    ),
  getTopUpsPage: (params = "") =>
    requestPaginated<TopUpRecord>(
      `/api/v1/wallets/topups/${params ? `?${params}` : ""}`
    ),

  // Catalog Extended APIs (Categories edit/delete, Import/Export, Inventory, Variants, Options, Service Areas)
  updateCategory: (id: string, payload: Record<string, unknown>) =>
    request<CategoryRecord>(`/api/v1/catalog/categories/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: string) =>
    request<void>(`/api/v1/catalog/categories/${id}/`, { method: "DELETE" }),
  exportStoreProductsCsv: async (storeId: string) => {
    const auth = getStoredAuth();
    const res = await fetch(`/api/v1/catalog/stores/${storeId}/products/export/`, {
      headers: auth?.access ? { Authorization: `Bearer ${auth.access}` } : {},
    });
    if (!res.ok) throw new ApiClientError("تعذر تصدير منتجات المتجر.", "EXPORT_ERROR", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `store-${storeId}-products.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  importStoreProductsCsv: (storeId: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ created: number; updated: number; errors?: string[] }>(
      `/api/v1/catalog/stores/${storeId}/products/import/`,
      { method: "POST", body: fd }
    );
  },
  getInventory: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/catalog/inventory/${params ? `?${params}` : ""}`),
  getLowStockInventory: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/catalog/inventory/low-stock/${params ? `?${params}` : ""}`),
  updateInventory: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/catalog/inventory/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getStoreProducts: (storeId: string) =>
    request<Array<Record<string, unknown>>>(`/api/v1/catalog/products/?store=${encodeURIComponent(storeId)}`),
  getProductVariants: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/catalog/variants/${params ? `?${params}` : ""}`),
  createProductVariant: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/catalog/variants/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProductVariant: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/catalog/variants/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProductVariant: (id: string) =>
    request<void>(`/api/v1/catalog/variants/${id}/`, { method: "DELETE" }),
  getProductOptions: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/catalog/options/${params ? `?${params}` : ""}`),
  createProductOption: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/catalog/options/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProductOption: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/catalog/options/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProductOption: (id: string) =>
    request<void>(`/api/v1/catalog/options/${id}/`, { method: "DELETE" }),
  getServiceAreas: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/merchants/service-areas/${params ? `?${params}` : ""}`),
  createServiceArea: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/merchants/service-areas/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateServiceArea: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/merchants/service-areas/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteServiceArea: (id: string) =>
    request<void>(`/api/v1/merchants/service-areas/${id}/`, { method: "DELETE" }),

  // Orders Extended APIs (Manual create, Pricing rules CRUD, Server CSV Export)
  createManualOrder: (payload: Record<string, unknown>, idempotencyKey?: string) =>
    runIdempotentFinancial(
      "manual-order",
      JSON.stringify(payload),
      (idemKey) =>
        request<OrderRecord>("/api/v1/orders/", {
          method: "POST",
          headers: { "Idempotency-Key": idemKey },
          body: JSON.stringify(payload),
        }),
      idempotencyKey
    ),
  exportOrdersServerCsv: async (params = "") => {
    const token = getStoredAuth()?.access;
    const res = await fetch(`/api/v1/orders/export/${params ? `?${params}` : ""}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`فشل تصدير الطلبات (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jeebli-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
  getPricingRules: () => request<Array<Record<string, unknown>>>("/api/v1/orders/pricing-rules/"),
  createPricingRule: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/orders/pricing-rules/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePricingRule: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/orders/pricing-rules/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deletePricingRule: (id: string) =>
    request<void>(`/api/v1/orders/pricing-rules/${id}/`, { method: "DELETE" }),

  // Billing Extended APIs (Plans CRUD, Manual Activate JSON with Idempotency-Key, Commission Entries)
  getCommissionEntries: (params = "") =>
    requestPaginated<Record<string, unknown>>(`/api/v1/billing/commissions/${params ? `?${params}` : ""}`),
  createSubscriptionPlan: (payload: Record<string, unknown>) =>
    request<SubscriptionPlanRecord>("/api/v1/billing/plans/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSubscriptionPlan: (id: string, payload: Record<string, unknown>) =>
    request<SubscriptionPlanRecord>(`/api/v1/billing/plans/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  manualActivateSubscriptionJson: (payload: Record<string, unknown>) =>
    runIdempotentFinancial("sub-activate", JSON.stringify(payload), (idemKey) =>
      request<RiderSubscriptionRecord>("/api/v1/billing/subscriptions/manual-activate/", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: JSON.stringify(payload),
      })
    ),

  // Regions Extended APIs (Full CRUD for Cities, Districts, Geofences, Addresses, Saved Locations)
  createCity: (payload: Record<string, unknown>) =>
    request<CityRecord>("/api/v1/regions/cities/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCity: (id: string, payload: Record<string, unknown>) =>
    request<CityRecord>(`/api/v1/regions/cities/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCity: (id: string) =>
    request<void>(`/api/v1/regions/cities/${id}/`, { method: "DELETE" }),
  createDistrict: (payload: Record<string, unknown>) =>
    request<DistrictRecord>("/api/v1/regions/districts/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateDistrict: (id: string, payload: Record<string, unknown>) =>
    request<DistrictRecord>(`/api/v1/regions/districts/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteDistrict: (id: string) =>
    request<void>(`/api/v1/regions/districts/${id}/`, { method: "DELETE" }),
  getGeofences: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/regions/geofences/${params ? `?${params}` : ""}`),
  createGeofence: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/regions/geofences/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateGeofence: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/regions/geofences/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteGeofence: (id: string) =>
    request<void>(`/api/v1/regions/geofences/${id}/`, { method: "DELETE" }),
  getAddresses: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/regions/addresses/${params ? `?${params}` : ""}`),
  createAddress: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/regions/addresses/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAddress: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/regions/addresses/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAddress: (id: string) =>
    request<void>(`/api/v1/regions/addresses/${id}/`, { method: "DELETE" }),
  getSavedLocations: (params = "") =>
    request<Array<Record<string, unknown>>>(`/api/v1/regions/saved-locations/${params ? `?${params}` : ""}`),
  createSavedLocation: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/v1/regions/saved-locations/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateSavedLocation: (id: string, payload: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/v1/regions/saved-locations/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSavedLocation: (id: string) =>
    request<void>(`/api/v1/regions/saved-locations/${id}/`, { method: "DELETE" }),

  // CMS Content Unification Migration
  migrateCmsFromCustomerApp: () =>
    request<{
      before: { coupons: number; banners: number; faqs: number; pages: number };
      after: { coupons: number; banners: number; faqs: number; pages: number };
      source_counts: { coupons: number; banners: number; faqs: number; pages: number };
      migrated: { coupons: number; banners: number; faqs: number; pages: number };
      zero_loss_verified: boolean;
      source_of_truth: string;
    }>("/api/v1/support/cms/migrate-from-customer-app/", {
      method: "POST",
      body: JSON.stringify({}),
    }),

  // Push Device Registry (ADMIN / MERCHANT roles)
  registerPushDevice: (payload: { token: string; role: "ADMIN" | "MERCHANT" | "RIDER" | "CUSTOMER"; platform: "WEB" | "ANDROID" | "IOS"; device_id?: string }) =>
    request<{ id: string; fcm_configured: boolean }>("/api/v1/notifications/devices/register/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  unregisterPushDevice: (payload: { token?: string; device_id?: string } = {}) =>
    request<{ revoked: number }>("/api/v1/notifications/devices/unregister/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Public Landing Website CMS & Contact Messages
  getAdminLandingConfig: () => request<AdminLandingBundle>("/api/v1/support/landing/admin/config/"),
  saveAdminLandingDraft: (config: LandingConfig) =>
    request<{ saved: boolean; draft: LandingConfig }>("/api/v1/support/landing/admin/config/", {
      method: "PUT",
      body: JSON.stringify({ config }),
    }),
  publishAdminLanding: (config: LandingConfig, note = "") =>
    request<{ published: boolean; version_number: number; version_id: string; config: LandingConfig }>(
      "/api/v1/support/landing/admin/publish/",
      {
        method: "POST",
        body: JSON.stringify({ config, note }),
      }
    ),
  rollbackAdminLanding: (version_id?: string) =>
    request<{ rolled_back: boolean; restored_from_version: number; version_number: number; config: LandingConfig }>(
      "/api/v1/support/landing/admin/rollback/",
      {
        method: "POST",
        body: JSON.stringify(version_id ? { version_id } : {}),
      }
    ),
  uploadAdminLandingMedia: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ url: string; filename: string; size_bytes: number }>(
      "/api/v1/support/landing/admin/upload/",
      { method: "POST", body: fd }
    );
  },
  getAdminLandingMessages: (status?: string) =>
    request<{
      items: LandingContactMessageRecord[];
      counts: { total: number; new: number; read: number; replied: number };
    }>(`/api/v1/support/landing/admin/messages/${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  updateAdminLandingMessage: (
    id: string,
    payload: { status: "NEW" | "READ" | "REPLIED"; admin_note?: string }
  ) =>
    request<{ id: string; status: string; admin_note: string }>(
      `/api/v1/support/landing/admin/messages/${id}/`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  // Global System Maintenance Mode (strictly requires `maintenance.manage`)
  getAdminMaintenance: () => request<AdminMaintenanceBundle>("/api/v1/support/maintenance/admin/"),
  saveAdminMaintenance: (config: MaintenanceConfig, confirm_active_orders = false) =>
    request<{
      saved: boolean;
      action: string;
      is_active: boolean;
      schedule_active: boolean;
      active_orders_count: number;
      config: MaintenanceConfig;
    }>("/api/v1/support/maintenance/admin/", {
      method: "PUT",
      body: JSON.stringify({ config, confirm_active_orders }),
    }),

  // Public Pages CMS (Privacy Policy, Terms & Conditions, Custom Pages)
  listPublicPagesAdmin: (params = "") =>
    request<{ items: PublicSitePageRecord[] }>(
      `/api/v1/support/pages/admin/${params ? `?${params}` : ""}`
    ),
  createPublicPageAdmin: (payload: Partial<PublicSitePageDraft> & { publish_now?: boolean; note?: string }) =>
    request<{ page: PublicSitePageRecord }>("/api/v1/support/pages/admin/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getPublicPageAdmin: (id: string) =>
    request<{ page: PublicSitePageRecord }>(`/api/v1/support/pages/admin/${id}/`),
  updatePublicPageAdmin: (
    id: string,
    payload: Partial<PublicSitePageDraft> & { mode?: "draft" | "publish"; seo_only?: boolean; note?: string }
  ) =>
    request<{ saved?: boolean; published?: boolean; auto_redirect_created?: string | null; page: PublicSitePageRecord }>(
      `/api/v1/support/pages/admin/${id}/`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    ),
  publishPublicPageAdmin: (id: string, payload: { page?: Partial<PublicSitePageDraft>; note?: string } = {}) =>
    request<{ published: boolean; auto_redirect_created?: string | null; page: PublicSitePageRecord }>(
      `/api/v1/support/pages/admin/${id}/publish/`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  rollbackPublicPageAdmin: (id: string, version_id?: string) =>
    request<{ rolled_back: boolean; restored_from_version: number; page: PublicSitePageRecord }>(
      `/api/v1/support/pages/admin/${id}/rollback/`,
      {
        method: "POST",
        body: JSON.stringify(version_id ? { version_id } : {}),
      }
    ),
  deletePublicPageAdmin: (id: string) =>
    request<{ deleted: boolean }>(`/api/v1/support/pages/admin/${id}/`, {
      method: "DELETE",
    }),

  // SEO & Indexing Manager (strictly requires `seo.manage`)
  getSeoAdminConfig: () => request<SeoAdminBundle>("/api/v1/support/seo/admin/config/"),
  saveSeoAdminDraft: (
    config: SeoConfig,
    options: { confirm_home_noindex?: boolean; confirm_dangerous_robots?: boolean } = {}
  ) =>
    request<{ saved: boolean; draft: SeoConfig }>("/api/v1/support/seo/admin/config/", {
      method: "PUT",
      body: JSON.stringify({ config, ...options }),
    }),
  publishSeoAdmin: (
    config: SeoConfig,
    note = "",
    options: { confirm_home_noindex?: boolean; confirm_dangerous_robots?: boolean } = {}
  ) =>
    request<{ published: boolean; version_number: number; version_id: string; config: SeoConfig }>(
      "/api/v1/support/seo/admin/publish/",
      {
        method: "POST",
        body: JSON.stringify({ config, note, ...options }),
      }
    ),
  rollbackSeoAdmin: (version_id?: string) =>
    request<{ rolled_back: boolean; restored_from_version: number; version_number: number; config: SeoConfig }>(
      "/api/v1/support/seo/admin/rollback/",
      {
        method: "POST",
        body: JSON.stringify(version_id ? { version_id } : {}),
      }
    ),
  runSeoAudit: () => request<SeoAuditReport>("/api/v1/support/seo/admin/audit/"),
  regenerateSeoSitemap: () =>
    request<{ regenerated: boolean; url: string; count: number; entries: SeoSitemapEntry[]; xml_preview: string; generated_at: string }>(
      "/api/v1/support/seo/admin/sitemap/",
      { method: "POST", body: JSON.stringify({}) }
    ),
  getSeoRedirects: () => request<{ items: SeoRedirectRecord[] }>("/api/v1/support/seo/admin/redirects/"),
  createSeoRedirect: (payload: { source_path: string; target_url: string; status_code?: 301 | 302; is_active?: boolean; note?: string }) =>
    request<{ id: string; source_path: string; target_url: string; status_code: 301 | 302; is_active: boolean }>(
      "/api/v1/support/seo/admin/redirects/",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  updateSeoRedirect: (id: string, payload: Partial<{ source_path: string; target_url: string; status_code: 301 | 302; is_active: boolean; note: string }>) =>
    request<{ updated: boolean; id: string }>(`/api/v1/support/seo/admin/redirects/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSeoRedirect: (id: string) =>
    request<{ deleted: boolean }>(`/api/v1/support/seo/admin/redirects/${id}/`, {
      method: "DELETE",
    }),
  getSeoNotFoundLogs: (showAll = false) =>
    request<{ items: SeoNotFoundLogRecord[] }>(`/api/v1/support/seo/admin/not-found-logs/${showAll ? "?all=true" : ""}`),
  resolveSeoNotFoundLog: (id: string, payload: { action?: "redirect" | "ignore"; target_url?: string }) =>
    request<{ resolved?: boolean; ignored?: boolean; redirect_id?: string }>(
      `/api/v1/support/seo/admin/not-found-logs/${id}/`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  deleteSeoNotFoundLog: (id: string) =>
    request<{ deleted: boolean }>(`/api/v1/support/seo/admin/not-found-logs/${id}/`, {
      method: "DELETE",
    }),
};
