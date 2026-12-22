// Canlı oturuma aşama aktarımı (saf fonksiyon; veritabanına dokunmaz).
// Aşama sayısı sabit değildir: yönetici simülasyon sürerken kurguya yeni kriz ekleyebilir. Oturum, açıldığı andaki
// senaryo kopyasıyla yürüdüğü için onaylanan yeni aşamalar oturuma ayrıca aktarılır.
// Kural: açılmış aşamalar (şu anki dahil) oturumdaki hâliyle aynen kalır; yalnızca sonrası eklenir, düzenlenir ya da çıkarılır.
import type { Scenario, Stage } from './types';

export interface AsamaAktarimi {
  /** Aktarıma engel durum varsa açıklaması; yoksa null. */
  engel: string | null;
  /** Aktarım sonrası oturum senaryosu (engel varsa null). */
  senaryo: Scenario | null;
  eklenen: Stage[];
  duzenlenen: Stage[];
  cikarilan: Stage[];
  degisti: boolean;
}

/** Alan sırasından etkilenmeyen karşılaştırma metni (jsonb alan sırasını korumaz). */
function imza(v: any): string {
  if (Array.isArray(v)) return '[' + v.map(imza).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => k + ':' + imza(v[k])).join(',') + '}';
  return JSON.stringify(v) ?? 'null';
}

/** @param oturum canlı oturumun senaryosu  @param kurgu yöneticinin güncel kurgusu  @param guncel açık aşamanın sırası (başlamadıysa -1) */
export function asamaAktarimi(oturum: Scenario, kurgu: Scenario, guncel: number): AsamaAktarimi {
  const oynanan = oturum.stages.slice(0, guncel + 1);
  const eskiSonrasi = oturum.stages.slice(guncel + 1), yeniSonrasi = kurgu.stages.slice(guncel + 1);
  const bos = { senaryo: null, eklenen: [], duzenlenen: [], cikarilan: [], degisti: false };
  const uyusmayan = oynanan.findIndex((s, i) => kurgu.stages[i]?.key !== s.key);
  if (uyusmayan >= 0) return { ...bos, engel: `Açılmış aşamaların sırası değişmiş (“${oynanan[uyusmayan].title}”). Yeni aşamalar yalnızca şu anki aşamadan sonraya eklenebilir; açılmış aşamalar silinemez ve yerleri değiştirilemez.` };
  const eklenen = yeniSonrasi.filter((s) => !eskiSonrasi.some((x) => x.key === s.key));
  const cikarilan = eskiSonrasi.filter((s) => !yeniSonrasi.some((x) => x.key === s.key));
  const duzenlenen = yeniSonrasi.filter((s) => { const e = eskiSonrasi.find((x) => x.key === s.key); return e && imza(e) !== imza(s); });
  const siraDegisti = yeniSonrasi.map((s) => s.key).join() !== eskiSonrasi.map((s) => s.key).join();
  return { engel: null, senaryo: { ...oturum, stages: [...oynanan, ...yeniSonrasi] }, eklenen, duzenlenen, cikarilan, degisti: siraDegisti || duzenlenen.length > 0 };
}

/** Yeni aşamanın kurgudaki yeri: kurgu bir sonuç bölümüyle bitiyorsa onun önüne, bitmiyorsa en sona. */
export function yeniAsamaYeri(stages: Pick<Stage, 'type'>[]): number {
  return stages.length && stages[stages.length - 1].type === 'final' ? stages.length - 1 : stages.length;
}

/** Kendi içinde numaralanan aşama türü mü? Başlangıç, gelişme ve sonuç kriz sayılmaz. */
export const krizMi = (t?: string) => t !== 'intro' && t !== 'final' && t !== 'info';

/** Göstergedeki kısa ad. */
export function stageShort(i: number, types?: string[] | null, count?: number): string {
  if (!types || types.length !== count) return String(i + 1);
  const t = types[i];
  if (t === 'intro') return 'Başlangıç';
  if (t === 'final') return 'Sonuç';
  if (t === 'info') return 'Gelişme';
  return `Kriz ${types.slice(0, i + 1).filter(krizMi).length}`;
}

/** Aşama etiketi: başlangıç, gelişme ve sonuç ayrı adlandırılır, kriz aşamaları kendi içinde numaralanır.
 *  Toplam sayı yazılmaz: aşama sayısı kesin değildir, yönetici simülasyon sürerken yeni aşama ekleyebilir. */
export function stageLabel(index: number, count: number, types?: string[] | null): string {
  if (index < 0) return 'Başlamak üzere';
  if (!types || types.length !== count) return `Aşama ${index + 1}`;
  const t = types[index];
  if (t === 'intro') return 'Başlangıç: genel bilgilendirme';
  if (t === 'final') return 'Sonuç: kararların değerlendirilmesi';
  if (t === 'info') return 'Gelişme: bilgilendirme';
  return `Kriz aşaması ${types.slice(0, index + 1).filter(krizMi).length}`;
}
