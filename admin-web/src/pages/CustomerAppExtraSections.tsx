import { Bike, Briefcase, HelpCircle, MessageSquare, Plus, Search, Sparkles, Trash2 } from "lucide-react";

export interface CourierServiceConfig {
  enabled: boolean;
  allowBuyFromAnyStore: boolean;
  enableMapPicker: boolean;
  requirePackagePhotoOnPickup: boolean;
  baseFareIqd: number;
  pricePerKmIqd: number;
  maxDistanceKm: number;
  freeWaitingMinutes: number;
  waitingFeePerMinIqd: number;
  maxPackageWeightKg: number;
  maxPurchaseAdvanceIqd: number;
}

export interface JobListingItem {
  id: string;
  titleAr: string;
  cityAr: string;
  employmentType: "full_time" | "part_time" | "freelance";
  salaryRangeAr: string;
  descriptionAr: string;
  active: boolean;
}

export interface JobsSectionConfig {
  enabled: boolean;
  allowInAppApplications: boolean;
  recruitmentEmail: string;
  recruitmentWhatsapp: string;
  listings: JobListingItem[];
}

export interface StoreChatAndDiscoveryConfig {
  storeChatEnabled: boolean;
  storeChatAllowImages: boolean;
  storeChatAutoCloseHours: number;
  newTodayEnabled: boolean;
  newTodayDaysWindow: number;
  offersScreenEnabled: boolean;
  offersMinDiscountPercent: number;
  specialCouponOffersEnabled: boolean;
  animatedSearchHintsAr: string;
  trendingSearchTagsAr: string;
}

export interface FaqItemConfig {
  id: string;
  categoryAr: string;
  questionAr: string;
  answerAr: string;
  active: boolean;
}

export const DEFAULT_COURIER_CONFIG: CourierServiceConfig = {
  enabled: true,
  allowBuyFromAnyStore: true,
  enableMapPicker: true,
  requirePackagePhotoOnPickup: false,
  baseFareIqd: 2000,
  pricePerKmIqd: 500,
  maxDistanceKm: 35,
  freeWaitingMinutes: 5,
  waitingFeePerMinIqd: 250,
  maxPackageWeightKg: 15,
  maxPurchaseAdvanceIqd: 100000,
};

export const DEFAULT_JOBS_CONFIG: JobsSectionConfig = {
  enabled: true,
  allowInAppApplications: true,
  recruitmentEmail: "jobs@jeebli.iq",
  recruitmentWhatsapp: "+9647700000000",
  listings: [
    {
      id: "job-1",
      titleAr: "كابتن توصيل (دراجة نارية)",
      cityAr: "بغداد",
      employmentType: "freelance",
      salaryRangeAr: "دخل يومي مجزي + مكافآت أسبوعية",
      descriptionAr: "انضم لفريق مناديب جيبلي مع ساعات عمل مرنة وأرباح فورية.",
      active: true,
    },
    {
      id: "job-2",
      titleAr: "موظف خدمة عملاء ودعم مباشر",
      cityAr: "بغداد - الكرادة",
      employmentType: "full_time",
      salaryRangeAr: "750,000 - 1,000,000 د.ع",
      descriptionAr: "متابعة طلبات العملاء والرد على استفسارات الدردشة المباشرة والخط الساخن.",
      active: true,
    },
  ],
};

export const DEFAULT_STORE_CHAT_DISCOVERY: StoreChatAndDiscoveryConfig = {
  storeChatEnabled: true,
  storeChatAllowImages: true,
  storeChatAutoCloseHours: 24,
  newTodayEnabled: true,
  newTodayDaysWindow: 14,
  offersScreenEnabled: true,
  offersMinDiscountPercent: 10,
  specialCouponOffersEnabled: true,
  animatedSearchHintsAr: "مطعم، صيدلية، سوبر ماركت، بقالة، أسواق، متجر",
  trendingSearchTagsAr: "برغر، بيتزا، مشويات، قوزي، صيدلية 24 ساعة، سوبرماركت، حلويات",
};

export const DEFAULT_FAQ_ITEMS: FaqItemConfig[] = [
  {
    id: "faq-1",
    categoryAr: "الطلبات والتوصيل",
    questionAr: "كم يستغرق وصول الطلب في جيبلي؟",
    answerAr: "متوسط وقت التوصيل يتراوح بين 20 إلى 35 دقيقة حسب المسافة ووقت تحضير المطعم.",
    active: true,
  },
  {
    id: "faq-2",
    categoryAr: "المحفظة والدفع",
    questionAr: "كيف يمكنني شحن رصيد محفظة جيبلي؟",
    answerAr: "يمكنك شحن المحفظة مباشرة عبر زين كاش العراق أو عبر التحويل المباشر من خلال دردشة الدعم.",
    active: true,
  },
  {
    id: "faq-3",
    categoryAr: "جيبلي بلس والمسابقات",
    questionAr: "كيف أحصل على تذاكر السحب الأسبوعي في المسابقات؟",
    answerAr: "تحصل تلقائياً على تذاكر سحب مع كل طلب مكتمل أو عند دعوة أصدقائك باستخدام كود الدعوة الخاص بك.",
    active: true,
  },
];

interface SharedProps {
  isAr: boolean;
  cardStyle: React.CSSProperties;
  inputStyle: React.CSSProperties;
  labelStyle: React.CSSProperties;
  renderToggleRow: (
    titleAr: string,
    titleEn: string,
    descAr: string,
    descEn: string,
    checked: boolean,
    onChange: (next: boolean) => void,
    badge?: string
  ) => JSX.Element;
}

export function CourierServiceSection({
  isAr,
  courier,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
  renderToggleRow,
}: SharedProps & {
  courier: CourierServiceConfig;
  onChange: (next: CourierServiceConfig) => void;
}) {
  function set<K extends keyof CourierServiceConfig>(key: K, val: CourierServiceConfig[K]) {
    onChange({ ...courier, [key]: val });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <Bike size={17} color="#FFC700" />
          <span>{isAr ? "تفعيل خدمة طلب مندوب خاص والشراء من أي متجر" : "Private Courier & Buy-Anything Controls"}</span>
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {renderToggleRow(
            "تفعيل خدمة (طلب مندوب خاص)",
            "Enable Private Courier Service",
            "إتاحة إرسال واستلام الطرود والأغراض الشخصية عبر الخريطة",
            "Allow customers to book on-demand point-to-point couriers",
            courier.enabled,
            (v) => set("enabled", v)
          )}
          {renderToggleRow(
            "تفعيل خدمة (الشراء من أي متجر غير مشترك)",
            "Enable Buy-from-Any-Store Service",
            "السماح للعميل بطلب شراء أغراض من أي محل غير مسجل بالمنصة",
            "Let riders purchase items from non-partner stores",
            courier.allowBuyFromAnyStore,
            (v) => set("allowBuyFromAnyStore", v)
          )}
          {renderToggleRow(
            "تحديد نقطة الاستلام والتسليم على الخريطة التفاعلية",
            "Interactive Pickup & Dropoff Map Picker",
            "تمكين العميل من تثبيت موقع الاستلام والتسليم بدقة على الخريطة",
            "Allow selecting pickup and dropoff pins on map",
            courier.enableMapPicker,
            (v) => set("enableMapPicker", v)
          )}
          {renderToggleRow(
            "إلزام المندوب بتصوير الطرد عند الاستلام",
            "Require Package Photo on Pickup",
            "توثيق حالة الطرد بصورة قبل الانطلاق لحماية العميل والمندوب",
            "Riders must attach a pickup photo for verification",
            courier.requirePackagePhotoOnPickup,
            (v) => set("requirePackagePhotoOnPickup", v)
          )}
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800 }}>
          {isAr ? "تسعير وحدود خدمة طلب المندوب" : "Courier Pricing & Operational Limits"}
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(205px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "أجرة فتح العداد الأساسية (د.ع)" : "Base Fare (IQD)"}</label>
            <input type="number" style={inputStyle} value={courier.baseFareIqd} onChange={(e) => set("baseFareIqd", Number(e.target.value) || 0)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "سعر الكيلومتر الواحد (د.ع)" : "Price per km (IQD)"}</label>
            <input type="number" style={inputStyle} value={courier.pricePerKmIqd} onChange={(e) => set("pricePerKmIqd", Number(e.target.value) || 0)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "أقصى مسافة توصيل (كم)" : "Max Distance (km)"}</label>
            <input type="number" style={inputStyle} value={courier.maxDistanceKm} onChange={(e) => set("maxDistanceKm", Number(e.target.value) || 1)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "دقائق الانتظار المجانية" : "Free Waiting (min)"}</label>
            <input type="number" style={inputStyle} value={courier.freeWaitingMinutes} onChange={(e) => set("freeWaitingMinutes", Number(e.target.value) || 0)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "أجرة الانتظار لكل دقيقة إضافية (د.ع)" : "Waiting Fee / min (IQD)"}</label>
            <input type="number" style={inputStyle} value={courier.waitingFeePerMinIqd} onChange={(e) => set("waitingFeePerMinIqd", Number(e.target.value) || 0)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "أقصى وزن مسموح للطرد (كغم)" : "Max Weight (kg)"}</label>
            <input type="number" style={inputStyle} value={courier.maxPackageWeightKg} onChange={(e) => set("maxPackageWeightKg", Number(e.target.value) || 1)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "أقصى مبلغ شراء مسبق من متجر غير مشترك (د.ع)" : "Max Buy-Anything Advance (IQD)"}</label>
            <input type="number" style={inputStyle} value={courier.maxPurchaseAdvanceIqd} onChange={(e) => set("maxPurchaseAdvanceIqd", Number(e.target.value) || 0)} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function JobsSection({
  isAr,
  jobs,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
  renderToggleRow,
}: SharedProps & {
  jobs: JobsSectionConfig;
  onChange: (next: JobsSectionConfig) => void;
}) {
  function addJob() {
    const next: JobListingItem = {
      id: `job-${Date.now()}`,
      titleAr: isAr ? "وظيفة شاغرة جديدة" : "New Open Role",
      cityAr: "بغداد",
      employmentType: "full_time",
      salaryRangeAr: isAr ? "يُحدد عند المقابلة" : "Competitive",
      descriptionAr: isAr ? "اكتب وصف الوظيفة والمتطلبات هنا..." : "Job description...",
      active: true,
    };
    onChange({ ...jobs, listings: [next, ...jobs.listings] });
  }

  function updateJob(id: string, patch: Partial<JobListingItem>) {
    onChange({
      ...jobs,
      listings: jobs.listings.map((j) => (j.id === id ? { ...j, ...patch } : j)),
    });
  }

  function removeJob(id: string) {
    onChange({ ...jobs, listings: jobs.listings.filter((j) => j.id !== id) });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <Briefcase size={17} color="#FFC700" />
          <span>{isAr ? "إعدادات قسم الوظائف وفرص العمل في تطبيق العميل" : "Jeebli Jobs & Careers Settings"}</span>
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
          {renderToggleRow(
            "إظهار قسم (وظائف جيبلي) في التطبيق",
            "Show Jobs Section in Customer App",
            "تمكين المستخدمين من تصفح الوظائف الشاغرة والتقديم عليها",
            "Display JobsListScreen & JobDetailScreen in Customer App",
            jobs.enabled,
            (v) => onChange({ ...jobs, enabled: v })
          )}
          {renderToggleRow(
            "السماح بالتقديم المباشر من داخل التطبيق",
            "Allow In-App Job Applications",
            "إرسال طلبات التوظيف مباشرةً إلى فريق الموارد البشرية",
            "Let applicants submit applications directly in-app",
            jobs.allowInAppApplications,
            (v) => onChange({ ...jobs, allowInAppApplications: v })
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "بريد استقبال طلبات التوظيف" : "Recruitment Email"}</label>
            <input style={inputStyle} dir="ltr" value={jobs.recruitmentEmail} onChange={(e) => onChange({ ...jobs, recruitmentEmail: e.target.value })} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "رقم واتساب التوظيف" : "Recruitment WhatsApp"}</label>
            <input style={inputStyle} dir="ltr" value={jobs.recruitmentWhatsapp} onChange={(e) => onChange({ ...jobs, recruitmentWhatsapp: e.target.value })} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "14px", flexWrap: "wrap" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800 }}>
              {isAr ? `الوظائف الشاغرة المنشورة (${jobs.listings.filter((j) => j.active).length}/${jobs.listings.length})` : `Job Listings (${jobs.listings.length})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={addJob}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              padding: "9px 15px",
              borderRadius: "11px",
              border: "none",
              background: "#FFC700",
              color: "#0D1B3E",
              fontWeight: 800,
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            <Plus size={16} />
            <span>{isAr ? "إضافة وظيفة جديدة" : "Add Job Listing"}</span>
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {jobs.listings.map((job) => (
            <div
              key={job.id}
              style={{
                borderRadius: "14px",
                border: `1px solid ${job.active ? "rgba(255, 199, 0, 0.35)" : "var(--border-subtle)"}`,
                background: "var(--bg-card-elevated)",
                padding: "14px",
                opacity: job.active ? 1 : 0.65,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px", gap: "8px" }}>
                <strong style={{ fontSize: "14px" }}>{job.titleAr}</strong>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => updateJob(job.id, { active: !job.active })}
                    style={{ fontSize: "12px", fontWeight: 700, paddingInline: "10px" }}
                  >
                    {job.active ? (isAr ? "إخفاء" : "Hide") : isAr ? "نشر" : "Publish"}
                  </button>
                  <button type="button" className="icon-btn" onClick={() => removeJob(job.id)} style={{ color: "#EF4444" }}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px" }}>
                <div>
                  <label style={labelStyle}>{isAr ? "المسمى الوظيفي" : "Job Title"}</label>
                  <input style={inputStyle} value={job.titleAr} onChange={(e) => updateJob(job.id, { titleAr: e.target.value })} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "المدينة / الموقع" : "City / Location"}</label>
                  <input style={inputStyle} value={job.cityAr} onChange={(e) => updateJob(job.id, { cityAr: e.target.value })} />
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "نوع الدوام" : "Employment Type"}</label>
                  <select style={inputStyle} value={job.employmentType} onChange={(e) => updateJob(job.id, { employmentType: e.target.value as JobListingItem["employmentType"] })}>
                    <option value="full_time">{isAr ? "دوام كامل" : "Full-Time"}</option>
                    <option value="part_time">{isAr ? "دوام جزئي" : "Part-Time"}</option>
                    <option value="freelance">{isAr ? "عمل حر / مندوب" : "Freelance / Rider"}</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{isAr ? "الراتب / الدخل" : "Salary Range"}</label>
                  <input style={inputStyle} value={job.salaryRangeAr} onChange={(e) => updateJob(job.id, { salaryRangeAr: e.target.value })} />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>{isAr ? "وصف الوظيفة" : "Description"}</label>
                  <input style={inputStyle} value={job.descriptionAr} onChange={(e) => updateJob(job.id, { descriptionAr: e.target.value })} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StoreChatAndDiscoveryCards({
  isAr,
  value,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
  renderToggleRow,
}: SharedProps & {
  value: StoreChatAndDiscoveryConfig;
  onChange: (next: StoreChatAndDiscoveryConfig) => void;
}) {
  function set<K extends keyof StoreChatAndDiscoveryConfig>(key: K, val: StoreChatAndDiscoveryConfig[K]) {
    onChange({ ...value, [key]: val });
  }

  return (
    <>
      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <MessageSquare size={17} color="#06B6D4" />
          <span>{isAr ? "إعدادات محادثة المتجر/المطعم المباشرة (Store Chat)" : "Direct Store Chat Settings"}</span>
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
          {renderToggleRow("تفعيل المحادثة المباشرة مع المتاجر والمطاعم", "Enable Direct Store Chat", "السماح للعميل بمراسلة المتجر مباشرة حول تفاصيل الطلب أو المنتجات", "Let customers chat directly with stores/restaurants", value.storeChatEnabled, (v) => set("storeChatEnabled", v))}
          {renderToggleRow("السماح بإرسال الصور داخل محادثة المتجر", "Allow Image Attachments in Store Chat", "إرسال صور لمنتجات محددة أو وصفات طبية للصيدليات", "Allow sending product or prescription photos", value.storeChatAllowImages, (v) => set("storeChatAllowImages", v))}
        </div>
        <div style={{ maxWidth: "240px" }}>
          <label style={labelStyle}>{isAr ? "إغلاق محادثة المتجر تلقائياً بعد (ساعة)" : "Auto-Close Chat After (hours)"}</label>
          <input type="number" min={1} max={168} style={inputStyle} value={value.storeChatAutoCloseHours} onChange={(e) => set("storeChatAutoCloseHours", Number(e.target.value) || 24)} />
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <Sparkles size={17} color="#FFC700" />
          <span>{isAr ? "صفحات (جديد اليوم) و(العروض الخاصة)" : "New Today & Offers Screens"}</span>
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "14px" }}>
          {renderToggleRow("تفعيل صفحة (جديد اليوم)", "Enable 'New Today' Screen", "عرض المطاعم والمتاجر المنضمة حديثاً لمنصة جيبلي", "Highlight newly onboarded stores in New Today screen", value.newTodayEnabled, (v) => set("newTodayEnabled", v))}
          {renderToggleRow("تفعيل صفحة (العروض والتخفيضات)", "Enable Offers Screen", "عرض جميع المتاجر التي تقدم تخفيضات فعالة", "Display active discounted stores in Offers screen", value.offersScreenEnabled, (v) => set("offersScreenEnabled", v))}
          {renderToggleRow("تفعيل صفحة العروض الخاصة بالكوبونات", "Enable Special Coupon Offers Screen", "تجميع العروض القابلة لتطبيق أكواد الخصم الفوري", "Show coupon-eligible special offers page", value.specialCouponOffersEnabled, (v) => set("specialCouponOffersEnabled", v))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "13px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "مدة بقاء المتجر في (جديد اليوم) بالأيام" : "New Today Window (days)"}</label>
            <input type="number" min={1} max={90} style={inputStyle} value={value.newTodayDaysWindow} onChange={(e) => set("newTodayDaysWindow", Number(e.target.value) || 14)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "أقل نسبة خصم للظهور في صفحة العروض (%)" : "Min Discount for Offers Screen (%)"}</label>
            <input type="number" min={1} max={90} style={inputStyle} value={value.offersMinDiscountPercent} onChange={(e) => set("offersMinDiscountPercent", Number(e.target.value) || 10)} />
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h3 style={{ margin: "0 0 14px", fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <Search size={17} color="#10B981" />
          <span>{isAr ? "البحث العام والكلمات المقترحة والرائجة" : "Global Search Hints & Trending Keywords"}</span>
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
          <div>
            <label style={labelStyle}>{isAr ? "الكلمات المتحركة داخل شريط البحث الرئيسي (مفصولة بفاصلة)" : "Rotating Home Search Hints (comma separated)"}</label>
            <input style={inputStyle} value={value.animatedSearchHintsAr} onChange={(e) => set("animatedSearchHintsAr", e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{isAr ? "الكلمات الرائجة المقترحة في شاشة البحث العام (مفصولة بفاصلة)" : "Trending Search Tags (comma separated)"}</label>
            <input style={inputStyle} value={value.trendingSearchTagsAr} onChange={(e) => set("trendingSearchTagsAr", e.target.value)} />
          </div>
        </div>
      </div>
    </>
  );
}

export function FaqManagerCard({
  isAr,
  items,
  onChange,
  cardStyle,
  inputStyle,
  labelStyle,
}: Omit<SharedProps, "renderToggleRow"> & {
  items: FaqItemConfig[];
  onChange: (next: FaqItemConfig[]) => void;
}) {
  function addFaq() {
    onChange([
      {
        id: `faq-${Date.now()}`,
        categoryAr: isAr ? "أسئلة عامة" : "General",
        questionAr: isAr ? "سؤال جديد..." : "New Question...",
        answerAr: isAr ? "اكتب الإجابة الواضحة هنا..." : "Write answer here...",
        active: true,
      },
      ...items,
    ]);
  }

  function updateFaq(id: string, patch: Partial<FaqItemConfig>) {
    onChange(items.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }

  function removeFaq(id: string) {
    onChange(items.filter((f) => f.id !== id));
  }

  return (
    <div style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "14px", flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: "15.5px", fontWeight: 800, display: "flex", alignItems: "center", gap: "8px" }}>
          <HelpCircle size={17} color="#FFC700" />
          <span>{isAr ? `إدارة محتوى الأسئلة الشائعة (${items.length})` : `FAQ Content Manager (${items.length})`}</span>
        </h3>
        <button
          type="button"
          onClick={addFaq}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 14px",
            borderRadius: "10px",
            border: "none",
            background: "#FFC700",
            color: "#0D1B3E",
            fontWeight: 800,
            fontSize: "12.5px",
            cursor: "pointer",
          }}
        >
          <Plus size={15} />
          <span>{isAr ? "إضافة سؤال جديد" : "Add FAQ"}</span>
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {items.map((faq) => (
          <div
            key={faq.id}
            style={{
              borderRadius: "13px",
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-card-elevated)",
              padding: "13px",
              opacity: faq.active ? 1 : 0.6,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
              <span style={{ fontSize: "11.5px", fontWeight: 800, color: "var(--yellow-hover)" }}>{faq.categoryAr}</span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => updateFaq(faq.id, { active: !faq.active })}
                  style={{ fontSize: "11.5px", fontWeight: 700, paddingInline: "9px" }}
                >
                  {faq.active ? (isAr ? "إخفاء" : "Hide") : isAr ? "إظهار" : "Show"}
                </button>
                <button type="button" className="icon-btn" onClick={() => removeFaq(faq.id)} style={{ color: "#EF4444" }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "10px" }}>
              <div>
                <label style={labelStyle}>{isAr ? "التصنيف" : "Category"}</label>
                <input style={inputStyle} value={faq.categoryAr} onChange={(e) => updateFaq(faq.id, { categoryAr: e.target.value })} />
              </div>
              <div>
                <label style={labelStyle}>{isAr ? "السؤال" : "Question"}</label>
                <input style={inputStyle} value={faq.questionAr} onChange={(e) => updateFaq(faq.id, { questionAr: e.target.value })} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={labelStyle}>{isAr ? "الإجابة" : "Answer"}</label>
                <textarea rows={2} style={inputStyle} value={faq.answerAr} onChange={(e) => updateFaq(faq.id, { answerAr: e.target.value })} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
