# Konferans kurgusu üreticisi: tests/fixtures/konferans-kurgu.json dosyasını yazar.
# kullanım: python3 tests/fixtures/konferans_kurgu_olustur.py
# Ekonomi modeli Türkiye 2023 verilerinden hareketle kurulmuş hibrit bir ülkedir. Kaynağı olan değerler "source"
# alanıyla, doğrulanmamış/türetilmiş değerler "assumption": true ile işaretlidir.
import json, os

R = ['uretici', 'tedarikci', 'isletme', 'kamu', 'tuketici']

# ---------- Kaynaklar ----------
resources = [
  ('elektrik', 'Elektrik', 'TWh'), ('dogalgaz', 'Doğal gaz', 'milyar m³'), ('komur', 'Kömür', 'Mt'),
  ('yakit', 'Akaryakıt', 'Mtep'), ('su_ham', 'Ham su (çekilen)', 'milyar m³'), ('su_aritilmis', 'Arıtılmış su', 'milyar m³'),
  ('su', 'Şebeke suyu', 'milyar m³'), ('tarim_urunu', 'Bitkisel ürün', 'Mt'), ('hayvansal_urun', 'Hayvansal ürün', 'Mt'),
  ('gida', 'İşlenmiş gıda', 'Mt'), ('gubre', 'Gübre', 'Mt'), ('ambalaj', 'Ambalaj', 'Mt'),
  ('lojistik', 'Taşıma kapasitesi', 'milyar ton-km'), ('soguk_depo', 'Soğuk zincir kapasitesi', 'Mt'),
]

def A(key, label, role, sub, sector, out_res, out, cap=None, inputs=None, **kw):
  a = dict(key=key, label=label, role=role, subsector=sub, sector=sector, output=out, inputs=inputs or {})
  if out_res: a['output_resource'] = out_res
  if cap: a['capacity'] = cap
  a.update(kw); return a

# Dönem başına (bir yıl) değerler. Elektrik üretim karması Ember 2023'tür; diğerleri hibrit ülke varsayımıdır.
activities = [
  A('komur_santrali', 'Kömür santralleri', 'uretici', 'enerji', 'enerji', 'elektrik', 118, 130, {'komur': 100, 'su_ham': 0.6},
    water_consumption=0.35, wastewater=0.05, wastewater_quality='ısıl ve kül kirliliği', co2=110, air_other=320, solid_waste=20, land=40,
    production_cost=6, investment_cost=0, build_periods=3, operating_cost=4, lifecycle='Kül depolama alanı ve maden sahası rehabilitasyonu gerekir', source='Üretim: Ember 2023'),
  A('gaz_santrali', 'Doğal gaz santralleri', 'uretici', 'enerji', 'enerji', 'elektrik', 70, 110, {'dogalgaz': 14, 'su_ham': 0.15},
    water_consumption=0.1, co2=30, air_other=25, land=8, production_cost=6, assumption=True, note='Ember toplamından (322 TWh) diğer kaynaklar çıkarılarak türetildi'),
  A('hidro', 'Hidroelektrik santraller', 'uretici', 'enerji', 'enerji', 'elektrik', 64, 75, {}, renewable=True,
    water_consumption=1.2, land=400, production_cost=2, source='Ember 2023'),
  A('ruzgar', 'Rüzgâr santralleri', 'uretici', 'enerji', 'enerji', 'elektrik', 34, 36, {}, renewable=True, land=60, production_cost=2, source='Ember 2023'),
  A('gunes', 'Güneş santralleri', 'uretici', 'enerji', 'enerji', 'elektrik', 18, 20, {}, renewable=True, land=45, production_cost=1.5, source='Ember 2023'),
  A('jeotermal', 'Jeotermal ve diğer', 'uretici', 'enerji', 'enerji', 'elektrik', 18, 20, {}, renewable=True, co2=4, air_other=5, land=5, production_cost=2, assumption=True),
  A('madencilik', 'Kömür madenciliği', 'uretici', 'madencilik', 'madencilik', 'komur', 80, 95, {'elektrik': 3, 'yakit': 1, 'su_ham': 0.1},
    water_consumption=0.05, wastewater=0.08, wastewater_quality='asidik maden suyu', co2=3, air_other=40, solid_waste=60, land=60, production_cost=4, assumption=True),
  A('su_cekimi', 'Su çekimi (baraj, kuyu, kaynak)', 'uretici', 'madencilik', 'su', 'su_ham', 54.15, 112, {'elektrik': 4},
    production_cost=2, note='Kapasite: DSİ kullanılabilir su potansiyeli 112 milyar m³; çekim miktarı varsayım', assumption=True),
  A('su_aritma', 'İçme suyu arıtma', 'kamu', 'su_yonetimi', 'su', 'su_aritilmis', 7, 8, {'su_ham': 7.5, 'elektrik': 2},
    water_consumption=0.1, solid_waste=0.3, production_cost=1, assumption=True),
  A('su_dagitim', 'Su dağıtım şebekesi', 'kamu', 'su_yonetimi', 'su', 'su', 5.2, 6, {'su_aritilmis': 7, 'elektrik': 1},
    production_cost=1, note='Şebeke kaybı ~%25 (varsayım)', assumption=True),
  A('atiksu_aritma', 'Atık su arıtma', 'uretici', 'atik', 'atik', None, 100, 100, {'elektrik': 2},
    wastewater=-1.5, production_cost=1, note='Negatif deşarj: arıtılan kirli su miktarı', assumption=True),
  A('tarim_bitkisel', 'Bitkisel üretim (tahıl, baklagil, sebze, meyve)', 'uretici', 'tarim', 'tarim', 'tarim_urunu', 97, 105,
    {'su_ham': 40, 'gubre': 6, 'yakit': 3, 'elektrik': 9, 'lojistik': 40}, water_consumption=28, wastewater=2.5, wastewater_quality='nitrat ve pestisit',
    co2=20, air_other=60, organic_waste=8, land=23000, production_cost=30,
    note='Sulama çekimi 40 milyar m³ (Tarım ve Orman Bakanlığı açıklaması, 2019; 2023 için doğrulanmadı)', assumption=True),
  A('hayvancilik', 'Hayvancılık ve su ürünleri', 'uretici', 'hayvancilik', 'hayvancilik', 'hayvansal_urun', 25, 27,
    {'tarim_urunu': 30, 'su_ham': 1.5, 'elektrik': 3}, water_consumption=1.2, wastewater=0.4, wastewater_quality='organik yük',
    co2=40, air_other=30, organic_waste=12, land=1500, production_cost=20, assumption=True),
  A('gubre_uretimi', 'Gübre üretimi', 'uretici', 'gubre', 'sanayi', 'gubre', 4, 5, {'dogalgaz': 1.5, 'elektrik': 2},
    water_consumption=0.05, co2=6, air_other=8, solid_waste=0.5, land=5, production_cost=3, assumption=True),
  A('sanayi', 'Sanayi ve imalat (kimya, metal, makine)', 'uretici', 'sanayi', 'sanayi', None, 100, 110,
    {'elektrik': 135, 'dogalgaz': 16, 'komur': 10, 'yakit': 5, 'su_ham': 4, 'lojistik': 150}, water_consumption=1, wastewater=2, wastewater_quality='kimyasal ve ağır metal',
    co2=165, air_other=180, solid_waste=30, recycled=6, land=300, production_cost=120, assumption=True),
  A('ambalaj', 'Ambalaj hammaddesi üretimi', 'uretici', 'ambalaj', 'sanayi', 'ambalaj', 10, 11, {'elektrik': 6, 'su_ham': 0.3},
    water_consumption=0.05, wastewater=0.1, co2=6, air_other=6, solid_waste=1, recycled=2, land=10, production_cost=5, assumption=True),
  A('atik_yonetimi', 'Atık toplama ve geri kazanım', 'uretici', 'atik', 'atik', None, 100, 100, {'elektrik': 2, 'yakit': 1},
    co2=8, air_other=5, recycled=4, land=20, production_cost=3, assumption=True),
  A('iletim', 'Elektrik iletim ve dağıtım şebekesi', 'tedarikci', 'sebeke_ekipman', 'enerji', None, 100, 100, {'elektrik': 22},
    land=150, production_cost=4, note='Girdi = iletim/dağıtım kaybı (varsayım)', assumption=True),
  A('lojistik', 'Kara, deniz ve demir yolu taşımacılığı', 'tedarikci', 'tasimacilik', 'lojistik', 'lojistik', 300, 320, {'yakit': 20, 'elektrik': 2},
    co2=62, air_other=150, land=500, production_cost=25, assumption=True),
  A('soguk_zincir', 'Soğuk zincir ve depolama', 'tedarikci', 'soguk_zincir', 'lojistik', 'soguk_depo', 20, 22, {'elektrik': 8},
    co2=1, production_cost=4, land=10, assumption=True),
  A('gida_isleme', 'Gıda üretim tesisleri', 'isletme', 'gida_uretim', 'gida_isleme', 'gida', 60, 66,
    {'tarim_urunu': 55, 'hayvansal_urun': 20, 'elektrik': 15, 'su': 0.5, 'ambalaj': 6, 'lojistik': 60, 'soguk_depo': 20},
    water_consumption=0.1, wastewater=0.4, wastewater_quality='organik yük', co2=12, air_other=10, solid_waste=3, organic_waste=4, recycled=0.5, land=50, production_cost=45, assumption=True),
  A('gida_hizmetleri', 'Restoran, toplu yemek, otel, fırın ve perakende', 'isletme', 'restoran', 'gida_hizmet', None, 100, 105,
    {'gida': 15, 'elektrik': 10, 'su': 0.4, 'dogalgaz': 0}, wastewater=0.3, co2=8, solid_waste=2, organic_waste=3, production_cost=40, assumption=True),
  A('kamu_hizmetleri', 'Kamu hizmetleri ve binaları', 'kamu', 'kriz_yonetimi', 'kamu', None, 100, 100, {'elektrik': 20, 'su': 0.6},
    co2=10, solid_waste=1, production_cost=30, assumption=True),
  A('hane', 'Hane halkı yaşamı (ısınma, ulaşım, atık)', 'tuketici', 'hane_halki', 'hane', None, 100, 100, {},
    co2=100, air_other=120, solid_waste=32, organic_waste=14, recycled=3, wastewater=3, wastewater_quality='evsel', land=600, production_cost=0,
    note='Hane tüketimi nihai talepte; bu faaliyet hanelerin çevresel yükünü taşır', assumption=True),
]

demand = [
  ('elektrik', 'hane', 62), ('elektrik', 'hizmet', 14), ('dogalgaz', 'hane', 16.5), ('dogalgaz', 'hizmet', 3.5),
  ('yakit', 'hane', 10), ('gubre', 'hane', 0.5), ('ambalaj', 'hane', 4), ('lojistik', 'hane', 50),
  ('su', 'hane', 3.7), ('tarim_urunu', 'hane', 8), ('hayvansal_urun', 'hane', 4), ('gida', 'hane', 42),
]
imports = {'dogalgaz': 51.5, 'komur': 30, 'yakit': 40, 'gubre': 2.5, 'tarim_urunu': 2, 'gida': 3}
exports = {'tarim_urunu': 6, 'hayvansal_urun': 1, 'gida': 6}
import_prices = {'dogalgaz': 0.45, 'komur': 0.12, 'yakit': 0.75, 'gubre': 0.5, 'tarim_urunu': 0.4, 'gida': 1.2, 'elektrik': 0.12, 'hayvansal_urun': 2.5}

def I(key, label, group, unit, value=0, **kw):
  d = dict(key=key, label=label, group=group, unit=unit, value=value); d.update(kw); return d

M = 'Model çıktısı (simülasyon varsayımı)'
indicators = [
  I('nufus', 'Nüfus', 'nufus', 'kişi', 85372377, source='TÜİK ADNKS 2023', year=2023),
  I('hane_sayisi', 'Hane sayısı', 'nufus', 'milyon', 28.46, assumption=True, note='TÜİK 2023 ortalama hane büyüklüğü (3,0) ve nüfustan türetildi; doğrudan hane sayısı doğrulanmadı'),
  I('ekonomik_faaliyet', 'Ekonomik faaliyet düzeyi', 'ekonomi', 'endeks', 100, assumption=True, note=M),
  I('uretim_maliyeti', 'Üretim maliyetleri', 'ekonomi', 'milyar $ (sim.)', 0, assumption=True, higher_is_better=False, note=M),
  I('ithalat', 'İthalat değeri', 'ekonomi', 'milyar $ (sim.)', 0, assumption=True, higher_is_better=False, note=M),
  I('ihracat', 'İhracat değeri', 'ekonomi', 'milyar $ (sim.)', 0, assumption=True, note=M),
  I('disa_bagimlilik', 'Dışa bağımlılık', 'ekonomi', '%', 0, assumption=True, higher_is_better=False, note=M),
  I('doviz_ihtiyaci', 'Döviz ihtiyacı (ithalat − ihracat)', 'ekonomi', 'milyar $ (sim.)', 0, assumption=True, higher_is_better=False, note=M),
  I('yatirim_maliyeti', 'Kararlaştırılan yatırım maliyeti', 'ekonomi', 'milyar $ (sim.)', 0, assumption=True, note=M),
  I('elektrik_uretimi', 'Elektrik üretimi', 'enerji', 'TWh', 322, source='Ember, Türkiye Elektrik Görünümü 2024 (2023 verisi)', year=2023),
  I('elektrik_tuketimi', 'Elektrik talebi', 'enerji', 'TWh', 0, assumption=True, note=M),
  I('elektrik_dengesi', 'Elektrik açığı (−) / fazlası (+)', 'enerji', 'TWh', 0, assumption=True, note=M),
  I('yenilenebilir_payi', 'Yenilenebilir enerji payı', 'enerji', '%', 0, assumption=True, note='Model çıktısı; başlangıç Ember 2023 üretim karmasından'),
  I('dogalgaz_arzi', 'Doğal gaz arzı', 'enerji', 'milyar m³', 51.5, source='BOTAŞ: 2023 sisteme giren gaz 51,477 milyar m³ (TRT Haber)', year=2023),
  I('dogalgaz_talebi', 'Doğal gaz talebi', 'enerji', 'milyar m³', 0, assumption=True, note=M),
  I('enerji_ithalati', 'Enerji ithalatı', 'enerji', 'milyar $ (sim.)', 0, assumption=True, higher_is_better=False, note=M),
  I('kullanilabilir_su', 'Kullanılabilir su potansiyeli', 'su', 'milyar m³', 112, source='DSİ', year=2023),
  I('su_arzi', 'Su arzı (çekilen ham su)', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('su_talebi', 'Su talebi', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('su_acigi', 'Su açığı', 'su', 'milyar m³', 0, assumption=True, higher_is_better=False, note=M),
  I('su_cekimi', 'Su çekimi', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('su_tuketimi', 'Su tüketimi (buharlaşan/ürüne geçen)', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('tarimsal_su', 'Tarımsal su kullanımı', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('endustriyel_su', 'Endüstriyel su kullanımı', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('hane_su', 'Hane halkı su tüketimi', 'su', 'milyar m³', 0, assumption=True, note=M),
  I('gida_arzi', 'Toplam gıda arzı', 'gida', 'Mt', 0, assumption=True, note=M),
  I('gida_ihtiyaci', 'Gıda ihtiyacı', 'gida', 'Mt', 0, assumption=True, note=M),
  I('tarimsal_uretim', 'Tarımsal üretim', 'gida', 'Mt', 0, assumption=True, note=M),
  I('hayvansal_uretim', 'Hayvansal üretim', 'gida', 'Mt', 0, assumption=True, note=M),
  I('gida_ithalati', 'Gıda ithalatı', 'gida', 'Mt', 0, assumption=True, note=M),
  I('gida_ihracati', 'Gıda ihracatı', 'gida', 'Mt', 0, assumption=True, note=M),
  I('gida_fiyat_endeksi', 'Gıda fiyat endeksi', 'gida', 'endeks', 100, assumption=True, higher_is_better=False, note=M),
  I('gida_erisilebilirlik', 'Gıda erişilebilirliği', 'gida', '%', 100, assumption=True, note=M),
  I('gida_kaybi', 'Gıda kaybı ve israfı', 'gida', 'Mt', 0, assumption=True, higher_is_better=False, note='Model çıktısı: organik atık toplamı'),
  I('toplam_sera_gazi_2023', 'Toplam sera gazı (2023, gerçek)', 'cevre', 'Mt CO₂e', 598.9, source='TÜİK Sera Gazı Emisyon İstatistikleri 2023', year=2023),
  I('co2', 'CO₂ emisyonu (model)', 'cevre', 'Mt CO₂e', 0, assumption=True, higher_is_better=False, note='Model çıktısı; başlangıç TÜİK 2023 toplamına yakın kalibre edildi'),
  I('hava_diger', 'Diğer hava kirleticileri (NOx, SO₂, PM)', 'cevre', 'kt', 0, assumption=True, higher_is_better=False, note=M),
  I('arazi', 'Arazi kullanımı', 'cevre', 'bin ha', 0, assumption=True, note=M),
  I('tarim_arazisi', 'Tarım arazisi', 'cevre', 'bin ha', 0, assumption=True, note=M),
  I('su_kirliligi', 'Arıtılmadan deşarj edilen atık su', 'cevre', 'milyar m³', 0, assumption=True, higher_is_better=False, note=M),
  I('kati_atik', 'Katı atık', 'cevre', 'Mt', 0, assumption=True, higher_is_better=False, note=M),
  I('geri_kazanim_orani', 'Geri kazanım oranı', 'cevre', '%', 0, assumption=True, note=M),
  I('organik_atik', 'Organik atık', 'cevre', 'Mt', 0, assumption=True, higher_is_better=False, note=M),
  I('karbon_maliyeti', 'Karbon sınır maliyeti (AB SKDM)', 'cevre', 'milyar $ (sim.)', 0, assumption=True, higher_is_better=False),
]

# ---------- Alt sektörler ----------
def S(key, name, desc, acts, problems, deps):
  return dict(key=key, name=name, description=desc, profile=dict(activities=acts, problems=problems, dependencies=deps))
subsectors = {
 'uretici': [
  S('enerji', 'Enerji üretimi', 'Kömür, petrol, doğal gaz, güneş, rüzgâr, hidroelektrik ve jeotermal santraller.', ['komur_santrali','gaz_santrali','hidro','ruzgar','gunes','jeotermal'], 'İthal yakıta bağımlılık, kuraklıkta hidroelektrik kaybı, emisyon baskısı.', 'Kömür ve gaz tedariki, soğutma suyu, iletim şebekesi, kamu izinleri.'),
  S('tarim', 'Tarımsal üretim', 'Tahıl, baklagil, sebze ve meyve üretimi.', ['tarim_bitkisel'], 'Sulama suyu, gübre fiyatı, mazot maliyeti.', 'Su çekimi, gübre, akaryakıt, lojistik.'),
  S('hayvancilik', 'Hayvancılık ve su ürünleri', 'Büyükbaş/küçükbaş hayvancılık, kanatlı, su ürünleri.', ['hayvancilik'], 'Yem fiyatı ve su; metan emisyonu.', 'Bitkisel ürün (yem), su, elektrik.'),
  S('gida_hammaddesi', 'Gıda hammaddesi üretimi', 'Gıda sanayisine giden un, şeker pancarı, yağlı tohum gibi hammaddeler.', ['tarim_bitkisel'], 'Fiyat dalgalanması ve sözleşmeli üretim belirsizliği.', 'Tarım, gıda işletmeleri, depolama.'),
  S('gubre', 'Gübre ve tarımsal girdiler', 'Azotlu ve kompoze gübre, tohum, ilaç.', ['gubre_uretimi'], 'Doğal gaz maliyeti ve ithal hammaddeye bağımlılık.', 'Doğal gaz, elektrik, ithalat.'),
  S('madencilik', 'Madencilik ve doğal kaynak çıkarımı', 'Kömür madenciliği ve su çekimi (baraj, kuyu).', ['madencilik','su_cekimi'], 'Maden atığı, yeraltı suyu düşüşü.', 'Elektrik, akaryakıt, kamu izinleri.'),
  S('sanayi', 'Sanayi ve imalat', 'Kimya, metal ve maden işleme, imalat.', ['sanayi'], 'Enerji yoğunluğu, karbon sınır vergisi.', 'Elektrik, gaz, kömür, lojistik.'),
  S('makine', 'Makine ve ekipman üretimi', 'Tarım makinesi, santral ve şebeke ekipmanı.', ['sanayi'], 'Yatırım talebindeki dalgalanma.', 'Metal, elektrik, yatırım kararları.'),
  S('ambalaj', 'Ambalaj hammaddesi üretimi', 'Plastik, kâğıt, cam ve metal ambalaj hammaddesi.', ['ambalaj'], 'Atık ve geri dönüşüm yükümlülükleri.', 'Elektrik, gıda işletmeleri.'),
  S('atik', 'Atık yönetimi ve geri kazanım', 'Atık toplama, geri kazanım ve atık su arıtma.', ['atik_yonetimi','atiksu_aritma'], 'Düşük geri kazanım oranı, deşarj kirliliği.', 'Belediyeler, kamu düzenlemesi, elektrik.'),
 ],
 'tedarikci': [
  S('enerji_yakit', 'Enerji ve yakıt tedariki', 'Doğal gaz, kömür ve akaryakıt ithalatı ve dağıtımı.', ['iletim'], 'Kur riski ve tedarik kesintisi.', 'Kamu ticaret politikası, limanlar.'),
  S('gida_hammadde_tedarik', 'Gıda hammaddesi tedariki', 'Toptan tahıl, baklagil ve hammadde ticareti.', ['lojistik'], 'Stok finansmanı.', 'Üretici, depolama, işletmeler.'),
  S('tarimsal_girdi', 'Tarımsal girdi tedariki', 'Gübre, tohum, ilaç bayileri.', ['gubre_uretimi'], 'İthal girdi fiyatı.', 'Gübre üreticisi, ithalat.'),
  S('depolama', 'Depolama', 'Lisanslı depo ve silolar.', ['soguk_zincir'], 'Kapasite ve finansman.', 'Elektrik, üretici.'),
  S('soguk_zincir', 'Soğuk zincir', 'Soğuk hava depoları ve frigorifik taşıma.', ['soguk_zincir'], 'Elektrik kesintisine çok duyarlı.', 'Elektrik, lojistik.'),
  S('tasimacilik', 'Kara, deniz ve demir yolu taşımacılığı', 'Yük taşımacılığı ve limanlar.', ['lojistik'], 'Yakıt maliyeti, liman aksamaları.', 'Akaryakıt, altyapı.'),
  S('ambalaj_tedarik', 'Ambalaj tedariki', 'Ambalaj dağıtımı.', ['ambalaj'], 'Hammadde fiyatı.', 'Ambalaj üreticisi.'),
  S('dagitim', 'Dağıtım ağları', 'Perakendeye son kilometre dağıtım.', ['lojistik'], 'Kentsel trafik ve yakıt.', 'Lojistik, perakende.'),
  S('sebeke_ekipman', 'Elektrik şebekesi ekipmanları', 'İletim hattı, trafo ve depolama ekipmanı.', ['iletim'], 'Güzergâh izinleri, ithal ekipman.', 'Kamu izinleri, makine sanayi.'),
  S('su_altyapi', 'Su ve altyapı ekipmanları', 'Boru, pompa, arıtma ekipmanı.', ['su_dagitim'], 'Yüksek şebeke kaybı.', 'Kamu su yönetimi.'),
  S('makine_bakim', 'Makine ve bakım hizmetleri', 'Santral, fabrika ve tarım makinesi bakımı.', ['sanayi'], 'Yedek parça ithalatı.', 'Sanayi, enerji.'),
  S('iletisim_lojistik', 'İletişim ve lojistik altyapısı', 'Lojistik yazılımı, iletişim ağları.', ['lojistik'], 'Siber riskler.', 'Elektrik, taşımacılık.'),
 ],
 'isletme': [
  S('restoran', 'Restoran ve lokantalar', '', ['gida_hizmetleri'], 'Gıda ve enerji maliyeti.', 'Gıda üretimi, elektrik, gaz.'),
  S('toplu_yemek', 'Toplu yemek üretimi', 'Okul, hastane, fabrika yemekhaneleri.', ['gida_hizmetleri'], 'Sabit fiyatlı sözleşmeler.', 'Gıda üretimi, kamu ihaleleri.'),
  S('otel', 'Otel ve konaklama işletmeleri', '', ['gida_hizmetleri'], 'Turizm talebi ve su kullanımı.', 'Su, elektrik, gıda.'),
  S('firin', 'Fırın ve unlu mamul işletmeleri', '', ['gida_hizmetleri'], 'Un ve enerji fiyatı.', 'Buğday, elektrik, gaz.'),
  S('gida_uretim', 'Gıda üretim tesisleri', 'Un, süt, yağ, konserve ve hazır gıda fabrikaları.', ['gida_isleme'], 'Hammadde, enerji, soğuk zincir.', 'Tarım, hayvancılık, ambalaj, lojistik.'),
  S('perakende', 'Market ve perakende işletmeleri', '', ['gida_hizmetleri'], 'Fiyat baskısı, israf.', 'Dağıtım, soğuk zincir.'),
  S('kucuk_olcek', 'Küçük ölçekli gıda işletmeleri', 'Esnaf, kooperatif ve yerel üreticiler.', ['gida_hizmetleri'], 'Finansmana erişim.', 'Yerel tedarik, kamu desteği.'),
 ],
 'kamu': [
  S('enerji_politikasi', 'Enerji politikaları', '', [], 'Arz güvenliği ile emisyon hedefi arasında denge.', 'Üretici enerji, tedarikçi.'),
  S('tarim_politikasi', 'Tarım politikaları', '', [], 'Destek bütçesi.', 'Üretici tarım ve hayvancılık.'),
  S('gida_guvenligi', 'Gıda güvenliği', '', [], 'Stok ve erişim.', 'İşletmeler, tüketiciler.'),
  S('cevre_iklim', 'Çevre ve iklim politikaları', '', [], 'Emisyon ve kirlilik.', 'Tüm sektörler.'),
  S('su_yonetimi', 'Su yönetimi', 'İçme suyu arıtma ve dağıtımı, havza planlaması.', ['su_aritma','su_dagitim'], 'Kuraklık, şebeke kaybı.', 'Su çekimi, elektrik.'),
  S('ticaret', 'Ticaret ve ithalat politikaları', '', [], 'Döviz ve dışa bağımlılık.', 'Tedarikçi, işletmeler.'),
  S('ekonomi', 'Ekonomik düzenlemeler', '', [], 'Bütçe dengesi.', 'Tüm aktörler.'),
  S('lisans', 'Lisans ve izinler', 'Santral, maden, iletim hattı izinleri.', [], 'Hızlı izin ile çevresel denetim dengesi.', 'Üretici, tedarikçi.'),
  S('denetim', 'Denetim', '', [], 'Denetim kapasitesi.', 'İşletmeler.'),
  S('kriz_yonetimi', 'Kriz yönetimi', '', ['kamu_hizmetleri'], 'Hızlı müdahale.', 'Tüm aktörler.'),
  S('sosyal_destek', 'Sosyal destek ve tüketici koruma', '', [], 'Bütçe ve hedefleme.', 'Tüketiciler.'),
 ],
 'tuketici': [
  S('hane_halki', 'Hane halkları', '', ['hane'], 'Enerji, su ve gıda faturaları.', 'Fiyatlar, kamu desteği.'),
  S('dusuk_gelir', 'Düşük gelirli tüketiciler', '', ['hane'], 'Gıdaya erişim.', 'Sosyal destek, gıda fiyatı.'),
  S('orta_gelir', 'Orta gelirli tüketiciler', '', ['hane'], 'Hayat pahalılığı.', 'Fiyatlar.'),
  S('yuksek_gelir', 'Yüksek gelirli tüketiciler', '', ['hane'], 'Yüksek tüketim ve atık.', 'Pazar, enerji.'),
  S('kirsal', 'Kırsal tüketiciler', '', ['hane'], 'Su ve hizmetlere erişim.', 'Tarım, su yönetimi.'),
  S('kentsel', 'Kentsel tüketiciler', '', ['hane'], 'Gıda fiyatı ve kesintiler.', 'Dağıtım, şebeke.'),
  S('gida_erisimi', 'Gıda erişimi ve güvenliği temsilcileri', '', ['hane'], 'Kırılgan gruplar.', 'Kamu, perakende.'),
  S('surdurulebilir', 'Sürdürülebilir tüketim temsilcileri', '', ['hane'], 'İsraf ve emisyon.', 'İşletmeler, kamu.'),
 ],
}

# ---------- Lider değerlendirmesi ----------
leadership = dict(
  criteria=[dict(key='temsil', label='Temsil', weight=1), dict(key='muzakere', label='Müzakere', weight=1.2),
            dict(key='ortak_yarar', label='Ortak yarar', weight=1.5), dict(key='catisma', label='Çatışma yönetimi', weight=1.2),
            dict(key='koordinasyon', label='Karar koordinasyonu', weight=1), dict(key='sorumluluk', label='Sorumluluk alma', weight=1)],
  questions=[
    dict(key='q1', criterion='temsil', type='coktan', text='Grubunuzdaki iki alt sektör birbirine zıt öneri getirdi. Lider olarak ilk adımınız ne olur?',
         choices=[dict(text='Kendi görüşüme en yakın öneriyi iletirim.', points=0), dict(text='Çoğunluğun dediğini hemen iletirim.', points=4),
                  dict(text='İki tarafın gerekçelerini herkese açıkça özetler, ortak noktaları ararım.', points=10), dict(text='Kararı yöneticiye bırakırım.', points=2)], max_points=10),
    dict(key='q2', criterion='muzakere', type='coktan', text='Başka bir aktör sizden kendi aleyhinize görünen bir onay istiyor. Ne yaparsınız?',
         choices=[dict(text='Doğrudan reddederim.', points=1), dict(text='Karşılığında bir koşul ya da telafi önerir, grubumla tartışırım.', points=10),
                  dict(text='Sorun çıkmasın diye onaylarım.', points=3), dict(text='Süreyi dolmaya bırakırım.', points=0)], max_points=10),
    dict(key='q3', criterion='ortak_yarar', type='coktan', text='Grubunuzun kârını artıran ama ülkede su açığını büyüten bir seçenek masada. Tutumunuz?',
         choices=[dict(text='Grubumun çıkarı önceliklidir.', points=0), dict(text='Etkileri grubuma açıkça gösterir, telafi edici bir alternatif ararım.', points=10),
                  dict(text='Kamu itiraz ederse geri çekeriz.', points=4), dict(text='Kararı oylamaya bırakır, yorum yapmam.', points=3)], max_points=10),
    dict(key='q4', criterion='catisma', type='coktan', text='Toplantıda bir temsilci sürekli söz kesiyor ve diğerleri sessizleşiyor. Ne yaparsınız?',
         choices=[dict(text='Görmezden gelirim.', points=0), dict(text='Herkese eşit söz süresi tanır, sessiz kalanlara ayrıca sorarım.', points=10),
                  dict(text='O kişiyi gruptan çıkarmayı isterim.', points=2), dict(text='Kararı ben veririm, tartışma kısalır.', points=1)], max_points=10),
    dict(key='q5', criterion='koordinasyon', type='coktan', text='Sürenin bitmesine 2 dakika kaldı ve uzlaşı yok. Ne yaparsınız?',
         choices=[dict(text='En çok destek alan taslağı oylamaya sunar, destek eşiği sağlanırsa iletirim.', points=10),
                  dict(text='Kendi seçtiğim seçeneği iletirim.', points=0), dict(text='Hiçbir şey göndermem.', points=3), dict(text='Rastgele seçerim.', points=0)], max_points=10),
    dict(key='q6', criterion='sorumluluk', type='coktan', text='İlettiğiniz ortak karar beklenmedik bir zarar doğurdu. Ne yaparsınız?',
         choices=[dict(text='Alt sektörleri suçlarım.', points=0), dict(text='Sonucu açıkça paylaşır, bir sonraki dönem için düzeltici öneri hazırlarız.', points=10),
                  dict(text='Konuyu kapatırım.', points=1), dict(text='Liderlikten çekilirim.', points=3)], max_points=10),
    dict(key='q7', criterion='ortak_yarar', type='acik', text='Kendi sektörünüzün çıkarı ile ülkenin ortak yararı çeliştiğinde nasıl karar verirsiniz? Kısa bir örnekle anlatın.', max_points=10),
    dict(key='q8', criterion='temsil', type='acik', text='Lider seçilirseniz grubunuzdaki küçük ve sesi az çıkan alt sektörlerin görüşlerini nasıl temsil edersiniz?', max_points=10),
  ])

# ---------- Seçenekler ----------
def O(key, title, desc, kisa, uzun, diger, risk, cost, sure, kaynak, kapasite, enerji_su, cevre, ce, gs, econ=None, approval=None, default=False, when=None, belirsizlik=None):
  o = dict(key=key, title=title, description=desc, short_term=kisa, long_term=uzun, effects_on_others=diger, risks=risk,
           details=dict(cost=cost, duration_periods=sure, resource_need=kaynak, capacity_effect=kapasite, energy_water=enerji_su, environment=cevre, uncertainty=belirsizlik or risk),
           country_effects=ce, group_scores=gs, econ=econ or [], default=default)
  if approval: o['approval'] = approval
  if when: o['available_when'] = when
  return o

def ap(roles, text, rej='no_effect', fb=None, approve_gs=None, reject_gs=None, rej_econ=None):
  a = dict(required_roles=roles, request_text=text, on_reject=dict(type=rej))
  if fb: a['on_reject']['option_key'] = fb
  if rej_econ: a['on_reject']['econ'] = rej_econ
  if approve_gs or reject_gs: a['approver_scores'] = dict(approve=approve_gs or {}, reject=reject_gs or {})
  return a

def gov(affected, consulted, mode, note):
  return dict(affected=affected, consulted=consulted, mode=mode, note=note)

stages = []
stages.append(dict(key='s0', title='Başlangıç: Hibrit Türkiye 2023', type='intro',
  public_text='Türkiye 2023 verilerinden hareketle kurulmuş hibrit bir ülkedesiniz. Elektrik üretiminin üçte birinden fazlası kömürden, doğal gazın neredeyse tamamı ithalattan gelir; suyun dörtte üçü tarımda kullanılır. Beş kriz dönemi boyunca her ana aktör önce alt sektörleriyle öneri hazırlayacak, ardından liderin koordinasyonunda ortak kararını iletecek. Kararlar enerji, su, gıda, ekonomi ve çevre göstergelerini zincirleme etkiler.'))

# 1. Elektrik arz açığı
s1 = dict(key='k1', title='1. Kriz: Elektrik arz açığı', type='decision', duration_sec=900,
  public_text='Kış ortasında doğal gaz ithalatında kesinti yaşanıyor (−5 milyar m³), sert kış hanelerin elektrik talebini %12 artırdı, iki kömür santrali arızalı ve sanayi siparişleri artıyor. Gaz santralleri tam çalışamıyor; elektrik talebi arzı aşıyor. Kesinti olursa soğuk zincir, su arıtma ve gıda işleme zincirleme etkilenir.',
  private_info={'uretici': 'Kömür santrallerinde 12 TWh atıl kapasite var ama kül sahası doluyor. Yeni GES projeleri 2 dönemde devreye girebilir.',
                'tedarikci': 'LNG spot kargo bulunabilir ancak fiyatı normalin iki katı.', 'isletme': 'Soğuk hava depoları kesintiye 6 saatten fazla dayanamaz.',
                'kamu': 'Bütçede enerji için ek kaynak sınırlı; AB karbon sınır düzenlemesi yaklaşıyor.', 'tuketici': 'Düşük gelirli hanelerde fatura ödeme güçlüğü artıyor.'},
  econ_effects=[dict(op='import', resource='dogalgaz', amount=-5, duration=1, note='Gaz tedarik kesintisi'), dict(op='demand', resource='elektrik', sector='hane', pct=12, duration=1, note='Sert kış'), dict(op='level', activity='komur_santrali', pct=-8, duration=1, note='Santral arızaları'), dict(op='level', activity='sanayi', pct=4, note='Sanayi siparişleri')],
  decisions={})
s1['decisions']['uretici'] = dict(prompt='Üretici olarak elektrik açığına hangi üretim yoluyla yanıt veriyorsunuz?',
  governance=gov(['tedarikci','kamu','tuketici'], ['kamu'], 'onayli', 'Yeni tesis ve kapasite artışı kamu izni gerektirir.'),
  options=[
   O('k1_u1', 'Mevcut kömür santrallerini tam kapasiteye çıkar', 'Atıl kömür kapasitesi devreye alınır.', 'Açık hızla kapanır.', 'Emisyon ve kül yükü artar; karbon maliyeti büyür.', 'Madencilik ve lojistik yükü artar; tüketici hava kirliliğinden etkilenir.', 'Kül sahası ve hava kalitesi sınırları.', 1, 0, 'Kömür +10 Mt, soğutma suyu', '+12 TWh', 'Su çekimi +0,06 milyar m³', 'CO₂ +11 Mt, hava kirleticileri artar',
     {'sureklilik': 3, 'dayaniklilik': -2, 'ekonomi': 1}, {'kriz_yonetimi': 2, 'uzun_vade': -2, 'kaynak': -2},
     [dict(op='level', activity='komur_santrali', pct=10), dict(op='indicator', key='karbon_maliyeti', delta=0.6)]),
   O('k1_u2', 'Yeni kömür santrali yatırımı (3 dönem)', 'Yerli linyitle çalışacak 15 TWh/yıl kapasiteli santral.', 'Bu dönem katkı yok, maliyet var.', '3 dönem sonra baz yük sağlar; emisyon ve su ihtiyacı kalıcı artar.', 'Kamu izni, maden, su ve arazi gerektirir; tedarikçi makine talebi artar.', 'Yatırım gecikmesi, karbon fiyatı, kuraklıkta soğutma suyu.', 8, 3, 'Kömür, su, arazi, makine', '+15 TWh (3 dönem sonra)', 'Su çekimi +0,08; tüketim +0,05 milyar m³', 'CO₂ +14 Mt/yıl, kül 2,5 Mt',
     {'sureklilik': 2, 'ekonomi': -2, 'dayaniklilik': -1}, {'uzun_vade': -1, 'kaynak': -3, 'diger_etki': -2},
     [dict(op='new_activity', delay=3, activity=dict(key='yeni_komur', label='Yeni kömür santrali', role='uretici', subsector='enerji', sector='enerji', output_resource='elektrik', output=15,
           inputs={'komur': 13, 'su_ham': 0.08}, water_consumption=0.05, co2=14, air_other=40, solid_waste=2.5, land=8, production_cost=1, investment_cost=8, build_periods=3)),
      dict(op='capacity', activity='madencilik', delta=13, delay=2, cost=1)],
     approval=ap(['kamu'], 'Üretici, yeni kömür santrali için lisans, ÇED ve maden izni istiyor.', 'fallback', 'k1_u1', {'kriz_yonetimi': 1}, {'uzun_vade': 1})),
   O('k1_u3', 'Yenilenebilir yatırımlarını hızlandır (GES + RES, 2 dönem)', 'Hazır projeler hızlandırılır: güneş ve rüzgârdan 20 TWh/yıl.', 'Kısa vadede açık sürer.', 'Yakıt ithalatı ve emisyon düşer; arazi kullanımı artar.', 'Şebeke ve depolama yatırımı ister; tedarikçiye ekipman talebi.', 'Şebeke kapasitesi ve arazi itirazları.', 9, 2, 'Arazi, ekipman ithalatı', '+20 TWh (2 dönem sonra)', 'Su ihtiyacı yok', 'Arazi +60 bin ha; emisyon yok',
     {'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 4, 'ortak_cikar': 2},
     [dict(op='new_activity', delay=2, activity=dict(key='yeni_yenilenebilir', label='Yeni GES ve RES', role='uretici', subsector='enerji', sector='enerji', output_resource='elektrik', output=20,
           renewable=True, inputs={}, land=60, production_cost=0.5, investment_cost=9, build_periods=2))]),
   O('k1_u4', 'Santrallerde bakım ve verimlilik iyileştirmesi', 'Kömür ve gaz santrallerinde yakıt tüketimi %8 azaltılır.', 'Bakım süresince üretim hafif düşer.', 'Aynı yakıtla daha fazla elektrik; emisyon azalır.', 'Makine ve bakım tedarikçilerine iş.', 'Etki sınırlı; açığı tek başına kapatmaz.', 2, 1, 'Bakım ekipmanı', 'Yakıt verimi +%8', 'Su çekimi değişmez', 'CO₂ −%8 (santraller)',
     {'sureklilik': 1, 'dayaniklilik': 2}, {'kaynak': 3, 'uzun_vade': 2},
     [dict(op='efficiency', activity='gaz_santrali', input='dogalgaz', pct=8, delay=1), dict(op='efficiency', activity='komur_santrali', input='komur', pct=8, delay=1),
      dict(op='efficiency', activity='komur_santrali', input='co2', pct=8, delay=1)]),
   O('k1_u5', 'Enerji depolama yatırımı (batarya, 2 dönem)', 'Şebeke ölçekli batarya: puant saatlerde depodan çekiş.', 'Bu dönem katkı yok.', 'Yenilenebilir üretimin değerini artırır.', 'Şebeke ekipmanı tedarikçilerine talep.', 'Pahalı; kapasite sınırlı.', 5, 2, 'Lityum ve ekipman ithalatı', 'Depodan 6 TWh/yıl', 'Yok', 'Düşük; batarya atığı uzun vadede',
     {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 3},
     [dict(op='storage', resource='elektrik', amount=6, delay=2, note='Batarya depolama')]),
  ])
s1['decisions']['tedarikci'] = dict(prompt='Tedarik zinciri olarak yakıt ve elektrik açığını nasıl yönetiyorsunuz?',
  governance=gov(['uretici','kamu','isletme'], ['kamu'], 'onayli', 'İthalat kararları kamu ticaret politikasına bağlıdır.'),
  options=[
   O('k1_t1', 'Spot LNG ithalatı (1 dönem)', 'Pahalı spot kargolarla gaz açığı kapatılır.', 'Gaz santralleri tam çalışır.', 'Döviz ihtiyacı ve dışa bağımlılık artar.', 'Kamu bütçesi ve tüketici faturası etkilenir.', 'Fiyat ve kur riski.', 4, 0, 'Döviz', 'Gaz +6 milyar m³', 'Yok', 'Gaz yanması CO₂',
     {'sureklilik': 3, 'ekonomi': -3}, {'kriz_yonetimi': 3, 'uzun_vade': -1},
     [dict(op='import', resource='dogalgaz', amount=6, duration=1)], approval=ap(['kamu'], 'Tedarikçi, spot LNG ithalatı için kamu garantisi istiyor.', 'no_effect')),
   O('k1_t2', 'Komşu ülkelerden elektrik ithalatı', 'İnterkonneksiyon hatlarıyla 10 TWh ithalat.', 'Açık doğrudan kapanır.', 'Dışa bağımlılık; hat kapasitesi sınırlı.', 'Üreticinin satışları azalır.', 'Komşu ülkede de kriz olabilir.', 1.2, 0, 'Döviz', '+10 TWh ithalat', 'Yok', 'Emisyon başka ülkeye kayar',
     {'sureklilik': 2, 'ekonomi': -2}, {'kriz_yonetimi': 2, 'isbirligi': 1},
     [dict(op='import', resource='elektrik', amount=10, duration=1)]),
   O('k1_t3', 'Soğuk zincire öncelikli enerji tahsisi', 'Kesinti planında soğuk zincir ve su arıtma korunur, diğer ticari yükler kısılır.', 'Gıda kaybı önlenir.', 'Önceliklendirme kültürü oluşur.', 'Sanayi ve hizmet sektörü kısıntı yaşar.', 'Sanayinin itirazı.', 0.2, 0, 'Koordinasyon', 'Sanayi −%3', 'Yok', 'Gıda kaybı azalır',
     {'arz': 2, 'erisim': 2, 'ekonomi': -1}, {'ortak_cikar': 4, 'isbirligi': 3},
     [dict(op='level', activity='sanayi', pct=-3, duration=1), dict(op='demand', resource='elektrik', sector='hizmet', pct=-10, duration=1)], default=True),
   O('k1_t4', 'Şebeke ekipmanı ve kayıp azaltma programı', 'Trafo ve hat yenilemesiyle iletim kaybı %20 azalır.', 'Kısa vadede sınırlı.', 'Kalıcı tasarruf.', 'Makine sanayine iş.', 'Uygulama gecikmesi.', 2, 1, 'Ekipman', 'Kayıp −4,4 TWh', 'Yok', 'Olumlu',
     {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 3, 'kaynak': 2},
     [dict(op='efficiency', activity='iletim', input='elektrik', pct=20, delay=1)]),
  ])
s1['decisions']['isletme'] = dict(prompt='Gıda işletmeleri olarak enerji açığında üretimi nasıl sürdürüyorsunuz?',
  governance=gov(['tuketici','tedarikci'], [], 'tek', 'İşletmeler kendi içinde karar verir.'),
  options=[
   O('k1_i1', 'Jeneratör ve mazotla kesintisiz üretim', 'Kesintide jeneratör devreye girer.', 'Üretim sürer.', 'Yakıt maliyeti ve emisyon artar.', 'Akaryakıt talebi artar.', 'Mazot fiyatı.', 0.8, 0, 'Akaryakıt +1 Mtep', 'Üretim korunur', 'Yok', 'CO₂ +3 Mt',
     {'arz': 2, 'ekonomi': -1}, {'kriz_yonetimi': 2, 'kaynak': -2},
     [dict(op='demand', resource='yakit', amount=1, duration=1), dict(op='indicator', key='co2', delta=3, duration=1)]),
   O('k1_i2', 'Puant saatlerden kaçınan vardiya planı', 'Enerji yoğun işler gece saatlerine kaydırılır.', 'Hafif verim kaybı.', 'Talep esnekliği kalıcılaşır.', 'Çalışanların vardiya yükü.', 'İşçi maliyeti.', 0.3, 0, 'İşgücü', 'Elektrik −%10 (işleme)', 'Yok', 'Nötr',
     {'sureklilik': 2}, {'isbirligi': 2, 'kaynak': 2},
     [dict(op='efficiency', activity='gida_isleme', input='elektrik', pct=10, duration=1)], default=True),
   O('k1_i3', 'Çatı GES ve ısı geri kazanımı yatırımı', 'Tesislere çatı GES; ısı geri kazanımıyla enerji ihtiyacı %25 azalır.', 'Yatırım maliyeti.', 'Kalıcı enerji tasarrufu.', 'Şebekeye yük azalır.', 'Finansman.', 1.5, 1, 'Panel, ekipman', 'Elektrik −%25 (işleme)', 'Yok', 'Olumlu',
     {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4, 'kaynak': 3},
     [dict(op='efficiency', activity='gida_isleme', input='elektrik', pct=25, delay=1), dict(op='efficiency', activity='gida_hizmetleri', input='elektrik', pct=10, delay=1)]),
   O('k1_i4', 'Üretimi azalt, fiyatı koru', 'Enerji pahalılığında üretim %10 düşürülür.', 'Maliyet korunur.', 'Raflarda eksiklik.', 'Tüketici erişimi düşer; üreticinin satışı azalır.', 'Gıda fiyat artışı.', 0, 0, '—', 'Gıda −6 Mt', 'Elektrik −1,5 TWh', 'Nötr',
     {'arz': -3, 'erisim': -2, 'ekonomi': 1}, {'ortak_cikar': -3, 'diger_etki': -2},
     [dict(op='level', activity='gida_isleme', pct=-10, duration=1)]),
  ])
s1['decisions']['kamu'] = dict(prompt='Kamu olarak elektrik açığını hangi politikayla yönetiyorsunuz?',
  governance=gov(R, ['uretici','tedarikci','tuketici'], 'uzlasi', 'Talep yönetimi tüketici ve sanayinin katılımını gerektirir.'),
  options=[
   O('k1_k1', 'Planlı sanayi kesintisi ve talep yönetimi', 'Sanayide 1 dönem %6 planlı kısıntı, hanelerde tasarruf kampanyası.', 'Açık daralır.', 'Ekonomik faaliyet düşer.', 'Sanayi zarar görür; tüketici katkı verir.', 'Sanayi itirazı.', 0.5, 0, 'İdari kapasite', 'Sanayi −%6', 'Elektrik −8 TWh', 'Emisyon azalır',
     {'sureklilik': 1, 'ekonomi': -2, 'dayaniklilik': 1}, {'kriz_yonetimi': 3, 'ortak_cikar': 2},
     [dict(op='level', activity='sanayi', pct=-6, duration=1), dict(op='demand', resource='elektrik', sector='hane', pct=-3, duration=1)],
     approval=ap(['tuketici'], 'Kamu, hanelerden %3 tasarruf ve planlı kesintiye destek istiyor.', 'no_effect')),
   O('k1_k2', 'Enerji verimliliği teşvik programı', 'Sanayi ve konutta verimlilik için hibe ve kredi.', 'Bütçe maliyeti.', 'Elektrik ve gaz talebi kalıcı düşer.', 'Tüm aktörlere fayda.', 'Uygulama yavaş.', 4, 1, 'Bütçe', 'Talep −%5', 'Yok', 'Olumlu',
     {'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 4, 'ortak_cikar': 3},
     [dict(op='efficiency', activity='sanayi', input='elektrik', pct=6, delay=1), dict(op='demand', resource='elektrik', sector='hane', pct=-4, delay=1), dict(op='demand', resource='dogalgaz', sector='hane', pct=-5, delay=1)]),
   O('k1_k3', 'İthalat için döviz desteği', 'Gaz ve elektrik ithalatına kur garantisi.', 'Arz hızla rahatlar.', 'Dışa bağımlılık ve borç.', 'Tedarikçi rahatlar.', 'Kur şoku.', 3, 0, 'Döviz rezervi', 'Gaz +4 milyar m³', 'Yok', 'Nötr',
     {'sureklilik': 2, 'ekonomi': -3}, {'kriz_yonetimi': 2, 'uzun_vade': -2},
     [dict(op='import', resource='dogalgaz', amount=4, duration=1)]),
   O('k1_k4', 'Yenilenebilir için hızlı izin ve iletim hattı (kuzey güzergâhı)', 'Ormanlık kuzey güzergâhı: kısa ama habitat kaybı yüksek.', 'İzin süreci başlar.', 'Yenilenebilir üretim şebekeye bağlanır.', 'Üretici ve tedarikçiye iş.', 'Habitat itirazları.', 2, 2, 'Arazi, ekipman', 'Şebeke kaybı −%5', 'Yok', 'Arazi +45 bin ha (orman)',
     {'dayaniklilik': 2, 'ekonomi': -1}, {'uzun_vade': 2, 'kaynak': -1},
     [dict(op='new_activity', delay=2, activity=dict(key='hat_kuzey', label='Yeni iletim hattı (kuzey güzergâhı)', role='tedarikci', subsector='sebeke_ekipman', sector='enerji', output=0, inputs={}, land=45, investment_cost=2, build_periods=2, note='Orman ve habitat geçişi')),
      dict(op='efficiency', activity='iletim', input='elektrik', pct=5, delay=2)]),
   O('k1_k5', 'Yenilenebilir için hızlı izin ve iletim hattı (güney güzergâhı)', 'Tarım arazisi ve yol kenarı güzergâhı: uzun ve pahalı ama habitat kaybı az.', 'İzin süreci başlar.', 'Yenilenebilir üretim şebekeye bağlanır.', 'Tarım arazisinin bir kısmı kullanılır.', 'Maliyet ve süre.', 3, 3, 'Arazi, ekipman', 'Şebeke kaybı −%5', 'Yok', 'Arazi +25 bin ha (tarım)',
     {'dayaniklilik': 2, 'ekonomi': -2}, {'uzun_vade': 3, 'kaynak': 1},
     [dict(op='new_activity', delay=3, activity=dict(key='hat_guney', label='Yeni iletim hattı (güney güzergâhı)', role='tedarikci', subsector='sebeke_ekipman', sector='enerji', output=0, inputs={}, land=25, investment_cost=3, build_periods=3, note='Tarım arazisi ve yol kenarı')),
      dict(op='efficiency', activity='iletim', input='elektrik', pct=5, delay=3)]),
  ])
s1['decisions']['tuketici'] = dict(prompt='Tüketiciler olarak enerji krizinde nasıl bir tutum alıyorsunuz?',
  governance=gov(['kamu','isletme'], [], 'tek', 'Tüketici kararları hane talebini belirler.'),
  options=[
   O('k1_c1', 'Gönüllü tasarruf kampanyasına katıl', 'Hanelerde elektrik %5, gaz %4 tasarruf.', 'Konfor düşer.', 'Tasarruf alışkanlığı.', 'Açığı azaltır.', 'Katılım belirsiz.', 0, 0, '—', '—', 'Elektrik −3 TWh', 'Emisyon azalır',
     {'sureklilik': 2, 'dayaniklilik': 1}, {'ortak_cikar': 4, 'isbirligi': 3},
     [dict(op='demand', resource='elektrik', sector='hane', pct=-5, duration=1), dict(op='demand', resource='dogalgaz', sector='hane', pct=-4, duration=1)]),
   O('k1_c2', 'Düşük gelirliler için fatura desteği talep et', 'Kamudan hedefli fatura desteği istenir.', 'Kırılgan haneler korunur.', 'Bütçe yükü.', 'Kamu bütçesi.', 'Hedefleme hatası.', 0, 0, '—', '—', 'Talep değişmez', 'Nötr',
     {'erisim': 3, 'ekonomi': -1}, {'ortak_cikar': 2, 'diger_etki': -1}, [], approval=ap(['kamu'], 'Tüketiciler düşük gelirli haneler için fatura desteği istiyor.', 'no_effect')),
   O('k1_c3', 'Tüketimi değiştirme, fiyat artışına itiraz et', 'Hane tüketimi korunur, kamuoyu baskısı kurulur.', 'Konfor korunur.', 'Açık büyür.', 'Diğer aktörlere yük.', 'Kesinti riski.', 0, 0, '—', '—', 'Talep +%2', 'Nötr',
     {'sureklilik': -2, 'erisim': 1}, {'ortak_cikar': -3, 'diger_etki': -2}, [dict(op='demand', resource='elektrik', sector='hane', pct=2, duration=1)], default=True),
   O('k1_c4', 'Çatı GES ve verimli cihaz kooperatifi', 'Mahalle kooperatifleriyle çatı GES ve A+++ cihaz dönüşümü.', 'Başlangıç maliyeti.', 'Hane talebi kalıcı düşer.', 'Şebeke yükü azalır.', 'Finansman.', 1.5, 1, 'Panel', '+3 TWh dağıtık üretim', 'Yok', 'Olumlu',
     {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4, 'isbirligi': 2},
     [dict(op='new_activity', delay=1, activity=dict(key='cati_ges', label='Hane çatı GES kooperatifleri', role='tuketici', subsector='surdurulebilir', sector='enerji', output_resource='elektrik', output=3, renewable=True, inputs={}, land=0, investment_cost=1.5, build_periods=1)),
      dict(op='demand', resource='elektrik', sector='hane', pct=-3, delay=1)]),
  ])
stages.append(s1)

# 2. Kuraklık ve su
s2 = dict(key='k2', title='2. Kriz: Kuraklık ve su kıtlığı', type='decision', duration_sec=900,
  public_text='Yağışlar ortalamanın altında kaldı. Çekilebilir su %15, hidroelektrik üretimi %25 düştü. Tarım, hayvancılık, sanayi ve şehirler aynı su için yarışıyor. Su açığı arıtma ve dağıtımı, oradan gıda işleme ve hane tüketimini etkiliyor.',
  private_info={'uretici': 'Yeraltı suyu seviyesi kritik. Damla sulama altyapısı ancak 1 dönemde kurulabilir.', 'kamu': 'Baraj doluluk oranları %30 civarında; şebeke kaybı %25.',
                'isletme': 'Otel ve restoranların yaz sezonu su ihtiyacı yüksek.', 'tedarikci': 'Pompa ve boru stokları sınırlı.', 'tuketici': 'Bazı ilçelerde gece kesintileri başladı.'},
  econ_effects=[dict(op='level', activity='su_cekimi', pct=-15, duration=2, note='Kuraklık'), dict(op='level', activity='hidro', pct=-25, duration=2)],
  conditional_texts=[dict(when=dict(stage_key='k1', role='uretici', option_key='k1_u2'), text='Yeni kömür santrali projesi soğutma suyu için havzadan ek tahsis istiyor; kuraklık bu talebi tartışmalı hâle getirdi.'),
                     dict(when=dict(stage_key='k1', role='kamu', option_key='k1_k2'), text='Verimlilik programı sayesinde sanayide su ve enerji tasarrufu görülmeye başladı.', econ=[dict(op='efficiency', activity='sanayi', input='su_ham', pct=5)])],
  decisions={})
s2['decisions']['uretici'] = dict(prompt='Üretici olarak azalan suyla üretimi nasıl sürdürüyorsunuz?',
  governance=gov(['kamu','isletme','tuketici'], ['kamu'], 'onayli', 'Sulama tahsisi ve destek kamu onayına bağlı.'),
  options=[
   O('k2_u1', 'Damla sulamaya geçiş (kamu destekli, 1 dönem)', 'Sulamada su ihtiyacı %25 azalır.', 'Kurulum maliyeti.', 'Kalıcı su tasarrufu.', 'Tedarikçiye pompa/boru talebi; kamu bütçesi.', 'Kurulum gecikmesi.', 3, 1, 'Boru, pompa, elektrik', 'Verim korunur', 'Su çekimi −10 milyar m³; elektrik +1 TWh', 'Yeraltı suyu korunur',
     {'arz': 2, 'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 4, 'kaynak': 4},
     [dict(op='efficiency', activity='tarim_bitkisel', input='su_ham', pct=25, delay=1), dict(op='demand', resource='elektrik', sector='hizmet', amount=1, delay=1)],
     approval=ap(['kamu'], 'Üretici, damla sulama için %60 kamu hibesi istiyor.', 'fallback', 'k2_u3')),
   O('k2_u2', 'Su yoğun ürünlerden kuraklığa dayanıklı ürünlere geç', 'Mısır ve pamuk yerine baklagil ve kuru tarım.', 'Gelir düşer, üretim %5 azalır.', 'Su ihtiyacı kalıcı düşer.', 'Gıda işletmeleri hammadde değiştirmek zorunda.', 'Pazar uyumu.', 0.5, 0, 'Tohum', 'Bitkisel üretim −%5', 'Su çekimi −6 milyar m³', 'Olumlu',
     {'arz': -1, 'dayaniklilik': 3}, {'uzun_vade': 3, 'kaynak': 3},
     [dict(op='level', activity='tarim_bitkisel', pct=-5), dict(op='efficiency', activity='tarim_bitkisel', input='su_ham', pct=12)]),
   O('k2_u3', 'Yeraltı suyundan ek çekim', 'Kuyulardan ek su çekilir.', 'Üretim korunur.', 'Akifer tükenir; sonraki dönemlerde çekim kapasitesi düşer.', 'Hanelerin içme suyu riski.', 'Tuzlanma ve çökme.', 0.3, 0, 'Elektrik', 'Üretim korunur', 'Su çekimi +5 milyar m³ (bu dönem); sonraki dönem −8', 'Akifer tahribatı',
     {'arz': 2, 'dayaniklilik': -4}, {'kriz_yonetimi': 1, 'uzun_vade': -4, 'kaynak': -4},
     [dict(op='capacity', activity='su_cekimi', delta=5, duration=1), dict(op='capacity', activity='su_cekimi', delta=-8, delay=1)], default=True),
   O('k2_u4', 'Hayvan varlığını azalt, yem ithal et', 'Sürüler %10 küçültülür, yem açığı ithalatla kapanır.', 'Hayvansal üretim düşer.', 'Su ve yem baskısı azalır; ithalata bağımlılık.', 'Süt ve et fiyatları artar.', 'Fiyat artışı.', 0.5, 0, 'Döviz', 'Hayvansal −%10', 'Su −0,15 milyar m³', 'Metan azalır',
     {'arz': -2, 'ekonomi': -1, 'dayaniklilik': 1}, {'kaynak': 2, 'diger_etki': -2},
     [dict(op='level', activity='hayvancilik', pct=-10), dict(op='import', resource='tarim_urunu', amount=1)]),
   O('k2_u5', 'Arıtılmış atık suyu tarımda kullan (2 dönem)', 'Atık su arıtma tesisleri sulamaya bağlanır.', 'Yatırım gerekir.', 'Yeni su kaynağı; kirlilik azalır.', 'Kamu ve atık yönetimi iş birliği.', 'Kalite kontrol riski.', 3, 2, 'Arıtma ekipmanı', '+3 milyar m³ ham su', 'Elektrik +1 TWh', 'Deşarj azalır',
     {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4, 'isbirligi': 2},
     [dict(op='new_activity', delay=2, activity=dict(key='geri_su', label='Atık su geri kazanım tesisleri', role='uretici', subsector='atik', sector='su', output_resource='su_ham', output=3, inputs={'elektrik': 1}, wastewater=-1, investment_cost=3, build_periods=2))]),
  ])
s2['decisions']['tedarikci'] = dict(prompt='Tedarikçi olarak su krizinde lojistik ve altyapıyı nasıl yönlendiriyorsunuz?',
  governance=gov(['kamu','isletme'], [], 'tek', ''),
  options=[
   O('k2_t1', 'Şebeke kaçağını azaltan boru ve sayaç tedariki', 'Kayıp-kaçak %10 azalır.', 'Maliyet.', 'Kalıcı su kazancı.', 'Kamu su yönetimine destek.', 'Kurulum süresi.', 1.5, 1, 'Boru, sayaç', 'Şebeke kaybı −%10', 'Arıtılmış su ihtiyacı −0,7', 'Olumlu',
     {'dayaniklilik': 3, 'erisim': 1}, {'uzun_vade': 3, 'isbirligi': 2}, [dict(op='efficiency', activity='su_dagitim', input='su_aritilmis', pct=10, delay=1)]),
   O('k2_t2', 'Tanker ve geçici depolarla su taşı', 'Kentlere tankerle su.', 'Kesintiler hafifler.', 'Pahalı ve yakıt yoğun.', 'Yakıt talebi artar.', 'Sürdürülemez.', 0.8, 0, 'Yakıt +0,5', 'Hane suyu korunur', 'Su +0,3', 'CO₂ +1,5 Mt',
     {'erisim': 2, 'ekonomi': -1}, {'kriz_yonetimi': 3, 'kaynak': -1}, [dict(op='import', resource='su', amount=0.3, duration=1), dict(op='demand', resource='yakit', amount=0.5, duration=1)], default=True),
   O('k2_t3', 'Soğuk zinciri su verimli soğutmaya dönüştür', 'Evaporatif soğutmadan kapalı devre sisteme geçiş.', 'Yatırım.', 'Su ve enerji tasarrufu.', 'İşletmelere güvenli zincir.', 'Maliyet.', 1, 1, 'Ekipman', 'Elektrik −%10 (soğuk zincir)', 'Su tasarrufu', 'Olumlu',
     {'sureklilik': 2, 'dayaniklilik': 2}, {'uzun_vade': 3, 'kaynak': 3}, [dict(op='efficiency', activity='soguk_zincir', input='elektrik', pct=10, delay=1)]),
   O('k2_t4', 'Taşıma kapasitesini tarımdan sanayiye kaydır', 'Kârlı sanayi yüküne öncelik.', 'Gelir artar.', 'Tarım ürünü taşınamaz, kayıp artar.', 'Üretici ve gıda işletmeleri zarar görür.', 'Gıda arzı düşer.', 0, 0, '—', 'Tarım lojistiği −%5', '—', 'Gıda kaybı',
     {'arz': -2, 'ekonomi': 1}, {'ortak_cikar': -3, 'diger_etki': -3}, [dict(op='level', activity='tarim_bitkisel', pct=-3, duration=1), dict(op='level', activity='sanayi', pct=2, duration=1)]),
  ])
s2['decisions']['isletme'] = dict(prompt='Gıda işletmeleri olarak su kısıtında hangi önlemi alıyorsunuz?',
  governance=gov(['tuketici','kamu'], [], 'tek', ''),
  options=[
   O('k2_i1', 'Su geri kazanımı ve kapalı devre yıkama', 'Tesislerde su ihtiyacı %30 azalır.', 'Yatırım.', 'Kalıcı tasarruf; deşarj azalır.', 'Kamu su yönetimine katkı.', 'Finansman.', 0.8, 1, 'Ekipman', '—', 'Şebeke suyu −%30', 'Deşarj −%30',
     {'dayaniklilik': 3}, {'uzun_vade': 3, 'kaynak': 3}, [dict(op='efficiency', activity='gida_isleme', input='su', pct=30, delay=1), dict(op='efficiency', activity='gida_isleme', input='wastewater', pct=30, delay=1)]),
   O('k2_i2', 'Otel ve restoranlarda su tasarruf protokolü', 'Havlu, çamaşır ve mutfakta tasarruf.', 'Müşteri memnuniyeti riski.', 'Su ihtiyacı düşer.', 'Tüketicilere örnek.', 'Uyum düzensiz.', 0.1, 0, '—', '—', 'Su −%15 (hizmetler)', 'Olumlu',
     {'dayaniklilik': 1, 'erisim': 1}, {'isbirligi': 2, 'kaynak': 2}, [dict(op='efficiency', activity='gida_hizmetleri', input='su', pct=15)], default=True),
   O('k2_i3', 'Kuyudan su çekerek normal üretime devam', 'Kendi kuyularıyla üretim sürer.', 'Üretim korunur.', 'Yeraltı suyu azalır.', 'Hanelerin suyu riske girer.', 'Kaçak kuyu cezası.', 0.1, 0, 'Elektrik', '—', 'Ham su +0,3', 'Akifer baskısı',
     {'arz': 1, 'dayaniklilik': -2}, {'kaynak': -3, 'diger_etki': -2}, [dict(op='capacity', activity='su_cekimi', delta=-1, delay=1)]),
   O('k2_i4', 'Ürün gamını daralt, su yoğun ürünleri durdur', 'Su yoğun ürünlerde üretim %8 azalır.', 'Gelir düşer.', 'Esneklik kazanılır.', 'Raflarda daralma.', 'Fiyat artışı.', 0, 0, '—', 'Gıda −%8', 'Su −%8', 'Nötr',
     {'arz': -2, 'dayaniklilik': 1}, {'kaynak': 2, 'diger_etki': -1}, [dict(op='level', activity='gida_isleme', pct=-8, duration=1)]),
  ])
s2['decisions']['kamu'] = dict(prompt='Kamu olarak suyu sektörler arasında nasıl paylaştırıyorsunuz?',
  governance=gov(R, ['uretici','tuketici','isletme'], 'uzlasi', 'Su tahsisi çok aktörlü müzakereyle belirlenir.'),
  options=[
   O('k2_k1', 'İçme suyuna öncelik, tarımsal tahsisi %15 kıs', 'Şehirlerin suyu korunur, tarıma kota.', 'Tarım üretimi düşer.', 'Hane suyu güvence altında.', 'Üretici gelir kaybı; gıda fiyatı.', 'Çiftçi itirazı.', 0.5, 0, 'İdari', 'Tarım −%6', 'Tarım suyu −6 milyar m³', 'Akifer korunur',
     {'erisim': 2, 'arz': -2, 'dayaniklilik': 2}, {'ortak_cikar': 3, 'kriz_yonetimi': 3},
     [dict(op='level', activity='tarim_bitkisel', pct=-6, duration=1), dict(op='efficiency', activity='tarim_bitkisel', input='su_ham', pct=10, duration=1)],
     approval=ap(['uretici'], 'Kamu, tarımsal su tahsisinde %15 kısıntı için üreticinin onayını istiyor.', 'fallback', 'k2_k3')),
   O('k2_k2', 'Kademeli su tarifesi ve sayaç zorunluluğu', 'Fazla tüketene yüksek tarife.', 'Tepki.', 'Talep kalıcı düşer.', 'Düşük gelirli haneler korunmalı.', 'Adalet kaygısı.', 0.3, 0, '—', '—', 'Hane suyu −%8', 'Olumlu',
     {'dayaniklilik': 3, 'erisim': -1}, {'uzun_vade': 3}, [dict(op='demand', resource='su', sector='hane', pct=-8)]),
   O('k2_k3', 'Şebeke yenileme ve kayıp azaltma yatırımı (2 dönem)', 'Belediye şebekelerinde kayıp %25ten %12ye.', 'Bütçe.', 'Kalıcı su kazancı.', 'Tedarikçiye iş.', 'İhale gecikmesi.', 4, 2, 'Boru, pompa', '—', 'Arıtma ihtiyacı −%15', 'Olumlu',
     {'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 4, 'ortak_cikar': 2}, [dict(op='efficiency', activity='su_dagitim', input='su_aritilmis', pct=15, delay=2)], default=True),
   O('k2_k4', 'Yeni baraj yatırımı (3 dönem)', 'Depolama kapasitesi artar.', 'Uzun inşaat.', 'Çekilebilir su +4 milyar m³; ekosistem kaybı.', 'Arazi ve köy taşınması.', 'Kuraklıkta etkisiz kalabilir.', 6, 3, 'Beton, makine', 'Su çekimi kapasitesi +4', 'Hidro +3 TWh', 'Arazi +80 bin ha, habitat kaybı',
     {'dayaniklilik': 1, 'ekonomi': -3}, {'uzun_vade': 1, 'kaynak': -2},
     [dict(op='capacity', activity='su_cekimi', delta=8, delay=3, cost=6), dict(op='capacity', activity='hidro', delta=3, delay=3), dict(op='indicator', key='arazi', delta=80, delay=3)]),
   O('k2_k5', 'Atık su arıtma zorunluluğu ve denetim', 'Sanayi ve belediyelere arıtma zorunluluğu.', 'Maliyet işletmelere.', 'Su kirliliği azalır, geri kazanım mümkün.', 'Sanayi ve işletmeler maliyet üstlenir.', 'Denetim kapasitesi.', 1.5, 1, 'Denetim', '—', 'Elektrik +1 TWh', 'Deşarj −1,5 milyar m³',
     {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 3, 'diger_etki': 1}, [dict(op='capacity', activity='atiksu_aritma', delta=100, delay=1, cost=1.5)]),
  ])
s2['decisions']['tuketici'] = dict(prompt='Tüketiciler olarak su kıtlığında ne yapıyorsunuz?',
  governance=gov(['kamu'], [], 'tek', ''),
  options=[
   O('k2_c1', 'Hane su tasarrufu (%10)', 'Kısa duş, tasarruflu armatür.', 'Konfor kaybı.', 'Alışkanlık.', 'Kamuya destek.', 'Katılım.', 0, 0, '—', '—', 'Hane suyu −%10', 'Olumlu', {'dayaniklilik': 2}, {'ortak_cikar': 3}, [dict(op='demand', resource='su', sector='hane', pct=-10, duration=2)], default=True),
   O('k2_c2', 'Yağmur suyu hasadı ve gri su kooperatifleri', 'Bina ölçeğinde yağmur suyu toplama.', 'Kurulum maliyeti.', 'Kalıcı tasarruf.', 'Şebeke yükü azalır.', 'Bina uyumu.', 0.6, 1, 'Depo', '—', 'Hane şebeke suyu −%12', 'Olumlu', {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4}, [dict(op='demand', resource='su', sector='hane', pct=-12, delay=1)]),
   O('k2_c3', 'Tarımsal kısıntıya karşı kampanya yürüt', 'Gıda fiyatı artmasın diye tarım suyunun korunmasını savun.', 'Gıda fiyatı korunabilir.', 'Şehir suyu riski.', 'Kamu kararlarını zorlaştırır.', 'Kesinti.', 0, 0, '—', '—', '—', 'Nötr', {'arz': 1, 'dayaniklilik': -1}, {'isbirligi': -1}, []),
   O('k2_c4', 'Su yoğun ürünlerde tüketimi azalt', 'Kırmızı et ve su yoğun ürünlerden kaçın.', 'Diyet değişir.', 'Su ve emisyon ayak izi düşer.', 'Hayvancılık gelir kaybı.', 'Beslenme dengesi.', 0, 0, '—', '—', 'Dolaylı su tasarrufu', 'Metan azalır', {'dayaniklilik': 2}, {'uzun_vade': 3, 'diger_etki': -1}, [dict(op='demand', resource='hayvansal_urun', sector='hane', pct=-10)]),
  ])
stages.append(s2)

# 3. Gübre ve gıda fiyatları
s3 = dict(key='k3', title='3. Kriz: Gübre ve gıda fiyat şoku', type='decision', duration_sec=900,
  public_text='Küresel doğal gaz fiyatı nedeniyle gübre ithalatı %60 azaldı. Gübre açığı tarımsal üretimi düşürüyor; gıda fiyat endeksi yükseliyor ve düşük gelirli hanelerin erişimi daralıyor.',
  private_info={'uretici': 'Organik gübre ve hassas tarım ile kaybın bir kısmı önlenebilir.', 'kamu': 'Stratejik tahıl stoku 3 aylık.', 'isletme': 'Un ve yağ fiyatlarında maliyet baskısı.',
                'tedarikci': 'Gübre bayilerinde stok spekülasyonu gözleniyor.', 'tuketici': 'Gıda bankalarına başvuru iki katına çıktı.'},
  econ_effects=[dict(op='import', resource='gubre', amount=-1.5, duration=2, note='Gübre ithalat şoku')],
  conditional_texts=[dict(when=dict(stage_key='k2', role='uretici', option_key='k2_u3'), text='Geçen dönemki aşırı kuyu çekimi akiferleri zayıflattı; bu dönem çekilebilir su daha az.')],
  decisions={})
s3['decisions']['uretici'] = dict(prompt='Gübre açığında üretimi nasıl koruyorsunuz?', governance=gov(['kamu','isletme','tuketici'], ['kamu'], 'onayli', ''),
  options=[
   O('k3_u1', 'Yerli gübre üretimini artır', 'Gübre tesisleri tam kapasite; daha fazla gaz.', 'Gübre +1 Mt.', 'Gaz bağımlılığı.', 'Doğal gaz talebi artar.', 'Gaz fiyatı.', 1, 0, 'Doğal gaz +0,4', 'Gübre +1 Mt', 'Elektrik +0,5', 'CO₂ +1,5 Mt',
     {'arz': 2, 'ekonomi': -1}, {'kriz_yonetimi': 3}, [dict(op='capacity', activity='gubre_uretimi', delta=1), dict(op='level', activity='gubre_uretimi', pct=25)]),
   O('k3_u2', 'Hassas tarım ve toprak analizi', 'Gübre kullanımı %20 azalır, verim korunur.', 'Eğitim ve ekipman.', 'Kalıcı tasarruf.', 'Kirlilik azalır.', 'Yaygınlaşma hızı.', 1.5, 1, 'Sensör, yazılım', 'Gübre ihtiyacı −%20', '—', 'Nitrat kirliliği azalır',
     {'arz': 1, 'dayaniklilik': 3}, {'uzun_vade': 4, 'kaynak': 3}, [dict(op='efficiency', activity='tarim_bitkisel', input='gubre', pct=20, delay=1)]),
   O('k3_u3', 'Organik gübre ve kompost (hayvancılık atığı)', 'Hayvansal atık komposta.', 'Sınırlı.', 'Döngüsel ekonomi.', 'Organik atık azalır.', 'Kalite.', 0.5, 1, 'İşçilik', 'Gübre ihtiyacı −%10', '—', 'Organik atık −3 Mt',
     {'dayaniklilik': 2}, {'uzun_vade': 3, 'isbirligi': 2}, [dict(op='efficiency', activity='tarim_bitkisel', input='gubre', pct=10, delay=1), dict(op='efficiency', activity='hayvancilik', input='organic_waste', pct=25, delay=1)]),
   O('k3_u4', 'Ekimi daralt, fiyat artışını bekle', 'Ekilen alan %8 azalır.', 'Maliyet düşer.', 'Gıda arzı düşer.', 'Tüketici ve işletmeler zarar görür.', 'Gıda krizi.', 0, 0, '—', 'Bitkisel −%8', 'Su −%8', 'Nötr',
     {'arz': -3, 'erisim': -2}, {'ortak_cikar': -3}, [dict(op='level', activity='tarim_bitkisel', pct=-8, duration=1)], default=True),
   O('k3_u5', 'Kuraklık sonrası damla sulama ile verim artışı', 'Damla sulamaya geçmiş alanlarda yoğun üretim.', 'Verim +%4.', 'Aynı su ile daha fazla ürün.', 'Gıda arzına katkı.', 'Altyapı varsa.', 0.5, 0, 'Gübre', 'Bitkisel +%4', '—', 'Olumlu',
     {'arz': 3, 'dayaniklilik': 1}, {'uzun_vade': 2}, [dict(op='level', activity='tarim_bitkisel', pct=4)], when=dict(stage_key='k2', role='uretici', option_key='k2_u1')),
  ])
s3['decisions']['tedarikci'] = dict(prompt='Gübre ve gıda tedarikinde nasıl davranıyorsunuz?', governance=gov(['uretici','kamu'], ['kamu'], 'onayli', ''),
  options=[
   O('k3_t1', 'Alternatif ülkelerden gübre ithalatı', 'Yeni tedarikçilerle gübre +1 Mt.', 'Pahalı.', 'Tedarik çeşitlenir.', 'Döviz ihtiyacı.', 'Kur.', 0.8, 0, 'Döviz', 'Gübre +1 Mt', '—', 'Nötr', {'arz': 2, 'ekonomi': -2}, {'kriz_yonetimi': 3},
     [dict(op='import', resource='gubre', amount=1, duration=2)], approval=ap(['kamu'], 'Tedarikçi gübre ithalatı için gümrük kolaylığı istiyor.', 'no_effect')),
   O('k3_t2', 'Stokları tut, fiyat yükselişinden kazan', 'Spekülatif stok.', 'Kâr artar.', 'Güven kaybı, fiyat artışı.', 'Üretici ve tüketici zarar görür.', 'Kamu cezası.', 0, 0, '—', 'Gübre arzı −0,3', '—', 'Nötr', {'arz': -2, 'erisim': -2}, {'ortak_cikar': -4, 'diger_etki': -3},
     [dict(op='import', resource='gubre', amount=-0.3, duration=1)]),
   O('k3_t3', 'Kooperatiflerle ortak gübre alımı', 'Toplu alımla maliyet düşer.', 'Fiyat istikrarı.', 'Güçlü kooperatifler.', 'Küçük üreticiye fayda.', 'Organizasyon.', 0.2, 0, '—', 'Gübre +0,4', '—', 'Nötr', {'arz': 1, 'erisim': 1}, {'isbirligi': 4, 'ortak_cikar': 3},
     [dict(op='import', resource='gubre', amount=0.4, duration=1)], default=True),
   O('k3_t4', 'Tahıl ithalatı ve depolama', 'Gıda açığını kapatmak için tahıl ithalatı.', 'Raflar dolar.', 'Dışa bağımlılık.', 'Yerli üretici fiyat baskısı.', 'Döviz.', 1.2, 0, 'Döviz, depo', 'Bitkisel ürün +3 Mt', '—', 'Nötr', {'arz': 3, 'ekonomi': -2}, {'kriz_yonetimi': 2, 'diger_etki': -1},
     [dict(op='import', resource='tarim_urunu', amount=3, duration=1)]),
  ])
s3['decisions']['isletme'] = dict(prompt='Fiyat şokunda işletmeler ne yapıyor?', governance=gov(['tuketici'], ['tuketici'], 'tek', ''),
  options=[
   O('k3_i1', 'Maliyeti tamamen fiyata yansıt', 'Fiyatlar %15 artar.', 'Kâr korunur.', 'Talep düşer.', 'Tüketici erişimi daralır.', 'Boykot.', 0, 0, '—', '—', '—', 'Nötr', {'erisim': -3, 'ekonomi': 1}, {'ortak_cikar': -3}, [dict(op='demand', resource='gida', sector='hane', pct=-4, duration=1)], default=True),
   O('k3_i2', 'Askıda ekmek ve sosyal fiyat uygulaması', 'Temel ürünlerde kâr marjı düşürülür.', 'Kâr azalır.', 'Toplumsal güven.', 'Düşük gelirli tüketicilere fayda.', 'Finansal yük.', 0.5, 0, '—', '—', '—', 'Nötr', {'erisim': 3, 'ekonomi': -1}, {'ortak_cikar': 4, 'isbirligi': 2}, []),
   O('k3_i3', 'Gıda israfını azaltan üretim planlaması', 'Fire ve israf %20 azalır.', 'Planlama maliyeti.', 'Aynı hammaddeyle daha fazla gıda.', 'Organik atık azalır.', 'Uygulama.', 0.3, 0, 'Yazılım', 'Hammadde ihtiyacı −%5', '—', 'Organik atık −%20', {'arz': 2, 'dayaniklilik': 2}, {'kaynak': 4, 'uzun_vade': 3},
     [dict(op='efficiency', activity='gida_isleme', input='tarim_urunu', pct=5), dict(op='efficiency', activity='gida_isleme', input='organic_waste', pct=20), dict(op='efficiency', activity='gida_hizmetleri', input='organic_waste', pct=20)]),
   O('k3_i4', 'İthal hammaddeye geç', 'Yerli tahıl yerine ithal.', 'Maliyet kontrolü.', 'Yerli üretici zayıflar.', 'Üreticinin satışları düşer.', 'Kur.', 0.5, 0, 'Döviz', '—', '—', 'Nötr', {'ekonomi': -1, 'sureklilik': 1}, {'diger_etki': -2}, [dict(op='import', resource='tarim_urunu', amount=2, duration=1)]),
  ])
s3['decisions']['kamu'] = dict(prompt='Kamu olarak gıda fiyatı ve erişimi nasıl koruyorsunuz?', governance=gov(R, ['tuketici','isletme'], 'onayli', ''),
  options=[
   O('k3_k1', 'Gübre sübvansiyonu', 'Gübreye %30 destek.', 'Bütçe.', 'Üretim korunur.', 'Üreticiye fayda.', 'Bütçe açığı.', 2, 0, 'Bütçe', 'Bitkisel üretim korunur', '—', 'Nitrat artabilir', {'arz': 3, 'ekonomi': -2}, {'kriz_yonetimi': 3}, [dict(op='level', activity='tarim_bitkisel', pct=3, duration=1)]),
   O('k3_k2', 'Stratejik stoktan piyasaya tahıl', 'Stoktan 2 Mt çekiş.', 'Fiyat rahatlar.', 'Stok azalır.', 'Gıda işletmelerine hammadde.', 'Sonraki krizde stok yok.', 0.5, 0, 'Stok', 'Bitkisel ürün +2 Mt', '—', 'Nötr', {'arz': 2, 'erisim': 2, 'dayaniklilik': -2}, {'kriz_yonetimi': 3}, [dict(op='storage', resource='tarim_urunu', amount=2, duration=1)], default=True),
   O('k3_k3', 'Hedefli gıda kartı (düşük gelirli haneler)', 'Gıda kartı ile erişim desteği.', 'Bütçe.', 'Erişim korunur.', 'Tüketicilere fayda.', 'Hedefleme.', 2, 0, 'Bütçe', '—', '—', 'Nötr', {'erisim': 4, 'ekonomi': -2}, {'ortak_cikar': 4}, [dict(op='demand', resource='gida', sector='hane', pct=2, duration=1)]),
   O('k3_k4', 'İhracat kısıtı', 'Gıda ihracatı yarıya indirilir.', 'İç arz artar.', 'İhracat geliri ve güven kaybı.', 'İşletmeler ve üreticiler gelir kaybeder.', 'Ticari misilleme.', 0, 0, '—', 'İhracat −3 Mt', '—', 'Nötr', {'arz': 3, 'ekonomi': -3}, {'diger_etki': -2},
     [dict(op='export', resource='gida', amount=-3, duration=1), dict(op='export', resource='tarim_urunu', amount=-3, duration=1)], approval=ap(['isletme'], 'Kamu gıda ihracatını kısmak için işletmelerin görüşünü istiyor.', 'no_effect')),
   O('k3_k5', 'Fiyat tavanı ve denetim', 'Temel gıdada tavan fiyat.', 'Fiyat durur.', 'Arz daralır, kayıt dışı.', 'İşletmeler zarar.', 'Raf boşalması.', 0.2, 0, 'Denetim', 'Gıda üretimi −%3', '—', 'Nötr', {'erisim': 2, 'arz': -2}, {'kriz_yonetimi': 1, 'diger_etki': -2}, [dict(op='level', activity='gida_isleme', pct=-3, duration=1)]),
  ])
s3['decisions']['tuketici'] = dict(prompt='Tüketiciler fiyat şokuna nasıl yanıt veriyor?', governance=gov(['isletme','kamu'], [], 'tek', ''),
  options=[
   O('k3_c1', 'Mahalle gıda bankaları ve dayanışma', 'Gönüllü dağıtım ağları.', 'Erişim korunur.', 'Sosyal sermaye.', 'İşletmelerle iş birliği.', 'Gönüllülük sınırlı.', 0, 0, '—', '—', '—', 'Nötr', {'erisim': 3}, {'isbirligi': 4, 'ortak_cikar': 4}, []),
   O('k3_c2', 'Stok yapma (panik alım)', 'Haneler 1 aylık stok yapar.', 'Kendi güvencesi.', 'Raflar boşalır.', 'Diğer haneler erişemez.', 'Fiyat artışı.', 0, 0, '—', '—', '—', 'Nötr', {'erisim': -3, 'arz': -1}, {'ortak_cikar': -4}, [dict(op='demand', resource='gida', sector='hane', pct=6, duration=1)], default=True),
   O('k3_c3', 'Evde gıda israfını azalt', 'Planlı alışveriş; israf %25 azalır.', 'Davranış değişikliği.', 'Talep ve organik atık düşer.', 'İşletmeler satış kaybı.', 'Süreklilik.', 0, 0, '—', '—', '—', 'Organik atık azalır', {'arz': 2, 'dayaniklilik': 2}, {'kaynak': 4, 'uzun_vade': 3},
     [dict(op='demand', resource='gida', sector='hane', pct=-4), dict(op='efficiency', activity='hane', input='organic_waste', pct=25)]),
   O('k3_c4', 'Yerel üreticiden doğrudan alım', 'Kooperatif pazarlarına yönelim.', 'Fiyat avantajı.', 'Kısa zincir.', 'Lojistik ihtiyacı azalır.', 'Erişim kentte sınırlı.', 0, 0, '—', '—', '—', 'Taşıma emisyonu azalır', {'erisim': 1, 'sureklilik': 1}, {'isbirligi': 3}, [dict(op='demand', resource='lojistik', sector='hane', pct=-5)]),
  ])
stages.append(s3)

# 4. Lojistik ve soğuk zincir
s4 = dict(key='k4', title='4. Kriz: Lojistik ve soğuk zincir kırılması', type='decision', duration_sec=900,
  public_text='Bir liman grevi ve demir yolu arızası taşıma kapasitesini %15 azalttı. Soğuk zincir aksıyor; gıda işleme hammaddeye ulaşamıyor, kayıp ve israf artıyor.',
  private_info={'tedarikci': 'Kiralanabilir frigorifik araç var ama sürücü eksik.', 'kamu': 'Demir yolu onarımı en az bir dönem sürecek.', 'uretici': 'Hasat dönemi; ürünler tarlada bekliyor.',
                'isletme': 'Bazı fabrikalar hammadde yokluğundan durma noktasında.', 'tuketici': 'Taze ürün fiyatları iki haftada %30 arttı.'},
  econ_effects=[dict(op='capacity', activity='lojistik', delta=-45, duration=1), dict(op='level', activity='soguk_zincir', pct=-15, duration=1)],
  decisions={})
s4['decisions']['uretici'] = dict(prompt='Taşıma kriziyle ürünü nasıl koruyorsunuz?', governance=gov(['tedarikci','isletme'], [], 'tek', ''),
  options=[
   O('k4_u1', 'Tarla başında ön işleme ve kurutma', 'Ürünün bir kısmı yerinde kurutulur.', 'Kayıp azalır.', 'Katma değer.', 'Lojistik ihtiyacı azalır.', 'Kalite.', 0.4, 0, 'Elektrik +0,5', '—', '—', 'Organik atık −%10', {'arz': 2}, {'kriz_yonetimi': 3, 'kaynak': 2}, [dict(op='efficiency', activity='tarim_bitkisel', input='lojistik', pct=10), dict(op='efficiency', activity='tarim_bitkisel', input='organic_waste', pct=10)]),
   O('k4_u2', 'Yakın pazarlara satış', 'Kısa mesafeli yerel satış.', 'Gelir düşük.', 'Bölgesel zincir.', 'Kent arzı azalır.', 'Fiyat.', 0, 0, '—', '—', '—', 'Nötr', {'arz': 1, 'erisim': 1}, {'isbirligi': 2}, [dict(op='efficiency', activity='tarim_bitkisel', input='lojistik', pct=15, duration=1)], default=True),
   O('k4_u3', 'Ürünü tarlada bırak (hasatı ertele)', 'Maliyetten kaçınılır.', 'Kayıp.', 'Gıda arzı düşer.', 'İşletmeler hammadde bulamaz.', 'Gıda krizi.', 0, 0, '—', 'Bitkisel −%6', '—', 'Organik atık +5 Mt', {'arz': -3}, {'ortak_cikar': -3}, [dict(op='level', activity='tarim_bitkisel', pct=-6, duration=1), dict(op='indicator', key='organik_atik', delta=5, duration=1)]),
   O('k4_u4', 'Ambalaj ve makine üreticileriyle mobil soğuk depo', 'Sanayi ve ambalaj üreticileri mobil depo üretir.', 'Yatırım.', 'Soğuk zincir kapasitesi +3.', 'Tedarikçiye kapasite.', 'Süre.', 1, 1, 'Metal, elektrik', 'Soğuk depo +3 Mt', 'Elektrik +1', 'Nötr', {'sureklilik': 2, 'dayaniklilik': 2}, {'uzun_vade': 3, 'isbirligi': 3}, [dict(op='capacity', activity='soguk_zincir', delta=3, delay=1, cost=1)]),
  ])
s4['decisions']['tedarikci'] = dict(prompt='Taşıma kapasitesini nasıl yeniden kuruyorsunuz?', governance=gov(['uretici','isletme','kamu'], ['kamu'], 'onayli', ''),
  options=[
   O('k4_t1', 'Kara yoluna kaydır, kiralık filo', 'Ek kamyon kiralama.', 'Kapasite +30.', 'Yakıt ve emisyon.', 'Akaryakıt talebi.', 'Sürücü eksikliği.', 1, 0, 'Yakıt +2', 'Lojistik +30', '—', 'CO₂ +6 Mt', {'sureklilik': 3, 'ekonomi': -1}, {'kriz_yonetimi': 3}, [dict(op='capacity', activity='lojistik', delta=30, duration=1), dict(op='efficiency', activity='lojistik', input='yakit', pct=-10, duration=1)], default=True),
   O('k4_t2', 'Gıdaya öncelikli taşıma koridoru', 'Gıda ve soğuk zincire öncelik.', 'Gıda akışı sürer.', 'Sanayi gecikir.', 'Sanayi siparişleri gecikir.', 'İtiraz.', 0.2, 0, 'Koordinasyon', 'Sanayi lojistiği −%10', '—', 'Gıda kaybı azalır', {'arz': 3, 'ekonomi': -1}, {'ortak_cikar': 4, 'isbirligi': 3},
     [dict(op='efficiency', activity='sanayi', input='lojistik', pct=10, duration=1), dict(op='level', activity='sanayi', pct=-2, duration=1)], approval=ap(['kamu'], 'Tedarikçi, gıdaya öncelikli koridor için kamu düzenlemesi istiyor.', 'no_effect')),
   O('k4_t3', 'Demir yolu ve kıyı taşımacılığı yatırımı (2 dönem)', 'Kapasite kalıcı artar, yakıt ihtiyacı düşer.', 'Maliyet.', 'Kalıcı dayanıklılık.', 'Kamu ortaklığı.', 'Uzun süre.', 5, 2, 'Çelik, makine', 'Lojistik +40', 'Elektrik +2', 'CO₂ −%15 (lojistik)', {'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 4},
     [dict(op='capacity', activity='lojistik', delta=40, delay=2, cost=5), dict(op='efficiency', activity='lojistik', input='yakit', pct=15, delay=2), dict(op='efficiency', activity='lojistik', input='co2', pct=15, delay=2)]),
   O('k4_t4', 'Fiyatı artır, kapasiteyi ihaleyle sat', 'Taşıma en yüksek teklife.', 'Gelir artar.', 'Küçük işletmeler dışlanır.', 'Gıda erişimi düşer.', 'Tekel.', 0, 0, '—', '—', '—', 'Nötr', {'erisim': -3, 'ekonomi': 1}, {'ortak_cikar': -4}, [dict(op='level', activity='gida_isleme', pct=-4, duration=1)]),
  ])
s4['decisions']['isletme'] = dict(prompt='Hammadde ve soğuk zincir kesintisinde ne yapıyorsunuz?', governance=gov(['tuketici','tedarikci'], [], 'tek', ''),
  options=[
   O('k4_i1', 'Dayanıklı ürünlere geçiş (konserve, kuru gıda)', 'Soğuk zincir ihtiyacı %20 azalır.', 'Ürün gamı değişir.', 'Kriz esnekliği.', 'Tüketici tercihi.', 'Besin değeri.', 0.4, 0, 'Ambalaj +0,5', '—', '—', 'Gıda kaybı azalır', {'arz': 2, 'dayaniklilik': 2}, {'kriz_yonetimi': 3}, [dict(op='efficiency', activity='gida_isleme', input='soguk_depo', pct=20, duration=1)], default=True),
   O('k4_i2', 'Bölgesel tedarikçilerle sözleşme', 'Yakın üreticilerden alım.', 'Maliyet artar.', 'Kısa zincir.', 'Üreticiye fayda.', 'Kalite.', 0.3, 0, '—', '—', '—', 'Taşıma emisyonu azalır', {'sureklilik': 2}, {'isbirligi': 3, 'uzun_vade': 2}, [dict(op='efficiency', activity='gida_isleme', input='lojistik', pct=15)]),
   O('k4_i3', 'Üretimi geçici durdur', 'Tesis 1 dönem %15 düşük kapasite.', 'Maliyet korunur.', 'Raflar boşalır.', 'Tüketici ve üretici zarar.', 'Pazar kaybı.', 0, 0, '—', 'Gıda −%15', '—', 'Nötr', {'arz': -4, 'erisim': -2}, {'ortak_cikar': -3}, [dict(op='level', activity='gida_isleme', pct=-15, duration=1)]),
   O('k4_i4', 'Gıda kurtarma ve bağış ağı', 'Son tüketim tarihi yaklaşan ürünler bağışlanır.', 'Kayıp azalır.', 'İsraf kültürü değişir.', 'Düşük gelirli tüketiciye fayda.', 'Lojistik.', 0.1, 0, '—', '—', '—', 'Organik atık −%15', {'erisim': 2, 'dayaniklilik': 1}, {'ortak_cikar': 4}, [dict(op='efficiency', activity='gida_hizmetleri', input='organic_waste', pct=15)]),
  ])
s4['decisions']['kamu'] = dict(prompt='Kamu olarak lojistik krizini nasıl çözüyorsunuz?', governance=gov(R, ['tedarikci'], 'onayli', ''),
  options=[
   O('k4_k1', 'Arabuluculuk ve acil demir yolu onarımı', 'Grev sonlandırılır, demir yolu hızla onarılır.', 'Kapasite kısmen döner.', 'Güven.', 'Tedarikçi rahatlar.', 'Sendika itirazı.', 1, 0, 'Bütçe', 'Lojistik +25', '—', 'Nötr', {'sureklilik': 3, 'ekonomi': -1}, {'kriz_yonetimi': 4, 'isbirligi': 3}, [dict(op='capacity', activity='lojistik', delta=25, duration=1)], default=True),
   O('k4_k2', 'Soğuk zincir yatırımına teşvik (1 dönem)', 'Soğuk depo kapasitesi +4.', 'Bütçe.', 'Kalıcı kapasite.', 'Tedarikçi ve işletmelere fayda.', 'Elektrik talebi artar.', 1.5, 1, 'Ekipman', 'Soğuk depo +4', 'Elektrik +1,6', 'Gıda kaybı azalır', {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 3}, [dict(op='capacity', activity='soguk_zincir', delta=4, delay=1, cost=1.5)]),
   O('k4_k3', 'Gıda ithalatı ve liman muafiyeti', 'Gıda ithalatına öncelikli boşaltma.', 'Raflar dolar.', 'Dışa bağımlılık.', 'Yerli üretici rekabeti.', 'Döviz.', 1, 0, 'Döviz', 'Gıda +3 Mt', '—', 'Nötr', {'arz': 3, 'ekonomi': -2}, {'kriz_yonetimi': 2, 'diger_etki': -1}, [dict(op='import', resource='gida', amount=3, duration=1)]),
   O('k4_k4', 'Ordu ve belediye araçlarıyla dağıtım', 'Kamu araçları gıda dağıtımına.', 'Hızlı.', 'Geçici.', 'Kamu hizmetleri aksar.', 'Kapasite.', 0.5, 0, 'Yakıt +1', 'Lojistik +15', '—', 'CO₂ +3 Mt', {'erisim': 3}, {'kriz_yonetimi': 3}, [dict(op='capacity', activity='lojistik', delta=15, duration=1), dict(op='level', activity='kamu_hizmetleri', pct=-5, duration=1)]),
  ])
s4['decisions']['tuketici'] = dict(prompt='Tüketiciler taşıma krizinde ne yapıyor?', governance=gov(['isletme'], [], 'tek', ''),
  options=[
   O('k4_c1', 'Mevsimlik ve yerel ürüne yönel', 'Taze ürün talebi yerel pazara.', 'Çeşit azalır.', 'Kısa zincir.', 'Lojistik yükü azalır.', '—', 0, 0, '—', '—', '—', 'Taşıma emisyonu azalır', {'sureklilik': 2}, {'isbirligi': 2, 'uzun_vade': 2}, [dict(op='demand', resource='lojistik', sector='hane', pct=-10, duration=1)], default=True),
   O('k4_c2', 'Online sipariş ve eve teslimat talebi', 'Bireysel teslimat artar.', 'Konfor.', 'Lojistik yükü artar.', 'Dağıtım ağları zorlanır.', 'Teslim gecikmesi.', 0, 0, '—', '—', '—', 'CO₂ artar', {'sureklilik': -1}, {'diger_etki': -2}, [dict(op='demand', resource='lojistik', sector='hane', pct=10, duration=1)]),
   O('k4_c3', 'Topluluk destekli tarım abonelikleri', 'Hane grupları çiftliklerle doğrudan anlaşır.', 'Kurulum.', 'Kalıcı yerel zincir.', 'Üreticiye istikrarlı gelir.', 'Ölçek.', 0, 1, '—', '—', '—', 'Olumlu', {'erisim': 1, 'dayaniklilik': 2}, {'isbirligi': 4, 'uzun_vade': 3}, [dict(op='demand', resource='lojistik', sector='hane', pct=-6, delay=1)]),
   O('k4_c4', 'Fiyat artışlarına karşı boykot', 'Belirli zincirleri boykot.', 'Fiyat baskısı.', 'Belirsiz.', 'İşletmeler zarar.', 'Erişim sorunu.', 0, 0, '—', '—', '—', 'Nötr', {'erisim': -1, 'ekonomi': -1}, {'isbirligi': -2}, [dict(op='demand', resource='gida', sector='hane', pct=-3, duration=1)]),
  ])
stages.append(s4)

# 5. İklim dönüşümü
s5 = dict(key='k5', title='5. Kriz: Karbon sınır vergisi ve iklim dönüşümü', type='decision', duration_sec=900,
  public_text='AB Sınırda Karbon Düzenleme Mekanizması devreye giriyor; karbon yoğun ihracat ek maliyetle karşılaşıyor. Aynı dönemde sıcak hava dalgası elektrik ve su talebini artırıyor. Bu son dönemde alınan kararlar uzun vadeli yolu belirleyecek.',
  private_info={'uretici': 'Sanayi ihracatının önemli kısmı AB pazarına gidiyor.', 'kamu': 'Uluslararası iklim finansmanı başvurusu için somut taahhüt gerekiyor.', 'isletme': 'Büyük zincirler düşük karbonlu tedarik istiyor.',
                'tedarikci': 'Elektrikli kamyon pilotları başlatılabilir.', 'tuketici': 'Gençler iklim eylemi için örgütleniyor.'},
  econ_effects=[dict(op='indicator', key='karbon_maliyeti', delta=4, note='SKDM'), dict(op='demand', resource='elektrik', sector='hane', pct=5, duration=1, note='Sıcak hava dalgası')],
  conditional_texts=[dict(when=dict(stage_key='k1', role='uretici', option_key='k1_u2'), text='Yeni kömür santrali devreye girmek üzere; SKDM maliyeti bu santral nedeniyle daha yüksek olacak.', econ=[dict(op='indicator', key='karbon_maliyeti', delta=1.5)]),
                     dict(when=dict(stage_key='k1', role='uretici', option_key='k1_u3'), text='Hızlandırılan yenilenebilir yatırımları şebekeye bağlandı; karbon maliyeti baskısı azaldı.', econ=[dict(op='indicator', key='karbon_maliyeti', delta=-1)])],
  decisions={})
s5['decisions']['uretici'] = dict(prompt='Üretici olarak karbon dönüşümüne nasıl başlıyorsunuz?', governance=gov(R, ['kamu','tedarikci'], 'uzlasi', 'Dönüşüm kararı tüm aktörleri etkiler.'),
  options=[
   O('k5_u1', 'Kömür santrallerini kademeli kapatma planı (3 dönem)', 'Kömür üretimi 3 dönem sonra %40 azalır.', 'Madencilik istihdamı risk altında.', 'Emisyon ve karbon maliyeti düşer.', 'Madencilik bölgeleri için adil geçiş gerekir.', 'Arz açığı riski.', 3, 3, 'Yenilenebilir yatırımı', 'Kömür elektriği −%40', 'Su çekimi azalır', 'CO₂ −44 Mt',
     {'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 5, 'ortak_cikar': 3},
     [dict(op='level', activity='komur_santrali', pct=-40, delay=3), dict(op='level', activity='madencilik', pct=-40, delay=3), dict(op='indicator', key='karbon_maliyeti', delta=-2, delay=3)],
     approval=ap(['kamu'], 'Üretici kömürden çıkış planı için adil geçiş fonu istiyor.', 'fallback', 'k5_u3')),
   O('k5_u2', 'Sanayide yeşil hidrojen ve elektrifikasyon', 'Kömür ve gazın bir kısmı elektrikle ikame edilir.', 'Elektrik talebi artar.', 'Karbon maliyeti düşer.', 'Elektrik arzı baskı altına girer.', 'Teknoloji maliyeti.', 6, 2, 'Elektrik +15 TWh', 'Sanayi yakıtı −%30', 'Su +0,5', 'CO₂ −30 Mt',
     {'dayaniklilik': 3, 'ekonomi': -2}, {'uzun_vade': 4},
     [dict(op='efficiency', activity='sanayi', input='komur', pct=30, delay=2), dict(op='efficiency', activity='sanayi', input='dogalgaz', pct=30, delay=2), dict(op='efficiency', activity='sanayi', input='elektrik', pct=-11, delay=2), dict(op='efficiency', activity='sanayi', input='co2', pct=18, delay=2), dict(op='indicator', key='karbon_maliyeti', delta=-1.5, delay=2)]),
   O('k5_u3', 'Karbon maliyetini öde, üretimi sürdür', 'Mevcut yapı korunur.', 'Maliyet artar.', 'Rekabet kaybı.', 'Kamu ve tüketiciye yük.', 'Pazar kaybı.', 4, 0, '—', '—', '—', 'Emisyon sürer', {'ekonomi': -3}, {'uzun_vade': -3}, [dict(op='export', resource='gida', amount=-0.5)], default=True),
   O('k5_u4', 'Rejeneratif tarım ve metan azaltımı', 'Toprak karbonu ve yem katkılarıyla emisyon azaltımı.', 'Verim hafif düşer.', 'Toprak sağlığı.', 'Gıda işletmelerine düşük karbon tedarik.', 'Ölçüm zorluğu.', 1, 1, 'Eğitim', 'Bitkisel −%2', 'Su −%5', 'CO₂ −12 Mt', {'dayaniklilik': 3, 'arz': -1}, {'uzun_vade': 4, 'kaynak': 3},
     [dict(op='efficiency', activity='hayvancilik', input='co2', pct=20, delay=1), dict(op='efficiency', activity='tarim_bitkisel', input='co2', pct=20, delay=1), dict(op='level', activity='tarim_bitkisel', pct=-2, delay=1)]),
   O('k5_u5', 'Atıktan enerji ve geri kazanım yatırımı', 'Atık yönetimi kapasitesi ikiye katlanır.', 'Yatırım.', 'Geri kazanım artar, katı atık azalır.', 'Belediyelerle iş birliği.', 'Hava kirliliği itirazı.', 2, 1, 'Ekipman', '+2 TWh elektrik', '—', 'Katı atık −%20', {'dayaniklilik': 2, 'ekonomi': -1}, {'uzun_vade': 3, 'kaynak': 3},
     [dict(op='new_activity', delay=1, activity=dict(key='atiktan_enerji', label='Atıktan enerji tesisleri', role='uretici', subsector='atik', sector='enerji', output_resource='elektrik', output=2, inputs={}, recycled=6, co2=2, air_other=10, investment_cost=2, build_periods=1))]),
  ])
s5['decisions']['tedarikci'] = dict(prompt='Tedarikçi olarak düşük karbonlu lojistiğe geçiyor musunuz?', governance=gov(['isletme','kamu'], [], 'tek', ''),
  options=[
   O('k5_t1', 'Elektrikli kamyon ve demir yolu dönüşümü (2 dönem)', 'Yakıt ihtiyacı %25 azalır, elektrik ihtiyacı artar.', 'Yatırım.', 'Emisyon ve yakıt ithalatı düşer.', 'Elektrik talebi artar.', 'Şarj altyapısı.', 3, 2, 'Elektrik +5 TWh', '—', '—', 'CO₂ −15 Mt', {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4},
     [dict(op='efficiency', activity='lojistik', input='yakit', pct=25, delay=2), dict(op='efficiency', activity='lojistik', input='elektrik', pct=-250, delay=2), dict(op='efficiency', activity='lojistik', input='co2', pct=25, delay=2)]),
   O('k5_t2', 'Rota optimizasyonu ve doluluk artırma', 'Boş sefer %15 azalır.', 'Yazılım.', 'Yakıt tasarrufu.', 'Herkese fayda.', 'Veri paylaşımı.', 0.3, 0, '—', '—', '—', 'CO₂ −%10', {'sureklilik': 1, 'dayaniklilik': 1}, {'kaynak': 3, 'isbirligi': 2}, [dict(op='efficiency', activity='lojistik', input='yakit', pct=10), dict(op='efficiency', activity='lojistik', input='co2', pct=10)], default=True),
   O('k5_t3', 'Ucuz fosil yakıtla rekabete devam', 'Maliyet avantajı korunur.', 'Kâr.', 'AB müşterileri kaybedilir.', 'İhracatçılar zarar görür.', 'Pazar kaybı.', 0, 0, '—', '—', '—', 'Emisyon sürer', {'ekonomi': -1}, {'uzun_vade': -3}, [dict(op='export', resource='gida', amount=-0.5)]),
   O('k5_t4', 'Geri dönüşümlü ambalaj lojistiği', 'Depozito ve iade sistemi.', 'Organizasyon.', 'Ambalaj ihtiyacı ve atık düşer.', 'İşletmeler ve tüketiciler.', 'Uyum.', 0.5, 1, '—', 'Ambalaj −%15', '—', 'Katı atık azalır', {'dayaniklilik': 2}, {'uzun_vade': 3, 'kaynak': 3}, [dict(op='efficiency', activity='gida_isleme', input='ambalaj', pct=15, delay=1), dict(op='demand', resource='ambalaj', sector='hane', pct=-15, delay=1)]),
  ])
s5['decisions']['isletme'] = dict(prompt='İşletmeler iklim dönüşümünde hangi yolu seçiyor?', governance=gov(['tuketici','uretici'], [], 'tek', ''),
  options=[
   O('k5_i1', 'Düşük karbonlu menü ve tedarik', 'Bitki ağırlıklı menü ve sertifikalı tedarik.', 'Müşteri uyumu.', 'Emisyon ve israf düşer.', 'Hayvancılık talebi azalır.', 'Talep.', 0.3, 0, '—', '—', '—', 'Olumlu', {'dayaniklilik': 2}, {'uzun_vade': 3}, [dict(op='efficiency', activity='gida_isleme', input='hayvansal_urun', pct=8), dict(op='level', activity='hayvancilik', pct=-3)]),
   O('k5_i2', 'Enerji verimli ekipman ve ısı pompası', 'Mutfak ve tesislerde elektrifikasyon.', 'Yatırım.', 'Enerji maliyeti düşer.', 'Şebeke yükü azalır.', 'Finansman.', 1, 1, 'Ekipman', '—', 'Elektrik −%15 (hizmetler)', 'Olumlu', {'dayaniklilik': 2, 'ekonomi': -1}, {'uzun_vade': 3, 'kaynak': 2}, [dict(op='efficiency', activity='gida_hizmetleri', input='elektrik', pct=15, delay=1)], default=True),
   O('k5_i3', 'Organik atığı biyogaza ver', 'Organik atık anlaşmalı tesislere.', 'Lojistik.', 'Atık azalır, enerji üretilir.', 'Atık yönetimine iş.', 'Kapasite.', 0.4, 1, '—', '—', '—', 'Organik atık −%30', {'dayaniklilik': 2}, {'kaynak': 4}, [dict(op='efficiency', activity='gida_hizmetleri', input='organic_waste', pct=30, delay=1), dict(op='efficiency', activity='gida_isleme', input='organic_waste', pct=30, delay=1)]),
   O('k5_i4', 'Değişiklik yapma', 'Mevcut işleyiş sürer.', 'Maliyet yok.', 'Müşteri ve pazar kaybı.', '—', 'Rekabet.', 0, 0, '—', '—', '—', 'Emisyon sürer', {'ekonomi': -1}, {'uzun_vade': -2}, []),
  ])
s5['decisions']['kamu'] = dict(prompt='Kamu iklim dönüşümü için hangi çerçeveyi kuruyor?', governance=gov(R, R, 'uzlasi', 'Ulusal dönüşüm kararı tüm aktörlerle müzakere edilir.'),
  options=[
   O('k5_k1', 'Ulusal emisyon ticaret sistemi', 'Sanayi ve enerjiye karbon fiyatı.', 'Maliyet sanayiye.', 'SKDM maliyeti yurt içinde kalır.', 'Sanayi ve üretici maliyet üstlenir.', 'Rekabet kaygısı.', 0.5, 1, '—', '—', '—', 'CO₂ −%8', {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4, 'ortak_cikar': 3},
     [dict(op='indicator', key='karbon_maliyeti', delta=-2.5, delay=1), dict(op='efficiency', activity='sanayi', input='co2', pct=8, delay=1), dict(op='efficiency', activity='komur_santrali', input='co2', pct=5, delay=1)],
     approval=ap(['uretici'], 'Kamu emisyon ticaret sistemi için üreticilerin görüşünü istiyor.', 'no_effect')),
   O('k5_k2', 'Adil geçiş fonu ve yeşil kredi', 'Madencilik bölgeleri ve KOBİlere destek.', 'Bütçe.', 'Dönüşüm kabulü artar.', 'Tüm aktörlere destek.', 'Bütçe açığı.', 4, 0, 'Bütçe', '—', '—', 'Dolaylı olumlu', {'erisim': 1, 'dayaniklilik': 3, 'ekonomi': -2}, {'ortak_cikar': 4, 'uzun_vade': 4}, [], default=True),
   O('k5_k3', 'Yenilenebilir ihaleleri (YEKA, 2 dönem)', '30 TWh/yıl yeni yenilenebilir.', 'Bütçe ve arazi.', 'İthal yakıt ve emisyon düşer.', 'Üretici ve tedarikçiye iş.', 'Arazi itirazı.', 10, 2, 'Arazi', '+30 TWh', 'Yok', 'Arazi +90 bin ha', {'dayaniklilik': 4, 'ekonomi': -2}, {'uzun_vade': 5},
     [dict(op='new_activity', delay=2, activity=dict(key='yeka', label='YEKA yenilenebilir santralleri', role='uretici', subsector='enerji', sector='enerji', output_resource='elektrik', output=30, renewable=True, inputs={}, land=90, production_cost=1, investment_cost=10, build_periods=2))]),
   O('k5_k4', 'Teşviklerle ihracatçıyı koru (sınır maliyetini bütçeden öde)', 'Karbon maliyeti kamu tarafından üstlenilir.', 'Sanayi rahatlar.', 'Dönüşüm ertelenir; bütçe yükü.', 'Diğer kamu hizmetleri kısılır.', 'Sürdürülemez.', 4, 0, 'Bütçe', '—', '—', 'Emisyon sürer', {'ekonomi': -3, 'dayaniklilik': -2}, {'uzun_vade': -3}, []),
  ])
s5['decisions']['tuketici'] = dict(prompt='Tüketiciler iklim dönüşümüne nasıl katılıyor?', governance=gov(['isletme','kamu'], [], 'tek', ''),
  options=[
   O('k5_c1', 'Toplu taşıma ve bisiklet', 'Hane ulaşımında yakıt %15 azalır.', 'Alışkanlık.', 'Emisyon ve yakıt ithalatı düşer.', 'Kamu altyapısı gerekir.', 'Altyapı.', 0, 0, '—', '—', '—', 'CO₂ −%8 (hane)', {'dayaniklilik': 2}, {'uzun_vade': 3, 'ortak_cikar': 2}, [dict(op='demand', resource='yakit', sector='hane', pct=-15), dict(op='efficiency', activity='hane', input='co2', pct=8)], default=True),
   O('k5_c2', 'Konut yalıtımı ve ısı pompası', 'Gaz talebi %20 azalır, elektrik %5 artar.', 'Yatırım.', 'Fatura ve emisyon düşer.', 'Elektrik talebi artar.', 'Finansman.', 2, 1, '—', '—', 'Elektrik +3 TWh', 'CO₂ −%12 (hane)', {'dayaniklilik': 3, 'ekonomi': -1}, {'uzun_vade': 4},
     [dict(op='demand', resource='dogalgaz', sector='hane', pct=-20, delay=1), dict(op='demand', resource='elektrik', sector='hane', pct=5, delay=1), dict(op='efficiency', activity='hane', input='co2', pct=12, delay=1)]),
   O('k5_c3', 'Sürdürülebilir tüketim ve sıfır atık', 'Ambalaj ve atık %20 azalır.', 'Davranış değişikliği.', 'Katı atık düşer, geri kazanım artar.', 'İşletmeler uyum sağlar.', 'Süreklilik.', 0, 0, '—', '—', '—', 'Katı atık −%20', {'dayaniklilik': 2}, {'kaynak': 4}, [dict(op='efficiency', activity='hane', input='solid_waste', pct=20), dict(op='demand', resource='ambalaj', sector='hane', pct=-20)]),
   O('k5_c4', 'Maliyet artışına karşı çık', 'Dönüşüm maliyetlerine itiraz.', 'Kısa vadede fatura korunur.', 'Dönüşüm yavaşlar.', 'Kamu kararları zorlaşır.', '—', 0, 0, '—', '—', '—', 'Emisyon sürer', {'erisim': 1, 'dayaniklilik': -2}, {'uzun_vade': -2}, []),
  ])
stages.append(s5)

stages.append(dict(key='son', title='Sonuç ve değerlendirme', type='final',
  public_text='Beş dönem tamamlandı. Göstergeler başlangıçla karşılaştırılıyor: enerji, su ve gıda güvenliği, dışa bağımlılık, emisyonlar ve istikrar. Her aktörün alt sektör önerileri, ortak kararları ve nihai kararları ayrı ayrı raporlanır.'))

for st in stages:
  for r, d in (st.get('decisions') or {}).items():
    for o in d['options']:
      o.setdefault('approval', None)

# Kamu 11 ve Tedarikçi 12 alt sektörle ana aktör başına 10 katılımcı sınırını aşar. Katılımcısı olmayacak alt sektörler
# en yakın alt sektörün temsiline verilir; böylece her alt sektörün sesi ortak karara katılır.
for _r, _a, _b in [('kamu', 'denetim', 'lisans'), ('tedarikci', 'sebeke_ekipman', 'enerji_yakit'), ('tedarikci', 'su_altyapi', 'makine_bakim')]:
  next(x for x in subsectors[_r] if x['key'] == _a)['represented_by'] = _b
sc = dict(
  title='Kırılgan Zincir: Ülke, Kaynak, Gıda ve İklim (Konferans)',
  purpose='Üretim, enerji, su, gıda, lojistik, tüketim, çevre ve ekonominin birbirine bağımlılığını; alt sektör müzakeresi, ortak karar ve aktörler arası onay süreçleriyle deneyimlemek.',
  intro='Beş ana aktör, her birinde 10 aktif katılımcı ve alt sektör temsilcileri. Seyirciler süreci büyük ekrandan izler.',
  roles={
    'uretici': dict(name='Üretici', responsibilities='Enerji, tarım, hayvancılık, madencilik, sanayi, ambalaj ve atık yönetimi.'),
    'tedarikci': dict(name='Tedarikçi', responsibilities='Enerji ve yakıt, hammadde ve girdi tedariki, depolama, soğuk zincir, taşımacılık ve altyapı.'),
    'isletme': dict(name='Gıda İşletmesi', responsibilities='Gıda üretim tesisleri, restoran, toplu yemek, otel, fırın, perakende ve küçük işletmeler.'),
    'kamu': dict(name='Kamu', responsibilities='Enerji, tarım, gıda güvenliği, çevre, su, ticaret, düzenleme, izin, denetim, kriz yönetimi ve sosyal destek.'),
    'tuketici': dict(name='Tüketici', responsibilities='Hane halkları ve farklı gelir, yerleşim ve savunuculuk temsilcileri.')},
  scoring=dict(indicators=[dict(key='arz', label='Gıda arzı', initial=62, weight=1), dict(key='erisim', label='Gıdaya erişim', initial=66, weight=1),
               dict(key='ekonomi', label='Ekonomik denge', initial=64, weight=1), dict(key='sureklilik', label='Üretim ve tedarik sürekliliği', initial=68, weight=1),
               dict(key='dayaniklilik', label='Sistem dayanıklılığı', initial=58, weight=1)],
               criteria=[dict(key='ortak_cikar', label='Ortak çıkarı gözetme', weight=1.5), dict(key='isbirligi', label='Diğer paydaşlarla iş birliği', weight=1.2),
               dict(key='kriz_yonetimi', label='Kriz yönetimi', weight=1), dict(key='kaynak', label='Kaynakların sorumlu kullanımı', weight=1),
               dict(key='uzun_vade', label='Uzun vadeli düşünme', weight=1), dict(key='diger_etki', label='Kararların diğer gruplara etkisi', weight=1)]),
  settings=dict(default_duration_sec=900, approval_duration_sec=180, timeout_behavior='default_option', approval_timeout_behavior='reject', auto_close_on_timeout=False),
  organization=dict(enabled=True, consensus_ratio=0.5, max_active_per_role=10, subsectors=subsectors),
  leadership=leadership,
  economy=dict(reference_year=2023,
    note='Hibrit ülke: Türkiye 2023 verilerinden hareketle kurulmuştur. Kaynak belirtilen değerler gerçek veridir; "varsayım" işaretli değerler simülasyon amaçlıdır ve doğrulanmış veri değildir. Birimler dönem (yıl) başınadır; parasal değerler simülasyon birimidir.',
    resources=[dict(key=k, label=l, unit=u) for k, l, u in resources],
    indicators=indicators, activities=activities,
    demand=[dict(resource=r, sector=s, amount=a) for r, s, a in demand],
    imports=imports, exports=exports, storage={}, import_prices=import_prices, food_price_elasticity=2,
    sources=[dict(label='TÜİK, Adrese Dayalı Nüfus Kayıt Sistemi 2023'), dict(label='Ember, Türkiye Elektrik Görünümü 2024', url='https://ember-energy.org/tr/analizler/turkiye-elektrik-gorunumu-2024/'),
             dict(label='TÜİK, Sera Gazı Emisyon İstatistikleri 2023'), dict(label='BOTAŞ / TRT Haber: 2023 doğal gaz arzı'), dict(label='DSİ: kullanılabilir su potansiyeli 112 milyar m³'),
             dict(label='TÜİK Aile yapısı 2023: ortalama hane büyüklüğü 3,0 (Hürriyet Daily News)')]),
  stages=stages,
)
out = os.path.join(os.path.dirname(__file__), 'konferans-kurgu.json')
json.dump(sc, open(out, 'w'), ensure_ascii=False, indent=1)
print('yazıldı', out, sum(len(d['options']) for s in stages for d in (s.get('decisions') or {}).values()), 'seçenek')
