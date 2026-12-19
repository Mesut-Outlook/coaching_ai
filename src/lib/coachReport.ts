/** Koç Analiz Raporu yükleyicisi: Supabase'den okur, saf motoru (coachReportCore) besler. */
import { supabase } from './supabase'
import { loadReport360Data, type Report360Data } from './report360'
import { gradeCurriculum } from './curriculum'
import { catalogExamTypeFor, isLgsExamType } from './examSections'
import {
  buildCoachReport, defaultPeriod, type ClassReport, type CRCatalogSubject, type CRExam, type CRInstitutionExam, type CRStudent,
} from './coachReportCore'
import type { ExamType, Student } from '../types/database'

export { defaultPeriod }

export type CoachReportScope = {
  institutionId: string; examType: ExamType; periodFrom: string; periodTo: string; studentIds?: string[]
}

const PAGE = 1000
const CHUNK = 200
const chunks = <T,>(a: T[]) => Array.from({ length: Math.ceil(a.length / CHUNK) }, (_, i) => a.slice(i * CHUNK, (i + 1) * CHUNK))

/** Sayfalı okuma (Supabase 1000 satır sınırı). `build` her sayfa için .order('id').range() uygulanmış sorgu döner. */
async function pageAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let off = 0; ; off += PAGE) {
    const { data, error } = await build(off, off + PAGE - 1)
    if (error) throw new Error(error.message)
    if (!data?.length) break
    out.push(...data)
    if (data.length < PAGE) break
  }
  return out
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export async function loadCoachReport(
  scope: CoachReportScope,
  onProgress?: (done: number, total: number) => void,
): Promise<{ report: ClassReport; extras: Record<string, Report360Data | null>; extrasFailed: string[]; institutionName: string; examDate: string | null }> {
  const { institutionId, examType, periodFrom, periodTo } = scope
  const curriculum = isLgsExamType(examType) ? 'LGS' : 'YKS'

  // Kohort için kurumun bütün öğrencileri okunur; yalnız istenenlerin raporu döner.
  const students = (await pageAll<Student>((a, b) =>
    supabase.from('students').select('*').eq('institution_id', institutionId).eq('is_active', true)
      .order('id').range(a, b) as never)).filter((s) => gradeCurriculum(s.grade) === curriculum)

  const [catalogRows, instRows, instName, cal] = await Promise.all([
    supabase.from('exam_subjects').select('id,label,section_name,question_count,sort_order').eq('exam_type', catalogExamTypeFor(examType)).order('sort_order'),
    supabase.from('institution_exams').select('id,name,exam_date').eq('institution_id', institutionId).eq('exam_type', examType),
    supabase.from('institutions').select('name').eq('id', institutionId).maybeSingle(),
    supabase.from('exam_calendar').select('exam_date').eq('exam', isLgsExamType(examType) ? 'LGS' : 'YKS').maybeSingle(),
  ])
  if (catalogRows.error) throw new Error(catalogRows.error.message)
  if (instRows.error) throw new Error(instRows.error.message)
  if (instName.error) throw new Error(instName.error.message)
  if (cal.error) throw new Error(cal.error.message)
  const catalog = (catalogRows.data ?? []) as CRCatalogSubject[]
  const institutionExams = (instRows.data ?? []) as CRInstitutionExam[]
  const examDate = cal.data?.exam_date ?? null

  // Denemeler (tarihi null olanlar dahil)
  type ExamRow = { id: string; student_id: string; name: string; publisher: string | null; exam_date: string | null; institution_exam_id: string | null }
  const examRows: ExamRow[] = []
  for (const ids of chunks(students.map((s) => s.id))) {
    examRows.push(...await pageAll<ExamRow>((a, b) =>
      supabase.from('mock_exams').select('id,student_id,name,publisher,exam_date,institution_exam_id')
        .in('student_id', ids).eq('exam_type', examType)
        .or(`exam_date.is.null,and(exam_date.gte.${periodFrom},exam_date.lte.${periodTo})`)
        .order('id').range(a, b) as never))
  }

  const subjByExam = new Map<string, CRExam['subjects']>()
  const topicExams = new Set<string>()
  for (const ids of chunks(examRows.map((e) => e.id))) {
    const subs = await pageAll<{ mock_exam_id: string; exam_subject_id: number; correct_count: number; wrong_count: number; blank_count: number }>((a, b) =>
      supabase.from('mock_exam_subject_results').select('mock_exam_id,exam_subject_id,correct_count,wrong_count,blank_count')
        .in('mock_exam_id', ids).order('id').range(a, b) as never)
    for (const r of subs) {
      const l = subjByExam.get(r.mock_exam_id) ?? []
      l.push({ exam_subject_id: r.exam_subject_id, correct: r.correct_count, wrong: r.wrong_count, blank: r.blank_count })
      subjByExam.set(r.mock_exam_id, l)
    }
    const tops = await pageAll<{ mock_exam_id: string }>((a, b) =>
      supabase.from('mock_exam_topic_results').select('mock_exam_id').in('mock_exam_id', ids).order('id').range(a, b) as never)
    for (const t of tops) topicExams.add(t.mock_exam_id)
  }

  const examsByStudent = new Map<string, CRExam[]>()
  for (const e of examRows) {
    const l = examsByStudent.get(e.student_id) ?? []
    l.push({
      id: e.id, exam_date: e.exam_date, name: e.name, publisher: e.publisher, institution_exam_id: e.institution_exam_id,
      subjects: subjByExam.get(e.id) ?? [], hasTopics: topicExams.has(e.id),
    })
    examsByStudent.set(e.student_id, l)
  }

  const targetKey = isLgsExamType(examType)
    ? 'target_net_lgs'
    : examType === 'TYT'
      ? 'target_net_tyt'
      : examType === 'AYT'
        ? 'target_net_ayt'
        : null
  const crStudents: CRStudent[] = students.map((s) => ({
    id: s.id, full_name: s.full_name, grade: s.grade, target_net: targetKey ? (s[targetKey] ?? null) : null, exams: examsByStudent.get(s.id) ?? [],
  }))

  const full = buildCoachReport({
    examType, periodFrom, periodTo, referenceDate: ymd(new Date()), catalog, institutionExams, students: crStudents, examDate,
  })
  const want = scope.studentIds ? new Set(scope.studentIds) : null
  const report: ClassReport = want
    ? { ...full, students: full.students.filter((s) => want.has(s.studentId)), excluded: full.excluded.filter((s) => want.has(s.id)) }
    : full

  // ponytail: öğrenci başına 360 yükleyicisi; 100+ öğrencide toplu sorguya geç
  const extras: Record<string, Report360Data | null> = {}
  const extrasFailed: string[] = []
  const queue = report.students.map((s) => s.studentId)
  let done = 0
  onProgress?.(0, queue.length)
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try { extras[id] = await loadReport360Data(id, examType) } catch { extras[id] = null; extrasFailed.push(id) }
      onProgress?.(++done, report.students.length)
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])

  return { report, extras, extrasFailed, institutionName: instName.data?.name ?? '', examDate }
}
