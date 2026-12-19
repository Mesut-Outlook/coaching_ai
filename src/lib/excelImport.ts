/** Excel içe aktarma — G/Ç katmanı (bağımlılıksız okuyucu: xlsxRead.ts). */
import type { ExamType, InstitutionExam, SaveExamReportPayload, Student } from '../types/database'
import { gradeCurriculum } from './curriculum'
import { catalogExamTypeFor, isLgsExamType } from './examSections'
import type { CRCatalogSubject, CRSubjectResult } from './coachReportCore'
import { supabase } from './supabase'
import { pageAll, findOrCreateInstitutionExam } from './institutionExams'
import { readXlsx } from './xlsxRead'
import { foldTr } from './turkishSearch'
import { mergeSections, mergeSubjects, type ExamGroup, type ExistingExam, type ImportAction } from './excelImportCore'

const chunk = <T,>(a: T[], n = 200): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

export const squashName = (s: string) => foldTr(s).replace(/\s+/g, ' ').trim()

export async function readWorkbook(file: File): Promise<{ sheetName: string; rows: unknown[][] }[]> {
  const sheets = await readXlsx(await file.arrayBuffer())
  return sheets.map((s) => ({ sheetName: s.name, rows: s.rows }))
}

export type ImportContext = {
  students: Pick<Student, 'id' | 'full_name' | 'import_aliases'>[]
  catalog: (CRCatalogSubject & { choice_group: string | null })[]
  institutionExams: InstitutionExam[]
}

export async function loadImportContext(institutionId: string, examType: ExamType): Promise<ImportContext> {
  const curriculum = isLgsExamType(examType) ? 'LGS' : 'YKS' // sınav türüne uymayan müfredattaki öğrenci listede çıkmaz
  const all = await pageAll<Pick<Student, 'id' | 'full_name' | 'import_aliases' | 'grade'>>((a, b) =>
    supabase.from('students').select('id,full_name,import_aliases,grade').eq('institution_id', institutionId)
      .eq('is_active', true).order('id').range(a, b) as never)
  const students = all.filter((s) => gradeCurriculum(s.grade) === curriculum).map(({ grade: _g, ...s }) => s)
  const [cat, inst] = await Promise.all([
    supabase.from('exam_subjects').select('id,label,section_name,question_count,sort_order,choice_group').eq('exam_type', catalogExamTypeFor(examType)).order('sort_order'),
    supabase.from('institution_exams').select('*').eq('institution_id', institutionId).eq('exam_type', examType),
  ])
  if (cat.error) throw new Error(cat.error.message)
  if (inst.error) throw new Error(inst.error.message)
  return { students, catalog: (cat.data ?? []) as ImportContext['catalog'], institutionExams: (inst.data ?? []) as InstitutionExam[] }
}

export async function loadExistingExams(studentIds: string[], examType: ExamType): Promise<ExistingExam[]> {
  const out: ExistingExam[] = []
  for (const ids of chunk(studentIds)) {
    const exams = await pageAll<{ id: string; student_id: string; exam_date: string; institution_exam_id: string | null }>((a, b) =>
      supabase.from('mock_exams').select('id,student_id,exam_date,institution_exam_id').in('student_id', ids)
        .eq('exam_type', examType).order('id').range(a, b) as never)
    for (const exIds of chunk(exams.map((e) => e.id))) {
      const subs = await pageAll<{ mock_exam_id: string; exam_subject_id: number; correct_count: number; wrong_count: number; blank_count: number }>((a, b) =>
        supabase.from('mock_exam_subject_results').select('mock_exam_id,exam_subject_id,correct_count,wrong_count,blank_count')
          .in('mock_exam_id', exIds).order('id').range(a, b) as never)
      for (const e of exams.filter((x) => exIds.includes(x.id))) {
        out.push({
          ...e,
          subjects: subs.filter((s) => s.mock_exam_id === e.id).map((s): CRSubjectResult => ({
            exam_subject_id: s.exam_subject_id, correct: s.correct_count, wrong: s.wrong_count, blank: s.blank_count,
          })),
        })
      }
    }
  }
  return out
}

type Prev = {
  exam: { name: string; publisher: string | null; score: number | null; percentile: number | null; ranks: unknown; coach_note: string | null }
  subjects: CRSubjectResult[]
  sections: Section[]
  topics: NonNullable<SaveExamReportPayload['topic_results']>
}
type Section = { section_name: string; max_questions: number; correct_count: number; wrong_count: number }

/** Güncellemede save_exam_report açık gönderilmeyen her şeyi sıfırlar → mevcut her şeyi okuyup geri göndeririz. */
async function loadPrev(examId: string): Promise<Prev> {
  const [ex, subs, secs, tops] = await Promise.all([
    supabase.from('mock_exams').select('name,publisher,score,percentile,ranks,coach_note').eq('id', examId).single(),
    supabase.from('mock_exam_subject_results').select('exam_subject_id,correct_count,wrong_count,blank_count').eq('mock_exam_id', examId).limit(1000),
    supabase.from('mock_exam_sections').select('section_name,max_questions,correct_count,wrong_count').eq('mock_exam_id', examId).limit(1000),
    supabase.from('mock_exam_topic_results').select('exam_topic_id,question_count,correct_count,wrong_count').eq('mock_exam_id', examId).limit(1000),
  ])
  for (const r of [ex, subs, secs, tops]) if (r.error) throw new Error(r.error.message)
  return {
    exam: ex.data as Prev['exam'],
    subjects: ((subs.data ?? []) as { exam_subject_id: number; correct_count: number; wrong_count: number; blank_count: number }[])
      .map((x) => ({ exam_subject_id: x.exam_subject_id, correct: x.correct_count, wrong: x.wrong_count, blank: x.blank_count })),
    sections: (secs.data ?? []) as Section[],
    topics: (tops.data ?? []) as Prev['topics'],
  }
}

export function buildPayload(
  action: ImportAction, group: ExamGroup, examType: ExamType, catalog: CRCatalogSubject[],
  institutionExamId: string | null, prev: Prev | null,
) {
  const byId = new Map(catalog.map((c) => [c.id, c]))
  const merged = prev ? mergeSubjects(prev.subjects, action.subjects) : action.subjects
  const subject_results = merged.filter((s) => byId.has(s.exam_subject_id)).map((s) => ({
    exam_subject_id: s.exam_subject_id,
    question_count: byId.get(s.exam_subject_id)!.question_count,
    correct_count: s.correct,
    wrong_count: s.wrong,
  }))
  const secs = new Map<string, Section>()
  for (const r of subject_results) {
    const name = byId.get(r.exam_subject_id)!.section_name
    const cur = secs.get(name) ?? { section_name: name, max_questions: 0, correct_count: 0, wrong_count: 0 }
    cur.max_questions += r.question_count; cur.correct_count += r.correct_count; cur.wrong_count += r.wrong_count
    secs.set(name, cur)
  }
  let sections = [...secs.values()]
  if (prev) {
    const secOf = (id: number) => byId.get(id)?.section_name
    const existingSubjectSections = new Set(prev.subjects.map((x) => secOf(x.exam_subject_id)).filter((x): x is string => !!x))
    const incoming = new Set(action.subjects.map((x) => x.exam_subject_id))
    const fullSections = new Set([...secs.keys()].filter((n) => catalog.filter((c) => c.section_name === n).every((c) => incoming.has(c.id))))
    sections = mergeSections(prev.sections, sections, { existingSubjectSections, fullSections })
  }
  return {
    exam: {
      ...(action.examId ? { id: action.examId } : {}),
      student_id: action.studentId, exam_type: examType, exam_date: group.date!, institution_exam_id: institutionExamId,
      name: prev ? prev.exam.name : group.displayName,
      ...(prev ? { publisher: prev.exam.publisher, score: prev.exam.score, percentile: prev.exam.percentile, ranks: prev.exam.ranks, coach_note: prev.exam.coach_note } : {}),
    },
    sections,
    subject_results,
    ...(prev ? { topic_results: prev.topics } : {}),
  }
}

export async function ensureInstitutionExam(institutionId: string, examType: ExamType, g: ExamGroup): Promise<string> {
  if (g.institutionExamId) return g.institutionExamId
  const { id } = await findOrCreateInstitutionExam(institutionId, examType, g.displayName, g.date!, null, g.key)
  return id
}

export async function saveAction(
  action: ImportAction, group: ExamGroup, examType: ExamType, catalog: CRCatalogSubject[], institutionExamId: string,
): Promise<void> {
  const prev = action.examId ? await loadPrev(action.examId) : null
  const payload = buildPayload(action, group, examType, catalog, institutionExamId, prev)
  const { error } = await supabase.rpc('save_exam_report', { p_payload: payload as never })
  if (error) throw new Error(error.message)
}

export async function addStudentAlias(student: Pick<Student, 'id' | 'import_aliases'>, sheetName: string): Promise<void> {
  const v = squashName(sheetName)
  const cur = student.import_aliases ?? []
  if (cur.some((x) => squashName(x) === v)) return
  const { error } = await supabase.from('students').update({ import_aliases: [...cur, v] } as never).eq('id', student.id)
  if (error) throw new Error(error.message)
}

/** Kurum denemesinin takma ad listesini yazar (aliasUpdates ile kayıt başına birleştirilmiş küme). */
export async function setExamAliases(id: string, aliases: string[]): Promise<void> {
  const { error } = await supabase.from('institution_exams').update({ aliases } as never).eq('id', id)
  if (error) throw new Error(error.message)
}
