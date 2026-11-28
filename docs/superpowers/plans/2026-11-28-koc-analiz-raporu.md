# Koç Analiz Raporu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Konsept Akademi'nin Excel'den ürettirilen "Koç Analiz Raporu"nu Netlik içinden üretmek. Kapsam: öğrenci ve kurum bazında rapor, öğrenci karnesi ve veli özeti, Excel içe aktarma, kurum denemeleri, kapalı döngü koç planı.

**Architecture:** Hesaplamalar saf bir motorda (`coachReportCore.ts`, Supabase import etmez, self-test'li), okumalar yükleyicide (`coachReport.ts`). Sayfalar React bileşenleri; PDF tarayıcının yazdırma işinden çıkar (`@media print`, A4 yatay). Ortak deneme kavramı yeni `institution_exams` tablosuyla gelir, koç planı `coach_plans` tablosuyla. Konu derinliği ve süreç verisi mevcut `loadReport360Data` / `buildReport360` çıktısından alınır, kopyalanmaz.

**Tech Stack:** Vite + React 19 + TypeScript, Supabase (PostgREST + plpgsql RPC), `tsx` self-test script'leri, SheetJS (yalnız içe aktarma sayfasında tembel yüklenir).

**Spec:** `docs/superpowers/specs/2026-11-28-koc-analiz-raporu-design.md`. **Revizyon 1** bölümü önceliklidir.

## Global Constraints
- Tüm UI metni Türkçe. Sayılar `tr-TR` biçiminde, net en çok 2 hane; mevcut `formatNetTr` kullanılır.
- Ders/test adı koda gömülmez. Testler `exam_subjects` katalogundan (`exam_type`, `sort_order`), gruplar `section_name`'den gelir.
- LGS'te net yerine `weightedNet()`; her LGS sayısının yanında "LGS puanı değildir". Asla "puan" denmez.
- Öğrenci karnesi ve veli özetinde: sınıf sırası, başka öğrenci adı, profil etiketi ve "risk" kelimesi **yok**.
- Koç raporunda "Risk" değil **"Takip önceliği"**; sinyal seviyeleri `iyi | dikkat | oncelik | az_veri`.
- Önerilen hedef **kaydedilmez**, "(önerilen)" etiketiyle gösterilir.
- Excel'in N kolonu kaydedilmez. D/Y/B esastır; net DB'de generated column.
- Şema değişikliği `supabase/schema.sql`'e **ve** teslim dosyası `supabase/2026-11-28-koc-raporu.sql`'e yazılır. Kurallar:
  - idempotent olmalı
  - `$fn$` kullanılır, `$$` kullanılmaz
  - var olan tabloya eklenen kolon `alter … add column if not exists` ile eklenir, o kolonun indeksi bu satırın altında durur
  - yeni fonksiyonlar `revoke all … from public, anon, authenticated` ile kapatılır
  - **SQL'i kullanıcı çalıştırır**
- Okumalar 1000 satır sınırına takılmaz: `count` + `.range()` + `.order('id')`, ID listeleri 200'lük parçalar halinde.
- Yeni CSS sınıfları `global.css`'te tanımlanır. Tailwind yok, token adları var olanlardan seçilir (`--indigo-050`, `--surface-alt`, `--ink-faint`). Baskı sayfaları sabit hex kullanır.
- Yeni sayfalar `RequirePermission` ile korunur: rapor `exams.view`, içe aktarma, kurum denemeleri ve plan kaydı `exams.manage`.
- Her task sonunda: `npm run build`, `npm run lint` (yeni uyarı yok). Şema veya tip dosyasına dokunan task ayrıca `npm run test:types` ve `npm run verify:schema` koşar.

## Review Focus
1. **Tarihsiz Excel satırı.** "HIZ VE RENK TYT 5" gibi tarihi boş bir satır tarih girilmeden kaydedilemez. Önizleme bunu engel olarak gösterir ve tarih grup başına bir kez girilir. Test: Task 7 `excelImport.selftest` "tarihsiz grup engeldir".
2. **Aynı Excel'in ikinci kez yüklenmesi.** İkinci yükleme 0 yeni ve 0 güncelleme üretir; değişmemiş satırlar "atla" sayılır. Test: Task 7 "aynı dosya → hepsi atla".
3. **Hiç denemesi olmayan veya 1–3 denemesi olan öğrenci.** Hiç denemesi olmayan "rapor dışı" listesine girer. 1–3 denemesi olana tek sayfalık başlangıç raporu basılır. Gidişat ve istikrar `az_veri` olur, NaN veya boş grafik çıkmaz. Test: Task 2 "1 deneme", "3 deneme".
4. **Küçük kohort.** Grupta 5'ten az öğrenci varsa sınıf içi konum ve göreli fark gösterilmez ("–"); konum sinyali `az_veri` olur. Test: Task 2 "kohort < 5".
5. **Elle girilmiş denemeyle çakışma.** Aynı öğrencide aynı gün bağlanmamış elle girilmiş deneme varsa varsayılan eylem "koru"dur, Excel o satırı yazmaz. Test: Task 7 "elle giriş çakışması → koru".

---

## Dosya haritası
| Dosya | Sorumluluk |
|---|---|
| `supabase/schema.sql`, `supabase/2026-11-28-koc-raporu.sql`, `src/types/database.ts`, `supabase/test/koc_raporu_test.sql`, `scripts/verifySchema.sh` | Şema + tipler + RPC testi |
| `src/lib/coachReportCore.ts`, `scripts/coachReport.selftest.ts` | Saf motor: metrikler, sinyaller, profil, hedef, ısı haritası, yol, öneri, plan değerlendirme |
| `src/lib/coachReport.ts` | Yükleyici (Supabase okumaları → motor girdisi) |
| `src/components/reports/coach/` | `CoachReportPages.tsx` (sayfa 1/2/3, başlangıç), `StudentCardPage.tsx`, `ParentSummaryPage.tsx`, `ClassSummaryPage.tsx`, `charts.tsx` (SVG), `CoachPlanEditor.tsx` |
| `src/styles/global.css` | `.cr-*` sınıfları + `@media print` bloğu |
| `src/pages/OgrencilerPage.tsx` | "Koç Raporu" sekmesi |
| `src/pages/KurumRaporuPage.tsx` | `/raporlar/kurum` |
| `src/lib/institutionExamsCore.ts`, `src/lib/institutionExams.ts`, `src/pages/KurumDenemeleriPage.tsx` | Normalize, grup önerisi; `/denemeler/kurum` |
| `src/lib/excelImportCore.ts`, `src/lib/excelImport.ts`, `scripts/excelImport.selftest.ts`, `src/pages/DenemeIceAktarPage.tsx` | `/denemeler/ice-aktar` |
| `src/lib/coachPlans.ts` | `coach_plans` okuma/yazma |
| `src/components/exams/ExamReportForm.tsx` | "Kurum denemesi" seçici |
| `src/pages/YardimPage.tsx`, `src/components/help/VersionHistory.tsx` | Yardım kartı + v0.38 |

---

### Task 1: Şema — kurum denemesi, içe aktarma alias'ları, koç planı

**Files:**
- Modify: `supabase/schema.sql` (dosya sonuna "Koç Analiz Raporu" bölümü; `save_exam_report` gövdesi yerinde güncellenir)
- Create: `supabase/2026-11-28-koc-raporu.sql` (aynı bölüm + güncel `save_exam_report`, tek başına çalışır)
- Create: `supabase/test/koc_raporu_test.sql`
- Modify: `scripts/verifySchema.sh` (yeni testi portal testinden sonra koşar)
- Modify: `src/types/database.ts`, `src/types/database.test-d.ts`

**Interfaces — Produces:**
- Tablo `institution_exams(id uuid pk, institution_id uuid not null → institutions on delete cascade, exam_type text check in ('TYT','AYT','LGS'), name text not null, publisher text, exam_date date not null, aliases text[] not null default '{}', created_at timestamptz default now(), unique(institution_id, exam_type, exam_date, name))`
- `mock_exams.institution_exam_id uuid null → institution_exams on delete set null`
- Kısmi unique index `mock_exams_student_inst_exam_uq on mock_exams(student_id, institution_exam_id) where institution_exam_id is not null`. **`alter` satırının altında** durur.
- `students.import_aliases text[] not null default '{}'`
- Tablo `coach_plans(id uuid pk, student_id uuid not null → students on delete cascade, exam_type text not null check in ('TYT','AYT','LGS'), period_from date not null, period_to date not null, focus jsonb not null default '[]', student_commitment text, review jsonb, created_by uuid default auth.uid(), created_at timestamptz default now())` + `index on (student_id, created_at desc)`
- RLS:
  - `institution_exams`: select için `has_permission(institution_id,'exams.view')`; insert/update/delete için `has_permission(institution_id,'exams.manage')`
  - `coach_plans`: select için `can_access_coaching(student_id,'reports.view')`; yazma için `can_access_coaching(student_id,'exams.manage')`
- `save_exam_report(p_payload jsonb)`: isteğe bağlı `institution_exam_id` okur, insert ve update'te yazar. Anahtar payload'da yoksa mevcut değer **korunur** (update'te ezilmez).
- TS tipleri (`type`, interface değil): `InstitutionExam`, `CoachPlan`, `CoachPlanFocus = { key: string; label: string; reason: string; action: string; metric: { kind: 'section' | 'exam_topic'; ref: string; before: number | null } }`, `CoachPlanReview = { items: { key: string; outcome: 'tuttu' | 'kismen' | 'tutmadi'; after: number | null }[] }`. `MockExam` tipine `institution_exam_id: string | null`, `Student` tipine `import_aliases: string[]` eklenir.

- [ ] **Step 1: Write the failing SQL test** `supabase/test/koc_raporu_test.sql`. Test, stub verisiyle bir kurum, öğrenci ve kurum denemesi kurar, ardından şunları doğrular:
  - (a) `save_exam_report` `institution_exam_id` ile yeni deneme açar ve kolonu doldurur
  - (b) aynı payload'ı `institution_exam_id` **olmadan** update edince kolon korunur
  - (c) aynı öğrenci ve kurum denemesi için ikinci bir `mock_exams` insert'i `unique_violation` verir
  - (d) `coach_plans`'a satır yazılabilir
  
  Her biri `do $t$ … assert … $t$` bloğu.
- [ ] **Step 2: Run** `npm run verify:schema` → test FAIL (tablo/kolon yok).
- [ ] **Step 3: Implement** şema bölümünü. Teslim dosyasını schema.sql'den bölüm olarak kopyala.
- [ ] **Step 4: Run** `npm run verify:schema` → iki koşu da yeşil, yeni test PASS. Ardından CLAUDE.md kuralı uygulanır: canlı şemanın eski hali (`git show HEAD:supabase/schema.sql`) → yeni → yeni sırası Docker'da elle koşturulur ve 3'ü de çıkış 0 vermelidir.
- [ ] **Step 5: Run** `npm run test:types` ve `npm run build` → PASS.
- [ ] **Step 6: Commit** `feat(sema): kurum denemesi, import alias, koc plani`. **Kullanıcıya** `supabase/2026-11-28-koc-raporu.sql`'i SQL Editor'de çalıştırmasını söyle; sonraki task'lar canlıda kolonları bekler.

---

### Task 2: Saf motor `coachReportCore.ts`

**Files:**
- Create: `src/lib/coachReportCore.ts`, `scripts/coachReport.selftest.ts`
- Modify: `package.json` (`"test:coach-report": "tsx scripts/coachReport.selftest.ts"`)

**Interfaces — Consumes:** `round2`, `calcNet` (`examReport.ts`); `weightedNet`, `wrongPenaltyFor` (`examSections.ts`); `getMaxNetForExamType` (`report360Core.ts`); `ErrorQuadrant` tipi.

**Interfaces — Produces:**
```ts
export type Cohort = '9-10' | '11' | '12+M' | 'LGS'
export function cohortOf(grade: Grade): Cohort
export type SignalLevel = 'iyi' | 'dikkat' | 'oncelik' | 'az_veri'
export type SignalKey = 'sureklilik' | 'gidisat' | 'istikrar' | 'konum' | 'cevaplama'
export type Signal = { key: SignalKey; level: SignalLevel; value: string; detail: string }
export const COACH_REPORT_THRESHOLDS: {
  sureklilik: { iyi: 90; dikkat: 70 }            // katılım %
  gidisat: { iyi: 2; oncelik: -5 }               // net farkı
  istikrar: { iyi: 6; dikkat: 10 }               // std (popülasyon)
  cevaplama: { yanlis: 15; bos: 15 }             // son 3 deneme, % (B5 ile aynı)
  minExamsForTrend: 4; minCohort: 5; starterMaxExams: 3
  takip: { yuksek: 3 }                           // 'oncelik' sayısı ≥ 3 → Yüksek
}
export type CRSubjectResult = { exam_subject_id: number; correct: number; wrong: number; blank: number }
export type CRExam = { id: string; exam_date: string | null; name: string; publisher: string | null;
  institution_exam_id: string | null; subjects: CRSubjectResult[]; hasTopics: boolean }
export type CRCatalogSubject = { id: number; label: string; section_name: string; question_count: number; sort_order: number }
export type CRInstitutionExam = { id: string; name: string; exam_date: string }
export type CRStudent = { id: string; full_name: string; grade: Grade; target_net: number | null; exams: CRExam[] }
export type CoachReportInput = { examType: ExamType; periodFrom: string; periodTo: string; referenceDate: string;
  catalog: CRCatalogSubject[]; institutionExams: CRInstitutionExam[]; students: CRStudent[]; examDate: string | null }
export type ProfileKind = 'yildiz' | 'yuksek_dalgali' | 'tavan' | 'temel' | 'baslangic'
export type StudentReport = {
  studentId: string; name: string; cohort: Cohort; kind: 'tam' | 'baslangic'
  exams: { id: string; date: string | null; label: string; total: number; relative: number | null }[] // kronolojik, tarihsiz başta
  missed: { id: string; name: string; date: string }[]
  last: number; prevDelta: number | null; peak: number; peakExamLabel: string; mean: number
  recentMean: number; recentWindow: 1 | 3; olderMean: number | null; trend: number | null
  std: number | null; attendance: { joined: number; total: number } | null
  target: { value: number; suggested: boolean }; gapToMean: number; gapToLast: number
  shortTarget: number; ladder: [number, number, number, number]
  rank: { position: number; of: number } | null; levelScore: number | null; stabilityScore: number | null
  profile: ProfileKind; signals: Signal[]; followUp: 'yuksek' | 'orta' | 'dusuk'
  answering: { quadrant: ErrorQuadrant; wrongPct: number; blankPct: number }
  heatmap: { rows: { subjectId: number; label: string; questions: number; cells: (number | null)[]; mean: number; efficiency: number }[]; total: (number | null)[] }
  lastExamSections: { section: string; correct: number; wrong: number; blank: number; net: number }[]
  path: { section: string; questions: number; mean: number; target: number; gain: number; effNow: number; effTarget: number }[]
  focus: CoachPlanFocus[]          // en çok 2, öneri
  agenda: string[]                 // en çok 4
  strengths: string[]              // 2
  diagnosis: string
}
export type ClassReport = { students: StudentReport[]; excluded: { id: string; name: string; reason: string }[];
  summary: { count: number; classMean: number; classLastMean: number; followUpHigh: number } }
export function buildCoachReport(input: CoachReportInput): ClassReport
export function suggestedTarget(peak: number, maxNet: number): number      // min(maxNet, ceil(peak/5)*5 + 10)
export function buildLadder(base: number, target: number): [number, number, number, number] // 4 eşit basamak, Math.round
export function heatBand(efficiency: number): 'negatif' | 'dusuk' | 'orta' | 'iyi' | 'cok_iyi' // <0, <.25, <.5, <.75, ≥.75
export function evaluatePlan(plan: { focus: CoachPlanFocus[] }, current: StudentReport): { key: string; before: number | null; after: number | null; delta: number | null }[]
```
Kurallar (spec'ten sabitlenmiş):
- Std **popülasyon** std'sidir.
- `recentWindow = n ≥ 4 ? 3 : 1`; `olderMean` = pencere dışındaki denemelerin ortalaması.
- `trend = recentMean − olderMean`.
- `n < 4` ise gidişat ve istikrar `az_veri` olur.
- `kind='baslangic'` ⇔ `n ≤ 3`.
- `shortTarget = ladder[0]`; ladder `recentMean`'den hedefe gider.
- `levelScore = round(100·(of − position)/(of − 1))`; kohort içinde, dönem ortalamasına göre.
- `stabilityScore = clamp(round(100 − 4·std), 0, 100)`.
- Profil: kohort < 5 veya `baslangic` → `baslangic`; level ≥ 50 ve stability ≥ 50 → `yildiz`; level ≥ 50 → `yuksek_dalgali`; stability ≥ 50 → `tavan`; diğerleri `temel`.
- `relative` = öğrenci neti − aynı `institution_exam_id`'ye giren aynı kohort öğrencilerinin ortalaması. Katılımcı < 5 ise `null`.
- Gidişat, son 4+ denemenin `relative`'i doluysa `relative` üzerinden hesaplanır (detayda "yayın farkı düzeltildi"), değilse ham netten ("yayın farkı düzeltilmedi").
- Katılım: dönemdeki `institutionExams` sayısı > 0 ise `{joined, total}`, değilse `null` ve sürekliliğe `az_veri`.
- `path`: toplam açık `target − mean`, grupların `questions − mean` boşluğuna orantılı dağıtılır; gruplar `section_name`.
- `focus`: verimi en düşük iki grup. `cevaplama` sinyali `oncelik` ise biri cevaplama stratejisi olur. `action` metni sınava kalan hafta ≤ 12 ise "tekrar + deneme", değilse "konu tamamlama".
- `agenda` sabit iki soruyla başlar: "Son denemede seni en çok ne zorladı?" ve "Bu dönem kendini nasıl hissediyorsun? (uyku, motivasyon, kaygı)". Girilmeyen her deneme için yargısız bir soru eklenir: "<tarih>'de neler oldu, bir sonraki denemeye engel var mı?" Toplam en çok 4 madde.
- `diagnosis` güçlü yönle başlar.

- [ ] **Step 1: Write failing tests** `scripts/coachReport.selftest.ts` (`node:assert/strict`, report360.selftest deseni). Ada ve Ali verisi referans PDF'ten; alt ders kırılımı test içinde toplamları tutacak biçimde kurulur.
  - **"Örnek Öğrenci A":** 8 deneme (TYT-0 tarihsiz 32,00; 13.09 43,75; 20.09 45,25; 04.10 51,50; 11.10 54,25; 18.10 41,00; 24.10 58,75; 01.11 59,75) ve 9 kurum denemesi (TYT-0 için `2026-09-06` tarihli bir kurum denemesi var; öğrencinin TYT-0 kaydı ona bağlı ama `exam_date null`; 27.09 girilmedi). Beklenenler:
    - `last 59.75`, `mean 48.28`, `recentMean 53.17`, `olderMean 45.35`, `trend 7.82`
    - `std ≈ 8.91` (±0.01), `attendance {8,9}`, `missed[0].date '2026-09-27'`
    - `target {70, suggested:true}`, `gapToMean 21.72`, `gapToLast 10.25`
    - `ladder [57,62,66,70]`, `shortTarget 57`, `kind 'tam'`
  - **"Örnek Öğrenci B":** 55,50 / 69,00 / 60,50. Beklenenler: `mean 61.67`, `recentWindow 1`, `olderMean 62.25`, `trend −1.75`, `std ≈ 5.57`, `target 80`, `ladder [65,70,75,80]`, `kind 'baslangic'`, gidişat ve istikrar `az_veri`.
  - **"kohort sırası":** 36 kişilik 12+M kohortunda dönem ortalamasıyla 21. sıradaki öğrenci için `levelScore 43`, 13. sıradaki için `66`.
  - **"kohort < 5":** `rank null`, konum `az_veri`, `relative` hepsi `null`.
  - **"1 deneme":** NaN yok (`Number.isFinite` her sayıda), `std null`.
  - **"hiç deneme yok":** `excluded`'a "Dönemde deneme yok" nedeniyle düşer.
  - **"göreli fark":** 6 kohort öğrencisi aynı kurum denemesinde 40/50/60/60/70/80 aldığında, 80 alan öğrencinin `relative` değeri `+20`.
  - **"cevaplama":** son 3 denemede Y/S %20, B/S %5 → `riskli_isaretleme`, sinyal `dikkat`. Y %20 ve B %20 → `konu_eksigi`, sinyal `oncelik`.
  - **"takip":** 3 `oncelik` → `followUp 'yuksek'`.
  - **"heatBand":** −0.1 → negatif, 0.3 → orta, 0.8 → cok_iyi.
  - **"path toplamı":** Σ gain = target − mean (±0.01).
  - **"agenda":** ilk iki madde sabit sorular, uzunluk ≤ 4.
  - **"LGS":** `examType 'LGS'` ile toplam `weightedNet` üzerinden; `getMaxNetForExamType('LGS')` sınırı.
  - **"evaluatePlan":** odak Matematik verimi 0.32 → yeni rapor 0.45 için `delta 0.13`.
- [ ] **Step 2: Run** `npm run test:coach-report` → FAIL (modül yok).
- [ ] **Step 3: Implement** `coachReportCore.ts`. Supabase importu yok; eşikler yalnız `COACH_REPORT_THRESHOLDS`'tan okunur.
- [ ] **Step 4: Run** `npm run test:coach-report` → PASS; `npm run test:report360` hâlâ PASS.
- [ ] **Step 5: Commit** `feat(rapor): koc analiz raporu saf motoru + oz-test`

---

### Task 3: Yükleyici `coachReport.ts`

**Files:** Create `src/lib/coachReport.ts`.

**Interfaces — Consumes:** Task 1 tipleri, Task 2 `CoachReportInput`/`buildCoachReport`, `fetchStudents` (`students.ts`), `loadReport360Data` (`report360.ts`), `subjectAppliesTo`/`gradeCurriculum` (`curriculum.ts`).

**Interfaces — Produces:**
```ts
export type CoachReportScope = { institutionId: string; examType: ExamType; periodFrom: string; periodTo: string; studentIds?: string[] }
export async function loadCoachReport(scope: CoachReportScope, onProgress?: (done: number, total: number) => void): Promise<{
  report: ClassReport; extras: Record<string, Report360Data | null>; institutionName: string; examDate: string | null }>
export function defaultPeriod(today: Date): { from: string; to: string; label: string } // Güz: 1 Eyl–31 Oca, Bahar: 1 Şub–30 Haz
```
- Kohort hesabı için `studentIds` verilse bile **kurumun bütün öğrencileri** okunur. Yalnız istenen öğrencilerin raporu döner.
- `mock_exams` filtresi: `exam_type` + tarih aralığı. Tarihi null olanlar **dahil** edilir.
- `mock_exam_subject_results` sayfalı okunur. `hasTopics` = denemenin `mock_exam_topic_results` satırı var mı.
- `extras`: her öğrenci için `loadReport360Data(id, examType)`. En çok 4 eşzamanlı çağrı, `onProgress` ile ilerleme bildirilir. Kod yorumu: `// ponytail: öğrenci başına 360 yükleyicisi; 100+ öğrencide toplu sorguya geç`.
- [ ] **Step 1:** `defaultPeriod` için self-test'e ekleme: 2026-11-28 → Güz, `2026-09-01..2027-01-31`; 2027-03-10 → Bahar, `2027-02-01..2027-06-30`. Bunun için `defaultPeriod` saf olarak `coachReportCore.ts`'e konur, yükleyici re-export eder.
- [ ] **Step 2: Run** `npm run test:coach-report` → FAIL, ardından implement → PASS.
- [ ] **Step 3:** Yükleyiciyi yaz; `npm run build` → PASS.
- [ ] **Step 4: Commit** `feat(rapor): koc raporu yukleyicisi`

---

### Task 4: Koç raporu sayfaları + öğrenci sekmesi + yazdırma

**Files:**
- Create: `src/components/reports/coach/charts.tsx`, `CoachReportPages.tsx`
- Modify: `src/pages/OgrencilerPage.tsx` (`ActiveTab`'a `'koc-raporu'`, etiket "Koç Raporu", 360 Rapor'dan sonra), `src/styles/global.css`

**Interfaces — Produces:**
```tsx
export function CoachReportPages(props: { report: StudentReport; extras: Report360Data | null; institutionName: string;
  examType: ExamType; examDate: string | null; reportDate: string; plan: CoachPlan | null; previousPlan: CoachPlan | null }): JSX.Element
export function NetTrendChart(props: { exams: StudentReport['exams']; missed: StudentReport['missed']; target: number; mean: number }): JSX.Element
export function ProfileQuadrant(props: { level: number | null; stability: number | null }): JSX.Element
```
- **Sayfa 1:**
  - başlık: kurum, "Koç Analiz Raporu", öğrenci, hedef (önerilen etiketi), sınava kalan hafta
  - 6 KPI: son, zirve, dönem ort., son 3/son 1 ort., hedefe mesafe, katılım
  - net grafiği: girilmeyen denemeler kırmızı bant, eksik kayıttan sonraki çizgi kesik, ham netin altında "kuruma göre ±" şeridi
  - 5 sinyal; koç teşhisi; profil 2×2 ("Bu dönem: …" etiketi)
  - **Çalışma süreci şeridi:** `extras.kpi` → program tamamlama 4 hafta + Δ, ödev doğruluğu, geciken görev, devamsızlık. Değer yoksa satır gizlenir.
  - `previousPlan` varsa ilk kart **"Geçen planın sonucu"** (`evaluatePlan` + `review`)
- **Sayfa 2:** test × deneme ısı haritası (`heatBand` renkleri, son deneme kırmızı çerçeve), son deneme D/Y/B çubukları, birleşik "Hedefe ders bazında yol" tablosu + hedef merdiveni, görüşme gündemi, plan kutusu. `plan` varsa onun odakları, yoksa `focus` önerisi "Taslak — görüşmede birlikte tamamlanacak" etiketiyle.
- **Sayfa 3**, yalnız `extras` içinde karne verisi varsa (`extras.paretoLoss` çubukları > 0):
  - "N denemenin M'inde konu verisi var" başlığı
  - Pareto (ilk 10 + Diğer)
  - öncelik matrisi; bileşenler `Report360View`'deki grafiklerden içe aktarılır, kopyalanmaz. Gerekirse oradan named export'a çıkarılır.
  - odakların somut konu adları
- **Başlangıç raporu** (`kind='baslangic'`): tek sayfa. KPI, ısı haritası, D/Y/B, teşhis, gündem, plan.
- **Baskı:**
  - `.cr-page { width: 297mm; min-height: 210mm; break-after: page; }`
  - `@media print` içinde `.cr-print-root` dışındaki her şey gizlenir; renkler sabit hex
  - sekmedeki "Yazdır / PDF" düğmesi `window.print()` çağırır
- [ ] **Step 1:** Sekmeyi ekle; dönem seçici (`defaultPeriod`), sınav türü seçici (`gradeCurriculum`) ve yükleme durumu; `npm run build`.
- [ ] **Step 2:** Sayfaları yaz. `npm run dev` ile test öğrencisinde aç. Chrome'da PDF önizlemede 8 denemeli öğrenci tam 2 sayfa, karnesi olan 3 sayfa, 3 denemeli 1 sayfa olmalı; taşma olmamalı. Ekran görüntülerini `docs/ekran/koc-raporu-*.png`'ye koy.
- [ ] **Step 3:** Karanlık temada ekran ve baskı kontrolü (baskı beyaz zemin).
- [ ] **Step 4:** `npm run build`, `npm run lint` → PASS. **Commit** `feat(rapor): ogrenci koc raporu sekmesi ve baski`

---

### Task 5: Öğrenci karnesi + veli özeti

**Files:**
- Create: `src/components/reports/coach/StudentCardPage.tsx`, `ParentSummaryPage.tsx`
- Modify: `CoachReportPages.tsx` sekmesinde çıktı seçici: "Koç raporu | Öğrenci karnesi | Veli özeti"

**Interfaces — Consumes:** `StudentReport`, `Report360Data`, `CoachPlan`, `generateParentSupportTips`/`buildExamTrendLines` (`parentSummaryCore.ts`), `buildWhatsAppLink` (mevcut `whatsapp.ts` yardımcısı).
- **Öğrenci karnesi (1 sayfa):**
  - net grafiği: yalnız kendi denemeleri, sınıf ortalaması yok
  - "İyi giden 2 şey" (`strengths`), "Bu ayki 2 odak" (plan varsa plandan), "Ben … yapacağım" (`student_commitment`)
  - kısa hedef (`shortTarget`, "sonraki 2 deneme")
  - sınava kalan hafta
- **Yasak içerik:** `rank`, `profile`, `followUp`, başka öğrenci, "risk".
- **Veli özeti:** gidişat cümlesi (kendi geçmişine göre), katılım, program tamamlama, 2–3 destek önerisi (`generateParentSupportTips`), ders tablosu yok. "WhatsApp'a kopyala" metni sayfayla aynı içeriği taşır.
- [ ] **Step 1:** Self-test'e ekle: `studentCardText(report)` ve `parentSummaryText(report, extras)` saf fonksiyonları `coachReportCore.ts`'te. Test "karne ve veli metninde sıra/profil/risk yok": çıktı `/\d+\.\s*\/\s*\d+|risk|Temel İnşa|Yıldız|sıra/i` ile eşleşmez.
- [ ] **Step 2: Run** → FAIL, implement → PASS.
- [ ] **Step 3:** Sayfaları yaz; ikisi de tek A4 sayfasına sığmalı. **Commit** `feat(rapor): ogrenci karnesi ve veli ozeti`

---

### Task 6: Kurum raporu ekranı

**Files:**
- Create: `src/components/reports/coach/ClassSummaryPage.tsx`, `src/pages/KurumRaporuPage.tsx`
- Modify: `src/App.tsx` (`/raporlar/kurum`, `RequirePermission exams.view`), `src/pages/RaporlarPage.tsx` ("Kurum raporu" bağlantısı)

**Interfaces — Consumes:** `loadCoachReport`, `CoachReportPages`, `useAccess()` (aktif kurum).
- Seçiciler: kurum (kullanıcının üye olduğu kurumlar), sınav türü, dönem. Bir de çıktı türü: "Koç raporu (özet + öğrenciler)" veya "Öğrenci karneleri (toplu)".
- Sınıf özeti tablosu (spec §2 "Sınıf özeti") ve 4 KPI: öğrenci, sınıf ort., sınıf son deneme ort., yakın takip. Sıralama: ada göre / takip önceliğine göre. Satırdaki `<a href="#ogr-<id>">` hem ekranda hem PDF'te çalışır. Dipnotta rapor dışı öğrenciler listelenir.
- "Tümünü yazdır": özet + her öğrencinin `CoachReportPages`'i, tek `window.print()`. Yükleme sırasında `onProgress` çubuğu gösterilir.
- Ekranda sıklık önerisi yazar: "Önerilen: ayda bir, görüşmelerden önce."
- [ ] **Step 1:** Sayfa + route; test kurumunda aç, `npm run build`.
- [ ] **Step 2:** Canlı Konsept verisiyle (yalnız okuma) PDF önizlemesi. Sayfa sayısı = 1 (özet; 40+ öğrencide 2) + Σ öğrenci sayfası olmalı; iç bağlantılar çalışmalı.
- [ ] **Step 3: Commit** `feat(rapor): kurum koc raporu ve toplu baski`

---

### Task 7: Excel içe aktarma

**Files:**
- Create: `src/lib/excelImportCore.ts`, `scripts/excelImport.selftest.ts`, `src/lib/excelImport.ts`, `src/pages/DenemeIceAktarPage.tsx`
- Modify: `package.json` (`"test:excel-import"`; bağımlılık `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"`), `src/App.tsx` (`/denemeler/ice-aktar`, `exams.manage`), `src/pages/DenemelerPage.tsx` ("Excel'den içe aktar" düğmesi)
- Create: `src/lib/institutionExamsCore.ts` (`normalizeExamName`). Task 8 de kullanır.

**Interfaces — Produces:**
```ts
export const EXCEL_HEADER_ALIASES: Record<string, string>   // 'din' → 'Din Kültürü', 'matematik' → 'Matematik-1', 'tarih' → 'Tarih-1', 'cografya' → 'Coğrafya-1'
export type ParsedSheet = { sheetName: string; rows: ParsedRow[] }
export type ParsedRow = { rowNo: number; date: string | null; examName: string; subjects: { exam_subject_id: number; correct: number; wrong: number; blank: number; excelNet: number | null }[] }
export function parseSheetRows(sheetName: string, rows: unknown[][], catalog: CRCatalogSubject[], examType: ExamType):
  { sheet: ParsedSheet; errors: string[]; warnings: string[] }
export function matchStudent(sheetName: string, students: Pick<Student, 'id' | 'full_name' | 'import_aliases'>[]): string | null
export type ExamGroup = { key: string; displayName: string; dates: string[]; institutionExamId: string | null; date: string | null }
export function groupExams(sheets: ParsedSheet[], existing: InstitutionExam[]): ExamGroup[]
export type ImportAction = { studentId: string; groupKey: string; kind: 'yeni' | 'guncelle' | 'atla' | 'cakisma'; diff?: string[]; resolution?: 'koru' | 'bagla_guncelle' }
export function planImport(input: { sheets: ParsedSheet[]; studentMap: Record<string, string | null>; groups: ExamGroup[];
  existingExams: { id: string; student_id: string; exam_date: string; institution_exam_id: string | null; subjects: CRSubjectResult[] }[] }): { actions: ImportAction[]; blockers: string[] }
export function normalizeExamName(s: string): string   // foldTr + küçük harf + tekli boşluk + noktalama/"deneme sınavı" temizliği
```
- Başlık kalıbı `^<Ders> (D|Y|B|N)$` ve `Toplam *` (toplam satırı yok sayılır, yalnız uyarı için kullanılır). Eşlenmeyen ders kolonu `errors`'a girer ve içe aktarma durur.
- Tarih `dd.mm.yyyy` metni ya da Excel seri sayısı olabilir; ikisi de `yyyy-mm-dd`'ye çevrilir.
- Boş hücre = 0. Ancak bir dersin D, Y, B üçü de boşsa o ders satırda **yok** sayılır (seçmeli Din/Felsefe).
- Uyarılar:
  - `|excelNet − (D − Y/ceza)| > 0.01`
  - `D+Y+B ≠ soru` (yalnız üçü de doluysa)
- Negatif sayı `errors`'a girer.
- Sayfa adı → öğrenci: `foldTr`-normalize ile `full_name` veya `import_aliases`'tan **tam** eşleşme aranır. Yoksa `null` döner, eşleme kullanıcıya kalır.
- Kayıt: her `ImportAction` (`yeni`/`guncelle`/`bagla_guncelle`) için `save_exam_report` payload'ı = `{ exam: { id?, student_id, name: group.displayName, exam_type, exam_date: group.date, institution_exam_id }, sections: alt ders toplamından section_name bazında, subject_results }`. `topic_results` gönderilmez. Güncellemede `save_exam_report` konu satırlarını silmesin diye **mevcut `topic_results` okunup aynen geri gönderilir**.
- Seçilen öğrenci eşlemesi `students.import_aliases`'a, grup yazımı `institution_exams.aliases`'a eklenir (normalize edilmiş, tekrarsız).
- Sayfa akışı (spec §5): Dosya → Öğrenciler → Denemeler → Kontrol → Kaydet. Her adım önizlemedir; DB'ye yalnız son adımda yazılır. İlerleme çubuğu, hatalı satır listesi ve tekrar deneme var.

- [ ] **Step 1: Write failing tests** `scripts/excelImport.selftest.ts`. Girdi olarak Excel biçiminde anonim örnek satırlar kullanılır (gerçek öğrenci adı/verisi depoya girmez): "ÖRNEK ÖĞRENCİ A" sayfasının ilk 4 satırı, başlık satırı dahil, testin içine kopyalanır.
  - "başlıklar eşlenir": 10 ders, hata yok
  - "bilinmeyen ders kolonu → hata"
  - "tarih metni `18.09.2026` → `2026-09-18`; seri sayı `46283` → `2026-09-18`"
  - "N uyuşmazlığı uyarı verir, D/Y/B'yi değiştirmez"
  - "seçmeli ders boşsa yok sayılır"
  - "matchStudent: `ÖRNEK ÖĞRENCİ A` ↔ `Örnek Öğrenci A`; alias `ÇAĞLA İPEK ÖRNEKOĞLU` ↔ kayıtlı alias"
  - "normalizeExamName: `hız ve  renk` = `HIZ VE RENK`"
  - **Review Focus 1:** "tarihsiz grup engeldir" (`blockers` dolu)
  - **Review Focus 2:** "aynı dosya → hepsi atla"
  - **Review Focus 5:** "elle giriş çakışması → koru" (`kind 'cakisma'`, varsayılan `resolution 'koru'`, payload üretilmez)
  - "D/Y/B değişmiş → guncelle + diff"
- [ ] **Step 2: Run** `npm run test:excel-import` → FAIL; implement `excelImportCore.ts` → PASS.
- [ ] **Step 3:** `npm install` (SheetJS tarball). `excelImport.ts` içinde `const XLSX = await import('xlsx')`, `read(arrayBuffer)`, `sheet_to_json(ws, { header: 1, raw: true, defval: null })`; kayıt fonksiyonları yazılır. Sayfa yazılır. `npm run build`: SheetJS ayrı chunk'ta olmalı (çıktıda `xlsx-*.js` ana `index-*.js`'den ayrı).
- [ ] **Step 4: Canlı test (CLAUDE.md canlı test kuralı).** Önce kullanıcıdan onaylı test öğrencisi alınır. Gerçek Excel'den yalnız o öğrencinin sayfası kopyalanıp yüklenir, ardından aynı dosya tekrar yüklenir → ikinci yükleme "0 yeni, 0 güncelleme" vermeli. Test kayıtları silinir. **Konsept'in tam yüklemesi kullanıcı onayıyla F8'de yapılır.**
- [ ] **Step 5: Commit** `feat(deneme): Excel'den deneme ice aktarma`

---

### Task 8: Kurum denemeleri ekranı + mevcut denemeleri bağlama + Deneme Girişi seçici

**Files:**
- Create: `src/lib/institutionExams.ts`, `src/pages/KurumDenemeleriPage.tsx`
- Modify: `src/lib/institutionExamsCore.ts` (`suggestClusters`), `scripts/excelImport.selftest.ts` (küme testleri), `src/App.tsx` (`/denemeler/kurum`, `exams.manage`), `src/pages/DenemelerPage.tsx` (bağlantı), `src/components/exams/ExamReportForm.tsx`

**Interfaces — Produces:**
```ts
export function suggestClusters(exams: { id: string; name: string; publisher: string | null; exam_date: string; student_id: string }[]):
  { key: string; name: string; date: string; examIds: string[] }[]   // ±3 gün + normalizeExamName eşitliği veya biri diğerini içeriyor (boş ad hariç)
export async function listInstitutionExams(institutionId: string, examType: ExamType): Promise<InstitutionExam[]>
export async function upsertInstitutionExam(row: Omit<InstitutionExam, 'id' | 'created_at'> & { id?: string }): Promise<InstitutionExam>
export async function linkExams(institutionExamId: string, mockExamIds: string[]): Promise<{ linked: number; conflicts: string[] }>
```
- `linkExams` her denemeyi tek tek günceller. Unique ihlali (aynı öğrenci zaten bağlı) `conflicts`'e düşer ve ekranda gösterilir.
- `ExamReportForm`: öğrencinin kurumundaki son 60 günün kurum denemeleri listelenir ve isteğe bağlı seçilir. Seçilince ad, yayın ve tarih dolar; payload'a `institution_exam_id` eklenir.
- [ ] **Step 1: Failing tests:**
  - "`hız ve renk` / `hız renk` / `hız ve  renk` aynı gün → 1 küme"
  - "aynı ad 10 gün arayla → 2 küme"
  - "boş ad başka kümeye karışmaz" (CLAUDE.md `"".includes` tuzağı)
- [ ] **Step 2:** Implement → PASS.
- [ ] **Step 3:** Ekranı ve form seçicisini yaz. Canlı Konsept'teki elle girilmiş denemelerle önerileri **yalnız görüntüle**; bağlama işlemini kullanıcı yapar. `npm run build`.
- [ ] **Step 4: Commit** `feat(deneme): kurum denemeleri ve mevcut denemeleri baglama`

---

### Task 9: Koç planı (kapalı döngü)

**Files:**
- Create: `src/lib/coachPlans.ts`, `src/components/reports/coach/CoachPlanEditor.tsx`
- Modify: `CoachReportPages.tsx` (plan kutusu ve "Geçen planın sonucu" gerçek veriye bağlanır), `src/pages/OgrencilerPage.tsx` (sekmede "Planı düzenle")

**Interfaces — Produces:**
```ts
export async function latestPlans(studentId: string, examType: ExamType): Promise<{ current: CoachPlan | null; previous: CoachPlan | null }>
export async function savePlan(plan: Omit<CoachPlan, 'id' | 'created_at' | 'created_by'> & { id?: string }): Promise<CoachPlan>
export async function saveReview(planId: string, review: CoachPlanReview): Promise<void>
```
- Editör motorun `focus` önerisiyle açılır. Koç her odakta etiketi, gerekçeyi ve eylemi düzenler; en çok 2 odak. Ayrıca öğrencinin cümlesi ("Ben … yapacağım") girilir. Kaydedince `period_from` bugün, `period_to` bugün + 28 gün olur.
- Her odakta "Programa ekle" düğmesi mevcut `AddToProgramPopover`'ı açar (`origin_kind: 'gorusme'`).
- Yeni plan kaydedilirken önceki planın `review`'ı boşsa, editör önce onu ister: her odak için "tuttu / kısmen / tutmadı", `evaluatePlan` sonucu önerilmiş halde gelir.
- Kurum raporunda planlar `latestPlans` ile öğrenci başına okunur. Plan yoksa öneri "Taslak" etiketiyle basılır.
- [ ] **Step 1:** Self-test'e "evaluatePlan section metriği" ve "exam_topic metriği (extras.priorityMatrix başarı %)" eklenir → FAIL → implement → PASS.
- [ ] **Step 2:** Editörü yaz. Test öğrencisinde plan kaydet, raporu yenile; plan kutusu planı, ikinci plan kaydında da "Geçen planın sonucu" kartını göstermeli. Test verisi silinir. `npm run build`, `lint`.
- [ ] **Step 3: Commit** `feat(rapor): koc plani, ogrenci taahhudu ve gecen plan sonucu`

---

### Task 10: Yardım, sürüm notu, canlıya alma

**Files:** Modify `src/pages/YardimPage.tsx` (kart: "Koç Analiz Raporu"; alt başlıklar: Excel içe aktarma, kurum denemeleri, plan), `src/components/help/VersionHistory.tsx` (v0.38), `CLAUDE.md` (özellik maddesi + tuzaklar: kurum denemesi unique index, Excel N kolonu kaydedilmez), `coordination.md`.
- [ ] **Step 1:** Bütün doğrulamalar: `npm run build`, `test:types`, `test:coach-report`, `test:excel-import`, `test:exam-report`, `test:report360`, `test:parent-summary`, `lint`, `verify:schema` → hepsi PASS.
- [ ] **Step 2:** `main`'e push et. Deploy'u GitHub status ve tarayıcıdaki bundle hash'iyle doğrula (curl değil; Vercel checkpoint).
- [ ] **Step 3:** Kullanıcı onayıyla Konsept Excel'inin tam yüklemesi. Rapor: kaç öğrenci eşlendi, kaç yeni öğrenci açıldı, kaç deneme yeni/güncelle/atla/çakışma, uyarılar. Yükleme sonrası `mock_exams` `count=exact`.
- [ ] **Step 4:** Kurum raporu PDF'ini üret, referans PDF'le yan yana koy (Örnek Öğrenci A sayfası) ve kullanıcıya göster.
- [ ] **Step 5: Commit** `docs: koc analiz raporu yardim ve v0.38`
