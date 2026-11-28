# Koç Analiz Raporu (uygulama içi) — tasarım

**Durum:** Taslak, kullanıcı onayı bekliyor (2026-11-28).
**Referans çıktı:** `~/Downloads/Konsept_Akademi_Koc_Analiz_Raporu.pdf` (67 sayfa, 16.11.2026). Kurumun gönderdiği Excel'den uygulama dışında üretilmişti.
**Referans veri:** `~/Downloads/Konsept_Akademi_Ogrenci_Bazli_TYT_Deneme_Verileri.xlsx`. Her sayfa bir öğrenci (51 sayfa), her satır bir deneme. Kolonlar: `Deneme Tarihi`, `Deneme Adı`, `<Ders> D/Y/B/N` × 10 alt ders + `Toplam D/Y/B/N`.

## Niyet
Eda bu raporu şimdiye kadar uygulama dışında, Excel'den ürettirdi. Bundan sonra rapor **Netlik'in içinden** üretilecek:
- **Öğrenci bazında:** profilden tek öğrenci raporu (2 sayfa, konu verisi varsa 3 sayfa).
- **Kurum bazında:** sınıf özeti + her öğrencinin sayfaları, tek PDF.

Kullanıcının kararı (2026-11-28): **iki veri kaynağına birden hazırlık yapılacak.**
1. Kurumdan **Excel gelmeye devam edecek.** Excel içe aktarılabilmeli.
2. Uygulamaya **elle girilmiş mevcut denemeler** de rapora girecek.

Bir denemede karne konu verisi varsa (`mock_exam_topic_results`), analiz konu seviyesine iner ve karne buna göre derinleşir.

## Bugünkü durum (2026-11-28, canlı DB)
- 24 öğrenci; 15'inin denemesi var. 72 deneme (70 TYT), 627 alt ders satırı, 153 konu satırı. Excel'de 51 öğrenci var. **Kurum raporu ancak içe aktarmadan sonra dolu olur.**
- Excel kolonları `exam_subjects` TYT kataloğuyla birebir örtüşür. Eşleme: Türkçe, Matematik-1, Geometri, Tarih-1, Coğrafya-1, Felsefe, Din Kültürü, Fizik, Kimya, Biyoloji.
- Deneme adı öğrenci başına serbest metin. Aynı gün aynı denemenin üç yazımı var ("hız ve renk", "hız renk", "hız ve  renk"). **"Kurumun ortak denemesi" kavramı yok.** Katılım ("8/9 · girmedi 27.09"), aynı yayın karşılaştırması ve sınıf içi sıra bu kavrama dayanır.
- Yazdırma altyapısı hazır: `window.print()` + `@media print` (Program, Tercih, Ek Yerleştirme). Yeni PDF kütüphanesi gerekmez.
- Kayıt yolu hazır: `save_exam_report(jsonb)` atomik RPC'si sections, subject_results ve topic_results'ı upsert eder.

## Hedefler
- G1. Referans PDF'in bütün bölümleri uygulama verisinden üretilir. Sınıf özeti tablosu, öğrenci sayfa 1 (durum fotoğrafı) ve sayfa 2 (ders analizi ve eylem planı) dahil.
- G2. Tek öğrenci ve tüm kurum için aynı motor ve aynı bileşenler kullanılır. Kurum raporu, öğrenci sayfalarının arka arkaya basılmasıdır.
- G3. Excel içe aktarma tekrar tekrar güvenle çalışır. Aynı dosyayı iki kez yüklemek çift kayıt üretmez.
- G4. Konu verisi olan öğrencide 3. sayfa eklenir: karne konusu kayıp sıralaması, öncelik matrisi, müfredat konusuna yansıma.
- G5. Katılım ve "girmedi" bilgisi kurum denemesi takviminden gelir, tahmin edilmez.

## Kapsam dışı
- Sunucuda PDF üretimi (Edge Function, headless Chrome). PDF'i tarayıcının "PDF olarak kaydet" seçeneği üretir.
- Raporu veliye veya portala otomatik göndermek. Sonraki bir iş olabilir.
- PDF'ten veya ekran görüntüsünden veri okumak. Karne kuralı aynı: "sonra".
- Excel'den konu verisi almak. Excel'de konu yok; konu derinliği yalnız uygulamaya girilen karnelerden gelir.
- Gerçek 500'lük LGS puanı. Kural değişmedi; LGS'te `weightedNet()` kullanılır ve "LGS puanı değildir" yazılır.

## İstenmeyen sonuçlar (çalışsa bile başarısızlık sayılır)
- Excel'in **N** kolonu ders netini ezmez. D/Y esastır, net DB'de generated column olarak hesaplanır. N uyuşmazsa yalnız uyarı çıkar. Bu, referans PDF'teki "Veri kontrolü" davranışının aynısıdır.
- İçe aktarma mevcut, elle girilmiş bir denemeyi sessizce silmez veya ezmez.
- Konu verisi olmayan öğrenci için boş 3. sayfa basılmaz.
- Önerilen hedef **kaydedilmez**. Raporda "(önerilen)" diye etiketlenir; koç kaydedene kadar yalnız gösterilir.
- Ders adı listesi koda gömülmez. Testler `exam_subjects` katalogundan, `sort_order` sırasıyla gelir (CLAUDE.md tuzağı).

## Yaklaşımlar (değerlendirilen)
| | Ne | Neden seçilmedi / seçildi |
|---|---|---|
| **A ✅** | Uygulama içi rapor + Excel içe aktarma + kurum denemesi tablosu | Kullanıcı iki kaynağı da istedi. Katılım ancak ortak deneme kavramıyla doğru hesaplanır. |
| B | Yalnız uygulama içi rapor; katılım, deneme adlarının bulanık eşleşmesinden tahmin edilir | Veri eksik kalır, katılım yanlış çıkar. |
| C | Kurum denemesi için toplu giriş ızgarası (öğrenci × alt ders) | Ertelendi. Excel geldikçe gereksiz. Kurum denemesi tablosu sayesinde sonradan kolayca eklenir. |
| — | Sunucuda PDF üretimi | Tarayıcıdan yazdırma aynı PDF'i altyapısız verir. |

## Tasarım

### 1. Veri modeli (şema değişikliği; SQL'i kullanıcı çalıştırır, idempotent)
```sql
create table if not exists institution_exams (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  exam_type text not null check (exam_type in ('TYT','AYT','LGS')),
  name text not null,                 -- görünen ad: "Hız ve Renk TYT-1"
  publisher text,
  exam_date date not null,
  aliases text[] not null default '{}', -- Excel/serbest metin yazımları, normalize edilmiş
  created_at timestamptz not null default now(),
  unique (institution_id, exam_type, exam_date, name)
);
alter table mock_exams add column if not exists institution_exam_id uuid references institution_exams(id) on delete set null;
create unique index if not exists mock_exams_student_inst_exam_uq
  on mock_exams(student_id, institution_exam_id) where institution_exam_id is not null;   -- alter'ın ALTINDA
alter table students add column if not exists import_aliases text[] not null default '{}';
```
- RLS: `institution_exams` okuma `exams.view`, yazma `exams.manage`, ikisi de kurum üyeliğiyle sınırlı. `students` politikalarındaki desen kullanılır.
- `save_exam_report` payload'ına isteğe bağlı `institution_exam_id` eklenir. Gelmezse mevcut davranış değişmez.
- Doğrulama: Docker'da **eski şema → yeni → yeni** (CLAUDE.md). `npm run test:types`, `verify:schema`.

### 2. Saf motor: `src/lib/coachReportCore.ts`
Supabase import etmez (`report360Core` deseni). Mevcut `calcNet`, `calculateLinearRegression`, `weightedNet` ve `getMaxNetForExamType` yeniden kullanılır.

**Girdi:**
- öğrenciler: ad, sınıf, hedef
- dönem: `from`, `to`, `exam_type`
- kurum denemeleri
- her öğrencinin denemeleri: alt ders D/Y/B, isteğe bağlı konu sonuçları
- `exam_subjects` katalogu
- rapor tarihi

**Çıktı:** `ClassReport { summary, students: StudentReport[], excluded[] }`

Self-test: `scripts/coachReport.selftest.ts` → `npm run test:coach-report`. Referans PDF'ten iki öğrencinin sayıları sabit girdi olarak kullanılır:
- Örnek Öğrenci A: son 59,75; ort 48,28; son 3 ort 53,17; Δ +7,82; std ±8,9; boş %28; yanlış %30
- Örnek Öğrenci B

**Metrikler.** Eşikler tek bir `COACH_REPORT_THRESHOLDS` sabitinde durur. Değerler referans PDF'le tutarlı seçildi; koç sonra ayarlayabilir.

| Metrik | Tanım |
|---|---|
| Son / Zirve / Dönem ort. | Dönemdeki denemelerin toplam neti |
| Son 3 ort. & gidişat | Son 3 denemenin ortalaması − öncekilerin ortalaması. 3'ten az deneme varsa son 1 ile önceki karşılaştırılır |
| Katılım | Öğrencinin bağlı olduğu kurum denemesi sayısı / dönemdeki kurum denemesi sayısı. Girilmeyenler tarihleriyle listelenir. Hiç kurum denemesi yoksa "–" yazılır, sinyal "veri yok" olur |
| Hedef | `students.target_net_*`. Yoksa önerilen hedef = `min(maxNet, ceil(zirve/5)*5 + 10)` ve "*" / "(önerilen)" etiketi |
| Hedefe mesafe | Hedef − dönem ortalaması; ayrıca son denemeye göre |

**Altı sinyal** (iyi / dikkat / risk; kırmızı sayısı = Risk kolonu):

| Sinyal | Ölçüm | İyi | Dikkat | Risk |
|---|---|---|---|---|
| Süreklilik | katılım % | ≥ 90 | 70–90 | < 70 |
| Gidişat | son 3 − önceki ort. | ≥ +2 | −2…+2 ve hafif düşüş | ≤ −5 |
| İstikrar | net standart sapması | ≤ 6 | 6–10 | > 10 |
| Sınıf içi konum | dönem ort. sırası | ilk üçte bir | orta | son üçte bir |
| Sınav disiplini | son denemede boş % | ≤ 15 | 15–35 | > 35 |
| Doğruluk | Y / (D+Y), dönem | ≤ 15 | 15–25 | > 25 |

**Profil (2×2).**
- Seviye skoru: kurum içi dönem ortalaması yüzdelik sırası (0–100).
- İstikrar skoru: `clamp(100 − 4·std, 0, 100)`.
- Eşik 50 / 50. Dört kadran: "İstikrarlı Yüksek Performans" (Yıldız), "Yüksek · Dalgalı", "İstikrarlı · Tavanı Yükseltilmeli", "Temel İnşa Aşaması".
- 3'ten az denemesi olan öğrenci "Başlangıç" profilini alır ve **tek sayfalık başlangıç raporu** basılır (referans PDF'teki gibi).

**Sayfa 2 hesapları:**
- Test × deneme ısı haritası: hücrede alt ders neti, renk verime göre (net/soru: negatif, düşük, orta, iyi, çok iyi). Ortalama ve verim kolonları var.
- Son deneme D/Y/B çubukları: test grubu (`section_name`) bazında.
- Net kazanım haritası: grup ortalaması + hedef için artış.
- "Hedefe ders bazında yol": toplam açık, grupların boşluğuna (`soru − ort`) orantılı dağıtılır.
- Hedef merdiveni: son 3 ortalamasından hedefe dört eşit basamak (D1–2, D3–4, D5–6, D7–8).
- Görüşme gündemi ve 4 haftalık aksiyon planı: şablon cümleler. Sinyallerden ve verimi en düşük iki gruptan doldurulur, ayrı fonksiyonda tutulur.

**Sayfa 3 — konu derinliği.** Yalnız dönemde `mock_exam_topic_results` olan öğrencide basılır. `report360Core`'daki B3 öncelik matrisi ve B4 net kaybı Pareto hesapları **yeniden kullanılır**, kopyalanmaz. İçerik:
- karne konusu bazında kayıp (ilk 10 + "Diğer N")
- öncelik matrisi (HEMEN ÇALIŞ / KORU / HIZLI KAZANIM / SONRA)
- birincil `exam_topic_links` üzerinden müfredat konusunun koç durumu
- aksiyon planının 2. ve 3. haftası test adı yerine **somut konu adlarıyla** dolar

Sayfa 3 başlığında, kaç denemenin konu verisi olduğu yazar ("9 denemenin 4'ünde konu verisi var").

**Sınıf özeti.** Her öğrenci için bir satır: #, öğrenci, deneme (katılım), son, ort., zirve, hedef, gidişat, 6 sinyal noktası, risk, profil, sayfa. Üst KPI'lar: öğrenci sayısı, sınıf ortalaması, sınıf son deneme ortalaması, yakın takip (≥ 3 risk), rapor dışı (dönemde denemesi olmayan). Sıralama ada göre; risk sırasına göre sıralama da seçilebilir.

### 3. Yükleyici: `src/lib/coachReport.ts`
- `exams.view` yetkisi altında kurumun öğrencilerini, dönemdeki denemeleri ve alt ders/konu sonuçlarını okur.
- Okuma **sayfalı** yapılır (`count` + `.range()` + `.order('id')`; 1000 satır sınırı). ID listeleri 200'lük parçalara bölünür. `report360.ts`'te zaten olan yardımcılar kullanılır.

### 4. Ekranlar
**a) Öğrenci raporu.** Öğrenci profiline "Koç Raporu" sekmesi (`?tab=koc-raporu`). Sekmede dönem seçici ve sınav türü (`gradeCurriculum()` ile) var, bir de "Yazdır / PDF" düğmesi. Ekranda gösterilen sayfa, basılan sayfayla aynıdır.

**b) Kurum raporu.** `/raporlar/kurum`; Raporlar sayfasından bağlantıyla açılır.
- Seçiciler: kurum (`AccessContext`), sınav türü, dönem.
- Varsayılan dönem: içinde bulunulan dönem. Güz = Eylül–Ocak, Bahar = Şubat–Haziran.
- Ekranda sınıf özeti görünür. "Tümünü yazdır" özet + bütün öğrenci sayfalarını tek bir yazdırma işine verir.
- Özetteki satıra tıklamak öğrenci sayfasına kaydırır. Yazdırılan PDF'te de çalışan bir iç bağlantıdır (`<a href="#ogr-…">`).

**c) Yazdırma.**
- `@page { size: A4 landscape }`, her rapor sayfası `break-after: page`.
- Grafikler satır içi SVG; kütüphane yok.
- Renkler sabit hex. Karanlık temada da baskı beyaz zemin verir, portal sayfalarındaki kural geçerli.
- Başlıkta kurum adı ve baş harfi kutusu. Logo yüklemek kapsam dışı.

### 5. Excel içe aktarma
Ekran: `/denemeler/ice-aktar` (yetki `exams.manage`).
- Ayrıştırma tarayıcıda yapılır. **SheetJS** yalnız bu sayfada `import()` ile tembel yüklenir. Builder kararı: cdn.sheetjs.com tarball'u, sabit sürüm.

**Akış (her adım önizleme; DB'ye son adımda yazılır):**
1. **Dosya ve sınav türü.** Başlık satırı `exam_subjects` etiketleriyle eşlenir. Eşlenmeyen kolon varsa içe aktarma durur ve kolonun adını gösterir. "Din" → "Din Kültürü", "Matematik" → "Matematik-1", "Tarih" → "Tarih-1", "Coğrafya" → "Coğrafya-1" eşlemeleri küçük bir başlık sözlüğünde durur; bu sözlük katalog değil, Excel başlık yazımıdır.
2. **Öğrenci eşleme.** Sayfa adı, Türkçe-duyarsız normalize edilerek `full_name` ve `import_aliases` ile eşlenir. Eşleşmeyen sayfa için seçenekler: mevcut öğrenciyi seç, yeni öğrenci oluştur ya da atla. Seçim `import_aliases`'a yazılır; bir sonraki ay otomatik eşleşir. Yeni öğrenci oluşturma mevcut öğrenci ekleme yolunu kullanır; sınıf alanı zorunlu.
3. **Deneme eşleme.** Satırlar normalize edilmiş adla gruplanır. Her grup için iki seçenek var: mevcut bir `institution_exams` kaydını seç (ad, alias ya da tarih ±3 gün önerilir) ya da yenisini oluştur. **Excel'de tarihi boş satır olabilir**; grubun tarihi bir kez girilir, aynı denemenin tüm öğrencilerine uygulanır. Tarihsiz grup kaydedilemez. Seçilen yazım `aliases`'a eklenir.
4. **Çakışma ve kontrol.** Her (öğrenci, kurum denemesi) için:
   - kayıt yoksa → **yeni**
   - aynı kurum denemesine bağlı kayıt varsa → **güncelle**. D/Y/B değişmişse fark gösterilir; değişmemişse **atla**.
   - aynı öğrencide aynı gün bağlanmamış elle girilmiş deneme varsa → **çakışma**. Koç "bağla ve Excel'le güncelle" ya da "elle gireni koru" seçer; varsayılan **koru**.

   Uyarılar: Excel N ≠ D − Y/ceza; D+Y+B ≠ soru sayısı; negatif sayı (bu satır engellenir).
5. **Kaydet.** Her deneme için `save_exam_report` çağrılır (`institution_exam_id` ile; sections, alt ders sonuçlarından toplanır). İlerleme çubuğu gösterilir. Hata veren satırlar listelenir; diğerleri kaydedilmiş kalır. Tekrar çalıştırmak güvenlidir (G3).

### 6. Mevcut denemeleri bağlama
Kurum denemeleri ekranı: `/denemeler/kurum`.
- Kurum denemeleri listelenir, eklenir ve düzenlenir.
- **"Bağlanmamış denemeler"** bölümü, elle girilmiş denemeleri gruplar halinde önerir: aynı tarih ±3 gün + normalize edilmiş ad/yayın benzerliği. Koç onaylar; seçilen kayıtların `institution_exam_id` alanı doldurulur.
- Deneme Girişi formuna isteğe bağlı bir "Kurum denemesi" seçici eklenir. Seçilirse ad, yayın ve tarih ondan dolar. Böylece yeni girişler en baştan bağlı olur.

## Revizyon 1 — eğitim/koçluk değerlendirmesi (2026-11-28)
Bu bölüm yukarıdakiyle çeliştiği yerde **önceliklidir**. Gerekçeler sohbet kaydında; burada yalnız kararlar var.

### R1.1 Üç okuyucu, üç çıktı
| Çıktı | Okuyan | İçerik | İçermez |
|---|---|---|---|
| **Koç raporu** | koç, kurum yönetimi | Bütün sayfalar, sınıf özeti, takip önceliği, profil | — |
| **Öğrenci karnesi** (1 sayfa) | öğrenci | Kendi gelişimi, 2 güçlü yön, en çok 2 odak, birlikte yazılan plan, sonraki adım | sınıf sırası, başka öğrenci, profil etiketi, "risk" kelimesi |
| **Veli özeti** (1 sayfa / WhatsApp metni) | veli | Gidişat (kendi geçmişine göre), katılım, program tamamlama, evde nasıl destek olunur | sınıf sırası, ders ders net tablosu, etiket |

- Sınıf özeti yalnız koç çıktısında yer alır (KVKK: veliye ve öğrenciye başka öğrencinin adı gitmez).
- Veli özeti mevcut `parentSummaryCore` desenini kullanır, kopyalamaz.

### R1.2 Dil ve etiketler
- "Risk" kolonu → **"Takip önceliği"** (Yüksek / Orta / Düşük). Sinyal rozetleri: İyi / Dikkat / **Öncelik**.
- Profil etiketleri **kişiyi değil bu dönemki durumu** anlatır ve "bu dönem" önekiyle yazılır. Yalnız koç raporunda görünür. "Temel İnşa Aşaması" → "Bu dönem: temel güçlendirme".
- Teşhis cümlesi daima **güçlü yönle** başlar, sonra en çok 2 odak verir.

### R1.3 Deneme zorluğu düzeltmesi (göreli performans)
Yayınların zorluğu farklı, ham net gidişatı yanıltır. Kurum denemesine bağlı her denemede şu değer hesaplanır:
- **Kurum ortalamasına göre fark** = öğrenci neti − o kurum denemesine giren **aynı sınıf grubundaki** öğrencilerin ortalaması. En az 5 öğrenci girdiyse hesaplanır, aksi halde "–".
- Grafikte ham net çizgisinin altında küçük bir "kuruma göre ±" şeridi olur. Gidişat sinyali, mümkünse göreli farkın eğiliminden hesaplanır; değilse ham netten, "yayın farkı düzeltilmedi" notuyla.
- 4'ten az deneme varsa istikrar ve gidişat sinyalleri "az veri" olur, renk almaz.

### R1.4 Sınıf grubu (kohort)
Sınıf içi konum, seviye skoru ve göreli fark **aynı sınıf grubunda** hesaplanır: 9-10 / 11 / 12 + Mezun / LGS. Canlıda 12. Sınıf 13, Mezun 7, 11. Sınıf 2, 10. Sınıf 1 öğrenci var; 11. sınıf öğrencisini 12'lerle sıralamak haksız. Grupta 5'ten az öğrenci varsa konum gösterilmez.

### R1.5 Süreç verisi (yalnız sonuç değil)
Sayfa 1'e **"Çalışma süreci"** şeridi eklenir. Veri zaten var: `weekly_tasks` canlıda 2.049 satır, `coach_decisions` 184 satır.
- Program tamamlama, son 4 hafta ve önceki 4 haftaya göre değişim (`report360Core` K0 metriği yeniden kullanılır)
- Ödev doğruluğu (sonucu girilmiş görevler)
- Geciken görev sayısı (`overdueTasks.ts`)
- Devamsızlık, dönem içinde (`attendance_records`; boşsa satır gizlenir)
- Teşhis, sonuç ile süreç arasındaki ilişkiyi tek cümleyle kurar. Örnek: "Program tamamlama %45 → netler yatay; önce ritim."

### R1.6 Cevaplama stratejisi (iki sinyal birleşir)
"Sınav disiplini (boş %)" ve "Doğruluk (yanlış %)" tek sinyalde birleşir: **Cevaplama stratejisi**. Bunun için `report360Core` B5 hata profili kadranı kullanılır:
- Sağlam
- Riskli işaretleme (yanlış yüksek)
- Fazla temkinli (boş yüksek, yanlış düşük; "eleyebildiğin soruda işaretle" önerisi)
- Konu eksiği (ikisi de yüksek)

Gerekçe: yüksek boş oranı ile düşük yanlış oranı bir arada bilinçli temkin olabilir. Bunları ayrı ayrı cezalandırmak çelişkili mesaj verir. Sinyal sayısı 6'dan **5'e** iner. Yanlış nedeni verisi (R4 `buildErrorReasonAnalysis`) varsa öneri ona göre seçilir.

### R1.7 Hedef
- Öncelik sırası: koçun kaydettiği hedef → öğrencinin tercih listesindeki hedef programdan türetilen net (sonraki iş, şimdilik yok) → önerilen hedef.
- Önerilen hedefin iki katmanı var:
  - **Dönem sonu hedefi:** `ceil(zirve/5)*5 + 10`
  - **Bir sonraki 2 deneme hedefi:** son 3 ortalaması + 3 net
- Öğrenci karnesinde yalnız ikincisi görünür; ulaşılabilir kısa hedef motivasyonu korur.
- "Hedef merdiveni" basamakları tarihlendirilir (kurum takviminde sonraki denemeler varsa onların adlarıyla).

### R1.8 Plan kapalı döngü olur (en önemli ekleme)
Şablon aksiyon planı 36 öğrencide aynı cümleleri üretiyordu. Yeni akış:
1. Motor **öneri** üretir: en çok 2 odak + gerekçe + konu verisi varsa somut konular.
2. Koç görüşmede öğrenciyle **birlikte düzenler**: odak, haftalık ölçülebilir eylem, öğrencinin kendi cümlesi ("Ben … yapacağım").
3. Kaydedilir: yeni tablo `coach_plans (id, student_id, institution_id, created_by, created_at, period_from, period_to, focus jsonb, student_commitment text, review jsonb)`. Eylemler isteğe bağlı olarak mevcut `AddToProgramPopover` ile haftalık programa düşer.
4. **Bir sonraki raporun ilk kartı "Geçen planın sonucu" olur:** her odak için önce/sonra (ders verimi veya konu başarısı) + programdaki ilgili görevlerin tamamlanma oranı. Koç "tuttu / kısmen / tutmadı" diye işaretler.
5. Plan kaydedilmemişse öneri basılır, üzerinde "taslak — görüşmede birlikte tamamlanacak" yazar.

### R1.9 Görüşme gündemi
- Sabit iki soru: (1) "Son denemede seni en çok ne zorladı?" (öğrencinin kendi değerlendirmesi) ve (2) uyku/motivasyon/kaygı kontrolü ("Bu dönem kendini nasıl hissediyorsun?").
- Girilmeyen deneme sorusu yargısız sorulur: "27.09'da neler oldu, bir dahaki denemeye engel var mı?"
- Gündem en çok 4 madde.

### R1.10 Sıklık ve zamanlama
- Varsayılan rapor dönemi **son 4 hafta + dönem başından bugüne kıyas**. Önerilen ritim: ayda bir, görüşmeden önce. Her denemeden sonra rapor üretmek gürültüyü sinyal gibi gösterir; ekranda öneri olarak yazar.
- Sınava kalan hafta, başlıkta (`exam_calendar`) görünür. 12. sınıf ve Mezunlarda eylem önerileri sınava kalan süreye göre seçilir (≤ 12 hafta: yeni konu yerine tekrar ve deneme).

### R1.11 Çıkarılan / sadeleşen
- "Net kazanım haritası" ile "Hedefe ders bazında yol" **birleşir**: tek tablo ve yanında tek çubuk.
- Sınıf özetindeki "Veri kontrolü" kolonu yalnız içe aktarma uyarısı **kaydedildiyse** görünür. Varsayılan: içe aktarmada gösterilir, rapora taşınmaz.
- Profil 2×2 grafiği koç raporunda kalır, öğrenci ve veli çıktısından çıkar.

### R1.12 Faz değişikliği
- F3: koç raporu sayfa 1–2 + süreç şeridi + cevaplama stratejisi.
- **F3b (yeni):** öğrenci karnesi + veli özeti.
- **F5b (yeni):** `coach_plans` (şema) + plan düzenleme + "Geçen planın sonucu" kartı.
- Göreli performans (R1.3), F5'ten sonra devreye girer. Kurum denemesi bağlantısı olmadan "–" görünür.

## Fazlar (sıra = bağımlılık)
| Faz | İçerik | Şema |
|---|---|---|
| F1 | Şema (§1) + tipler + `save_exam_report` uzantısı | ✅ |
| F2 | `coachReportCore` + self-test + yükleyici | — |
| F3 | Öğrenci raporu sekmesi + yazdırma (sayfa 1–2, başlangıç raporu) | — |
| F4 | Kurum raporu ekranı (özet + toplu yazdırma) | — |
| F5 | Kurum denemeleri ekranı + mevcut denemeleri bağlama + Deneme Girişi seçici | — |
| F6 | Excel içe aktarma | — |
| F7 | Sayfa 3: konu derinliği | — |
| F8 | Yardım kartı + sürüm notu + canlı doğrulama: Excel'i önce test kurumunda, sonra kullanıcı onayıyla Konsept'te | — |

F2–F4 kurum denemesi olmadan da çalışır; katılım "–" görünür. F5 ve F6'dan sonra katılım dolar.

## Doğrulama
- `npm run build`, `test:types`, `test:coach-report`, `test:exam-report`, `lint` (yeni uyarı yok), `verify:schema`.
- Motor self-test'i referans PDF'in Örnek Öğrenci A ve Örnek Öğrenci B sayılarını yeniden üretir.
- İçe aktarma: aynı Excel art arda iki kez yüklenir, ikinci yüklemede 0 yeni ve 0 güncelleme çıkmalı. Canlı test kuralı geçerli: test verisi yalnız onaylı öğrenciye yazılır, bitince silinir.
- Yazdırma: Chrome'da "PDF olarak kaydet". Her öğrenci tam 2 sayfa (konu varsa 3, başlangıç raporunda 1). Taşan sayfa olmamalı.

## Builder'a kalanlar
- Isı haritası renk tonları ve tipografi (referans PDF'e yakın; proje tokenları ekranda, sabit hex baskıda).
- Teşhis ve aksiyon cümlelerinin tam metni. Kalıp referans PDF'teki gibi; Türkçe, kısa, sayılarla.
- Normalize fonksiyonu: mevcut `turkishSearch.ts` yardımcısı kullanılır.

## Benim kararlarım (kullanıcı kontrol etsin)
1. Sinyal eşikleri ve profil formülleri yukarıdaki tablodaki gibi. Referans PDF'in sonuçlarıyla tutarlı, tek sabitte duruyor.
2. Önerilen hedef formülü: `ceil(zirve/5)*5 + 10`. PDF'teki değerlerin hemen hepsini veriyor.
3. Excel'deki N kolonu kaydedilmez, yalnız kontrol için kullanılır.
4. Çakışmada varsayılan "elle gireni koru".
5. Toplu giriş ızgarası (yaklaşım C) bu işe dahil değil.
