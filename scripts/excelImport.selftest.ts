/** Excel içe aktarma saf motoru öz-testi. Çalıştırma: npm run test:excel-import */
import assert from 'node:assert/strict'
import {
  EXCEL_HEADER_ALIASES, parseSheetRows, parseExcelDate, matchStudent, groupExams, planImport, normalizeExamName, mergeSubjects, mergeSections, rankInstitutionExams, aliasUpdates, resolveGroups,
} from '../src/lib/excelImportCore'
import { suggestClusters } from '../src/lib/institutionExamsCore'
import type { CRCatalogSubject } from '../src/lib/coachReportCore'
import type { InstitutionExam } from '../src/types/database'

const CAT: CRCatalogSubject[] = [
  ['Türkçe', 40], ['Tarih-1', 5], ['Coğrafya-1', 5], ['Felsefe', 5], ['Din Kültürü', 5],
  ['Matematik-1', 30], ['Geometri', 10], ['Fizik', 7], ['Kimya', 7], ['Biyoloji', 6],
].map(([label, q], i) => ({ id: i + 1, label: label as string, section_name: 'S', question_count: q as number, sort_order: i + 1 }))
const id = (l: string) => CAT.find((c) => c.label === l)!.id

const SUBJ = ['Türkçe', 'Tarih', 'Coğrafya', 'Felsefe', 'Din', 'Matematik', 'Geometri', 'Fizik', 'Kimya', 'Biyoloji', 'Toplam']
const HEADER: unknown[] = ['Deneme Tarihi', 'Deneme Adı', ...SUBJ.flatMap((s) => ['D', 'Y', 'B', 'N'].map((k) => `${s} ${k}`))]
const N = null
// Her satır: [tarih, ad, ...(D,Y,B,N)*11] — Excel biçiminde anonim örnek satırlar (gerçek öğrenci verisi değil)
const R2: unknown[] = [N, 'HIZ VE RENK TYT 5', 25, 10, 5, 22.5, 0, 0, 5, 0, 1, 2, 2, 0.5, 4, 1, 0, 3.75, 1, 2, 2, 0.5, 11, 4, 15, 10, 1, 0, 9, 1, 2, 2, 3, 1.5, 4, 1, 2, 3.75, 1, 3, 2, 0.25, 50, 25, 45, 43.75]
const R3: unknown[] = [N, 'TYT 0 DENEME SINAVI', 18, 13, 9, 14.75, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, 12, 5, 13, 10.75, 2, 2, 6, 1.5, 3, 1, 3, 2.75, 2, 3, 2, 1.25, 1, 0, 5, 1, 38, 24, 58, 32]
const R4: unknown[] = ['18.09.2026', 'TÜRKİYE GENELİ TYT İLK PROVA (T1226)', 25, 10, 5, 22.5, 3, 1, N, 2.75, 1, 3, N, 0.25, 2, 2, N, 1.5, 4, 0, N, 4, 8, 2, N, 7.5, 0, 0, N, 0, 2, 3, N, 1.25, 5, 1, N, 4.75, 1, 1, N, 0.75, 51, 23, N, 45.25]
const ROWS = [HEADER, R2, R3, R4]

// başlıklar eşlenir
const p = parseSheetRows('ÖRNEK ÖĞRENCİ A', ROWS, CAT, 'TYT')
assert.deepEqual(p.errors, [])
assert.equal(p.sheet.rows.length, 3)
assert.equal(p.sheet.rows[0].subjects.length, 10)
assert.equal(EXCEL_HEADER_ALIASES.din, 'Din Kültürü')
// seçmeli (D/Y/B üçü boş) → yok; R3 Tarih/Coğrafya/Felsefe/Din yok
assert.equal(p.sheet.rows[1].subjects.length, 6)
assert.ok(!p.sheet.rows[1].subjects.some((s) => s.exam_subject_id === id('Din Kültürü')))
// B boş ama D/Y dolu → ders var, blank 0
const tarih4 = p.sheet.rows[2].subjects.find((s) => s.exam_subject_id === id('Tarih-1'))!
assert.deepEqual([tarih4.correct, tarih4.wrong, tarih4.blank], [3, 1, 0])
// bilinmeyen ders kolonu → hata
const bad = parseSheetRows('X', [[...HEADER, 'Latince D'], ...ROWS.slice(1)], CAT, 'TYT')
assert.ok(bad.errors.some((e) => e.includes('Latince')))
// tarih
assert.equal(parseExcelDate('18.09.2026'), '2026-09-18')
assert.equal(parseExcelDate(46283), '2026-09-18')
assert.equal(p.sheet.rows[2].date, '2026-09-18'); assert.equal(p.sheet.rows[0].date, null)
// N uyuşmazlığı uyarı verir, D/Y/B'yi değiştirmez
const r5 = [...R2]; r5[2 + 3] = 99
const w = parseSheetRows('X', [HEADER, r5], CAT, 'TYT')
assert.ok(w.warnings.some((x) => x.includes('Excel neti')))
assert.deepEqual([w.sheet.rows[0].subjects[0].correct, w.sheet.rows[0].subjects[0].wrong, w.sheet.rows[0].subjects[0].blank], [25, 10, 5])
// D+Y+B uyarısı yalnız üçü doluysa
assert.ok(!p.warnings.some((x) => x.includes('satır 4') && x.includes('Tarih')))
const dyb = [...R2]; dyb[2] = 20
assert.ok(parseSheetRows('X', [HEADER, dyb], CAT, 'TYT').warnings.some((x) => x.includes('soru sayısından')))
// negatif D/Y/B → hata; negatif N (eksi net) → geçerli
const neg = [...R2]; neg[2] = -1
{
  const r = parseSheetRows('X', [HEADER, neg, R2], CAT, 'TYT')
  assert.deepEqual(r.errors, []) // satır hatası içe aktarmayı durdurmaz
  assert.ok(r.rowErrors.some((e) => e.includes('negatif')))
  assert.equal(r.sheet.rows.length, 1) // hatalı satır atlandı, diğeri devam
}
{
  // 0 D, 3 Y, 4 B, -0.75 N (Kimya: sütun 2 + 8*4 = 34)
  const negNet = [...R2]; negNet[34] = 0; negNet[35] = 3; negNet[36] = 4; negNet[37] = -0.75
  const r = parseSheetRows('X', [HEADER, negNet], CAT, 'TYT')
  assert.deepEqual(r.errors, [])
  assert.deepEqual(r.rowErrors, [])
  assert.deepEqual(r.warnings, [])
  assert.equal(r.sheet.rows.length, 1)
  assert.equal(r.sheet.rows[0].subjects.find((s) => s.exam_subject_id === id('Kimya'))!.excelNet, -0.75)
}
assert.equal(parseExcelDate('31.02.2026'), null); assert.equal(parseExcelDate('00.09.2026'), null); assert.equal(parseExcelDate('10.13.2026'), null)
{
  const badDate = [...R4]; badDate[0] = '31.02.2026'
  const r = parseSheetRows('X', [HEADER, badDate], CAT, 'TYT')
  assert.equal(r.sheet.rows.length, 0); assert.ok(r.rowErrors[0].includes('tarih'))
}

{
  const empty: unknown[] = [N, 'BOŞ DENEME', ...Array(44).fill(N)]
  const r = parseSheetRows('X', [HEADER, empty, R2], CAT, 'TYT')
  assert.equal(r.sheet.rows.length, 1) // sonuçsuz satır atlanır
  assert.ok(r.warnings.some((x) => x.includes('hiç sonuç yok')))
}

// matchStudent
const studs = [
  { id: 's1', full_name: 'Örnek Öğrenci A', import_aliases: [] as string[] },
  { id: 's2', full_name: 'Ipek Ornekoglu', import_aliases: ['cagla ipek ornekoglu'] },
]
assert.equal(matchStudent('ÖRNEK ÖĞRENCİ A', studs), 's1')
assert.equal(matchStudent('ÇAĞLA İPEK ÖRNEKOĞLU', studs), 's2')
assert.equal(matchStudent('Bilinmeyen', studs), null)
// normalizeExamName
assert.equal(normalizeExamName('hız ve  renk'), normalizeExamName('HIZ VE RENK'))
assert.equal(normalizeExamName('TYT 0 DENEME SINAVI'), 'tyt 0')

// groupExams / planImport
const sheets = [p.sheet]
const g0 = groupExams(sheets, [])
assert.equal(g0.length, 3)
const noDate = planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: g0, existingExams: [] })
assert.equal(noDate.blockers.length, 2) // tarihsiz iki grup engel
assert.equal(g0.find((g) => g.displayName.startsWith('TÜRKİYE'))!.date, '2026-09-18')
const dated = g0.map((g) => ({ ...g, date: g.date ?? '2026-09-06' }))
const first = planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: dated, existingExams: [] })
assert.deepEqual(first.blockers, [])
assert.deepEqual(first.actions.map((a) => a.kind), ['yeni', 'yeni', 'yeni'])
// aynı dosya → hepsi atla (kayıttan sonra kurum denemesi + deneme var)
const inst: InstitutionExam[] = dated.map((g, i) => ({ id: `ie${i}`, institution_id: 'k', exam_type: 'TYT', name: g.displayName, publisher: null, exam_date: g.date!, aliases: [], created_at: '' }))
const g1 = groupExams(sheets, inst)
const existing = first.actions.map((a, i) => ({
  id: `e${i}`, student_id: 's1', exam_date: g1[i].date!, institution_exam_id: g1[i].institutionExamId,
  // DB'de blank_count türetilmiş: soru sayısı − D − Y (Excel'deki B değil)
  subjects: a.subjects.map(({ exam_subject_id, correct, wrong }) => ({
    exam_subject_id, correct, wrong, blank: CAT.find((c) => c.id === exam_subject_id)!.question_count - correct - wrong,
  })),
}))
const again = planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: g1, existingExams: existing })
assert.deepEqual(again.actions.map((a) => a.kind), ['atla', 'atla', 'atla'])
// gerçek fixture: R4 (B boş, D/Y dolu) tek başına yeniden yüklenince de atla
{
  const only4 = parseSheetRows('ÖRNEK ÖĞRENCİ A', [HEADER, R4], CAT, 'TYT').sheet
  const gg = groupExams([only4], inst.slice(2, 3))
  const ex4 = [{ id: 'z', student_id: 's1', exam_date: gg[0].date!, institution_exam_id: gg[0].institutionExamId,
    subjects: only4.rows[0].subjects.map(({ exam_subject_id, correct, wrong }) => ({ exam_subject_id, correct, wrong, blank: CAT.find((c) => c.id === exam_subject_id)!.question_count - correct - wrong })) }]
  assert.ok(only4.rows[0].subjects.some((s) => s.blank === 0 && s.correct + s.wrong !== CAT.find((c) => c.id === s.exam_subject_id)!.question_count))
  assert.deepEqual(planImport({ sheets: [only4], studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: gg, existingExams: ex4 }).actions.map((a) => a.kind), ['atla'])
}
// Excel'de olmayan mevcut ders değişiklik sayılmaz ve korunur
{
  const ex = JSON.parse(JSON.stringify(existing)); ex[0].subjects.push({ exam_subject_id: 99, correct: 1, wrong: 0, blank: 4 })
  assert.equal(planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: g1, existingExams: ex }).actions[0].kind, 'atla')
  const m = mergeSubjects(ex[0].subjects, again.actions[0].subjects.map((x) => ({ ...x, correct: 7 })))
  assert.equal(m.length, ex[0].subjects.length); assert.equal(m.find((x) => x.exam_subject_id === 99)!.correct, 1)
  assert.equal(m.find((x) => x.exam_subject_id === 1)!.correct, 7)
  const sec = { section_name: 'Elle', max_questions: 10, correct_count: 3, wrong_count: 1 }
  assert.deepEqual(mergeSections([sec, { ...sec, section_name: 'S' }], [{ ...sec, section_name: 'S', correct_count: 9 }]).map((x) => [x.section_name, x.correct_count]), [['S', 9], ['Elle', 3]])
}
// aynı öğrenciye iki sayfa → engel
assert.ok(planImport({ sheets: [p.sheet, { ...p.sheet, sheetName: 'B' }], studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1', B: 's1' }, groups: g1, existingExams: [] }).blockers.some((b) => b.includes('aynı öğrenciye')))
// kurum denemesi önerisi: ad > ±3 gün > diğer
{
  const mk = (id: string, name: string, d: string, aliases: string[] = []): InstitutionExam => ({ id, institution_id: 'k', exam_type: 'TYT', name, publisher: null, exam_date: d, aliases, created_at: '' })
  const g = { key: normalizeExamName('Hız ve Renk'), excelName: 'Hız ve Renk', displayName: 'Hız ve Renk', dates: ['2026-10-10'], institutionExamId: null, date: '2026-10-10' }
  const r = rankInstitutionExams(g, [mk('a', 'Başka', '2026-01-01'), mk('b', 'Yakın', '2026-10-12'), mk('c', 'x', '2026-02-02', ['HIZ VE RENK'])])
  assert.deepEqual(r.map((x) => [x.exam.id, x.reason]), [['c', 'ad'], ['b', 'tarih'], ['a', null]])
}
// D/Y/B değişmiş → guncelle + diff
existing[0].subjects[0].correct = 1
const chg = planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: g1, existingExams: existing })
assert.equal(chg.actions[0].kind, 'guncelle'); assert.equal(chg.actions[0].diff!.length, 1); assert.equal(chg.actions[0].examId, 'e0')
// elle giriş çakışması → koru
const manual = planImport({
  sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: g1,
  existingExams: [{ id: 'm1', student_id: 's1', exam_date: g1[2].date!, institution_exam_id: null, subjects: [] }],
})
const ck = manual.actions.find((a) => a.kind === 'cakisma')!
assert.equal(ck.resolution, 'koru'); assert.equal(ck.examId, 'm1')
// eşlenmeyen öğrenci → aksiyon yok
assert.equal(planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': null }, groups: g1, existingExams: [] }).actions.length, 0)
console.log('excelImport selftest OK')


// --- tur 2 ---
{
  const mk = (id: string, name: string, d: string, aliases: string[] = []): InstitutionExam => ({ id, institution_id: 'k', exam_type: 'TYT', name, publisher: null, exam_date: d, aliases, created_at: '' })
  // iki grup → tek kurum denemesi: her iki yazım korunur, eskisi de kalır
  const up = aliasUpdates([{ key: 'hiz renk', institutionExamId: 'a' }, { key: 'hiz ve renk 5', institutionExamId: 'a' }], [mk('a', 'Hız ve Renk', '2026-10-10', ['eski ad'])])
  assert.deepEqual(new Set(up.get('a')), new Set(['eski ad', 'hiz renk', 'hiz ve renk 5']))
  // zaten varsa (büyük/küçük harf farkı dahil) yazım yok
  assert.equal(aliasUpdates([{ key: 'eski ad', institutionExamId: 'a' }], [mk('a', 'X', '2026-10-10', ['ESKİ  Ad'])]).size, 0)
  // "yeni" ama (tarih, normalize ad) mevcutla aynı → mevcuda bağlanır, ikinci mock exam planlanmaz
  const ex = mk('ie9', 'TÜRKİYE GENELİ TYT İLK PROVA (T1226)', '2026-09-18')
  const gNew = groupExams(sheets, []).map((g) => ({ ...g, date: g.date ?? '2026-09-06' }))
  const gr = resolveGroups(gNew, [ex])
  const r4 = gr.find((g) => g.date === '2026-09-18')!
  assert.equal(r4.institutionExamId, 'ie9')
  const only = planImport({ sheets, studentMap: { 'ÖRNEK ÖĞRENCİ A': 's1' }, groups: gr, existingExams: [{ id: 'm', student_id: 's1', exam_date: '2026-09-18', institution_exam_id: 'ie9', subjects: first.actions[2].subjects.map(({ exam_subject_id, correct, wrong }) => ({ exam_subject_id, correct, wrong, blank: 0 })) }] })
  assert.equal(only.actions.find((a) => a.groupKey === r4.key)!.kind, 'atla')
  // bagla_guncelle: bölüm toplamı var, alt ders yok, Excel bölümü kısmen kapsıyor → mevcut toplam korunur
  const secE = { section_name: 'S', max_questions: 40, correct_count: 20, wrong_count: 4 }
  const reb = { section_name: 'S', max_questions: 5, correct_count: 3, wrong_count: 1 }
  assert.deepEqual(mergeSections([secE], [reb], { existingSubjectSections: new Set(), fullSections: new Set() }), [secE])
  assert.deepEqual(mergeSections([secE], [reb], { existingSubjectSections: new Set(), fullSections: new Set(['S']) }), [reb])
  assert.deepEqual(mergeSections([secE], [reb], { existingSubjectSections: new Set(['S']), fullSections: new Set() }), [reb])
  // D+Y > soru sayısı → satır hatası, satır atlanır
  const over = [...R2]; over[2] = 35; over[3] = 10
  const ov = parseSheetRows('X', [HEADER, over, R3], CAT, 'TYT')
  assert.ok(ov.rowErrors.some((e) => e.includes('aşıyor'))); assert.equal(ov.sheet.rows.length, 1)
}

// --- xlsxRead saf çözümleyiciler ---
import { colIndex, decodeXml, parseSharedStrings, parseSheetXml, parseWorkbook } from '../src/lib/xlsxRead'
assert.equal(colIndex('A1'), 0); assert.equal(colIndex('Z3'), 25); assert.equal(colIndex('AA1'), 26); assert.equal(colIndex('AT12'), 45)
assert.equal(decodeXml('a &amp; b &lt;c&gt; &quot;x&quot; &apos; &#65;&#x42; &#350;'), 'a & b <c> "x" \' AB Ş')
const sst = parseSharedStrings('<sst><si><t>TÜRKİYE &amp; GENELİ</t></si><si><r><t>Deneme </t></r><r><rPr/><t xml:space="preserve">Adı</t></r></si><si><t/></si></sst>')
assert.deepEqual(sst, ['TÜRKİYE & GENELİ', 'Deneme Adı', ''])
const sx = `<worksheet><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Çğ</t></is></c><c r="AT1"><v>46283</v></c></row>
<row r="3"><c r="B3"><v>22.5</v></c><c r="D3" t="str"><v>x&amp;y</v></c><c r="E3" t="b"><v>1</v></c><c r="F3"/></row></sheetData></worksheet>`
const grid = parseSheetXml(sx, sst)
assert.equal(grid[0][0], 'TÜRKİYE & GENELİ'); assert.equal(grid[0][1], null); assert.equal(grid[0][2], 'Çğ')
assert.equal(grid[0][45], 46283); assert.equal(grid[0].length, 46)
assert.deepEqual(grid[1], []); assert.equal(grid[2][1], 22.5); assert.equal(grid[2][3], 'x&y'); assert.equal(grid[2][4], true)
const wb = parseWorkbook('<workbook><sheets><sheet name="ÖRNEK &amp; A" sheetId="1" r:id="rId1"/></sheets></workbook>',
  '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>')
assert.deepEqual(wb, [{ name: 'ÖRNEK & A', path: 'xl/worksheets/sheet1.xml' }])
assert.throws(() => parseSheetXml('<row r="1048577"><c r="A1"><v>1</v></c></row>', []), /beklenmeyen biçimde/)
assert.throws(() => parseSheetXml('<row r="1"><c r="XFE1"><v>1</v></c></row>', []), /beklenmeyen biçimde/)
assert.equal(parseSheetXml('<row r="1"><c r="XFD1"><v>1</v></c></row>', [])[0][16383], 1)
console.log('xlsxRead selftest OK')

// suggestClusters
{
  const mk = (id: string, name: string, d: string, st = id) => ({ id, name, publisher: null, exam_date: d, student_id: st })
  const one = suggestClusters([mk('1', 'hız ve renk', '2026-10-05'), mk('2', 'hız renk', '2026-10-05'), mk('3', 'hız ve  renk', '2026-10-05'), mk('4', 'HIZ RENK', '2026-10-06')])
  assert.equal(one.length, 1); assert.equal(one[0].examIds.length, 4)
  const two = suggestClusters([mk('1', 'çap', '2026-10-01'), mk('2', 'çap', '2026-10-11')])
  assert.equal(two.length, 2)
  const sub = suggestClusters([mk('1', 'çAP', '2026-10-01'), mk('2', 'Çap Tyt 1', '2026-10-02'), mk('3', 'apotemi', '2026-10-02'), mk('4', 'APOTEMI TYT TG 1', '2026-10-03')])
  assert.equal(sub.length, 2)
  const empty = suggestClusters([mk('1', '', '2026-10-01'), mk('2', 'çap', '2026-10-01'), mk('3', '  ', '2026-10-01')])
  assert.equal(empty.length, 1); assert.deepEqual(empty[0].examIds, ['2'])
  console.log('suggestClusters selftest OK')
}
