/**
 * Excel içe aktarma saf motoru (kurumun öğrenci bazlı TYT/LGS deneme Excel'i). Supabase/SheetJS import etmez.
 * Ders adı listesi gömülü değil: sütun başlığı katalog etiketine eşlenir (EXCEL_HEADER_ALIASES yalnız kısa adlar için).
 */
import type { ExamType, InstitutionExam, Student } from '../types/database'
import type { CRCatalogSubject, CRSubjectResult } from './coachReportCore'
import { wrongPenaltyFor } from './examSections'
import { foldTr } from './turkishSearch'
import { normalizeExamName } from './institutionExamsCore'

export { normalizeExamName }

/** Excel'deki kısa ders adı (foldTr) → katalog etiketi. Doğrudan etiket eşleşmesi ayrıca denenir. */
export const EXCEL_HEADER_ALIASES: Record<string, string> = {
  din: 'Din Kültürü',
  matematik: 'Matematik-1',
  tarih: 'Tarih-1',
  cografya: 'Coğrafya-1',
}

export type ParsedSubject = { exam_subject_id: number; correct: number; wrong: number; blank: number; excelNet: number | null }
export type ParsedRow = { rowNo: number; date: string | null; examName: string; subjects: ParsedSubject[] }
export type ParsedSheet = { sheetName: string; rows: ParsedRow[] }

const squash = (s: string) => foldTr(s).replace(/\s+/g, ' ').trim()
const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '')
const pad = (n: number) => String(n).padStart(2, '0')

/** `dd.mm.yyyy` metni ya da Excel seri sayısı → `yyyy-mm-dd`; çözülemezse null. */
export function parseExcelDate(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 20000) {
    const d = new Date(Date.UTC(1970, 0, 1 + Math.floor(v) - 25569))
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
  }
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)
    if (m) return validYmd(+m[3], +m[2], +m[1])
    const iso = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (iso) return validYmd(+iso[1], +iso[2], +iso[3])
  }
  return null
}
function validYmd(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null
}

type Col = { idx: number; kind: 'D' | 'Y' | 'B' | 'N'; subject: CRCatalogSubject }

export function parseSheetRows(
  sheetName: string, rows: unknown[][], catalog: CRCatalogSubject[], examType: ExamType,
): { sheet: ParsedSheet; errors: string[]; rowErrors: string[]; warnings: string[] } {
  const errors: string[] = []
  const rowErrors: string[] = []
  const warnings: string[] = []
  const sheet: ParsedSheet = { sheetName, rows: [] }
  const header = rows[0] ?? []
  const pen = wrongPenaltyFor(examType)
  let dateCol = -1
  let nameCol = -1
  const cols: Col[] = []
  header.forEach((h, idx) => {
    if (isEmpty(h)) return
    const t = squash(String(h))
    if (t === 'deneme tarihi') { dateCol = idx; return }
    if (t === 'deneme adi') { nameCol = idx; return }
    const m = String(h).trim().match(/^(.+)\s+(D|Y|B|N)$/)
    if (!m) { errors.push(`${sheetName}: tanınmayan sütun "${String(h).trim()}"`); return }
    const key = squash(m[1])
    if (key === 'toplam') return
    const label = EXCEL_HEADER_ALIASES[key]
    const subject = catalog.find((c) => squash(c.label) === key) ?? catalog.find((c) => label && c.label === label)
    if (!subject) { errors.push(`${sheetName}: "${m[1].trim()}" dersi katalogda yok`); return }
    cols.push({ idx, kind: m[2] as Col['kind'], subject })
  })
  if (nameCol < 0) errors.push(`${sheetName}: "Deneme Adı" sütunu yok`)
  if (errors.length) return { sheet, errors, rowErrors, warnings }

  const bySubject = new Map<number, Partial<Record<Col['kind'], number>>>()
  for (const c of cols) bySubject.set(c.subject.id, { ...bySubject.get(c.subject.id), [c.kind]: c.idx })

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] ?? []
    if (row.every(isEmpty)) continue
    const rowNo = r + 1
    const examName = isEmpty(row[nameCol]) ? '' : String(row[nameCol]).trim()
    if (!examName) { rowErrors.push(`${sheetName} satır ${rowNo}: deneme adı boş`); continue }
    const rawDate = dateCol >= 0 ? row[dateCol] : null
    const date = parseExcelDate(rawDate)
    let rowOk = true
    if (!isEmpty(rawDate) && !date) { rowErrors.push(`${sheetName} satır ${rowNo}: tarih okunamadı "${String(rawDate)}"`); rowOk = false }
    const subjects: ParsedSubject[] = []
    for (const [sid, idx] of bySubject) {
      const subj = catalog.find((c) => c.id === sid)!
      const raw = (['D', 'Y', 'B', 'N'] as const).map((k) => (idx[k] != null ? row[idx[k]!] : null))
      if (isEmpty(raw[0]) && isEmpty(raw[1]) && isEmpty(raw[2])) continue
      const num: (number | null)[] = []
      for (const [i, v] of raw.entries()) {
        if (isEmpty(v)) { num.push(null); continue }
        const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
        if (!Number.isFinite(n)) { rowErrors.push(`${sheetName} satır ${rowNo} ${subj.label}: sayı değil "${String(v)}"`); rowOk = false; num.push(null); continue }
        if (i < 3 && n < 0) { rowErrors.push(`${sheetName} satır ${rowNo} ${subj.label} ${'DYB'[i]}: negatif değer`); rowOk = false }
        num.push(n)
      }
      const [d, y, b, n] = num
      if ((d ?? 0) + (y ?? 0) > subj.question_count) { rowErrors.push(`${sheetName} satır ${rowNo} ${subj.label}: D+Y (${(d ?? 0) + (y ?? 0)}) soru sayısını (${subj.question_count}) aşıyor`); rowOk = false; continue }
      const filled = d != null && y != null && b != null
      if (filled && d + y + b !== subj.question_count) warnings.push(`${sheetName} satır ${rowNo} ${subj.label}: D+Y+B (${d + y + b}) soru sayısından (${subj.question_count}) farklı`)
      if (n != null && Math.abs(n - ((d ?? 0) - (y ?? 0) / pen)) > 0.01) warnings.push(`${sheetName} satır ${rowNo} ${subj.label}: Excel neti (${n}) D ve Y'den hesaplanana uymuyor`)
      subjects.push({ exam_subject_id: sid, correct: d ?? 0, wrong: y ?? 0, blank: b ?? 0, excelNet: n })
    }
    if (rowOk && !subjects.length) { warnings.push(`${sheetName} satır ${rowNo}: "${examName}" satırında hiç sonuç yok, atlandı (girmedi sayılır)`); continue }
    if (rowOk) sheet.rows.push({ rowNo, date, examName, subjects })
  }
  return { sheet, errors, rowErrors, warnings }
}

/** Sayfa adı → öğrenci id; yalnız TAM eşleşme (full_name veya import_aliases), belirsizse/yoksa null. */
export function matchStudent(
  sheetName: string, students: Pick<Student, 'id' | 'full_name' | 'import_aliases'>[],
): string | null {
  const key = squash(sheetName)
  const hits = students.filter((s) => squash(s.full_name) === key || (s.import_aliases ?? []).some((a) => squash(a) === key))
  return hits.length === 1 ? hits[0].id : null
}

export type ExamGroup = { key: string; excelName: string; displayName: string; dates: string[]; institutionExamId: string | null; date: string | null }

export function groupExams(sheets: ParsedSheet[], existing: InstitutionExam[]): ExamGroup[] {
  const groups = new Map<string, ExamGroup>()
  for (const sh of sheets) for (const row of sh.rows) {
    const key = normalizeExamName(row.examName)
    const g = groups.get(key) ?? { key, excelName: row.examName, displayName: row.examName, dates: [], institutionExamId: null, date: null }
    if (row.date && !g.dates.includes(row.date)) g.dates.push(row.date)
    groups.set(key, g)
  }
  for (const g of groups.values()) {
    const ex = existing.find((e) => normalizeExamName(e.name) === g.key || (e.aliases ?? []).some((a) => normalizeExamName(a) === g.key))
    if (ex) { g.institutionExamId = ex.id; g.date = ex.exam_date; g.displayName = ex.name }
    else g.date = g.dates.length === 1 ? g.dates[0] : null
  }
  return [...groups.values()]
}

export type ImportAction = {
  studentId: string; groupKey: string; kind: 'yeni' | 'guncelle' | 'atla' | 'cakisma'
  diff?: string[]; resolution?: 'koru' | 'bagla_guncelle'
  /** Güncellenecek mevcut deneme (guncelle / bagla_guncelle). */
  examId?: string
  subjects: ParsedSubject[]
}
export type ExistingExam = { id: string; student_id: string; exam_date: string; institution_exam_id: string | null; subjects: CRSubjectResult[] }

// blank_count DB'de türetilmiş (soru − D − Y): yalnız D ve Y karşılaştırılır. Excel'de olmayan mevcut ders değişiklik sayılmaz (korunur).
const fmt = (s: { correct: number; wrong: number } | undefined) => (s ? `${s.correct}/${s.wrong}` : '—')
function diffSubjects(old: CRSubjectResult[], next: ParsedSubject[], labelOf: (id: number) => string): string[] {
  const out: string[] = []
  for (const n of next) {
    const o = old.find((x) => x.exam_subject_id === n.exam_subject_id)
    if (!o || o.correct !== n.correct || o.wrong !== n.wrong) out.push(`${labelOf(n.exam_subject_id)}: D/Y ${fmt(o)} → ${fmt(n)}`)
  }
  return out
}

/** Güncellemede Excel'de olmayan mevcut dersleri korur; Excel'deki dersler kazanır. */
export function mergeSubjects(existing: { exam_subject_id: number; correct: number; wrong: number; blank: number }[], incoming: ParsedSubject[]): ParsedSubject[] {
  const ids = new Set(incoming.map((i) => i.exam_subject_id))
  return [...incoming, ...existing.filter((e) => !ids.has(e.exam_subject_id)).map((e) => ({ ...e, excelNet: null }))]
}
type Sec = { section_name: string; max_questions: number; correct_count: number; wrong_count: number }
/** Yeniden kurulan bölümlere, alt ders sonucu olmayan (elle girilmiş) mevcut bölümleri ekler. */
export function mergeSections(
  existing: Sec[], rebuilt: Sec[], opts?: { existingSubjectSections: Set<string>; fullSections: Set<string> },
): Sec[] {
  const names = new Set(rebuilt.map((r) => r.section_name))
  const kept = (r: Sec) => {
    const ex = existing.find((e) => e.section_name === r.section_name)
    // Mevcut bölüm toplamı var, alt ders sonucu yok ve Excel bölümün tüm derslerini kapsamıyor → kısmi yeniden kurma yerine mevcut toplam korunur.
    return ex && opts && !opts.existingSubjectSections.has(r.section_name) && !opts.fullSections.has(r.section_name) ? ex : r
  }
  return [...rebuilt.map(kept), ...existing.filter((e) => !names.has(e.section_name))]
}

/** Bir kurum denemesine bağlanan tüm yazımları birleştirir: kayıt başına tek yazım (eski takma ad + seçilen yazımlar, normalize, tekrarsız). */
export function aliasUpdates(groups: { key: string; institutionExamId: string | null }[], exams: InstitutionExam[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const ie of exams) {
    const own = normalizeExamName(ie.name)
    const have = new Set((ie.aliases ?? []).map(normalizeExamName))
    const next = new Set(have)
    for (const g of groups) if (g.institutionExamId === ie.id && g.key !== own) next.add(g.key)
    if (next.size !== have.size) out.set(ie.id, [...next])
  }
  return out
}

/** Elle "yeni" denmiş ama (tarih, normalize ad) mevcut bir kurum denemesiyle aynı olan grubu o denemeye bağlar. */
export function resolveGroups(groups: ExamGroup[], exams: InstitutionExam[]): ExamGroup[] {
  return groups.map((g) => {
    if (g.institutionExamId || !g.date) return g
    const hit = exams.find((e) => e.exam_date === g.date && (normalizeExamName(e.name) === normalizeExamName(g.displayName) || normalizeExamName(e.name) === g.key))
    return hit ? { ...g, institutionExamId: hit.id, displayName: hit.name } : g
  })
}

/** Kurum denemesi önerisi: önce aynı ad/takma ad, sonra tarihi ±3 gün olanlar. */
export function rankInstitutionExams(g: ExamGroup, list: InstitutionExam[]): { exam: InstitutionExam; reason: 'ad' | 'tarih' | null }[] {
  const day = (d: string) => Date.parse(d + 'T00:00:00Z') / 86400000
  const score = (e: InstitutionExam) => {
    if (normalizeExamName(e.name) === g.key || (e.aliases ?? []).some((a) => normalizeExamName(a) === g.key)) return 0
    if (g.dates.some((d) => Math.abs(day(d) - day(e.exam_date)) <= 3)) return 1
    return 2
  }
  return [...list].sort((a, b) => score(a) - score(b) || a.exam_date.localeCompare(b.exam_date))
    .map((exam) => ({ exam, reason: ([ 'ad', 'tarih', null ] as const)[score(exam)] }))
}

export function planImport(input: {
  sheets: ParsedSheet[]; studentMap: Record<string, string | null>; groups: ExamGroup[]
  existingExams: ExistingExam[]; labelOf?: (subjectId: number) => string
}): { actions: ImportAction[]; blockers: string[] } {
  const labelOf = input.labelOf ?? ((id: number) => `ders #${id}`)
  const actions: ImportAction[] = []
  const blockers: string[] = []
  for (const g of input.groups) {
    if (!g.date) blockers.push(g.dates.length > 1 ? `"${g.displayName}" için birden fazla tarih var (${g.dates.join(', ')}): tek tarih seçin` : `"${g.displayName}" denemesinin tarihi yok: tarih girin`)
  }
  const used = new Map<string, string>()
  for (const sh of input.sheets) {
    const sid = input.studentMap[sh.sheetName]
    if (!sid) continue
    const prev = used.get(sid)
    if (prev) blockers.push(`"${prev}" ve "${sh.sheetName}" sayfaları aynı öğrenciye eşlenmiş`)
    else used.set(sid, sh.sheetName)
  }
  const byKey = new Map(input.groups.map((g) => [g.key, g]))
  for (const sh of input.sheets) {
    const studentId = input.studentMap[sh.sheetName]
    if (!studentId) continue
    const seen = new Set<string>()
    for (const row of sh.rows) {
      const key = normalizeExamName(row.examName)
      const g = byKey.get(key)
      if (!g || !g.date) continue
      if (seen.has(key)) { blockers.push(`${sh.sheetName}: "${row.examName}" sayfada birden fazla satırda`); continue }
      seen.add(key)
      const mine = input.existingExams.filter((e) => e.student_id === studentId)
      const linked = g.institutionExamId ? mine.find((e) => e.institution_exam_id === g.institutionExamId) : undefined
      const base = { studentId, groupKey: key, subjects: row.subjects }
      if (linked) {
        const diff = diffSubjects(linked.subjects, row.subjects, labelOf)
        actions.push(diff.length ? { ...base, kind: 'guncelle', examId: linked.id, diff } : { ...base, kind: 'atla', examId: linked.id })
        continue
      }
      const manual = mine.find((e) => e.exam_date === g.date && e.institution_exam_id == null)
      if (manual) actions.push({ ...base, kind: 'cakisma', examId: manual.id, resolution: 'koru', diff: diffSubjects(manual.subjects, row.subjects, labelOf) })
      else actions.push({ ...base, kind: 'yeni' })
    }
  }
  return { actions, blockers }
}
