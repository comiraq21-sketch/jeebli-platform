export interface LandingNavLink {
  label: string;
  href: string;
  enabled: boolean;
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
    rider_image_url: string;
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
    phone_label?: string;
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
    email: string;
    address: string;
    working_hours: string;
    map_url: string;
    form_title: string;
    form_subtitle: string;
  };
  footer: {
    description: string;
    copyright: string;
    privacy_url: string;
    terms_url: string;
    privacy_label: string;
    terms_label: string;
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
