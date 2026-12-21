export const ROLES = ['uretici', 'tedarikci', 'isletme', 'kamu', 'tuketici'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  uretici: 'Üretici',
  tedarikci: 'Tedarikçi',
  isletme: 'Gıda İşletmesi',
  kamu: 'Kamu',
  tuketici: 'Tüketici',
};

export const ROLE_COLORS: Record<Role, string> = {
  uretici: 'bg-actor-uretici',
  tedarikci: 'bg-actor-tedarikci',
  isletme: 'bg-actor-isletme',
  kamu: 'bg-actor-kamu',
  tuketici: 'bg-actor-tuketici',
};

export type NumMap = Record<string, number>;

export interface Approval {
  required_roles: Role[];
  request_text?: string;
  duration_sec?: number;
  on_reject?: {
    type: 'fallback' | 'revote' | 'no_effect';
    option_key?: string;
    country_effects?: NumMap;
    group_scores?: NumMap;
    /** Ret durumunda kaynak ekonomisine uygulanacak etkiler (isteğe bağlı) */
    econ?: EconEffect[];
    note?: string;
  };
  approver_scores?: { approve?: NumMap; reject?: NumMap };
}

export interface Condition { stage_key: string; role: Role; option_key: string }

export interface Option {
  key: string;
  title: string;
  description?: string;
  /** Katılımcıya gösterilen ayrıntılar */
  rationale?: string;        // Bu kararla grup neyi amaçlar, hangi çıkarını korur
  implementation?: string;   // Hangi koşullarda ve nasıl uygulanır
  advantages?: string;       // Sağladığı avantajlar
  risks?: string;            // Maliyetler, riskler, olumsuzluklar
  requirements?: string;     // Gereken kaynak, destek, iş birliği
  short_term?: string;
  long_term?: string;
  effects_on_others?: string;
  stability_note?: string;
  scoring_note?: string;
  approach?: string;
  default?: boolean;
  country_effects?: NumMap;
  group_scores?: NumMap;
  approval?: Approval | null;
  /** Yalnızca önceki bir aşamada bu karar alındıysa görünür ve seçilebilir */
  available_when?: Condition | null;
  /** Seçeneğin ölçülebilir nitelikleri (maliyet, süre, kaynak, çevre, risk) */
  details?: OptionDetails;
  /** Kaynak ve üretim ekonomisine etkiler (bkz. lib/economy.ts) */
  econ?: EconEffect[];
}

export interface OptionDetails {
  cost?: number;              // ekonomik maliyet (milyar TL, simülasyon birimi)
  duration_periods?: number;  // uygulama süresi (dönem)
  resource_need?: string;     // kaynak ihtiyacı
  capacity_effect?: string;   // üretim kapasitesine etkisi
  energy_water?: string;      // enerji ve su ihtiyacı
  environment?: string;       // çevresel etkisi
  uncertainty?: string;       // riskler ve belirsizlikler
}

/** Karar yönetişimi: kim önerir, kim etkilenir, kim görüş bildirir, nasıl sonuçlanır */
export interface Governance {
  affected?: Role[];
  consulted?: Role[];
  /** tek: grup kendi karar verir; onayli: seçeneğin onay listesi geçerli; uzlasi: onay listesi tüm etkilenenler olmalı */
  mode?: 'tek' | 'onayli' | 'uzlasi';
  note?: string;
}

/** Ekonomi etkisi. delay: kaç dönem sonra başlar (yatırım süresi); duration: kaç dönem sürer (boşsa kalıcı). */
export type EconEffect =
  | { op: 'capacity'; activity: string; delta: number; cost?: number; delay?: number; duration?: number; note?: string }
  | { op: 'level'; activity: string; pct: number; delay?: number; duration?: number; note?: string }
  | { op: 'efficiency'; activity: string; input: string; pct: number; delay?: number; duration?: number; note?: string }
  | { op: 'import'; resource: string; amount: number; delay?: number; duration?: number; note?: string }
  | { op: 'export'; resource: string; amount: number; delay?: number; duration?: number; note?: string }
  | { op: 'demand'; resource: string; sector?: string; pct?: number; amount?: number; delay?: number; duration?: number; note?: string }
  | { op: 'storage'; resource: string; amount: number; delay?: number; duration?: number; note?: string }
  | { op: 'indicator'; key: string; delta: number; delay?: number; duration?: number; note?: string }
  | { op: 'new_activity'; activity: Activity; delay?: number; duration?: number; note?: string };

export interface Resource { key: string; label: string; unit: string; public?: boolean; note?: string }

/** Ülke göstergesi. assumption=true ise simülasyon varsayımıdır, gerçek veri gibi gösterilmez. */
export interface CountryIndicator {
  key: string; label: string; group: 'nufus' | 'ekonomi' | 'enerji' | 'su' | 'gida' | 'cevre';
  unit: string; value: number; source?: string; year?: number; assumption?: boolean; public?: boolean;
  higher_is_better?: boolean; note?: string;
}

/** Üretim faaliyeti ortak veri modeli (dönem başına değerler, tam kapasite kullanımında değil mevcut üretim düzeyinde). */
export interface Activity {
  key: string; label: string; role?: Role; subsector?: string; sector?: string;
  output_resource?: string; output: number; capacity?: number; renewable?: boolean;
  /** Girdi kaynakları: dönem başına tüketim (ör. { elektrik: 12, su: 3 }) */
  inputs?: NumMap;
  fuel?: string;
  water_withdrawal?: number; water_consumption?: number; wastewater?: number; wastewater_quality?: string;
  co2?: number; air_other?: number; solid_waste?: number; organic_waste?: number; recycled?: number; land?: number;
  production_cost?: number; logistics_need?: number; distribution_capacity?: number;
  investment_cost?: number; build_periods?: number; operating_cost?: number; lifecycle?: string;
  public?: boolean; assumption?: boolean; note?: string; source?: string;
}

export interface Economy {
  reference_year?: number;
  note?: string;
  resources: Resource[];
  indicators: CountryIndicator[];
  activities: Activity[];
  /** Nihai talep: { resource, sector, amount } */
  demand: { resource: string; sector: string; amount: number }[];
  imports?: NumMap; exports?: NumMap; storage?: NumMap;
  /** Fiyat duyarlılığı: gıda açığı %1 arttıkça gıda fiyat endeksi kaç puan artar */
  food_price_elasticity?: number;
  /** İthalat/ihracat birim değeri (yoksa 1); dışa bağımlılık ve kur riski hesabında kullanılır */
  import_prices?: NumMap;
  /** Göstergelerin kaynak listesi */
  sources?: { label: string; url?: string }[];
}

export interface SubsectorDef {
  key: string; name: string; description?: string; enabled?: boolean;
  /** Kendi katılımcısı yoksa bu alt sektörü temsil eden (aynı ana aktördeki) alt sektörün anahtarı */
  represented_by?: string;
  /** Alt sektör ekranında gösterilecek profil: kapasite, ihtiyaçlar, maliyet, sorunlar, bağımlılıklar */
  profile?: { activities?: string[]; problems?: string; dependencies?: string; notes?: string };
}

export interface Organization {
  enabled: boolean;
  /** Ortak karar için gereken destek oranı (aktif alt sektörlerin oranı, 0.5–1) */
  consensus_ratio?: number;
  /** Bir alt sektöre en fazla kaç kişi katılabilir */
  max_per_subsector?: number;
  /** Bir ana aktörde en fazla kaç aktif alt sektör katılımcısı olabilir (varsayılan 10) */
  max_active_per_role?: number;
  /** false ise kararlar seyirci ekranında gösterilmez (varsayılan: gösterilir) */
  public_decisions?: boolean;
  subsectors: Partial<Record<Role, SubsectorDef[]>>;
}

export interface LeaderQuestion {
  key: string; text: string; criterion: string;
  type: 'coktan' | 'acik';
  choices?: { text: string; points: number }[];
  max_points: number;
}
export interface Leadership {
  criteria: { key: string; label: string; weight: number }[];
  questions: LeaderQuestion[];
}

export interface RoleDecision {
  prompt?: string;
  options: Option[];
  governance?: Governance;
}

export interface ConditionalText {
  when: Condition;
  text: string;
  /** Boşsa herkes görür; doluysa yalnızca bu gruplara gizli bilgi olarak gösterilir */
  audience?: Role[];
  /** Koşul gerçekleştiyse aşama açılırken ülke göstergelerine bir kez uygulanır */
  effects?: NumMap;
  /** Koşul gerçekleştiyse bu aşamadan itibaren ekonomiye uygulanır */
  econ?: EconEffect[];
}

export interface Stage {
  key: string;
  title: string;
  type?: 'intro' | 'decision' | 'info' | 'final';
  public_text?: string;
  private_info?: Partial<Record<Role, string>>;
  duration_sec?: number;
  decisions?: Partial<Record<Role, RoleDecision>>;
  conditional_texts?: ConditionalText[];
  admin_notes?: string;
  /** Kriz etkileri: aşama açıldığında ekonomiye uygulanır (ör. kuraklıkta su arzı düşer) */
  econ_effects?: EconEffect[];
}

export interface Indicator { key: string; label: string; initial: number; weight: number }
export interface Criterion { key: string; label: string; weight: number }

export interface Issue {
  severity: 'hata' | 'uyari' | 'oneri';
  message: string;
  stage_key?: string;
  role?: string;
  suggestion?: string;
  resolved?: boolean;
}

export interface Scenario {
  title?: string;
  purpose?: string;
  intro?: string;
  roles: Partial<Record<Role, { name: string; responsibilities?: string }>>;
  scoring: { indicators: Indicator[]; criteria: Criterion[] };
  settings: {
    default_duration_sec: number;
    approval_duration_sec: number;
    timeout_behavior: 'none' | 'default_option';
    approval_timeout_behavior: 'reject' | 'approve';
    auto_close_on_timeout?: boolean;
  };
  stages: Stage[];
  issues?: Issue[];
  final_notes?: string;
  organization?: Organization;
  leadership?: Leadership;
  economy?: Economy;
}

export interface SimulationRow {
  id: string;
  name: string;
  description: string;
  status: 'draft' | 'approved' | 'published' | 'archived';
  scenario: Scenario;
  source_filename: string | null;
  source_path: string | null;
  source_text: string | null;
  generation_method: string | null;
  join_slug: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  id: string;
  simulation_id: string;
  mode: 'live' | 'test';
  scenario: Scenario;
  status: 'ready' | 'running' | 'paused' | 'finished';
  current_stage: number;
  stage_status: 'idle' | 'open' | 'closed';
  stage_deadline: string | null;
  paused_remaining_sec: number | null;
  report: any;
  report_approved: boolean;
  archived: boolean;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
}

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Taslak',
  approved: 'Onaylandı',
  published: 'Yayında',
  archived: 'Arşiv',
  ready: 'Hazır',
  running: 'Devam ediyor',
  paused: 'Duraklatıldı',
  finished: 'Tamamlandı',
};

export function roleName(sc: Partial<Scenario> | undefined, r: string): string {
  return (sc?.roles as any)?.[r]?.name || ROLE_LABELS[r as Role] || r;
}
