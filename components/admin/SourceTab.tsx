'use client';
import { useEffect, useState } from 'react';
import { sb, errText } from '@/lib/supabase';
import { parseStructured, parseUnstructured } from '@/lib/scenario';
import { importScenarioJson, importScenarioObject } from '@/lib/scenarioImport';
import { CLAUDE_PROMPT, SCHEMA_EXAMPLE, TEMPLATE_TEXT } from '@/lib/defaults';
import type { Scenario, SimulationRow } from '@/lib/types';
import { Badge, Btn, Card, Notice, cls, inputCls } from '../ui';

export default function SourceTab({ sim, onSaved, onScenario, hasStages }: {
  sim: SimulationRow; onSaved: (patch: Partial<SimulationRow>) => void; onScenario: (sc: Scenario, method: string) => void; hasStages: boolean;
}) {
  const [text, setText] = useState(sim.source_text || '');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ k: 'error' | 'ok' | 'info' | 'warn'; t: string; list?: string[] } | null>(null);
  const [aiOn, setAiOn] = useState<{ enabled: boolean; model?: string } | null>(null);
  const [json, setJson] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => { fetch('/api/ai').then((r) => r.json()).then(setAiOn).catch(() => setAiOn({ enabled: false })); }, []);

  const token = async () => (await sb().auth.getSession()).data.session?.access_token || '';

  const upload = async (f: File) => {
    if (f.size > 15 * 1024 * 1024) return setMsg({ k: 'error', t: 'Dosya 15 MB’tan büyük olamaz.' });
    setBusy('Dosya okunuyor…'); setMsg(null);
    try {
      const path = `${sim.id}/${Date.now()}_${f.name.replace(/[^\w.\-]+/g, '_')}`;
      const up = await sb().storage.from('kurgular').upload(path, f, { upsert: false });
      if (up.error) throw up.error;
      const fd = new FormData(); fd.append('file', f);
      const r = await fetch('/api/parse', { method: 'POST', body: fd, headers: { Authorization: `Bearer ${await token()}` } });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Dosya okunamadı');
      setText(j.text);
      const patch = { source_text: j.text, source_filename: f.name, source_path: path };
      const { error } = await sb().from('simulations').update(patch).eq('id', sim.id);
      if (error) throw error;
      onSaved(patch);
      setMsg({ k: 'ok', t: `"${f.name}" yüklendi (${j.text.length.toLocaleString('tr-TR')} karakter). Şimdi analiz yöntemini seçin.` });
    } catch (e) { setMsg({ k: 'error', t: errText(e) }); }
    setBusy('');
  };

  const saveText = async () => {
    const { error } = await sb().from('simulations').update({ source_text: text }).eq('id', sim.id);
    if (error) setMsg({ k: 'error', t: errText(error) }); else { onSaved({ source_text: text }); setMsg({ k: 'ok', t: 'Kurgu metni kaydedildi.' }); }
  };

  const confirmReplace = () => !hasStages || confirm('Mevcut senaryo akışı yeni analizle değiştirilecek. Eski hâli sürüm geçmişinde saklanır. Devam edilsin mi?');

  const runTemplate = () => {
    if (!text.trim()) return setMsg({ k: 'error', t: 'Önce kurgu yükleyin veya metni yapıştırın.' });
    if (!confirmReplace()) return;
    const { scenario, structured } = parseStructured(text);
    if (structured) { onScenario(scenario, 'Şablon ayrıştırıcı'); setMsg({ k: 'ok', t: `${scenario.stages.length} aşama oluşturuldu. Akış sekmesinde inceleyin.` }); }
    else { onScenario(parseUnstructured(text), 'Kural tabanlı iskelet'); setMsg({ k: 'warn', t: 'Belge şablon biçiminde değil. Başlıklardan aşama iskeleti çıkarıldı; karar seçeneklerini eklemeniz gerekiyor. Tam otomatik dönüşüm için "Claude ile" veya "Gemini" yöntemini kullanın.' }); }
  };

  const runAI = async () => {
    if (!text.trim()) return setMsg({ k: 'error', t: 'Önce kurgu yükleyin.' });
    if (!confirmReplace()) return;
    setBusy('Yapay zekâ kurguyu analiz ediyor (1–2 dakika sürebilir)…'); setMsg(null);
    try {
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ action: 'analyze', text }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Analiz başarısız');
      const res = importScenarioObject(j.scenario);
      if (!res.scenario) { setMsg({ k: 'error', t: 'Yapay zekâ çıktısı platform biçimine uymuyor:', list: res.errors }); setBusy(''); return; }
      const sc = res.scenario;
      onScenario(sc, `Gemini (${aiOn?.model})`);
      setMsg({ k: 'ok', t: `${sc.stages.length} aşama oluşturuldu. Yapay zekâ çıktısını mutlaka inceleyin.` });
    } catch (e) { setMsg({ k: 'error', t: errText(e) }); }
    setBusy('');
  };

  const runJson = () => {
    const res = importScenarioJson(json);
    if (!res.scenario) {
      setMsg({ k: 'error', t: `JSON içe aktarılamadı (${res.errors.length} sorun). Senaryo değiştirilmedi.`, list: res.errors });
      return;
    }
    if (!confirmReplace()) return;
    const sc = res.scenario;
    const nOpt = sc.stages.reduce((a, st) => a + Object.values(st.decisions || {}).reduce((b, d) => b + (d?.options.length || 0), 0), 0);
    onScenario(sc, 'JSON içe aktarma (Claude)');
    setMsg({ k: 'ok', t: `${sc.stages.length} aşama ve ${nOpt} karar seçeneği içe aktarıldı. Akış sekmesinde inceleyin; eksikler Kontrol sekmesinde listelenir.`, list: res.notes.length ? res.notes : undefined });
    setJson('');
  };

  const download = (name: string, content: string) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' })); a.download = name; a.click();
  };

  return (
    <div className="space-y-4">
      <Card title="1. Kurguyu yükleyin" right={sim.source_filename && <Badge color="blue">📄 {sim.source_filename}</Badge>}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700">
            PDF / Word / metin dosyası seç
            <input type="file" className="hidden" accept=".pdf,.docx,.txt,.md" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} disabled={!!busy} />
          </label>
          <Btn kind="ghost" onClick={() => download('kurgu-sablonu.txt', TEMPLATE_TEXT)}>Şablonu indir</Btn>
          <span className="text-xs text-slate-500">.doc (eski Word) desteklenmez; .docx olarak kaydedin.</span>
        </div>
        <textarea className={cls(inputCls, 'mt-3 min-h-[220px] font-mono text-xs')} value={text} onChange={(e) => setText(e.target.value)} placeholder="Kurgu metni burada görünür. İsterseniz doğrudan yapıştırabilirsiniz." />
        <div className="mt-2 flex gap-2"><Btn small kind="ghost" disabled={text === (sim.source_text || '')} onClick={saveText}>Metni kaydet</Btn></div>
      </Card>

      {busy && <Notice>{busy}</Notice>}
      {msg && (
        <Notice kind={msg.k}>
          <div>{msg.t}</div>
          {msg.list && <ul className="mt-1 list-disc space-y-0.5 pl-5">{msg.list.slice(0, 30).map((x, i) => <li key={i}>{x}</li>)}{msg.list.length > 30 && <li>… ve {msg.list.length - 30} sorun daha</li>}</ul>}
        </Notice>
      )}

      <Card title="2. Analiz yöntemini seçin">
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2"><b>Şablon ayrıştırıcı</b><Badge color="green">Ücretsiz · Çevrimdışı</Badge></div>
            <p className="mt-1 text-sm text-slate-600">Kurgunuz şablon biçimindeyse aşamaları, seçenekleri, onayları ve puanları anında ve kesin olarak çıkarır. Değilse aşama iskeleti üretir ve eksikleri bildirir.</p>
            <div className="mt-3"><Btn onClick={runTemplate} disabled={!!busy}>Şablonla analiz et</Btn></div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2"><b>Claude ile</b><Badge color="green">Ücretsiz</Badge></div>
            <p className="mt-1 text-sm text-slate-600">Hazır komutu kopyalayıp kurgunuzla birlikte Claude sohbetine yapıştırın; dönen JSON’u buraya yapıştırın. JSON en az bir aşama (“stages”) ve her karar için seçenekler içermelidir; örnek dosya beklenen yapıyı gösterir.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn kind="ghost" onClick={async () => { await navigator.clipboard.writeText(CLAUDE_PROMPT + (text.trim() || '[Kurgu metninizi buraya yapıştırın]')); setCopied(true); setTimeout(() => setCopied(false), 2500); }}>{copied ? '✓ Kopyalandı' : text.trim() ? 'Komutu + kurguyu kopyala' : 'Komutu kopyala'}</Btn>
              <Btn kind="ghost" onClick={() => download('ornek-kurgu-semasi.json', JSON.stringify(SCHEMA_EXAMPLE, null, 2))}>Örnek JSON’u indir</Btn>
            </div>
            <textarea className={cls(inputCls, 'mt-2 min-h-[90px] font-mono text-xs')} placeholder="Claude’un verdiği JSON’u buraya yapıştırın" value={json} onChange={(e) => setJson(e.target.value)} />
            <div className="mt-2"><Btn disabled={!json.trim()} onClick={runJson}>JSON’u içe aktar</Btn></div>
          </div>
          <div className={cls('rounded-xl border p-4', aiOn?.enabled ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50')}>
            <div className="flex items-center gap-2"><b>Gemini (Google)</b><Badge color="amber">Ücretsiz kota · isteğe bağlı</Badge></div>
            <p className="mt-1 text-sm text-slate-600">Kurguyu platform içinde otomatik analiz eder. Google AI Studio’nun ücretsiz anahtarıyla çalışır; ödeme bilgisi istemez. Ücretsiz katmanda gönderilen metinler Google tarafından ürün geliştirmede kullanılabilir.</p>
            <div className="mt-3">{aiOn?.enabled ? <Btn onClick={runAI} disabled={!!busy}>Gemini ile analiz et</Btn> : <p className="text-xs text-slate-500">Etkin değil. Kurulum kılavuzundaki “Gemini’yi etkinleştirme” adımını izleyin.</p>}</div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Hangi yöntem kullanılırsa kullanılsın içerik katılımcılara açılmaz; önce Akış, Önizleme ve Prova sekmelerinde inceleyip onaylamanız gerekir.</p>
      </Card>
    </div>
  );
}
