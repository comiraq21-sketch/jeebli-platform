export interface LandingNavLink {
  label: string;
  href: string;
  enabled: boolean;
  page_id?: string;
  page_slug?: string;
  show_desktop?: boolean;
  show_mobile?: boolean;
  open_in_new_tab?: boolean;
}

export interface FooterCustomLink {
  id: string;
  label: string;
  page_id?: string;
  page_slug?: string;
  href: string;
  enabled: boolean;
  open_in_new_tab?: boolean;
}

export interface LandingCardItem {
  icon: string;
  title: string;
  description: string;
}

export interface LandingStepItem {
  step_number: string;
  icon?: string;
  title: string;
  description: string;
}

export interface LandingStatItem {
  value: string;
  label: string;
}

export interface LandingFaqItem {
  question: string;
  answer: string;
}

export interface LandingDownloadStoreLink {
  url: string;
  enabled: boolean;
}

export interface LandingAppDownloadCard {
  name: string;
  description: string;
  version: string;
  file_size: string;
  image_url: string;
  links: {
    google_play: LandingDownloadStoreLink;
    apk: LandingDownloadStoreLink;
    app_store: LandingDownloadStoreLink;
  };
  qr_enabled: boolean;
  qr_svg_data_uri?: string;
  primary_download_url?: string;
}

export interface LandingConfig {
  brand: {
    name_ar: string;
    name_en: string;
    tagline_ar: string;
    logo_url: string;
    logo_alt?: string;
    rider_image_url: string;
    rider_alt?: string;
    og_image_url: string;
    primary_color: string;
    secondary_color: string;
    accent_color: string;
  };
  seo: {
    title: string;
    description: string;
    canonical_url: string;
  };
  navbar: {
    download_button_label: string;
    show_phone_desktop?: boolean;
    show_whatsapp_desktop?: boolean;
    phone_label?: string;
    whatsapp_label?: string;
    links: LandingNavLink[];
  };
  section_order: string[];
  sections_visibility: Record<string, boolean>;
  hero: {
    badge: string;
    title: string;
    title_line1?: string;
    title_line2?: string;
    title_line3_accent?: string;
    title_line3_navy?: string;
    subtitle: string;
    highlights: string[];
    floating_cards?: {
      on_the_way_title: string;
      on_the_way_sub: string;
      pickup_title: string;
      pickup_sub: string;
      rider_near_title: string;
      rider_near_sub: string;
    };
  };
  about: {
    title: string;
    subtitle: string;
    body: string;
    points: string[];
  };
  services: {
    badge?: string;
    title: string;
    subtitle: string;
    items: LandingCardItem[];
  };
  features: {
    badge?: string;
    title: string;
    subtitle: string;
    items: LandingCardItem[];
  };
  how_it_works: {
    badge?: string;
    title: string;
    subtitle: string;
    steps: LandingStepItem[];
  };
  stats: {
    title: string;
    subtitle: string;
    items: LandingStatItem[];
  };
  faqs: {
    title: string;
    subtitle: string;
    items: LandingFaqItem[];
  };
  final_cta: {
    title: string;
    subtitle: string;
    button_label: string;
  };
  download_modal: {
    title: string;
    subtitle: string;
    customer_app: LandingAppDownloadCard;
    rider_app: LandingAppDownloadCard;
  };
  contact: {
    title: string;
    subtitle: string;
    phone: string;
    whatsapp: string;
    whatsapp_url?: string;
    whatsapp_message?: string;
    email: string;
    address: string;
    working_hours: string;
    map_url: string;
    form_title: string;
    form_subtitle: string;
    visibility?: {
      phone?: boolean;
      whatsapp?: boolean;
      email?: boolean;
      address?: boolean;
      working_hours?: boolean;
      map_url?: boolean;
      social_links?: boolean;
    };
    extra_page_links?: FooterCustomLink[];
  };
  floating_whatsapp?: {
    enabled: boolean;
    number: string;
    message: string;
    position: "bottom-right" | "bottom-left";
  };
  social_links?: {
    whatsapp?: string;
    instagram?: string;
    facebook?: string;
    telegram?: string;
    tiktok?: string;
    youtube?: string;
  };
  footer: {
    description: string;
    copyright: string;
    privacy_url: string;
    terms_url: string;
    privacy_label: string;
    terms_label: string;
    custom_links?: FooterCustomLink[];
  };
}

export interface LandingVersionSummary {
  id: string;
  version_number: number;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  note: string;
  created_by_name: string;
  published_at: string | null;
  created_at: string;
}

export interface LandingAuditEntry {
  id: string;
  action: string;
  actor_name: string;
  created_at: string;
  summary: Record<string, unknown>;
}

export interface LandingContactMessageRecord {
  id: string;
  full_name: string;
  contact_value: string;
  subject: string;
  message: string;
  status: "NEW" | "READ" | "REPLIED";
  admin_note: string;
  handled_by_name: string | null;
  handled_at: string | null;
  created_at: string;
}

export interface AdminLandingBundle {
  draft: LandingConfig;
  published: LandingConfig;
  published_version: number;
  versions: LandingVersionSummary[];
  audit_logs: LandingAuditEntry[];
  unread_messages_count: number;
}

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  image_url: string;
  logo_url: string;
  show_eta: boolean;
  show_countdown: boolean;
  eta_iso: string;
  schedule_enabled: boolean;
  schedule_start_iso: string;
  schedule_end_iso: string;
  auto_disable_on_end: boolean;
  contact_whatsapp: string;
  contact_email: string;
  contact_button_label: string;
  social_links: {
    instagram: string;
    facebook: string;
    telegram: string;
    tiktok: string;
  };
  retry_after_seconds: number;
}

export interface PublicMaintenancePayload {
  active: boolean;
  title: string;
  message: string;
  image_url: string;
  logo_url: string;
  show_eta: boolean;
  show_countdown: boolean;
  eta_iso: string;
  retry_after_seconds: number;
  contact_whatsapp: string;
  contact_email: string;
  contact_button_label: string;
  social_links: Record<string, string>;
  timezone: string;
}

export interface AdminMaintenanceBundle {
  is_active: boolean;
  schedule_active: boolean;
  retry_after_seconds: number;
  active_orders_count: number;
  server_time_iso: string;
  timezone: string;
  config: MaintenanceConfig;
  public_preview: PublicMaintenancePayload;
  audit_logs: LandingAuditEntry[];
}

export interface PageSeoMeta {
  title: string;
  description: string;
  canonical: string;
  og_image_url: string;
  og_image_alt: string;
  index: boolean;
  follow: boolean;
  schema_json: string;
}

export interface PublicSitePageSummary {
  id: string;
  page_kind: "PRIVACY" | "TERMS" | "CUSTOM";
  name: string;
  slug: string;
  url_path: string;
  h1_title: string;
  subtitle?: string;
  last_updated_label?: string;
  seo_index: boolean;
}

export interface PublicSitePageDraft {
  name: string;
  slug: string;
  h1_title: string;
  subtitle: string;
  body_html: string;
  cover_image_url: string;
  cover_image_alt: string;
  last_updated_label: string;
  status: "DRAFT" | "PUBLISHED";
  is_visible: boolean;
  sort_order: number;
  seo_title: string;
  seo_description: string;
  seo_canonical: string;
  seo_og_image_url: string;
  seo_og_image_alt: string;
  seo_index: boolean;
  seo_follow: boolean;
  seo_schema_json: string;
}

export interface PublicSitePageRecord {
  id: string;
  page_kind: "PRIVACY" | "TERMS" | "CUSTOM";
  name: string;
  slug: string;
  url_path: string;
  h1_title: string;
  subtitle: string;
  body_html: string;
  cover_image_url: string;
  cover_image_alt: string;
  last_updated_label: string;
  status: "DRAFT" | "PUBLISHED";
  is_visible: boolean;
  sort_order: number;
  seo: PageSeoMeta;
  version_number: number;
  published_at: string | null;
  updated_at: string | null;
  draft?: PublicSitePageDraft;
  has_unpublished_changes?: boolean;
  versions?: Array<{
    id: string;
    version_number: number;
    note: string;
    created_by_name: string;
    created_at: string;
  }>;
}

export interface SeoConfig {
  site_url: string;
  site_name_ar: string;
  site_name_en: string;
  default_title: string;
  default_description: string;
  primary_keywords: string;
  default_og_image_url: string;
  default_og_image_alt: string;
  organization: {
    legal_name: string;
    logo_url: string;
    email: string;
    phone: string;
    street_address: string;
    address_locality: string;
    address_country: string;
    enable_local_business: boolean;
  };
  home_seo: PageSeoMeta;
  contact_seo: PageSeoMeta;
  robots_txt: string;
  verification: {
    google: string;
    bing: string;
    yandex: string;
  };
  tracking: {
    ga4_id: string;
    gtm_id: string;
    meta_pixel_id: string;
    require_cookie_consent: boolean;
  };
}

export interface SeoAuditIssue {
  severity: "critical" | "warning" | "info";
  category: string;
  page: string;
  message: string;
  fix_hint: string;
}

export interface SeoAuditReport {
  score: number;
  pages_audited: number;
  sitemap_count: number;
  critical_count: number;
  warning_count: number;
  info_count: number;
  issues: SeoAuditIssue[];
  passed: string[];
  audited_at: string;
}

export interface SeoSitemapEntry {
  loc: string;
  path: string;
  label: string;
  lastmod: string;
  changefreq: string;
  priority: string;
}

export interface SeoRedirectRecord {
  id: string;
  source_path: string;
  target_url: string;
  status_code: 301 | 302;
  is_active: boolean;
  hit_count: number;
  last_used_at: string | null;
  note: string;
  created_at: string;
}

export interface SeoNotFoundLogRecord {
  id: string;
  path: string;
  hits: number;
  last_seen_at: string;
  last_referer: string;
  is_ignored: boolean;
  resolved_redirect_id: string | null;
  resolved_target_url: string | null;
}

export interface SeoAdminBundle {
  draft: SeoConfig;
  published: SeoConfig;
  published_version: number;
  pages: PublicSitePageRecord[];
  sitemap: {
    url: string;
    robots_url: string;
    count: number;
    entries: SeoSitemapEntry[];
    robots_preview: string;
  };
  audit: SeoAuditReport;
  redirects_count: number;
  unresolved_404_count: number;
  versions: LandingVersionSummary[];
  audit_logs: LandingAuditEntry[];
}

export interface PublicSeoMetaPayload {
  site_url: string;
  site_name_ar: string;
  site_name_en: string;
  default_og_image_url: string;
  home_seo: PageSeoMeta;
  contact_seo: PageSeoMeta;
  tracking: SeoConfig["tracking"];
}
