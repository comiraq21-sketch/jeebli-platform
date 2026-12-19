import { useEffect, useMemo, useState } from "react";
import {
  CustomerAppHomeButtonsManager,
  DEFAULT_HOME_CATEGORY_BUTTONS,
  DEFAULT_HOME_HIGHLIGHTS,
  DEFAULT_MISC_SERVICES,
  type HomeCategoryButtonItem,
  type HomeHighlightButtonItem,
  type MiscServiceButtonItem,
} from "./CustomerAppHomeButtonsManager";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bike,
  Briefcase,
  CheckCircle2,
  Cpu,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Gift,
  Headphones,
  Home,
  Link2,
  MapPin,
  Megaphone,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Wallet,
} from "lucide-react";

import { api } from "../api/client";
import { hasPermission } from "../auth/permissions";
import { JeebliLogo } from "../components/JeebliLogo";
import type { AdminUser } from "../types/api";
import {
  DEFAULT_ADS_CONFIG,
  type CustomerAppAdsConfig,
} from "./CustomerAppAdsSection";
import {
  DEFAULT_INTEGRATIONS,
  DEFAULT_OAUTH_OTP,
  DEFAULT_ORDERING_UX,
  IntegrationsSection,
  OAuthAndWhatsAppCards,
  OrderingUxSection,
  type IntegrationsConfig,
  type OAuthAndOtpConfig,
  type OrderingUxConfig,
} from "./CustomerAppAdvancedSections";
import {
  CourierServiceSection,
  DEFAULT_COURIER_CONFIG,
  DEFAULT_FAQ_ITEMS,
  DEFAULT_JOBS_CONFIG,
  DEFAULT_STORE_CHAT_DISCOVERY,
  JobsSection,
  StoreChatAndDiscoveryCards,
  type CourierServiceConfig,
  type FaqItemConfig,
  type JobsSectionConfig,
  type StoreChatAndDiscoveryConfig,
} from "./CustomerAppExtraSections";

const STORAGE_KEY = "jeebli_customer_app_settings_v1";

type SectionKey =
  | "branding"
  | "auth"
  | "home"
  | "ads"
  | "ordering"
  | "delivery"
  | "courier"
  | "payments"
  | "membership"
  | "growth"
  | "jobs"
  | "legal"
  | "support"
  | "notifications"
  | "integrations";

export interface CustomerAppSettingsConfig {
  branding: {
    appNameAr: string;
    appNameEn: string;
    taglineAr: string;
    taglineEn: string;
    androidVersion: string;
    iosVersion: string;
    minAndroidVersion: string;
    minIosVersion: string;
    buildNumber: number;
    releaseDate: string;
    splashDurationSec: number;
    splashForwardBikeAnim: boolean;
    splashProgressBar: boolean;
    defaultLanguage: "ar" | "en";
    allowLiveLanguageSwitch: boolean;
    forceUpdateEnabled: boolean;
    forceUpdateMessageAr: string;
    playStoreUrl: string;
    appStoreUrl: string;
    maintenanceMode: boolean;
    maintenanceMessageAr: string;
    copyrightTextAr: string;
  };
  auth: {
    allowEmailPhoneLogin: boolean;
    allowSignUp: boolean;
    enableGoogleOAuth: boolean;
    enableFacebookOAuth: boolean;
    enableWhatsAppOtp: boolean;
    otpExpirySec: number;
    requireTermsOnSignUp: boolean;
    allowGuestBrowsing: boolean;
    enableGenderSelection: boolean;
    syncGenderAvatarInAccount: boolean;
    maxSavedAddresses: number;
    allowAccountDeletion: boolean;
  };
  home: {
    promoCarouselAutoPlay: boolean;
    promoCarouselIntervalSec: number;
    maxPromoBanners: number;
    tabAllEnabled: boolean;
    tabRiderRequestEnabled: boolean;
    tabRestaurantsEnabled: boolean;
    tabMarketsEnabled: boolean;
    tabMiscOrdersEnabled: boolean;
    stickySearchBar: boolean;
    brandedPullToRefresh: boolean;
    showContestsQuickAction: boolean;
    showInviteQuickAction: boolean;
    showJeebliPlusBanner: boolean;
    aiAssistantEnabled: boolean;
    aiWelcomeMessageAr: string;
    aiDailyFreeQueries: number;
    aiSmartCartSuggestions: boolean;
    categoryButtons: HomeCategoryButtonItem[];
    quickHighlights: HomeHighlightButtonItem[];
    miscServices: MiscServiceButtonItem[];
  };
  delivery: {
    supportedCities: string[];
    defaultDeliveryFeeIqd: number;
    serviceFeeIqd: number;
    freeDeliveryThresholdIqd: number;
    minOrderAmountIqd: number;
    scheduledDeliveryEnabled: boolean;
    interactiveClockPickerEnabled: boolean;
    maxScheduleDaysAhead: number;
    minScheduleLeadMinutes: number;
    fullScreenLiveTracking: boolean;
    osrmRealStreetRouting: boolean;
    cleanBikeMarkerNoCircle: boolean;
    trackingRefreshSec: number;
    allowCallCaptain: boolean;
    allowCaptainChat: boolean;
    allowCaptainVoiceNotes: boolean;
    captainVoiceMaxSec: number;
    postCheckoutViewOrderButton: boolean;
  };
  payments: {
    codEnabled: boolean;
    jeebliWalletEnabled: boolean;
    zainCashEnabled: boolean;
    walletMinTopUpIqd: number;
    walletMaxTopUpIqd: number;
    walletZainCashTopUp: boolean;
    walletDirectSupportTopUp: boolean;
    quickTopUpPresets: string;
    couponsEnabled: boolean;
    captainTippingEnabled: boolean;
    orderNotesEnabled: boolean;
    maxCartItemsPerOrder: number;
  };
  membership: {
    jeebliPlusEnabled: boolean;
    showJoinCardInAccount: boolean;
    defaultAutoRenewal: boolean;
    monthlyPriceIqd: number;
    quarterlyPriceIqd: number;
    annualPriceIqd: number;
    plusFreeDeliveryMinIqd: number;
    plusCashbackPercent: number;
    plusPrioritySupport: boolean;
    walletPaymentEnabled: boolean;
    googlePlayBillingEnabled: boolean;
    googlePlayPackageName: string;
    playMonthlyProductId: string;
    playQuarterlyProductId: string;
    playAnnualProductId: string;
    googlePlayTestMode: boolean;
    loyaltyPointsEnabled: boolean;
    pointsPer1000Iqd: number;
    pointRedemptionValueIqd: number;
    silverTierPoints: number;
    goldTierPoints: number;
    vipTierPoints: number;
  };
  growth: {
    inviteFriendsEnabled: boolean;
    inviteCardTitleAr: string;
    inviteCardSubtitleAr: string;
    referralRewardAr: string;
    referralCodePrefix: string;
    referralShareTemplateAr: string;
    maxMonthlyReferrals: number;
    contestsEnabled: boolean;
    showGrandContestHomeCard: boolean;
    grandPrizeTitleAr: string;
    ticketsPerOrder: number;
    ticketsPerReferral: number;
    nextDrawDate: string;
    showWinnersLeaderboard: boolean;
  };
  legal: {
    inAppWebViewEnabled: boolean;
    showSslSecurityBadge: boolean;
    privacyPolicyUrl: string;
    generalTermsUrl: string;
    creditServiceTermsUrl: string;
    lastUpdatedDate: string;
  };
  support: {
    liveSupportChatEnabled: boolean;
    supportVoiceNotesEnabled: boolean;
    supportVoiceMaxSec: number;
    supportImageAttachments: boolean;
    hotlineNumber: string;
    whatsappNumber: string;
    supportEmail: string;
    faqScreenEnabled: boolean;
    aboutScreenEnabled: boolean;
    websiteUrl: string;
    facebookUrl: string;
    instagramUrl: string;
    tiktokUrl: string;
    telegramUrl: string;
    youtubeUrl: string;
  };
  notifications: {
    pushNotificationsEnabled: boolean;
    provider: "fcm_v1" | "onesignal" | "custom_webhook";
    pushEndpointUrl: string;
    backendDispatchUrl: string;
    deliveryWebhookUrl: string;
    firebaseProjectId: string;
    fcmSenderId: string;
    serviceAccountEmail: string;
    serverKeyOrToken: string;
    oneSignalAppId: string;
    oneSignalApiKey: string;
    broadcastTopic: string;
    androidChannelId: string;
    notificationSound: string;
    highPriorityInstantDelivery: boolean;
    autoPushOnNewAd: boolean;
    orderStatusAlerts: boolean;
    captainArrivalAlerts: boolean;
    walletTopUpAlerts: boolean;
    jeebliPlusAlerts: boolean;
    contestsDrawReminders: boolean;
    promoOffersAlerts: boolean;
    quietHoursEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
  };
  ads: CustomerAppAdsConfig;
  oauth: OAuthAndOtpConfig;
  ordering: OrderingUxConfig;
  integrations: IntegrationsConfig;
  courier: CourierServiceConfig;
  jobs: JobsSectionConfig;
  storeChatDiscovery: StoreChatAndDiscoveryConfig;
  faqItems: FaqItemConfig[];
}

const ALL_IRAQ_CITIES = [
  "بغداد",
  "الفلوجة",
  "الأنبار",
  "أربيل",
  "البصرة",
  "النجف الأشرف",
  "كربلاء المقدسة",
  "الموصل",
  "السليمانية",
  "بابل",
  "كركوك",
  "الديوانية",
];

const DEFAULT_SETTINGS: CustomerAppSettingsConfig = {
  branding: {
    appNameAr: "جيبلي | JEEBLI",
    appNameEn: "JEEBLI",
    taglineAr: "منصة التوصيل الأسرع في العراق",
    taglineEn: "Iraq's Fastest Delivery Platform",
    androidVersion: "1.0.0",
    iosVersion: "1.0.0",
    minAndroidVersion: "1.0.0",
    minIosVersion: "1.0.0",
    buildNumber: 100,
    releaseDate: "2026-04-01",
    splashDurationSec: 3,
    splashForwardBikeAnim: true,
    splashProgressBar: true,
    defaultLanguage: "ar",
    allowLiveLanguageSwitch: true,
    forceUpdateEnabled: false,
    forceUpdateMessageAr:
      "يتوفر إصدار جديد من تطبيق جيبلي بمميزات وتحسينات مهمة. يرجى التحديث الآن للاستمرار.",
    playStoreUrl: "https://play.google.com/store/apps/details?id=com.jeebli.customer_app",
    appStoreUrl: "",
    maintenanceMode: false,
    maintenanceMessageAr:
      "نجري حالياً صيانة سريعة لتحسين تجربتكم في جيبلي. سنعود للعمل خلال دقائق.",
    copyrightTextAr: "جميع الحقوق محفوظة لدى منصة جيبلي للتوصيل السريع © 2026",
  },
  auth: {
    allowEmailPhoneLogin: true,
    allowSignUp: true,
    enableGoogleOAuth: true,
    enableFacebookOAuth: true,
    enableWhatsAppOtp: true,
    otpExpirySec: 120,
    requireTermsOnSignUp: true,
    allowGuestBrowsing: true,
    enableGenderSelection: true,
    syncGenderAvatarInAccount: true,
    maxSavedAddresses: 10,
    allowAccountDeletion: true,
  },
  home: {
    promoCarouselAutoPlay: true,
    promoCarouselIntervalSec: 4,
    maxPromoBanners: 8,
    tabAllEnabled: true,
    tabRiderRequestEnabled: true,
    tabRestaurantsEnabled: true,
    tabMarketsEnabled: true,
    tabMiscOrdersEnabled: true,
    stickySearchBar: true,
    brandedPullToRefresh: true,
    showContestsQuickAction: true,
    showInviteQuickAction: true,
    showJeebliPlusBanner: true,
    aiAssistantEnabled: true,
    aiWelcomeMessageAr: "أهلاً بك! أنا مساعد جيبلي الذكي، كيف أساعدك باختيار طلبك اليوم؟",
    aiDailyFreeQueries: 25,
    aiSmartCartSuggestions: true,
    categoryButtons: DEFAULT_HOME_CATEGORY_BUTTONS,
    quickHighlights: DEFAULT_HOME_HIGHLIGHTS,
    miscServices: DEFAULT_MISC_SERVICES,
  },
  delivery: {
    supportedCities: [
      "بغداد",
      "الفلوجة",
      "الأنبار",
      "أربيل",
      "البصرة",
      "النجف الأشرف",
      "كربلاء المقدسة",
      "الموصل",
      "السليمانية",
    ],
    defaultDeliveryFeeIqd: 2500,
    serviceFeeIqd: 500,
    freeDeliveryThresholdIqd: 25000,
    minOrderAmountIqd: 5000,
    scheduledDeliveryEnabled: true,
    interactiveClockPickerEnabled: true,
    maxScheduleDaysAhead: 7,
    minScheduleLeadMinutes: 60,
    fullScreenLiveTracking: true,
    osrmRealStreetRouting: true,
    cleanBikeMarkerNoCircle: true,
    trackingRefreshSec: 3,
    allowCallCaptain: true,
    allowCaptainChat: true,
    allowCaptainVoiceNotes: true,
    captainVoiceMaxSec: 15,
    postCheckoutViewOrderButton: true,
  },
  payments: {
    codEnabled: true,
    jeebliWalletEnabled: true,
    zainCashEnabled: true,
    walletMinTopUpIqd: 5000,
    walletMaxTopUpIqd: 1000000,
    walletZainCashTopUp: true,
    walletDirectSupportTopUp: true,
    quickTopUpPresets: "10000, 25000, 50000, 100000",
    couponsEnabled: true,
    captainTippingEnabled: true,
    orderNotesEnabled: true,
    maxCartItemsPerOrder: 40,
  },
  membership: {
    jeebliPlusEnabled: true,
    showJoinCardInAccount: true,
    defaultAutoRenewal: true,
    monthlyPriceIqd: 9900,
    quarterlyPriceIqd: 24900,
    annualPriceIqd: 79000,
    plusFreeDeliveryMinIqd: 10000,
    plusCashbackPercent: 5,
    plusPrioritySupport: true,
    walletPaymentEnabled: true,
    googlePlayBillingEnabled: true,
    googlePlayPackageName: "com.jeebli.customer_app",
    playMonthlyProductId: "jeebli_plus_monthly",
    playQuarterlyProductId: "jeebli_plus_quarterly",
    playAnnualProductId: "jeebli_plus_annual",
    googlePlayTestMode: false,
    loyaltyPointsEnabled: true,
    pointsPer1000Iqd: 10,
    pointRedemptionValueIqd: 1,
    silverTierPoints: 500,
    goldTierPoints: 2000,
    vipTierPoints: 5000,
  },
  growth: {
    inviteFriendsEnabled: true,
    inviteCardTitleAr: "ادعُ صديقك واربح",
    inviteCardSubtitleAr: "شارك كود الدعوة واربح توصيل مجاناً",
    referralRewardAr: "توصيل مجاني لطلب واحد",
    referralCodePrefix: "JEEBLI-",
    referralShareTemplateAr:
      "جرب تطبيق جيبلي للتوصيل السريع واستخدم كود الدعوة الخاص بي {CODE} لتحصل على توصيل مجاني لطلبك الأول!",
    maxMonthlyReferrals: 20,
    contestsEnabled: true,
    showGrandContestHomeCard: true,
    grandPrizeTitleAr: "آيفون 16 برو ماكس + رصيد محفظة 500,000 د.ع",
    ticketsPerOrder: 2,
    ticketsPerReferral: 5,
    nextDrawDate: "2026-12-15T21:00",
    showWinnersLeaderboard: true,
  },
  legal: {
    inAppWebViewEnabled: true,
    showSslSecurityBadge: true,
    privacyPolicyUrl: "https://jeebli.iq/privacy-policy",
    generalTermsUrl: "https://jeebli.iq/terms-of-use",
    creditServiceTermsUrl: "https://jeebli.iq/credit-terms",
    lastUpdatedDate: "2026-04-01",
  },
  support: {
    liveSupportChatEnabled: true,
    supportVoiceNotesEnabled: true,
    supportVoiceMaxSec: 60,
    supportImageAttachments: true,
    hotlineNumber: "6008",
    whatsappNumber: "+9647700000000",
    supportEmail: "support@jeebli.iq",
    faqScreenEnabled: true,
    aboutScreenEnabled: true,
    websiteUrl: "https://jeebli.iq",
    facebookUrl: "https://facebook.com/jeebli.iq",
    instagramUrl: "https://instagram.com/jeebli.iq",
    tiktokUrl: "https://tiktok.com/@jeebli.iq",
    telegramUrl: "https://t.me/jeebli_iq",
    youtubeUrl: "https://youtube.com/@jeebli_iq",
  },
  notifications: {
    pushNotificationsEnabled: true,
    provider: "fcm_v1",
    pushEndpointUrl: "https://fcm.googleapis.com/v1/projects/jeebli-customer-app/messages:send",
    backendDispatchUrl: "https://api.jeebli.iq/api/v1/notifications/admin/push/",
    deliveryWebhookUrl: "https://api.jeebli.iq/api/v1/notifications/webhook/receipt/",
    firebaseProjectId: "jeebli-customer-app",
    fcmSenderId: "",
    serviceAccountEmail: "firebase-adminsdk@jeebli-customer-app.iam.gserviceaccount.com",
    serverKeyOrToken: "",
    oneSignalAppId: "",
    oneSignalApiKey: "",
    broadcastTopic: "jeebli_customers_all",
    androidChannelId: "jeebli_instant_alerts",
    notificationSound: "default",
    highPriorityInstantDelivery: true,
    autoPushOnNewAd: true,
    orderStatusAlerts: true,
    captainArrivalAlerts: true,
    walletTopUpAlerts: true,
    jeebliPlusAlerts: true,
    contestsDrawReminders: true,
    promoOffersAlerts: true,
    quietHoursEnabled: false,
    quietHoursStart: "23:00",
    quietHoursEnd: "08:00",
  },
  ads: DEFAULT_ADS_CONFIG,
  oauth: DEFAULT_OAUTH_OTP,
  ordering: DEFAULT_ORDERING_UX,
  integrations: DEFAULT_INTEGRATIONS,
  courier: DEFAULT_COURIER_CONFIG,
  jobs: DEFAULT_JOBS_CONFIG,
  storeChatDiscovery: DEFAULT_STORE_CHAT_DISCOVERY,
  faqItems: DEFAULT_FAQ_ITEMS,
};

function mergeConfig(saved: Partial<CustomerAppSettingsConfig> | null): CustomerAppSettingsConfig {
  if (!saved) return DEFAULT_SETTINGS;
  return {
    branding: { ...DEFAULT_SETTINGS.branding, ...(saved.branding ?? {}) },
    auth: { ...DEFAULT_SETTINGS.auth, ...(saved.auth ?? {}) },
    home: { ...DEFAULT_SETTINGS.home, ...(saved.home ?? {}) },
    delivery: { ...DEFAULT_SETTINGS.delivery, ...(saved.delivery ?? {}) },
    payments: { ...DEFAULT_SETTINGS.payments, ...(saved.payments ?? {}) },
    membership: { ...DEFAULT_SETTINGS.membership, ...(saved.membership ?? {}) },
    growth: { ...DEFAULT_SETTINGS.growth, ...(saved.growth ?? {}) },
    legal: { ...DEFAULT_SETTINGS.legal, ...(saved.legal ?? {}) },
    support: { ...DEFAULT_SETTINGS.support, ...(saved.support ?? {}) },
    notifications: { ...DEFAULT_SETTINGS.notifications, ...(saved.notifications ?? {}) },
    ads: {
      ...DEFAULT_ADS_CONFIG,
      ...(saved.ads ?? {}),
      popup: {
        ...DEFAULT_ADS_CONFIG.popup,
        ...(saved.ads?.popup ?? {}),
        secondaryAd: {
          ...DEFAULT_ADS_CONFIG.popup.secondaryAd,
          ...(saved.ads?.popup?.secondaryAd ?? {}),
        },
      },
      slides: Array.isArray(saved.ads?.slides) ? saved.ads.slides : DEFAULT_ADS_CONFIG.slides,
      coupons: Array.isArray(saved.ads?.coupons) ? saved.ads.coupons : DEFAULT_ADS_CONFIG.coupons,
    },
    oauth: { ...DEFAULT_OAUTH_OTP, ...(saved.oauth ?? {}) },
    ordering: { ...DEFAULT_ORDERING_UX, ...(saved.ordering ?? {}) },
    integrations: { ...DEFAULT_INTEGRATIONS, ...(saved.integrations ?? {}) },
    courier: { ...DEFAULT_COURIER_CONFIG, ...(saved.courier ?? {}) },
    jobs: {
      ...DEFAULT_JOBS_CONFIG,
      ...(saved.jobs ?? {}),
      listings: Array.isArray(saved.jobs?.listings)
        ? saved.jobs.listings
        : DEFAULT_JOBS_CONFIG.listings,
    },
    storeChatDiscovery: {
      ...DEFAULT_STORE_CHAT_DISCOVERY,
      ...(saved.storeChatDiscovery ?? {}),
    },
    faqItems: Array.isArray(saved.faqItems) ? saved.faqItems : DEFAULT_FAQ_ITEMS,
  };
}

interface CustomerAppSettingsPageProps {
  user: AdminUser;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  lang: "ar" | "en";
  onToggleLang: () => void;
  onBack: () => void;
  onOpenZones?: () => void;
  onOpenGeneralSettings?: () => void;
}

const SECTIONS: Array<{
  key: SectionKey;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  icon: typeof Smartphone;
  keywords: string;
}> = [
  {
    key: "branding",
    titleAr: "الهوية وشاشة التحميل والإصدارات",
    titleEn: "Branding, Splash & Versions",
    descAr: "الاسم، الشعار، مدة شاشة التحميل، التحديث الإجباري، الصيانة واللغة",
    descEn: "App identity, splash animation, force update, maintenance & language",
    icon: Smartphone,
    keywords: "هوية شاشة تحميل اصدار تحديث صيانة لغة splash version branding",
  },
  {
    key: "auth",
    titleAr: "تسجيل الدخول والحساب والملف الشخصي",
    titleEn: "Auth, Account & Profile",
    descAr: "الدخول عبر Google وFacebook، واتساب OTP، الجنس والأيقونة التلقائية",
    descEn: "Google/Facebook OAuth, WhatsApp OTP, guest mode & gender avatar",
    icon: Shield,
    keywords: "دخول حساب تسجيل جوجل فيسبوك واتساب جنس انثى ذكر auth login oauth",
  },
  {
    key: "home",
    titleAr: "الشاشة الرئيسية والمساعد الذكي AI",
    titleEn: "Home Screen & Jeebli AI",
    descAr: "السلايدر الترويجي، التبويبات الخمسة، السحب للتحديث ومساعد جيبلي الذكي",
    descEn: "Promo carousel, 5 category tabs, pull-to-refresh & AI assistant",
    icon: Home,
    keywords: "رئيسية سلايدر تبويبات مطاعم اسواق مندوب مساعد ذكي ai home",
  },
  {
    key: "ads",
    titleAr: "إعلانات التطبيق والعروض والخصومات",
    titleEn: "App Ads, Popups & Discounts",
    descAr: "سلايد شو الرئيسية، الإعلان المنبثق الاحترافي، الكوبونات وحملات الخصم",
    descEn: "Home slideshow, promotional popup modal, coupons & discount rules",
    icon: Megaphone,
    keywords: "اعلانات سلايد شو نافذة منبثقة كوبون خصم عروض popup slideshow coupons discounts ads",
  },
  {
    key: "ordering",
    titleAr: "المتاجر والطلبات وتجربة المستخدم",
    titleEn: "Stores & Ordering UX",
    descAr: "ترتيب المتاجر، المفضلة، إعادة الطلب، الإلغاء والتقييم بعد التوصيل",
    descEn: "Store sort, favorites, quick reorder, cancel window & post-order rating",
    icon: ShoppingBag,
    keywords: "متاجر طلبات مفضلة اعادة طلب الغاء تقييم ordering stores favorites rating",
  },
  {
    key: "delivery",
    titleAr: "التوصيل والخريطة وتتبع المندوب",
    titleEn: "Delivery, Maps & Live Tracking",
    descAr: "المحافظات، أجور التوصيل، التوصيل بغير وقت بالساعة، تتبع OSRM الحي",
    descEn: "Cities, fees, scheduled delivery clock picker & OSRM live tracking",
    icon: MapPin,
    keywords: "توصيل خريطة تتبع مندوب دراجة مسار شوارع ساعة وقت delivery map tracking",
  },
  {
    key: "courier",
    titleAr: "خدمة طلب مندوب خاص والشراء",
    titleEn: "Private Courier & Buy-Anything",
    descAr: "تسعيرة فتح العداد، سعر الكيلومتر، الانتظار، الشراء من متاجر غير مشتركة",
    descEn: "Base fare, per-km rate, waiting fee, package weight & buy-anything",
    icon: Bike,
    keywords: "مندوب خاص طرود عداد كيلومتر شراء متجر غير مشترك courier parcel pickup",
  },
  {
    key: "payments",
    titleAr: "المحفظة والمدفوعات وإتمام الشراء",
    titleEn: "Wallet, Payments & Checkout",
    descAr: "الدفع نقداً، محفظة جيبلي، زين كاش، حدود الشحن، الكوبونات والإكرامية",
    descEn: "Cash, Jeebli Wallet, ZainCash, top-up limits, coupons & checkout",
    icon: Wallet,
    keywords: "محفظة دفع زين كاش نقدا كوبون شحن شراء wallet payment checkout",
  },
  {
    key: "membership",
    titleAr: "جيبلي بلس VIP ونقاط الولاء",
    titleEn: "Jeebli Plus VIP & Loyalty",
    descAr: "أسعار الباقات الشهرية والربع سنوية والسنوية، الكاش باك ومستويات الولاء",
    descEn: "Monthly/quarterly/annual plans, cashback & loyalty point tiers",
    icon: Crown,
    keywords: "جيبلي بلس عضوية اشتراك ولاء نقاط فضي ذهبي vip plus membership loyalty",
  },
  {
    key: "growth",
    titleAr: "دعوة الأصدقاء والمسابقات الكبرى",
    titleEn: "Invite Friends & Contests",
    descAr: "مكافأة التوصيل المجاني، كود الدعوة، تذاكر السحب الأسبوعي والجائزة الكبرى",
    descEn: "Referral rewards, share code, weekly grand draw & contest tickets",
    icon: Gift,
    keywords: "دعوة اصدقاء كود مسابقة كبرى سحب تذاكر جوائز invite referral contests",
  },
  {
    key: "jobs",
    titleAr: "الوظائف وفرص العمل (وظائف جيبلي)",
    titleEn: "Jeebli Jobs & Careers",
    descAr: "إدارة الوظائف الشاغرة، التقديم المباشر، بريد وواتساب التوظيف",
    descEn: "Manage job listings, in-app applications & recruitment contacts",
    icon: Briefcase,
    keywords: "وظائف عمل توظيف كابتن دوام راتب jobs careers hiring",
  },
  {
    key: "legal",
    titleAr: "السياسات القانونية والمتصفح الداخلي",
    titleEn: "Legal Policies & In-App Browser",
    descAr: "روابط الخصوصية والشروط العامة وشروط الرصيد وفتحها بالمتصفح الداخلي",
    descEn: "Privacy policy, general terms, credit terms & native WebView",
    icon: FileText,
    keywords: "سياسة خصوصية شروط استخدام رصيد متصفح داخلي قانونية legal privacy terms",
  },
  {
    key: "support",
    titleAr: "الدعم المباشر والأسئلة والتواصل",
    titleEn: "Support, FAQ & Social Links",
    descAr: "دردشة الدعم 24/7، الرسائل الصوتية، الخط الساخن، الأسئلة الشائعة والسوشيال",
    descEn: "Live support chat, voice notes, hotline, FAQ & social URLs",
    icon: Headphones,
    keywords: "دعم دردشة صوت خط ساخن اسئلة شائعة عن جيبلي سوشيال support faq social",
  },
  {
    key: "notifications",
    titleAr: "الإشعارات والتنبيهات الفورية",
    titleEn: "Push Notifications & Alerts",
    descAr: "قنوات إشعارات الطلبات والمندوب والمحفظة والعروض وساعات الهدوء",
    descEn: "Order, rider, wallet, promo notification channels & quiet hours",
    icon: Bell,
    keywords: "اشعارات تنبيهات فورية ساعات هدوء notifications push alerts",
  },
  {
    key: "integrations",
    titleAr: "مفاتيح الـ API والتكاملات الخارجية",
    titleEn: "API Keys & Integrations",
    descAr: "خوادم API، مفتاح Gemini AI، محرك الخرائط OSRM، زين كاش وFirebase",
    descEn: "Backend URLs, Gemini AI key, OSRM maps, ZainCash & Firebase",
    icon: Cpu,
    keywords: "api gemini maps osrm zaincash firebase تكاملات مفاتيح خوادم",
  },
];

const SENSITIVE_KEY_RE =
  /(secret|api[_-]?key|access[_-]?token|server[_-]?key|client[_-]?token|private[_-]?key|password|auth[_-]?token|refresh[_-]?token)/i;

function stripSecretsForExport(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripSecretsForExport);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) continue;
      out[k] = stripSecretsForExport(v);
    }
    return out;
  }
  return value;
}

export function CustomerAppSettingsPage({
  user,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  onBack,
  onOpenZones,
  onOpenGeneralSettings,
}: CustomerAppSettingsPageProps) {
  const isAr = lang === "ar";
  const canManageIntegrations = Boolean(user.is_platform_owner || hasPermission(user, "settings.manage"));
  const [activeSection, setActiveSection] = useState<SectionKey>("branding");
  const [searchQuery, setSearchQuery] = useState("");
  const [advancedMenuOpen, setAdvancedMenuOpen] = useState(false);
  const [config, setConfig] = useState<CustomerAppSettingsConfig>(DEFAULT_SETTINGS);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "info"; text: string } | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [serverUpdatedAt, setServerUpdatedAt] = useState<string | null>(null);

  const [loadingRemote, setLoadingRemote] = useState(true);
  const [loadedFromServer, setLoadedFromServer] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cmsBundle, setCmsBundle] = useState<{
    active_banners: Array<{ id: string; title_ar: string; is_active: boolean }>;
    active_coupons?: Array<{ id: string; code: string; discount_type: string; discount_value: number }>;
    faqs: Array<{ id: string; question_ar: string }>;
    pages: Array<{ id: string; slug: string; title_ar: string }>;
  } | null>(null);
  const [cmsBundleError, setCmsBundleError] = useState<string | null>(null);
  const [dbConnected, setDbConnected] = useState(false);
  const [testPushTitle, setTestPushTitle] = useState("عرض جيبلي الفوري 🔥");
  const [testPushBody, setTestPushBody] = useState("تم ربط الإشعارات الفورية بنجاح! اطلب الآن واستمتع بأسرع توصيل.");
  const [testPushToken, setTestPushToken] = useState("");

  async function loadRemoteConfig() {
    setLoadingRemote(true);
    setLoadError(null);
    try {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore storage cleanup errors
      }
      const [res, bundleRes] = await Promise.all([
        api.getCustomerAppConfig(),
        api
          .getPublicContentBundle("CUSTOMER")
          .then((b) => ({ ok: true as const, b }))
          .catch((e) => ({ ok: false as const, e })),
      ]);
      if (bundleRes.ok) {
        setCmsBundle(bundleRes.b);
        setCmsBundleError(null);
      } else {
        setCmsBundleError(
          bundleRes.e instanceof Error ? bundleRes.e.message : "تعذر تحميل حزمة محتوى CMS (content-bundle)."
        );
      }
      setDbConnected(true);
      setLoadedFromServer(true);
      if (res.config && Object.keys(res.config).length > 0) {
        const merged = mergeConfig(res.config as Partial<CustomerAppSettingsConfig>);
        setConfig(merged);
      } else {
        setConfig(DEFAULT_SETTINGS);
      }
      setDirty(false);
      setServerUpdatedAt(res.updated_at ?? null);
      if (res.updated_at) {
        setLastSavedAt(
          new Date(res.updated_at).toLocaleTimeString(isAr ? "ar-IQ" : "en-US", {
            hour: "2-digit",
            minute: "2-digit",
          })
        );
      }
    } catch (err) {
      setDbConnected(false);
      setLoadedFromServer(false);
      setLoadError(
        err instanceof Error
          ? err.message
          : isAr
            ? "تعذر تحميل إعدادات تطبيق العميل من الخادم."
            : "Failed to load Customer App settings from server."
      );
    } finally {
      setLoadingRemote(false);
    }
  }

  useEffect(() => {
    void loadRemoteConfig();
  }, [isAr]);

  function showToast(text: string, type: "success" | "info" = "success") {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }

  function updateField<S extends SectionKey, K extends keyof CustomerAppSettingsConfig[S]>(
    section: S,
    key: K,
    value: CustomerAppSettingsConfig[S][K]
  ) {
    setConfig((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: value,
      },
    }));
    setDirty(true);
  }

  function toggleCity(city: string) {
    const exists = config.delivery.supportedCities.includes(city);
    const next = exists
      ? config.delivery.supportedCities.filter((c) => c !== city)
      : [...config.delivery.supportedCities, city];
    updateField("delivery", "supportedCities", next);
  }

  async function handleSaveAll() {
    if (loadingRemote || !loadedFromServer || loadError) {
      showToast(
        isAr
          ? "لا يمكن الحفظ قبل تحميل الإعدادات الحقيقية من الخادم بنجاح."
          : "Cannot save before live server settings finish loading.",
        "info"
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await api.saveCustomerAppConfig(
        config as unknown as Record<string, unknown>,
        serverUpdatedAt
      );
      setDbConnected(true);
      setServerUpdatedAt(saved.updated_at ?? null);
      if (saved.config && Object.keys(saved.config).length > 0) {
        setConfig(mergeConfig(saved.config as Partial<CustomerAppSettingsConfig>));
      }
      setDirty(false);
      setLastSavedAt(
        saved.updated_at
          ? new Date(saved.updated_at).toLocaleTimeString(isAr ? "ar-IQ" : "en-US", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : new Date().toLocaleTimeString(isAr ? "ar-IQ" : "en-US", {
              hour: "2-digit",
              minute: "2-digit",
            })
      );
      showToast(
        isAr
          ? "تم حفظ جميع الإعدادات في قاعدة البيانات الحية ومزامنتها لتطبيق العميل!"
          : "All settings saved to live database & synced to Customer App!"
      );
    } catch (err) {
      showToast(
        isAr
          ? `تعذر الحفظ في الخادم: ${err instanceof Error ? err.message : "تحقق من اتصال الخادم"}`
          : `Failed to save to backend: ${err instanceof Error ? err.message : "Server error"}`,
        "info"
      );
    } finally {
      setSaving(false);
    }
  }

  function handleResetDefaults() {
    if (!loadedFromServer || loadingRemote) return;
    const ok = window.confirm(
      isAr
        ? "تنبيه مهم: سيتم تحميل نسخة احتياطية JSON من الإعدادات الحالية أولاً، ثم استعادة القيم الافتراضية في النموذج (دون حفظ حتى تضغط حفظ ونشر). هل تريد المتابعة؟"
        : "Warning: A JSON backup of current settings will be downloaded first, then defaults will be loaded. Continue?"
    );
    if (!ok) return;
    handleExportJson();
    setConfig(DEFAULT_SETTINGS);
    setDirty(true);
    setAdvancedMenuOpen(false);
    showToast(
      isAr
        ? "تم حفظ نسخة احتياطية واستعادة الافتراضي — اضغط «حفظ ونشر للتطبيق» للتأكيد"
        : "Backup downloaded & defaults restored — click Save to apply",
      "info"
    );
  }

  function handleExportJson() {
    if (!loadedFromServer || loadingRemote) return;
    const sanitized = stripSecretsForExport(config);
    const blob = new Blob([JSON.stringify(sanitized, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jeebli-customer-app-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      isAr
        ? "تم تصدير ملف الإعدادات بصيغة JSON (بدون أي مفاتيح أو أسرار)"
        : "Settings exported as JSON (all secrets stripped)",
      "info"
    );
  }

  const visibleSections = useMemo(
    () => SECTIONS.filter((s) => s.key !== "integrations" || canManageIntegrations),
    [canManageIntegrations]
  );

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visibleSections;
    return visibleSections.filter(
      (s) =>
        s.titleAr.toLowerCase().includes(q) ||
        s.titleEn.toLowerCase().includes(q) ||
        s.descAr.toLowerCase().includes(q) ||
        s.descEn.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery, visibleSections]);

  useEffect(() => {
    if (searchQuery.trim() && filteredSections.length > 0 && !filteredSections.some((s) => s.key === activeSection)) {
      setActiveSection(filteredSections[0].key);
    }
  }, [searchQuery, filteredSections, activeSection]);

  const activeMeta = visibleSections.find((s) => s.key === activeSection) ?? visibleSections[0];
  const ActiveIcon = activeMeta.icon;

  // Quick summary stats for the standalone header strip
  const enabledFeaturesCount = useMemo(() => {
    let count = 0;
    const objects = Object.values(config) as Array<Record<string, unknown>>;
    for (const group of objects) {
      for (const val of Object.values(group)) {
        if (val === true) count += 1;
      }
    }
    return count;
  }, [config]);

  const cardStyle: React.CSSProperties = {
    background: "var(--bg-card)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "18px",
    padding: "20px",
    boxShadow: "var(--shadow-card)",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 13px",
    borderRadius: "11px",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-card-elevated)",
    color: "var(--text-primary)",
    fontSize: "13.5px",
    outline: "none",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: "12.5px",
    fontWeight: 700,
    color: "var(--text-secondary)",
    marginBottom: "6px",
  };

  function renderToggleRow(
    titleAr: string,
    titleEn: string,
    descAr: string,
    descEn: string,
    checked: boolean,
    onChange: (next: boolean) => void,
    badge?: string
  ) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "14px",
          padding: "13px 15px",
          borderRadius: "13px",
          border: `1px solid ${checked ? "rgba(255, 199, 0, 0.35)" : "var(--border-subtle)"}`,
          background: "var(--bg-card-elevated)",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: "13.5px", color: "var(--text-primary)" }}>
              {isAr ? titleAr : titleEn}
            </span>
            {badge && (
              <span
                style={{
                  fontSize: "10.5px",
                  fontWeight: 800,
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: "rgba(255, 199, 0, 0.16)",
                  color: "var(--yellow-hover)",
                }}
              >
                {badge}
              </span>
            )}
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "3px" }}>
            {isAr ? descAr : descEn}
          </div>
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 800,
              padding: "2px 8px",
              borderRadius: "999px",
              background: checked ? "rgba(16, 185, 129, 0.16)" : "rgba(148, 163, 184, 0.18)",
              color: checked ? "#059669" : "var(--text-secondary)",
            }}
          >
            {checked ? (isAr ? "مفعّل" : "ON") : (isAr ? "معطّل" : "OFF")}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={isAr ? titleAr : titleEn}
            onClick={() => onChange(!checked)}
            style={{
              width: "48px",
              height: "27px",
              borderRadius: "999px",
              border: "none",
              background: checked ? "#10B981" : "rgba(148, 163, 184, 0.35)",
              position: "relative",
              cursor: "pointer",
              flexShrink: 0,
              transition: "background 0.2s ease",
            }}
          >
            <span
              style={{
                position: "absolute",
                top: "3px",
                left: checked ? "24px" : "3px",
                width: "21px",
                height: "21px",
                borderRadius: "50%",
                background: "#FFFFFF",
                boxShadow: "0 2px 6px rgba(0,0,0,0.22)",
                transition: "left 0.2s ease",
              }}
            />
          </button>
        </div>
      </div>
    );
  }

  function renderSectionBody() {
    switch (activeSection) {
      case "branding":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "هوية التطبيق والإصدارات" : "App Identity & Versioning"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "اسم التطبيق (عربي)" : "App Name (AR)"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.appNameAr}
                    onChange={(e) => updateField("branding", "appNameAr", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "اسم التطبيق (إنجليزي)" : "App Name (EN)"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.appNameEn}
                    onChange={(e) => updateField("branding", "appNameEn", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الشعار النصي (عربي)" : "Tagline (AR)"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.taglineAr}
                    onChange={(e) => updateField("branding", "taglineAr", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الشعار النصي (إنجليزي)" : "Tagline (EN)"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.taglineEn}
                    onChange={(e) => updateField("branding", "taglineEn", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "إصدار Android الحالي" : "Android Version"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.androidVersion}
                    onChange={(e) => updateField("branding", "androidVersion", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "إصدار iOS الحالي" : "iOS Version"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.iosVersion}
                    onChange={(e) => updateField("branding", "iosVersion", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أقل إصدار Android مسموح" : "Min Android Version"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.minAndroidVersion}
                    onChange={(e) => updateField("branding", "minAndroidVersion", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "رقم البناء (Build)" : "Build Number"}</label>
                  <input
                    type="number"
                    style={inputStyle}
                    value={config.branding.buildNumber}
                    onChange={(e) => updateField("branding", "buildNumber", Number(e.target.value) || 1)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "تاريخ الإصدار" : "Release Date"}</label>
                  <input
                    type="date"
                    style={inputStyle}
                    value={config.branding.releaseDate}
                    onChange={(e) => updateField("branding", "releaseDate", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "اللغة الافتراضية" : "Default Language"}</label>
                  <select
                    style={inputStyle}
                    value={config.branding.defaultLanguage}
                    onChange={(e) => updateField("branding", "defaultLanguage", e.target.value as "ar" | "en")}
                  >
                    <option value="ar">العربية (RTL)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "شاشة التحميل (Splash Screen) واللغة" : "Splash Screen & Localization"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px", marginBottom: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "مدة شاشة التحميل (ثانية)" : "Splash Duration (sec)"}</label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    style={inputStyle}
                    value={config.branding.splashDurationSec}
                    onChange={(e) => updateField("branding", "splashDurationSec", Number(e.target.value) || 3)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "نص حقوق الملكية أسفل التطبيق" : "Copyright Footer Text"}</label>
                  <input
                    style={inputStyle}
                    value={config.branding.copyrightTextAr}
                    onChange={(e) => updateField("branding", "copyrightTextAr", e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow(
                  "حركة الدراجة للأمام مع خط التحميل (0% ← 100%)",
                  "Forward Motorcycle Splash Animation (0% → 100%)",
                  "تحرك الدراجة للأمام بانسيابية مع تقدم شريط التحميل طوال المدة المحددة",
                  "Smoothly moves the bike forward along the loading bar",
                  config.branding.splashForwardBikeAnim,
                  (v) => updateField("branding", "splashForwardBikeAnim", v)
                )}
                {renderToggleRow(
                  "إظهار شريط ونسبة التحميل",
                  "Show Splash Progress Bar & Percentage",
                  "عرض مؤشر التقدم الأصفر ونسبة الإنجاز من 0% حتى 100%",
                  "Displays the yellow progress track and percentage pill",
                  config.branding.splashProgressBar,
                  (v) => updateField("branding", "splashProgressBar", v)
                )}
                {renderToggleRow(
                  "تفعيل التبديل الفوري بين العربية والإنجليزية",
                  "Allow Live Arabic / English Switching",
                  "تمكين العميل من تبديل لغة التطبيق بالكامل بشكل فوري من شاشة حسابي",
                  "Allows customers to switch app language live in Account screen",
                  config.branding.allowLiveLanguageSwitch,
                  (v) => updateField("branding", "allowLiveLanguageSwitch", v)
                )}
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "التحديث الإجباري ووضع الصيانة" : "Force Update & Maintenance Mode"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {renderToggleRow(
                  "تفعيل التحديث الإجباري",
                  "Enable Force Update",
                  "إلزام المستخدمين ذوي الإصدارات الأقدم بالتحديث قبل استخدام التطبيق",
                  "Requires users below min version to update from store",
                  config.branding.forceUpdateEnabled,
                  (v) => updateField("branding", "forceUpdateEnabled", v)
                )}
                {renderToggleRow(
                  "تفعيل وضع الصيانة (Maintenance Mode)",
                  "Enable Maintenance Mode",
                  "إيقاف الطلبات مؤقتاً وعرض رسالة الصيانة لجميع مستخدمي تطبيق العميل",
                  "Temporarily pauses orders and shows maintenance notice",
                  config.branding.maintenanceMode,
                  (v) => updateField("branding", "maintenanceMode", v),
                  config.branding.maintenanceMode ? (isAr ? "نشط الآن" : "ACTIVE") : undefined
                )}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px", marginTop: "4px" }}>
                  <div>
                    <label style={labelStyle}>{isAr ? "رسالة التحديث الإجباري" : "Force Update Message"}</label>
                    <textarea
                      rows={2}
                      style={inputStyle}
                      value={config.branding.forceUpdateMessageAr}
                      onChange={(e) => updateField("branding", "forceUpdateMessageAr", e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>{isAr ? "رسالة وضع الصيانة" : "Maintenance Message"}</label>
                    <textarea
                      rows={2}
                      style={inputStyle}
                      value={config.branding.maintenanceMessageAr}
                      onChange={(e) => updateField("branding", "maintenanceMessageAr", e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>{isAr ? "رابط Google Play" : "Google Play URL"}</label>
                    <input
                      style={inputStyle}
                      dir="ltr"
                      value={config.branding.playStoreUrl}
                      onChange={(e) => updateField("branding", "playStoreUrl", e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>{isAr ? "رابط App Store" : "App Store URL"}</label>
                    <input
                      style={inputStyle}
                      dir="ltr"
                      value={config.branding.appStoreUrl}
                      onChange={(e) => updateField("branding", "appStoreUrl", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case "auth":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "طرق تسجيل الدخول والتوثيق" : "Authentication & Verification"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow(
                  "تسجيل الدخول بالبريد الإلكتروني / رقم الهاتف وكلمة المرور",
                  "Email / Phone & Password Login",
                  "السماح للعميل بتسجيل الدخول بالطريقة التقليدية",
                  "Allow standard email/phone login",
                  config.auth.allowEmailPhoneLogin,
                  (v) => updateField("auth", "allowEmailPhoneLogin", v)
                )}
                {renderToggleRow(
                  "إنشاء حساب جديد (Sign Up)",
                  "Allow New Account Registration",
                  "إظهار زر إنشاء حساب جديد في شاشة الدخول",
                  "Enable registration flow for new customers",
                  config.auth.allowSignUp,
                  (v) => updateField("auth", "allowSignUp", v)
                )}
                {renderToggleRow(
                  "الدخول السريع عبر Google (GOOGLE)",
                  "Sign in with Google",
                  "تفعيل زر التسجيل بحساب جوجل ضمن قسم Sign-in-With",
                  "Show Google OAuth button under Sign-in-With",
                  config.auth.enableGoogleOAuth,
                  (v) => updateField("auth", "enableGoogleOAuth", v)
                )}
                {renderToggleRow(
                  "الدخول السريع عبر Facebook (FACEBOOK)",
                  "Sign in with Facebook",
                  "تفعيل زر التسجيل بحساب فيسبوك ضمن قسم Sign-in-With",
                  "Show Facebook OAuth button under Sign-in-With",
                  config.auth.enableFacebookOAuth,
                  (v) => updateField("auth", "enableFacebookOAuth", v)
                )}
                {renderToggleRow(
                  "توثيق رقم الهاتف عبر WhatsApp OTP",
                  "WhatsApp OTP Verification",
                  "إرسال رمز التحقق للعملاء الجدد عبر واتساب",
                  "Verify phone numbers using WhatsApp OTP codes",
                  config.auth.enableWhatsAppOtp,
                  (v) => updateField("auth", "enableWhatsAppOtp", v)
                )}
                {renderToggleRow(
                  "إلزام الموافقة على الشروط وسياسة الخصوصية عند التسجيل",
                  "Require Terms & Privacy Acceptance",
                  "عدم إتمام إنشاء الحساب إلا بعد الموافقة على الشروط القانونية",
                  "Require checkbox agreement on sign up",
                  config.auth.requireTermsOnSignUp,
                  (v) => updateField("auth", "requireTermsOnSignUp", v)
                )}
                {renderToggleRow(
                  "تصفح التطبيق كضيف (Guest Mode)",
                  "Allow Guest Browsing",
                  "السماح بتصفح المطاعم والمتاجر قبل تسجيل الدخول",
                  "Let visitors browse stores before signing in",
                  config.auth.allowGuestBrowsing,
                  (v) => updateField("auth", "allowGuestBrowsing", v)
                )}
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "الملف الشخصي والخصوصية" : "Profile & Account Controls"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px", marginBottom: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "مدة صلاحية رمز OTP (ثانية)" : "OTP Expiry (seconds)"}</label>
                  <input
                    type="number"
                    style={inputStyle}
                    value={config.auth.otpExpirySec}
                    onChange={(e) => updateField("auth", "otpExpirySec", Number(e.target.value) || 120)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الحد الأقصى للعناوين المحفوظة" : "Max Saved Addresses"}</label>
                  <input
                    type="number"
                    style={inputStyle}
                    value={config.auth.maxSavedAddresses}
                    onChange={(e) => updateField("auth", "maxSavedAddresses", Number(e.target.value) || 10)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow(
                  "تفعيل حقل تحديد الجنس (ذكر / أنثى) في الملف الشخصي",
                  "Enable Gender Field in Profile",
                  "إظهار خيار تحديد الجنس داخل صفحة تعديل الملف الشخصي",
                  "Show Male / Female selector in personal profile",
                  config.auth.enableGenderSelection,
                  (v) => updateField("auth", "enableGenderSelection", v)
                )}
                {renderToggleRow(
                  "تبديل أيقونة الحساب تلقائياً حسب الجنس (ولد / بنت)",
                  "Dynamic Gender Avatar in Account Header",
                  "عرض أيقونة بنت عند اختيار أنثى وأيقونة ولد عند اختيار ذكر بجانب اسم العميل",
                  "Displays female or male avatar next to customer name automatically",
                  config.auth.syncGenderAvatarInAccount,
                  (v) => updateField("auth", "syncGenderAvatarInAccount", v)
                )}
                {renderToggleRow(
                  "السماح بطلب حذف الحساب نهائياً",
                  "Allow Account Deletion Request",
                  "متطلب متاجر Google Play وApp Store لحذف بيانات الحساب",
                  "Required by App Store and Google Play policies",
                  config.auth.allowAccountDeletion,
                  (v) => updateField("auth", "allowAccountDeletion", v)
                )}
              </div>
            </div>

            <OAuthAndWhatsAppCards
              isAr={isAr}
              oauth={config.oauth}
              onChange={(next) => {
                setConfig((prev) => ({ ...prev, oauth: next }));
                setDirty(true);
              }}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
              labelStyle={labelStyle}
            />
          </div>
        );

      case "ads":
        return (
          <div style={cardStyle}>
            <div style={{ padding: "12px 14px", borderRadius: "10px", background: "rgba(255,199,0,0.12)", border: "1px solid rgba(255,199,0,0.4)", marginBottom: "14px", fontSize: "13px" }}>
              <strong>{isAr ? "مصدر الحقيقة الموحد للمحتوى — قراءة مباشرة من content-bundle (للقراءة فقط)" : "Unified CMS Content Bundle (Read-Only)"}</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>
                {isAr
                  ? "تقرأ هذه الشاشة البنرات والكوبونات والأسئلة الشائعة وصفحات السياسات مباشرة من مسار /api/v1/support/public/content-bundle/ بدل JSON. لتحريرها انتقل إلى قسم «المحتوى والعروض (CMS)» في القائمة الرئيسية."
                  : "This screen reads Banners, Coupons, FAQs, and Legal Pages directly from /api/v1/support/public/content-bundle/ instead of JSON. Edit them in the main CMS section."}
              </p>
            </div>
            {cmsBundleError && (
              <div style={{ padding: "10px 12px", borderRadius: "8px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", color: "#DC2626", marginBottom: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                <span>{cmsBundleError}</span>
                <button type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => void loadRemoteConfig()}>
                  {isAr ? "إعادة المحاولة" : "Retry"}
                </button>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px", marginBottom: "14px" }}>
              <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{isAr ? "البنرات النشطة (content-bundle)" : "Active Banners"}</div>
                <strong style={{ fontSize: "20px" }}>{cmsBundle?.active_banners.length ?? 0}</strong>
              </div>
              <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{isAr ? "الكوبونات النشطة (content-bundle)" : "Active Coupons"}</div>
                <strong style={{ fontSize: "20px" }}>{cmsBundle?.active_coupons?.length ?? 0}</strong>
              </div>
              <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{isAr ? "الأسئلة الشائعة (content-bundle)" : "Published FAQs"}</div>
                <strong style={{ fontSize: "20px" }}>{cmsBundle?.faqs.length ?? 0}</strong>
              </div>
              <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>{isAr ? "صفحات CMS المنشورة" : "Published CMS Pages"}</div>
                <strong style={{ fontSize: "20px" }}>{cmsBundle?.pages.length ?? 0}</strong>
              </div>
            </div>
            {(cmsBundle?.active_coupons?.length ?? 0) > 0 && (
              <div style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                <strong>{isAr ? "الكوبونات الفعالة حالياً:" : "Active Coupons:"}</strong>{" "}
                {cmsBundle!.active_coupons!.map((c) => `${c.code} (${c.discount_value}${c.discount_type === "PERCENT" ? "%" : " IQD"})`).join(" • ")}
              </div>
            )}
          </div>
        );

      case "ordering":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <OrderingUxSection
              isAr={isAr}
              ordering={config.ordering}
              onChange={(next) => {
                setConfig((prev) => ({ ...prev, ordering: next }));
                setDirty(true);
              }}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
              labelStyle={labelStyle}
              renderToggleRow={renderToggleRow}
            />
            <StoreChatAndDiscoveryCards
              isAr={isAr}
              value={config.storeChatDiscovery}
              onChange={(next) => {
                setConfig((prev) => ({ ...prev, storeChatDiscovery: next }));
                setDirty(true);
              }}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
              labelStyle={labelStyle}
              renderToggleRow={renderToggleRow}
            />
          </div>
        );

      case "courier":
        return (
          <CourierServiceSection
            isAr={isAr}
            courier={config.courier}
            onChange={(next) => {
              setConfig((prev) => ({ ...prev, courier: next }));
              setDirty(true);
            }}
            cardStyle={cardStyle}
            inputStyle={inputStyle}
            labelStyle={labelStyle}
            renderToggleRow={renderToggleRow}
          />
        );

      case "jobs":
        return (
          <JobsSection
            isAr={isAr}
            jobs={config.jobs}
            onChange={(next) => {
              setConfig((prev) => ({ ...prev, jobs: next }));
              setDirty(true);
            }}
            cardStyle={cardStyle}
            inputStyle={inputStyle}
            labelStyle={labelStyle}
            renderToggleRow={renderToggleRow}
          />
        );

      case "integrations":
        return (
          <IntegrationsSection
            isAr={isAr}
            integrations={config.integrations}
            onChange={(next) => {
              setConfig((prev) => ({ ...prev, integrations: next }));
              setDirty(true);
            }}
            cardStyle={cardStyle}
            inputStyle={inputStyle}
            labelStyle={labelStyle}
            renderToggleRow={renderToggleRow}
          />
        );

      case "home":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "السلايدر الترويجي وتبويبات الرئيسية" : "Promo Carousel & Home Category Tabs"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px", marginBottom: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "مدة تبديل البانر التلقائي (ثانية)" : "Carousel Interval (sec)"}</label>
                  <input
                    type="number"
                    min={2}
                    max={15}
                    style={inputStyle}
                    value={config.home.promoCarouselIntervalSec}
                    onChange={(e) => updateField("home", "promoCarouselIntervalSec", Number(e.target.value) || 4)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الحد الأقصى للبانرات المعروضة" : "Max Promo Banners"}</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    style={inputStyle}
                    value={config.home.maxPromoBanners}
                    onChange={(e) => updateField("home", "maxPromoBanners", Number(e.target.value) || 8)}
                  />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px" }}>
                {renderToggleRow("التشغيل التلقائي للسلايدر الترويجي", "Auto-Play Promo Carousel", "تمرير العروض تلقائياً في أعلى الرئيسية", "Auto-scroll hero promo banners", config.home.promoCarouselAutoPlay, (v) => updateField("home", "promoCarouselAutoPlay", v))}
                {renderToggleRow("تبويب: الكل", "Tab: All", "إظهار جميع الأقسام في تبويب واحد", "Show All category tab", config.home.tabAllEnabled, (v) => updateField("home", "tabAllEnabled", v))}
                {renderToggleRow("تبويب: طلب مندوب", "Tab: Request Rider", "خدمة إرسال الطرود والطلبات الخاصة", "Enable on-demand courier tab", config.home.tabRiderRequestEnabled, (v) => updateField("home", "tabRiderRequestEnabled", v))}
                {renderToggleRow("تبويب: المطاعم", "Tab: Restaurants", "عرض جميع المطاعم والوجبات السريعة", "Show Restaurants category", config.home.tabRestaurantsEnabled, (v) => updateField("home", "tabRestaurantsEnabled", v))}
                {renderToggleRow("تبويب: الأسواق والمتاجر", "Tab: Markets & Stores", "عرض السوبرماركت والصيدليات والمتاجر", "Show Markets & Stores category", config.home.tabMarketsEnabled, (v) => updateField("home", "tabMarketsEnabled", v))}
                {renderToggleRow("تبويب: طلبات متنوعة", "Tab: Misc Orders", "طلبات مخصصة ومتنوعة داخل المدينة", "Show Misc Orders category", config.home.tabMiscOrdersEnabled, (v) => updateField("home", "tabMiscOrdersEnabled", v))}
                {renderToggleRow("شريط البحث المثبت (Sticky Search)", "Sticky Search Bar", "إبقاء شريط البحث ظاهراً أثناء التمرير", "Keep search bar pinned on scroll", config.home.stickySearchBar, (v) => updateField("home", "stickySearchBar", v))}
                {renderToggleRow("السحب للتحديث بتصميم جيبلي", "Branded Pull-to-Refresh", "تفعيل أيقونة التحديث الاحترافية عند سحب الشاشة", "Enable Jeebli branded pull-to-refresh", config.home.brandedPullToRefresh, (v) => updateField("home", "brandedPullToRefresh", v))}
              </div>
            </div>

            <CustomerAppHomeButtonsManager
              isAr={isAr}
              categoryButtons={
                Array.isArray(config.home.categoryButtons)
                  ? config.home.categoryButtons
                  : DEFAULT_HOME_CATEGORY_BUTTONS
              }
              highlights={
                Array.isArray(config.home.quickHighlights)
                  ? config.home.quickHighlights
                  : DEFAULT_HOME_HIGHLIGHTS
              }
              miscServices={
                Array.isArray(config.home.miscServices)
                  ? config.home.miscServices
                  : DEFAULT_MISC_SERVICES
              }
              onChangeCategories={(items) => updateField("home", "categoryButtons", items)}
              onChangeHighlights={(items) => updateField("home", "quickHighlights", items)}
              onChangeMiscServices={(items) => updateField("home", "miscServices", items)}
            />

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
                <Sparkles size={17} color="#FFC700" />
                <span>{isAr ? "مساعد جيبلي الذكي (Jeebli AI)" : "Jeebli AI Smart Assistant"}</span>
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
                {renderToggleRow(
                  "تفعيل مساعد جيبلي الذكي في التطبيق",
                  "Enable Jeebli AI Assistant",
                  "مساعدة العميل في اختيار الوجبات والمطاعم بالذكاء الاصطناعي",
                  "AI-powered food & store assistant inside Customer App",
                  config.home.aiAssistantEnabled,
                  (v) => updateField("home", "aiAssistantEnabled", v)
                )}
                {renderToggleRow(
                  "اقتراحات السلة الذكية",
                  "AI Smart Cart Suggestions",
                  "اقتراح إضافات ومشروبات مناسبة تلقائياً أثناء الطلب",
                  "Suggest complementary items automatically",
                  config.home.aiSmartCartSuggestions,
                  (v) => updateField("home", "aiSmartCartSuggestions", v)
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "رسالة الترحيب التلقائية للمساعد الذكي" : "AI Welcome Greeting"}</label>
                  <input
                    style={inputStyle}
                    value={config.home.aiWelcomeMessageAr}
                    onChange={(e) => updateField("home", "aiWelcomeMessageAr", e.target.value)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الحد اليومي المجاني للرسائل" : "Daily Free Queries"}</label>
                  <input
                    type="number"
                    style={inputStyle}
                    value={config.home.aiDailyFreeQueries}
                    onChange={(e) => updateField("home", "aiDailyFreeQueries", Number(e.target.value) || 25)}
                  />
                </div>
              </div>
            </div>
          </div>
        );

      case "delivery":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 10px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "المحافظات والمدن المغطاة في تطبيق العميل" : "Supported Iraqi Cities"}
              </h3>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
                <p style={{ margin: 0, fontSize: "12.5px", color: "var(--text-secondary)" }}>
                  {isAr
                    ? `المدن المغطاة (${config.delivery.supportedCities.length} مدينة) تُدار من مصدر الحقيقة الوحيد في «الزونات وأجور التوصيل» (للقراءة فقط هنا).`
                    : `Covered cities (${config.delivery.supportedCities.length}) are managed from Zones & Delivery Pricing (read-only here).`}
                </p>
                {onOpenZones && (
                  <button
                    type="button"
                    className="btn btn-yellow"
                    style={{ padding: "5px 12px", fontSize: "12px", minHeight: "36px" }}
                    onClick={onOpenZones}
                  >
                    <ExternalLink size={14} /> {isAr ? "عدّل المدن في الزونات" : "Edit Cities in Zones"}
                  </button>
                )}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {config.delivery.supportedCities.map((city) => (
                  <span
                    key={city}
                    style={{
                      padding: "7px 14px",
                      borderRadius: "999px",
                      border: "1px solid var(--yellow)",
                      background: "rgba(255, 199, 0, 0.14)",
                      color: "var(--text-primary)",
                      fontWeight: 700,
                      fontSize: "13px",
                    }}
                  >
                    ✓ {city}
                  </span>
                ))}
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 10px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "تسعير التوصيل والتوصيل بغير وقت" : "Delivery Pricing & Scheduled Delivery"}
              </h3>
              <div
                style={{
                  marginBottom: "14px",
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "rgba(255, 199, 0, 0.12)",
                  border: "1px solid rgba(255, 199, 0, 0.4)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <span style={{ fontSize: "12.5px", fontWeight: 700, color: "var(--text-primary)" }}>
                  {isAr
                    ? "مصدر الحقيقة الوحيد لأجور التوصيل والحد الأدنى للطلب هو «الزونات وأجور التوصيل»، ورسوم الخدمة من «الإعدادات العامة». الحقول أدناه للعرض فقط لمنع التضارب."
                    : "Zones & Pricing is the single source of truth for delivery fees and min order; General Settings owns service fee."}
                </span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {onOpenZones && (
                    <button
                      type="button"
                      className="btn btn-yellow"
                      style={{ padding: "6px 12px", fontSize: "12px", minHeight: "36px" }}
                      onClick={onOpenZones}
                    >
                      <ExternalLink size={14} /> {isAr ? "عدّل في الزونات والتسعير" : "Edit in Zones"}
                    </button>
                  )}
                  {onOpenGeneralSettings && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: "6px 12px", fontSize: "12px", minHeight: "36px" }}
                      onClick={onOpenGeneralSettings}
                    >
                      <ExternalLink size={14} /> {isAr ? "عدّل في الإعدادات العامة" : "Edit in General Settings"}
                    </button>
                  )}
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px", marginBottom: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "أجرة التوصيل (قراءة من المصدر — د.ع)" : "Delivery Fee (Read-Only IQD)"}</label>
                  <input
                    type="number"
                    dir="ltr"
                    readOnly
                    style={{ ...inputStyle, opacity: 0.82, cursor: "not-allowed" }}
                    value={config.delivery.defaultDeliveryFeeIqd}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "رسوم الخدمة (قراءة من المصدر — د.ع)" : "Service Fee (Read-Only IQD)"}</label>
                  <input
                    type="number"
                    dir="ltr"
                    readOnly
                    style={{ ...inputStyle, opacity: 0.82, cursor: "not-allowed" }}
                    value={config.delivery.serviceFeeIqd}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "حد التوصيل المجاني (قراءة من المصدر — د.ع)" : "Free Delivery Threshold (Read-Only IQD)"}</label>
                  <input
                    type="number"
                    dir="ltr"
                    readOnly
                    style={{ ...inputStyle, opacity: 0.82, cursor: "not-allowed" }}
                    value={config.delivery.freeDeliveryThresholdIqd}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الحد الأدنى للطلب (قراءة من المصدر — د.ع)" : "Min Order Amount (Read-Only IQD)"}</label>
                  <input
                    type="number"
                    dir="ltr"
                    readOnly
                    style={{ ...inputStyle, opacity: 0.82, cursor: "not-allowed" }}
                    value={config.delivery.minOrderAmountIqd}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أقصى أيام الحجز المسبق" : "Max Schedule Days Ahead"}</label>
                  <input
                    type="number"
                    style={inputStyle}
                    value={config.delivery.maxScheduleDaysAhead}
                    onChange={(e) => updateField("delivery", "maxScheduleDaysAhead", Number(e.target.value) || 7)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أقل مهلة قبل التوصيل (دقيقة)" : "Min Schedule Lead (min)"}</label>
                  <input
                    type="number"
                    style={inputStyle}
                    value={config.delivery.minScheduleLeadMinutes}
                    onChange={(e) => updateField("delivery", "minScheduleLeadMinutes", Number(e.target.value) || 60)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow(
                  "تفعيل خيار (توصيل بغير وقت) في صفحة إتمام الشراء",
                  "Enable Scheduled Delivery in Checkout",
                  "السماح للعميل بجدولة استلام الطلب في وقت لاحق",
                  "Allow customers to schedule deliveries for later",
                  config.delivery.scheduledDeliveryEnabled,
                  (v) => updateField("delivery", "scheduledDeliveryEnabled", v)
                )}
                {renderToggleRow(
                  "نافذة الساعة التفاعلية لاختيار الوقت (من - إلى / ص - م)",
                  "Interactive Clock Picker (From - To / AM - PM)",
                  "فتح نافذة الساعة التفاعلية لتحديد وقت البداية والنهاية بدقة",
                  "Opens interactive clock picker for start & end times",
                  config.delivery.interactiveClockPickerEnabled,
                  (v) => updateField("delivery", "interactiveClockPickerEnabled", v)
                )}
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "صفحة تتبع المندوب المباشر والتواصل" : "Live Captain Tracking & Rider Communication"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px", marginBottom: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "تحديث موقع المندوب كل (ثانية)" : "Tracking Refresh (sec)"}</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    style={inputStyle}
                    value={config.delivery.trackingRefreshSec}
                    onChange={(e) => updateField("delivery", "trackingRefreshSec", Number(e.target.value) || 3)}
                  />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أقصى مدة للرسالة الصوتية للمندوب (ثانية)" : "Captain Voice Note Max (sec)"}</label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    style={inputStyle}
                    value={config.delivery.captainVoiceMaxSec}
                    onChange={(e) => updateField("delivery", "captainVoiceMaxSec", Number(e.target.value) || 15)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow("فتح تتبع المندوب في صفحة مستقلة كاملة", "Full-Screen Live Captain Tracking Page", "عرض الخريطة الكاملة وجميع تفاصيل الطلب وحالة التوصيل", "Opens dedicated full-screen live tracking view", config.delivery.fullScreenLiveTracking, (v) => updateField("delivery", "fullScreenLiveTracking", v))}
                {renderToggleRow("توجيه المسار الحقيقي على الشوارع (OSRM Street Routing)", "Real Street-Following OSRM Routing", "تحريك الدراجة بدقة على خط سير الشوارع الحقيقي على الخريطة", "Snaps route polyline and bike movement to real streets", config.delivery.osrmRealStreetRouting, (v) => updateField("delivery", "osrmRealStreetRouting", v))}
                {renderToggleRow("أيقونة الدراجة النقية بدون دائرة محيطة", "Clean Motorcycle Marker (No Circle)", "إظهار الدراجة بحجمها المناسب وباتجاه السير دون إطار دائري", "Renders clean directional bike marker without circle", config.delivery.cleanBikeMarkerNoCircle, (v) => updateField("delivery", "cleanBikeMarkerNoCircle", v))}
                {renderToggleRow("تفعيل الاتصال الهاتفي والمحادثة الصوتية مع المندوب", "Captain Call, Chat & Voice Notes", "السماح للعميل بالاتصال أو إرسال رسائل نصية وصوتية للمندوب", "Enable phone call, text chat and voice notes with captain", config.delivery.allowCaptainChat, (v) => updateField("delivery", "allowCaptainChat", v))}
                {renderToggleRow("زر (عرض طلبك) بعد إتمام الشراء", "Post-Checkout 'View Your Order' Button", "الانتقال المباشر من نافذة نجاح الطلب إلى صفحة طلباتي", "Direct navigation from success modal to My Orders", config.delivery.postCheckoutViewOrderButton, (v) => updateField("delivery", "postCheckoutViewOrderButton", v))}
              </div>
            </div>
          </div>
        );

      case "payments":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "وسائل الدفع المتاحة للعميل" : "Customer Payment Methods"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow("الدفع نقداً عند الاستلام (COD)", "Cash on Delivery", "السماح بالدفع النقدي المباشر عند استلام الطلب", "Allow paying cash to rider on delivery", config.payments.codEnabled, (v) => updateField("payments", "codEnabled", v))}
                {renderToggleRow("الدفع عبر محفظة جيبلي (Jeebli Wallet)", "Jeebli Wallet Payment", "الخصم الفوري من رصيد محفظة العميل داخل التطبيق", "Instant payment from customer Jeebli Wallet balance", config.payments.jeebliWalletEnabled, (v) => updateField("payments", "jeebliWalletEnabled", v))}
                {renderToggleRow("الدفع عبر زين كاش العراق (ZainCash)", "ZainCash Iraq Gateway", "قبول الدفع الإلكتروني عبر بوابة زين كاش", "Accept online payments via ZainCash Iraq", config.payments.zainCashEnabled, (v) => updateField("payments", "zainCashEnabled", v))}
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "إعدادات شحن المحفظة وإتمام الشراء" : "Wallet Top-Up & Checkout Rules"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px", marginBottom: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "أقل مبلغ شحن للمحفظة (د.ع)" : "Min Wallet Top-Up (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.payments.walletMinTopUpIqd} onChange={(e) => updateField("payments", "walletMinTopUpIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أعلى مبلغ شحن للمحفظة (د.ع)" : "Max Wallet Top-Up (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.payments.walletMaxTopUpIqd} onChange={(e) => updateField("payments", "walletMaxTopUpIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أزرار الشحن السريع (د.ع)" : "Quick Top-Up Presets"}</label>
                  <input style={inputStyle} dir="ltr" value={config.payments.quickTopUpPresets} onChange={(e) => updateField("payments", "quickTopUpPresets", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أقصى عدد أصناف في السلة" : "Max Cart Items per Order"}</label>
                  <input type="number" style={inputStyle} value={config.payments.maxCartItemsPerOrder} onChange={(e) => updateField("payments", "maxCartItemsPerOrder", Number(e.target.value) || 40)} />
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {renderToggleRow("شحن المحفظة عبر زين كاش", "Wallet Top-Up via ZainCash", "شحن تلقائي فوري لرصيد المحفظة عبر زين كاش", "Automatic instant top-up with ZainCash", config.payments.walletZainCashTopUp, (v) => updateField("payments", "walletZainCashTopUp", v))}
                {renderToggleRow("شحن المحفظة عبر التحويل المباشر ودردشة الدعم", "Wallet Top-Up via Direct Transfer Chat", "توجيه العميل لدردشة الدعم مع إرسال تفاصيل مبلغ الشحن تلقائياً", "Routes to support chat with pre-filled transfer request", config.payments.walletDirectSupportTopUp, (v) => updateField("payments", "walletDirectSupportTopUp", v))}
                {renderToggleRow("تفعيل أكواد الخصم والكوبونات", "Enable Coupons & Promo Codes", "إظهار حقل إدخال كود الخصم في صفحة إتمام الشراء", "Show promo code field at checkout", config.payments.couponsEnabled, (v) => updateField("payments", "couponsEnabled", v))}
                {renderToggleRow("تفعيل إكرامية المندوب وملاحظات الطلب", "Captain Tipping & Order Notes", "السماح بإضافة ملاحظات للمطعم أو المندوب وإكرامية اختيارية", "Allow optional rider tips and order instructions", config.payments.captainTippingEnabled, (v) => updateField("payments", "captainTippingEnabled", v))}
              </div>
            </div>
          </div>
        );

      case "membership":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "باقات عضوية جيبلي بلس (Jeebli Plus VIP)" : "Jeebli Plus VIP Subscription Plans"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
                {renderToggleRow("تفعيل نظام عضوية جيبلي بلس VIP", "Enable Jeebli Plus VIP", "إتاحة الاشتراك وإدارة العضوية داخل تطبيق العميل", "Enable VIP membership & management screen", config.membership.jeebliPlusEnabled, (v) => updateField("membership", "jeebliPlusEnabled", v))}
                {renderToggleRow("إظهار بطاقة الاشتراك في صفحة حسابي", "Show Join Card in Account Screen", "عرض بطاقة الترقية الذهبية في شاشة حسابي", "Display gold upgrade banner in Account", config.membership.showJoinCardInAccount, (v) => updateField("membership", "showJoinCardInAccount", v))}
                {renderToggleRow("التجديد التلقائي الافتراضي للعضوية", "Default Auto-Renewal", "تفعيل خيار التجديد التلقائي عند اشتراك العميل", "Enable auto-renewal by default for new members", config.membership.defaultAutoRenewal, (v) => updateField("membership", "defaultAutoRenewal", v))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "سعر الباقة الشهرية (د.ع)" : "Monthly Plan (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.membership.monthlyPriceIqd} onChange={(e) => updateField("membership", "monthlyPriceIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "سعر الباقة الربع سنوية (د.ع)" : "Quarterly Plan (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.membership.quarterlyPriceIqd} onChange={(e) => updateField("membership", "quarterlyPriceIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "سعر الباقة السنوية (د.ع)" : "Annual Plan (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.membership.annualPriceIqd} onChange={(e) => updateField("membership", "annualPriceIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الحد الأدنى للتوصيل المجاني لأعضاء بلس (د.ع)" : "Plus Free Delivery Min (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.membership.plusFreeDeliveryMinIqd} onChange={(e) => updateField("membership", "plusFreeDeliveryMinIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "نسبة الكاش باك (%)" : "Plus Cashback (%)"}</label>
                  <input type="number" style={inputStyle} value={config.membership.plusCashbackPercent} onChange={(e) => updateField("membership", "plusCashbackPercent", Number(e.target.value) || 0)} />
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 6px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr
                  ? "طرق الدفع لاشتراكات جيبلي بلس VIP (محفظة جيبلي + متجر Google Play)"
                  : "Jeebli Plus VIP Payment Methods (Wallet & Google Play Billing)"}
              </h3>
              <p style={{ margin: "0 0 14px", fontSize: "12px", color: "var(--text-muted)" }}>
                {isAr
                  ? "تحكّم بطرق الاشتراك المتاحة داخل نافذة «انضم إلى عضوية جيبلي بلس» في تطبيق الهاتف، وتُطبَّق التغييرات فور الحفظ."
                  : "Control subscription payment methods shown inside the Join Jeebli Plus sheet in the Customer App."}
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
                {renderToggleRow(
                  "الاشتراك عبر محفظة جيبلي (Jeebli Wallet)",
                  "Subscribe via Jeebli Wallet",
                  "خصم قيمة الباقة مباشرةً من رصيد محفظة العميل وتفعيل العضوية فوراً بعد التحقق من الرصيد",
                  "Deduct plan price directly from the customer's Jeebli Wallet balance",
                  config.membership.walletPaymentEnabled,
                  (v) => updateField("membership", "walletPaymentEnabled", v)
                )}
                {renderToggleRow(
                  "الاشتراك عبر خدمات متجر Google Play",
                  "Subscribe via Google Play Billing",
                  "إتاحة الاشتراك والتجديد التلقائي عبر نظام الفوترة الرسمي لمتجر Google Play",
                  "Allow subscribing & auto-renewing via official Google Play Billing",
                  config.membership.googlePlayBillingEnabled,
                  (v) => updateField("membership", "googlePlayBillingEnabled", v)
                )}
                {config.membership.googlePlayBillingEnabled &&
                  renderToggleRow(
                    "وضع الاختبار لمتجر Google Play (Sandbox)",
                    "Google Play Sandbox / Test Mode",
                    "تفعيل وضع الاختبار للتحقق من عمليات الشراء التجريبية قبل النشر على المتجر",
                    "Allow sandbox test purchases before production release",
                    config.membership.googlePlayTestMode,
                    (v) => updateField("membership", "googlePlayTestMode", v)
                  )}
              </div>

              {config.membership.googlePlayBillingEnabled && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
                  <div>
                    <label style={labelStyle}>
                      {isAr ? "اسم حزمة التطبيق في Google Play (Package Name)" : "Google Play Package Name"}
                    </label>
                    <input
                      style={{ ...inputStyle, direction: "ltr" }}
                      placeholder="com.jeebli.customer_app"
                      value={config.membership.googlePlayPackageName}
                      onChange={(e) => updateField("membership", "googlePlayPackageName", e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>
                      {isAr ? "معرّف الباقة الشهرية (Play Product ID)" : "Monthly Play Product ID"}
                    </label>
                    <input
                      style={{ ...inputStyle, direction: "ltr" }}
                      placeholder="jeebli_plus_monthly"
                      value={config.membership.playMonthlyProductId}
                      onChange={(e) => updateField("membership", "playMonthlyProductId", e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>
                      {isAr ? "معرّف الباقة الربع سنوية (Play Product ID)" : "Quarterly Play Product ID"}
                    </label>
                    <input
                      style={{ ...inputStyle, direction: "ltr" }}
                      placeholder="jeebli_plus_quarterly"
                      value={config.membership.playQuarterlyProductId}
                      onChange={(e) => updateField("membership", "playQuarterlyProductId", e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>
                      {isAr ? "معرّف الباقة السنوية VIP (Play Product ID)" : "Annual VIP Play Product ID"}
                    </label>
                    <input
                      style={{ ...inputStyle, direction: "ltr" }}
                      placeholder="jeebli_plus_annual"
                      value={config.membership.playAnnualProductId}
                      onChange={(e) => updateField("membership", "playAnnualProductId", e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "نظام نقاط الولاء والمستويات" : "Loyalty Points & Membership Tiers"}
              </h3>
              <div style={{ marginBottom: "14px" }}>
                {renderToggleRow("تفعيل نظام نقاط الولاء", "Enable Loyalty Points System", "احتساب النقاط تلقائياً على كل طلب مكتمل وترقية مستوى العميل", "Earn points on completed orders and unlock tiers", config.membership.loyaltyPointsEnabled, (v) => updateField("membership", "loyaltyPointsEnabled", v))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "نقاط لكل 1,000 د.ع" : "Points per 1,000 IQD"}</label>
                  <input type="number" style={inputStyle} value={config.membership.pointsPer1000Iqd} onChange={(e) => updateField("membership", "pointsPer1000Iqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "قيمة النقطة (د.ع)" : "Point Value (IQD)"}</label>
                  <input type="number" style={inputStyle} value={config.membership.pointRedemptionValueIqd} onChange={(e) => updateField("membership", "pointRedemptionValueIqd", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "نقاط المستوى الفضي" : "Silver Tier Points"}</label>
                  <input type="number" style={inputStyle} value={config.membership.silverTierPoints} onChange={(e) => updateField("membership", "silverTierPoints", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "نقاط المستوى الذهبي" : "Gold Tier Points"}</label>
                  <input type="number" style={inputStyle} value={config.membership.goldTierPoints} onChange={(e) => updateField("membership", "goldTierPoints", Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "نقاط مستوى VIP" : "VIP Tier Points"}</label>
                  <input type="number" style={inputStyle} value={config.membership.vipTierPoints} onChange={(e) => updateField("membership", "vipTierPoints", Number(e.target.value) || 0)} />
                </div>
              </div>
            </div>
          </div>
        );

      case "growth":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "برنامج دعوة الأصدقاء (Invite Friends)" : "Invite Friends & Referral Program"}
              </h3>
              <div style={{ marginBottom: "14px" }}>
                {renderToggleRow("تفعيل برنامج دعوة الأصدقاء", "Enable Invite Friends", "إظهار بطاقة وصفحة دعوة الأصدقاء والمشاركة عبر نافذة النظام", "Enable referral card, screen & native share sheet", config.growth.inviteFriendsEnabled, (v) => updateField("growth", "inviteFriendsEnabled", v))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "عنوان بطاقة الدعوة في حسابي" : "Referral Card Title"}</label>
                  <input style={inputStyle} value={config.growth.inviteCardTitleAr} onChange={(e) => updateField("growth", "inviteCardTitleAr", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "النص الفرعي لبطاقة الدعوة" : "Referral Card Subtitle"}</label>
                  <input style={inputStyle} value={config.growth.inviteCardSubtitleAr} onChange={(e) => updateField("growth", "inviteCardSubtitleAr", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "مكافأة الدعوة الناجحة" : "Referral Reward"}</label>
                  <input style={inputStyle} value={config.growth.referralRewardAr} onChange={(e) => updateField("growth", "referralRewardAr", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "بادئة كود الدعوة" : "Referral Code Prefix"}</label>
                  <input style={inputStyle} dir="ltr" value={config.growth.referralCodePrefix} onChange={(e) => updateField("growth", "referralCodePrefix", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الحد الأقصى للدعوات شهرياً" : "Max Monthly Referrals"}</label>
                  <input type="number" style={inputStyle} value={config.growth.maxMonthlyReferrals} onChange={(e) => updateField("growth", "maxMonthlyReferrals", Number(e.target.value) || 20)} />
                </div>
              </div>
              <div style={{ marginTop: "14px" }}>
                <label style={labelStyle}>{isAr ? "نص رسالة المشاركة (استخدم {CODE} لمكان الكود)" : "Share Message Template ({CODE})"}</label>
                <textarea rows={2} style={inputStyle} value={config.growth.referralShareTemplateAr} onChange={(e) => updateField("growth", "referralShareTemplateAr", e.target.value)} />
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "المسابقات والسحب الأسبوعي الكبير" : "Contests & Grand Weekly Draw"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
                {renderToggleRow("تفعيل صفحة المسابقات وزر (مسابقات) في الرئيسية", "Enable Contests Screen & Button", "إتاحة صفحة المسابقات والجوائز والتذاكر للعملاء", "Enable Contests button and dedicated contests page", config.growth.contestsEnabled, (v) => updateField("growth", "contestsEnabled", v))}
                {renderToggleRow("إظهار بطاقة (مسابقة كبرى) في الشاشة الرئيسية", "Show Grand Contest Card on Home", "عرض بطاقة المسابقة الكبرى البارزة والانتقال الفوري لصفحة المسابقات", "Highlight Grand Contest promo card on Home screen", config.growth.showGrandContestHomeCard, (v) => updateField("growth", "showGrandContestHomeCard", v))}
                {renderToggleRow("عرض قائمة الفائزين السابقين", "Show Winners Leaderboard", "إظهار سجل الفائزين لتعزيز المصداقية والتفاعل", "Display recent contest winners list", config.growth.showWinnersLeaderboard, (v) => updateField("growth", "showWinnersLeaderboard", v))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px" }}>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>{isAr ? "عنوان الجائزة الكبرى الحالية" : "Current Grand Prize Title"}</label>
                  <input style={inputStyle} value={config.growth.grandPrizeTitleAr} onChange={(e) => updateField("growth", "grandPrizeTitleAr", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "عدد التذاكر لكل طلب مكتمل" : "Tickets per Order"}</label>
                  <input type="number" style={inputStyle} value={config.growth.ticketsPerOrder} onChange={(e) => updateField("growth", "ticketsPerOrder", Number(e.target.value) || 1)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "عدد التذاكر لكل دعوة صديق" : "Tickets per Referral"}</label>
                  <input type="number" style={inputStyle} value={config.growth.ticketsPerReferral} onChange={(e) => updateField("growth", "ticketsPerReferral", Number(e.target.value) || 1)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "موعد السحب القادم" : "Next Draw Date & Time"}</label>
                  <input type="datetime-local" style={inputStyle} value={config.growth.nextDrawDate} onChange={(e) => updateField("growth", "nextDrawDate", e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        );

      case "legal":
        return (
          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
              {isAr ? "روابط السياسات القانونية والمتصفح الداخلي" : "Legal URLs & In-App Browser"}
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px" }}>
              {renderToggleRow("فتح الروابط داخل متصفح التطبيق المدمج (In-App WebView)", "Open Policies in Native In-App Browser", "عرض سياسة الخصوصية والشروط مباشرة داخل التطبيق دون مغادرته", "Renders policy pages inside the built-in Android WebView", config.legal.inAppWebViewEnabled, (v) => updateField("legal", "inAppWebViewEnabled", v))}
              {renderToggleRow("إظهار شارة الأمان SSL وزر التحديث والفتح الخارجي", "Show SSL Lock, Refresh & External Open", "شريط أدوات احترافي أعلى المتصفح الداخلي", "Toolbar with SSL lock icon, reload & open in browser", config.legal.showSslSecurityBadge, (v) => updateField("legal", "showSslSecurityBadge", v))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={labelStyle}>{isAr ? "رابط سياسة الخصوصية (Privacy Policy URL)" : "Privacy Policy URL"}</label>
                <input style={inputStyle} dir="ltr" value={config.legal.privacyPolicyUrl} onChange={(e) => updateField("legal", "privacyPolicyUrl", e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "رابط الشروط والاستخدام العامة (General Terms URL)" : "General Terms of Use URL"}</label>
                <input style={inputStyle} dir="ltr" value={config.legal.generalTermsUrl} onChange={(e) => updateField("legal", "generalTermsUrl", e.target.value)} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "رابط شروط استخدام خدمة الرصيد جيبلي (Credit Service Terms URL)" : "Jeebli Credit Service Terms URL"}</label>
                <input style={inputStyle} dir="ltr" value={config.legal.creditServiceTermsUrl} onChange={(e) => updateField("legal", "creditServiceTermsUrl", e.target.value)} />
              </div>
              <div style={{ maxWidth: "240px" }}>
                <label style={labelStyle}>{isAr ? "تاريخ آخر تحديث قانوني" : "Legal Last Updated Date"}</label>
                <input type="date" style={inputStyle} value={config.legal.lastUpdatedDate} onChange={(e) => updateField("legal", "lastUpdatedDate", e.target.value)} />
              </div>
            </div>
          </div>
        );

      case "support":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "الدعم المباشر 24/7 والأسئلة الشائعة" : "24/7 Live Support & Help Center"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
                {renderToggleRow("تفعيل دردشة الدعم المباشر داخل التطبيق", "Enable In-App Live Support Chat", "تواصل فوري بين العميل وفريق خدمة العملاء", "Direct live chat between customers and support team", config.support.liveSupportChatEnabled, (v) => updateField("support", "liveSupportChatEnabled", v))}
                {renderToggleRow("السماح بالرسائل الصوتية في دردشة الدعم", "Allow Voice Messages in Support Chat", "تمكين العميل من تسجيل وإرسال رسائل صوتية للدعم", "Allow recording voice notes inside support chat", config.support.supportVoiceNotesEnabled, (v) => updateField("support", "supportVoiceNotesEnabled", v))}
                {renderToggleRow("السماح بإرفاق الصور في دردشة الدعم", "Allow Image Attachments", "إرفاق صور الطلب أو إيصالات التحويل البنكي", "Allow sending screenshots and transfer receipts", config.support.supportImageAttachments, (v) => updateField("support", "supportImageAttachments", v))}
                {renderToggleRow("تفعيل شاشة الأسئلة الشائعة (FAQ)", "Enable FAQ Screen", "عرض الأسئلة المتكررة القابلة للبحث والتصنيف", "Show searchable & categorized FAQ page", config.support.faqScreenEnabled, (v) => updateField("support", "faqScreenEnabled", v))}
                {renderToggleRow("تفعيل شاشة (عن جيبلي)", "Enable About Jeebli Screen", "عرض قصة المنصة ومعلومات الإصدار وحقوق الملكية", "Show About Jeebli screen with version & legal info", config.support.aboutScreenEnabled, (v) => updateField("support", "aboutScreenEnabled", v))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "رقم الخط الساخن" : "Hotline Number"}</label>
                  <input style={inputStyle} dir="ltr" value={config.support.hotlineNumber} onChange={(e) => updateField("support", "hotlineNumber", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "رقم واتساب الدعم" : "WhatsApp Support"}</label>
                  <input style={inputStyle} dir="ltr" value={config.support.whatsappNumber} onChange={(e) => updateField("support", "whatsappNumber", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "البريد الإلكتروني للدعم" : "Support Email"}</label>
                  <input style={inputStyle} dir="ltr" value={config.support.supportEmail} onChange={(e) => updateField("support", "supportEmail", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "أقصى مدة صوتية للدعم (ثانية)" : "Max Support Voice (sec)"}</label>
                  <input type="number" style={inputStyle} value={config.support.supportVoiceMaxSec} onChange={(e) => updateField("support", "supportVoiceMaxSec", Number(e.target.value) || 60)} />
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "الموقع الرسمي وروابط التواصل الاجتماعي" : "Official Website & Social Media Links"}
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "الموقع الإلكتروني" : "Website"}</label>
                  <input style={inputStyle} dir="ltr" value={config.support.websiteUrl} onChange={(e) => updateField("support", "websiteUrl", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Facebook</label>
                  <input style={inputStyle} dir="ltr" value={config.support.facebookUrl} onChange={(e) => updateField("support", "facebookUrl", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Instagram</label>
                  <input style={inputStyle} dir="ltr" value={config.support.instagramUrl} onChange={(e) => updateField("support", "instagramUrl", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>TikTok</label>
                  <input style={inputStyle} dir="ltr" value={config.support.tiktokUrl} onChange={(e) => updateField("support", "tiktokUrl", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Telegram</label>
                  <input style={inputStyle} dir="ltr" value={config.support.telegramUrl} onChange={(e) => updateField("support", "telegramUrl", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>YouTube</label>
                  <input style={inputStyle} dir="ltr" value={config.support.youtubeUrl} onChange={(e) => updateField("support", "youtubeUrl", e.target.value)} />
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ padding: "12px 14px", borderRadius: "10px", background: "rgba(255,199,0,0.12)", border: "1px solid rgba(255,199,0,0.4)", marginBottom: "12px", fontSize: "13px" }}>
                <strong>{isAr ? "الأسئلة الشائعة (FAQ) — قراءة فقط من حزمة CMS (content-bundle)" : "FAQs — Read-Only from CMS Content Bundle"}</strong>
                <p style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>
                  {isAr
                    ? "تم ترحيل الأسئلة الشائعة إلى قسم «المحتوى والعروض (CMS)» كالمصدر الوحيد للحقيقة. لتحرير أو إضافة أسئلة، استخدم قسم CMS في القائمة الرئيسية."
                    : "FAQs have been migrated to the unified CMS section as the single source of truth. Manage them from the CMS section."}
                </p>
              </div>
              <div style={{ fontSize: "13px", marginBottom: "8px" }}>
                <strong>{isAr ? `الأسئلة المنشورة حالياً في content-bundle: ${cmsBundle?.faqs.length ?? 0}` : `Published FAQs in content-bundle: ${cmsBundle?.faqs.length ?? 0}`}</strong>
              </div>
              {(cmsBundle?.faqs.length ?? 0) > 0 && (
                <ul style={{ margin: 0, paddingInlineStart: "18px", display: "flex", flexDirection: "column", gap: "6px", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                  {cmsBundle!.faqs.map((f) => (
                    <li key={f.id}>{f.question_ar}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        );

      case "notifications":
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            {/* 1. Push Gateway & Instant Delivery Connection */}
            <div style={{ ...cardStyle, border: "1px solid var(--border-gold)" }}>
              <h3 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
                <Link2 size={17} color="#FFC700" />
                <span>{isAr ? "ربط بوابة الإشعارات الفورية (الإرسال المباشر للتطبيق)" : "Instant Push Gateway Connection"}</span>
              </h3>
              <p style={{ margin: "0 0 14px", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                {isAr
                  ? "ثبّت روابط ومفاتيح بوابة الإشعارات لكي يصل أي إعلان أو تنبيه ترسله من لوحة التحكم إلى تطبيق العميل فوراً"
                  : "Configure push endpoints and credentials so any ad or alert sent from Admin reaches the Customer App immediately"}
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px" }}>
                {renderToggleRow(
                  "تفعيل الإشعارات الفورية (FCM / Push Master Switch)",
                  "Enable Instant Push Notifications",
                  "المفتاح الرئيسي لتشغيل الإرسال الفوري لتطبيق العميل",
                  "Master switch for Customer App instant push alerts",
                  config.notifications.pushNotificationsEnabled,
                  (v) => updateField("notifications", "pushNotificationsEnabled", v),
                  config.notifications.pushNotificationsEnabled ? (isAr ? "متصل" : "ON") : undefined
                )}
                {renderToggleRow(
                  "إرسال إشعار فوري تلقائياً عند نشر إعلان أو كوبون جديد",
                  "Auto-Push When Publishing New Ad or Coupon",
                  "بمجرد إضافة إعلان منبثق أو عرض جديد يتم تنبيه جميع العملاء فوراً",
                  "Automatically notify customers when a new ad or promo is published",
                  config.notifications.autoPushOnNewAd,
                  (v) => updateField("notifications", "autoPushOnNewAd", v)
                )}
                {renderToggleRow(
                  "الأولوية القصوى للإرسال الفوري (High Priority)",
                  "High-Priority Instant Delivery",
                  "تجاوز تأخير البطارية وإيصال الإشعار فوراً مع الصوت والاهتزاز",
                  "Delivers push alerts immediately with high Android/iOS priority",
                  config.notifications.highPriorityInstantDelivery,
                  (v) => updateField("notifications", "highPriorityInstantDelivery", v)
                )}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "13px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "مزود خدمة الإشعارات" : "Push Provider"}</label>
                  <select
                    style={inputStyle}
                    value={config.notifications.provider}
                    onChange={(e) =>
                      updateField(
                        "notifications",
                        "provider",
                        e.target.value as CustomerAppSettingsConfig["notifications"]["provider"]
                      )
                    }
                  >
                    <option value="fcm_v1">Firebase Cloud Messaging (FCM v1 - الموصى به)</option>
                    <option value="onesignal">OneSignal Push Gateway</option>
                    <option value="custom_webhook">Custom Push API / Webhook</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>{isAr ? "الموضوع العام للبث الجماعي (Broadcast Topic)" : "Broadcast Topic"}</label>
                  <input
                    style={inputStyle}
                    dir="ltr"
                    value={config.notifications.broadcastTopic}
                    onChange={(e) => updateField("notifications", "broadcastTopic", e.target.value)}
                  />
                </div>

                <div>
                  <label style={labelStyle}>{isAr ? "معرّف قناة أندرويد (Android Channel ID)" : "Android Channel ID"}</label>
                  <input
                    style={inputStyle}
                    dir="ltr"
                    value={config.notifications.androidChannelId}
                    onChange={(e) => updateField("notifications", "androidChannelId", e.target.value)}
                  />
                </div>

                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>{isAr ? "رابط بوابة إرسال الإشعارات (Push Endpoint URL)" : "Push Gateway Endpoint URL"}</label>
                  <input
                    style={inputStyle}
                    dir="ltr"
                    placeholder="https://fcm.googleapis.com/v1/projects/{project}/messages:send"
                    value={config.notifications.pushEndpointUrl}
                    onChange={(e) => updateField("notifications", "pushEndpointUrl", e.target.value)}
                  />
                </div>

                <div>
                  <label style={labelStyle}>{isAr ? "رابط خادم الإرسال بالنظام (Backend Dispatch URL)" : "Backend Dispatch URL"}</label>
                  <input
                    style={inputStyle}
                    dir="ltr"
                    value={config.notifications.backendDispatchUrl}
                    onChange={(e) => updateField("notifications", "backendDispatchUrl", e.target.value)}
                  />
                </div>

                <div>
                  <label style={labelStyle}>{isAr ? "رابط Webhook لتأكيد الوصول (Delivery Receipt)" : "Delivery Receipt Webhook URL"}</label>
                  <input
                    style={inputStyle}
                    dir="ltr"
                    value={config.notifications.deliveryWebhookUrl}
                    onChange={(e) => updateField("notifications", "deliveryWebhookUrl", e.target.value)}
                  />
                </div>

                {config.notifications.provider === "fcm_v1" && (
                  <>
                    <div>
                      <label style={labelStyle}>Firebase Project ID</label>
                      <input
                        style={inputStyle}
                        dir="ltr"
                        value={config.notifications.firebaseProjectId}
                        onChange={(e) => updateField("notifications", "firebaseProjectId", e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>FCM Sender ID</label>
                      <input
                        style={inputStyle}
                        dir="ltr"
                        placeholder="123456789012"
                        value={config.notifications.fcmSenderId}
                        onChange={(e) => updateField("notifications", "fcmSenderId", e.target.value)}
                      />
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <label style={labelStyle}>{isAr ? "بريد حساب الخدمة (Service Account Email)" : "Service Account Email"}</label>
                      <input
                        style={inputStyle}
                        dir="ltr"
                        value={config.notifications.serviceAccountEmail}
                        onChange={(e) => updateField("notifications", "serviceAccountEmail", e.target.value)}
                      />
                    </div>
                  </>
                )}

                {config.notifications.provider === "onesignal" && (
                  <>
                    <div>
                      <label style={labelStyle}>OneSignal App ID</label>
                      <input
                        style={inputStyle}
                        dir="ltr"
                        placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                        value={config.notifications.oneSignalAppId}
                        onChange={(e) => updateField("notifications", "oneSignalAppId", e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>OneSignal REST API Key</label>
                      <input
                        type="password"
                        style={inputStyle}
                        dir="ltr"
                        placeholder="••••••••••••"
                        value={config.notifications.oneSignalApiKey}
                        onChange={(e) => updateField("notifications", "oneSignalApiKey", e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>
                    {isAr ? "مفتاح الخادم / رمز المصادقة (Server Key / Bearer Token)" : "Server Key / Auth Token"}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    placeholder="••••••••••••"
                    value={config.notifications.serverKeyOrToken}
                    onChange={(e) => updateField("notifications", "serverKeyOrToken", e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>

            {/* 2. Instant Test Push Box */}
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 6px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
                <Send size={16} color="#10B981" />
                <span>{isAr ? "اختبار إرسال إشعار فوري لتطبيق العميل" : "Send Instant Test Push Notification"}</span>
              </h3>
              <p style={{ margin: "0 0 14px", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                {isAr
                  ? "تأكد من وصول الإشعارات والإعلانات مباشرةً إلى تطبيق العميل فور الإرسال"
                  : "Verify instant delivery to Customer App devices"}
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "عنوان الإشعار التجريبي" : "Test Title"}</label>
                  <input style={inputStyle} value={testPushTitle} onChange={(e) => setTestPushTitle(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "هدف الإرسال (جهاز اختبار واحد فقط)" : "Target (Single Test Device Only)"}</label>
                  <input
                    style={inputStyle}
                    dir="ltr"
                    placeholder="fcm_device_token_here..."
                    value={testPushToken}
                    onChange={(e) => setTestPushToken(e.target.value)}
                  />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>{isAr ? "نص الإشعار التجريبي" : "Test Message Body"}</label>
                  <input style={inputStyle} value={testPushBody} onChange={(e) => setTestPushBody(e.target.value)} />
                </div>
              </div>

              <div
                style={{
                  marginTop: "12px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "rgba(245, 158, 11, 0.12)",
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  fontSize: "12.5px",
                  color: "var(--text-primary)",
                  lineHeight: 1.6,
                }}
                role="status"
              >
                {isAr
                  ? "تم تعطيل زر الإرسال التجريبي مؤقتاً لأسباب أمنية: لا يوجد حالياً مسار إرسال مخصص لجهاز اختبار واحد (Single Device Token)، وقد تم منع استخدام البث الجماعي لحماية العملاء من الإشعارات التجريبية."
                  : "Test push is temporarily disabled for safety: no single-device test token endpoint is configured yet, and mass broadcast is blocked to protect live customers."}
              </div>

              <div style={{ marginTop: "14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  {isAr
                    ? `البوابة الحالية: ${config.notifications.provider.toUpperCase()} • القناة: ${config.notifications.androidChannelId}`
                    : `Gateway: ${config.notifications.provider.toUpperCase()} • Channel: ${config.notifications.androidChannelId}`}
                </span>
                <button
                  type="button"
                  disabled
                  title={
                    isAr
                      ? "معطّل حتى تفعيل مسار إرسال مخصص لجهاز اختبار واحد فقط"
                      : "Disabled until a single-device test endpoint is available"
                  }
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 18px",
                    borderRadius: "12px",
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-card-elevated)",
                    color: "var(--text-muted)",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: "not-allowed",
                    opacity: 0.7,
                  }}
                >
                  <Send size={15} />
                  <span>
                    {isAr
                      ? "الإرسال التجريبي معطّل (يتطلب مسار جهاز واحد)"
                      : "Test Push Disabled (Requires Single-Device Endpoint)"}
                  </span>
                </button>
              </div>
            </div>

            {/* 3. Notification Channels & Quiet Hours */}
            <div style={cardStyle}>
              <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
                {isAr ? "قنوات التنبيه وساعات الهدوء" : "Alert Channels & Quiet Hours"}
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px" }}>
                {renderToggleRow("تنبيهات حالة الطلبات", "Order Status Updates", "إشعار العميل عند قبول الطلب وتجهيزه واستلام المندوب له", "Notify on order accepted, preparing & picked up", config.notifications.orderStatusAlerts, (v) => updateField("notifications", "orderStatusAlerts", v))}
                {renderToggleRow("تنبيه اقتراب ووصول المندوب", "Captain Arrival Alerts", "تنبيه العميل فور اقتراب المندوب من موقع التسليم", "Alert when captain is approaching delivery location", config.notifications.captainArrivalAlerts, (v) => updateField("notifications", "captainArrivalAlerts", v))}
                {renderToggleRow("تنبيهات المحفظة والشحن", "Wallet & Top-Up Alerts", "إشعارات إضافة الرصيد أو الخصم والكاش باك", "Notify on top-ups, cashback and wallet transactions", config.notifications.walletTopUpAlerts, (v) => updateField("notifications", "walletTopUpAlerts", v))}
                {renderToggleRow("تنبيهات عضوية جيبلي بلس ونقاط الولاء", "Jeebli Plus & Loyalty Alerts", "تذكيرات التجديد وترقية مستوى الولاء", "Renewal reminders and loyalty tier upgrades", config.notifications.jeebliPlusAlerts, (v) => updateField("notifications", "jeebliPlusAlerts", v))}
                {renderToggleRow("تنبيهات المسابقات والسحب الأسبوعي", "Contests & Draw Reminders", "إشعار عند كسب تذاكر جديدة واقتراب موعد السحب", "Notify on new tickets earned and draw countdown", config.notifications.contestsDrawReminders, (v) => updateField("notifications", "contestsDrawReminders", v))}
                {renderToggleRow("إشعارات العروض الترويجية والخصومات", "Promotional Offers & Discounts", "إرسال حملات العروض الخاصة والمطاعم الجديدة", "Marketing campaigns and seasonal discounts", config.notifications.promoOffersAlerts, (v) => updateField("notifications", "promoOffersAlerts", v))}
                {renderToggleRow("ساعات الهدوء للإشعارات الترويجية", "Quiet Hours for Promo Alerts", "تأجيل الإشعارات التسويقية خلال ساعات الليل", "Hold marketing pushes during night hours", config.notifications.quietHoursEnabled, (v) => updateField("notifications", "quietHoursEnabled", v))}
              </div>
              {config.notifications.quietHoursEnabled && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
                  <div>
                    <label style={labelStyle}>{isAr ? "بداية ساعات الهدوء" : "Quiet Hours Start"}</label>
                    <input type="time" style={inputStyle} value={config.notifications.quietHoursStart} onChange={(e) => updateField("notifications", "quietHoursStart", e.target.value)} />
                  </div>
                  <div>
                    <label style={labelStyle}>{isAr ? "نهاية ساعات الهدوء" : "Quiet Hours End"}</label>
                    <input type="time" style={inputStyle} value={config.notifications.quietHoursEnd} onChange={(e) => updateField("notifications", "quietHoursEnd", e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          </div>
        );
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg-canvas)",
        color: "var(--text-primary)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Standalone Top Header — Unified JEEBLI Executive Navy */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 60,
          background: "linear-gradient(135deg, #0D1B3E 0%, #152B61 100%)",
          borderBottom: "1px solid rgba(255, 199, 0, 0.35)",
          padding: "12px 16px",
          color: "#FFFFFF",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
          boxShadow: "0 6px 20px rgba(3, 8, 20, 0.22)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", minWidth: 0 }}>
          <button
            type="button"
            className="header-contrast-btn"
            onClick={onBack}
            aria-label={isAr ? "العودة إلى لوحة الإدارة" : "Back to Dashboard"}
            style={{
              minHeight: "44px",
              padding: "0 14px",
              borderRadius: "12px",
              border: "1.5px solid #E2E8F0",
              background: "#FFFFFF",
              color: "#0D1B3E",
              fontWeight: 800,
              fontSize: "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
          >
            {isAr ? <ArrowRight size={16} color="#0D1B3E" /> : <ArrowLeft size={16} color="#0D1B3E" />}
            <span>{isAr ? "عودة" : "Back"}</span>
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <JeebliLogo variant="dark" size="sm" />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <h1 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800, color: "#FFFFFF" }}>
                  {isAr ? "إعدادات تطبيق العميل" : "Customer App Settings"}
                </h1>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    padding: "2px 9px",
                    borderRadius: "999px",
                    background: "rgba(16, 185, 129, 0.22)",
                    border: "1px solid rgba(16, 185, 129, 0.5)",
                    color: "#6EE7B7",
                    whiteSpace: "nowrap",
                  }}
                >
                  v{config.branding.androidVersion} • {isAr ? `${enabledFeaturesCount} ميزة مفعّلة` : `${enabledFeaturesCount} Active`}
                </span>
              </div>
              <div style={{ fontSize: "11.5px", color: "#CBD5E1", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "2px" }}>
                <span style={{ color: dbConnected ? "#6EE7B7" : "#FCD34D", fontWeight: 700 }}>
                  ●{" "}
                  {loadingRemote
                    ? isAr
                      ? "جارٍ المزامنة مع قاعدة البيانات..."
                      : "Syncing..."
                    : dbConnected
                    ? isAr
                      ? "متصل حياً بالتطبيق"
                      : "Connected Live"
                    : isAr
                    ? "غير متصل بالخادم"
                    : "Backend Offline"}
                </span>
                {lastSavedAt && (
                  <>
                    <span>•</span>
                    <span>{isAr ? `آخر حفظ ${lastSavedAt}` : `Saved ${lastSavedAt}`}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", position: "relative" }}>
          <button
            type="button"
            className="header-contrast-btn"
            aria-label={isAr ? "تحديث إعدادات تطبيق العميل" : "Refresh Customer App Settings"}
            onClick={() => void loadRemoteConfig()}
            disabled={loadingRemote}
            style={{
              minHeight: "44px",
              padding: "0 14px",
              borderRadius: "12px",
              background: "#FFFFFF",
              color: "#0D1B3E",
              border: "1.5px solid #E2E8F0",
              fontWeight: 800,
              fontSize: "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
          >
            <RefreshCw size={15} color="#0D1B3E" />
            <span>{isAr ? "تحديث" : "Refresh"}</span>
          </button>

          {canManageIntegrations && (
          <div style={{ position: "relative" }}>
            <button
              type="button"
              className="header-contrast-btn"
              aria-label={isAr ? "أدوات متقدمة لإعدادات التطبيق" : "Advanced Settings Tools"}
              aria-expanded={advancedMenuOpen}
              onClick={() => setAdvancedMenuOpen((v) => !v)}
              style={{
                minHeight: "44px",
                padding: "0 13px",
                borderRadius: "12px",
                background: "rgba(255, 255, 255, 0.14)",
                color: "#FFFFFF",
                border: "1.5px solid rgba(255, 255, 255, 0.42)",
                fontWeight: 800,
                fontSize: "13px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                cursor: "pointer",
              }}
            >
              <SlidersHorizontal size={15} color="#FFC700" />
              <span>{isAr ? "أدوات متقدمة" : "Advanced"}</span>
            </button>

            {advancedMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 8px)",
                  insetInlineEnd: 0,
                  width: "min(300px, calc(100vw - 32px))",
                  background: "var(--bg-card)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "14px",
                  padding: "10px",
                  boxShadow: "0 16px 38px rgba(3, 8, 20, 0.32)",
                  zIndex: 90,
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    handleExportJson();
                    setAdvancedMenuOpen(false);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                    padding: "10px",
                    borderRadius: "10px",
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-card-elevated)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: "right",
                  }}
                >
                  <Download size={16} color="#0D1B3E" style={{ marginTop: "2px", flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "12.5px" }}>{isAr ? "تصدير نسخة احتياطية من الإعدادات" : "Export Settings Backup"}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {isAr ? "يحفظ نسخة احتياطية آمنة بدون أي مفاتيح أو أسرار." : "Exports sanitized settings without secrets."}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleResetDefaults}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                    padding: "10px",
                    borderRadius: "10px",
                    border: "1px solid rgba(239, 68, 68, 0.32)",
                    background: "rgba(239, 68, 68, 0.06)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: "right",
                  }}
                >
                  <RotateCcw size={16} color="#DC2626" style={{ marginTop: "2px", flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "12.5px", color: "#DC2626" }}>
                      {isAr ? "استعادة الإعدادات القياسية" : "Restore Standard Settings"}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {isAr ? "يحمّل نسخة احتياطية تلقائياً قبل استعادة القيم القياسية." : "Auto-downloads a backup before resetting."}
                    </div>
                  </div>
                </button>

                <div style={{ display: "flex", gap: "6px", paddingTop: "4px", borderTop: "1px solid var(--border-subtle)" }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, fontSize: "12px", minHeight: "38px" }}
                    onClick={() => {
                      onToggleLang();
                      setAdvancedMenuOpen(false);
                    }}
                  >
                    {isAr ? "لغة العرض: EN" : "Language: AR"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, fontSize: "12px", minHeight: "38px" }}
                    onClick={() => {
                      onToggleTheme();
                      setAdvancedMenuOpen(false);
                    }}
                  >
                    {theme === "dark" ? <Sun size={14} color="#FFC700" /> : <Moon size={14} />}
                    <span>{theme === "dark" ? "الوضع النهاري" : "الوضع الداكن"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          <button
            type="button"
            className="btn btn-yellow"
            onClick={() => void handleSaveAll()}
            disabled={saving || loadingRemote || !loadedFromServer || Boolean(loadError)}
            style={{
              minHeight: "44px",
              padding: "0 16px",
              fontWeight: 900,
              fontSize: "13.5px",
              cursor: saving || loadingRemote || !loadedFromServer || loadError ? "not-allowed" : "pointer",
              opacity: saving || loadingRemote || !loadedFromServer || loadError ? 0.55 : 1,
              boxShadow: dirty && loadedFromServer ? "0 6px 20px rgba(255, 199, 0, 0.35)" : "none",
            }}
          >
            <Save size={15} />
            <span>
              {saving
                ? isAr
                  ? "جارٍ الحفظ..."
                  : "Saving..."
                : isAr
                ? dirty
                  ? "حفظ ونشر للتطبيق *"
                  : "حفظ ونشر للتطبيق"
                : dirty
                ? "Save & Publish *"
                : "Save & Publish"}
            </span>
          </button>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: "24px",
            insetInlineEnd: "24px",
            zIndex: 200,
            background: toast.type === "success" ? "#0D1B3E" : "var(--bg-card)",
            color: toast.type === "success" ? "#FFFFFF" : "var(--text-primary)",
            border: "1px solid var(--yellow)",
            borderRadius: "14px",
            padding: "12px 18px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            boxShadow: "0 14px 36px rgba(3, 8, 20, 0.35)",
            fontWeight: 700,
            fontSize: "13.5px",
          }}
        >
          <CheckCircle2 size={18} color="#FFC700" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Main Standalone Workspace */}
      <div
        className="capp-workspace-grid"
        style={{
          flex: 1,
          width: "100%",
          maxWidth: "1440px",
          margin: "0 auto",
          padding: "22px 24px 48px",
          display: "grid",
          gridTemplateColumns: "310px minmax(0, 1fr)",
          gap: "22px",
          alignItems: "start",
        }}
      >
        {/* Sections Rail */}
        <aside
          className="capp-sections-rail"
          style={{
            position: "sticky",
            top: "86px",
            background: "var(--bg-card)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "18px",
            padding: "14px",
            boxShadow: "var(--shadow-card)",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div style={{ position: "relative" }}>
            <Search
              size={15}
              style={{
                position: "absolute",
                top: "50%",
                transform: "translateY(-50%)",
                insetInlineStart: "12px",
                color: "var(--text-muted)",
              }}
            />
            <input
              placeholder={isAr ? "ابحث في أقسام الإعدادات..." : "Search settings sections..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                ...inputStyle,
                paddingInlineStart: "36px",
                fontSize: "13px",
              }}
            />
          </div>

          <div className="capp-sections-list" style={{ display: "flex", flexDirection: "column", gap: "5px", maxHeight: "calc(100vh - 190px)", overflowY: "auto" }}>
            {filteredSections.map((sec) => {
              const Icon = sec.icon;
              const selected = sec.key === activeSection;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setActiveSection(sec.key)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "11px",
                    padding: "11px 12px",
                    borderRadius: "13px",
                    border: `1px solid ${selected ? "var(--yellow)" : "transparent"}`,
                    background: selected
                      ? "linear-gradient(135deg, rgba(255, 199, 0, 0.16) 0%, rgba(255, 199, 0, 0.06) 100%)"
                      : "transparent",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: isAr ? "right" : "left",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div
                    style={{
                      width: "34px",
                      height: "34px",
                      borderRadius: "10px",
                      background: selected ? "#0D1B3E" : "var(--bg-card-elevated)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      border: selected ? "1px solid rgba(255, 199, 0, 0.5)" : "1px solid var(--border-subtle)",
                    }}
                  >
                    <Icon size={16} color={selected ? "#FFC700" : "var(--text-secondary)"} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: "13px", fontWeight: selected ? 800 : 700, lineHeight: 1.3 }}>
                      {isAr ? sec.titleAr : sec.titleEn}
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: "var(--text-secondary)",
                        marginTop: "2px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {isAr ? sec.descAr : sec.descEn}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Section Details */}
        <main style={{ display: "flex", flexDirection: "column", gap: "18px", minWidth: 0 }}>
          <div
            style={{
              background: "linear-gradient(135deg, #0D1B3E 0%, #172B5E 100%)",
              borderRadius: "18px",
              padding: "20px 22px",
              color: "#FFFFFF",
              border: "1px solid rgba(255, 199, 0, 0.35)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "14px",
                  background: "rgba(255, 199, 0, 0.16)",
                  border: "1px solid rgba(255, 199, 0, 0.45)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <ActiveIcon size={23} color="#FFC700" />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 800 }}>
                  {isAr ? activeMeta.titleAr : activeMeta.titleEn}
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "13px", color: "rgba(255, 255, 255, 0.78)" }}>
                  {isAr ? activeMeta.descAr : activeMeta.descEn}
                </p>
              </div>
            </div>
            <div
              style={{
                background: "rgba(255, 255, 255, 0.08)",
                border: "1px solid rgba(255, 255, 255, 0.16)",
                borderRadius: "12px",
                padding: "8px 14px",
                fontSize: "12px",
                fontWeight: 700,
                color: "#FFC700",
              }}
            >
              {isAr ? "تطبيق العميل • Jeebli Customer" : "Jeebli Customer App"}
            </div>
          </div>

          {loadingRemote ? (
            <div className="panel-card" style={{ padding: "36px", textAlign: "center", color: "var(--text-secondary)" }}>
              {isAr ? "جارٍ تحميل إعدادات تطبيق العميل من الخادم..." : "Loading Customer App settings from server..."}
            </div>
          ) : loadError || !loadedFromServer ? (
            <div className="panel-card" style={{ padding: "32px", textAlign: "center" }} role="alert">
              <h3 style={{ margin: "0 0 8px", color: "#EF4444" }}>
                {isAr ? "تعذر تحميل الإعدادات الحقيقية من الخادم" : "Failed to load live settings from server"}
              </h3>
              <p style={{ margin: "0 0 16px", color: "var(--text-secondary)", fontSize: "13.5px" }}>
                {loadError || (isAr ? "لم يتم التحقق من إعدادات الخادم؛ تم إيقاف الحفظ لمنع الكتابة فوق البيانات الحقيقية." : "Saving is disabled until server settings are loaded.")}
              </p>
              <button type="button" className="btn btn-yellow" onClick={() => void loadRemoteConfig()}>
                {isAr ? "إعادة المحاولة" : "Retry"}
              </button>
            </div>
          ) : (
            renderSectionBody()
          )}
        </main>
      </div>
    </div>
  );
}
