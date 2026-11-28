/** Kurum denemeleri — G/Ç katmanı (excelImport ve Kurum Denemeleri ekranı ortak kullanır). */
import type { ExamType, InstitutionExam } from '../types/database'
import { supabase } from './supabase'
import { normalizeExamName } from './institutionExamsCore'

const PAGE = 1000
export async function pageAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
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

export async function listInstitutionExams(institutionId: string, examType: ExamType): Promise<InstitutionExam[]> {
  return pageAll<InstitutionExam>((a, b) =>
    supabase.from('institution_exams').select('*').eq('institution_id', institutionId).eq('exam_type', examType)
      .order('exam_date', { ascending: false }).order('id').range(a, b) as never)
}

export async function upsertInstitutionExam(row: Omit<InstitutionExam, 'id' | 'created_at'> & { id?: string }): Promise<InstitutionExam> {
  const { data, error } = await supabase.from('institution_exams').upsert(row as never).select('*').single()
  if (error) throw new Error(error.message)
  return data as InstitutionExam
}

export async function countLinkedExams(id: string): Promise<number> {
  const { count, error } = await supabase.from('mock_exams').select('id', { count: 'exact', head: true }).eq('institution_exam_id', id)
  if (error) throw new Error(error.message)
  return count ?? 0
}

/** Bağlı denemeler silinmez; FK `on delete set null` ile yalnız bağları kopar. */
export async function deleteInstitutionExam(id: string): Promise<void> {
  const { data, error } = await supabase.from('institution_exams').delete().eq('id', id).select('id')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('Yetki yok veya kayıt bulunamadı.')
}

/** Her denemeyi tek tek bağlar; unique ihlali (öğrenci zaten bu kurum denemesine bağlı) conflicts'e düşer, diğer hatalar fırlatılır. */
export async function linkExams(institutionExamId: string, mockExamIds: string[]): Promise<{ linked: number; conflicts: string[] }> {
  let linked = 0
  const conflicts: string[] = []
  for (const id of mockExamIds) {
    const { data, error } = await supabase.from('mock_exams').update({ institution_exam_id: institutionExamId } as never).eq('id', id).select('id')
    if (error) {
      if (error.code === '23505') conflicts.push(id)
      else throw new Error(error.message)
    } else if (!data?.length) throw new Error('Yetki yok veya kayıt bulunamadı.') // RLS süzdüyse sessizce "bağlandı" sayma
    else linked++
  }
  return { linked, conflicts }
}

export type UnlinkedExam = { id: string; name: string; publisher: string | null; exam_date: string; student_id: string }

/** Kurumun, hiçbir kurum denemesine bağlı olmayan denemeleri (öğrenci adıyla). */
export async function listUnlinkedExams(institutionId: string, examType: ExamType): Promise<{ exams: UnlinkedExam[]; students: Map<string, string> }> {
  const studs = await pageAll<{ id: string; full_name: string }>((a, b) =>
    supabase.from('students').select('id,full_name').eq('institution_id', institutionId).order('id').range(a, b) as never)
  const ids = studs.map((s) => s.id)
  const exams: UnlinkedExam[] = []
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200)
    exams.push(...await pageAll<UnlinkedExam>((a, b) =>
      supabase.from('mock_exams').select('id,name,publisher,exam_date,student_id').in('student_id', part)
        .eq('exam_type', examType).is('institution_exam_id', null).order('id').range(a, b) as never))
  }
  return { exams, students: new Map(studs.map((s) => [s.id, s.full_name])) }
}

/** Seçici için: kurumun son 60 gündeki kurum denemeleri. */
export async function listRecentInstitutionExams(institutionId: string, examType: ExamType): Promise<InstitutionExam[]> {
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)
  return (await listInstitutionExams(institutionId, examType)).filter((e) => e.exam_date >= since)
}

/** Kurum denemesi: önce (kurum, tür, tarih) adayları arasında normalize ad eşitliği ara, yoksa oluştur — "tekrar dene" tekil anahtarı bozmaz. */
export async function findOrCreateInstitutionExam(
  institutionId: string, examType: ExamType, name: string, date: string, publisher: string | null = null, alias?: string,
): Promise<{ id: string; created: boolean }> {
  const found = await supabase.from('institution_exams').select('id,name').eq('institution_id', institutionId)
    .eq('exam_type', examType).eq('exam_date', date).limit(1000)
  if (found.error) throw new Error(found.error.message)
  const want = normalizeExamName(name)
  const hit = ((found.data ?? []) as { id: string; name: string }[]).find((x) => normalizeExamName(x.name) === want)
  if (hit) return { id: hit.id, created: false }
  const { data, error } = await supabase.from('institution_exams')
    .insert({ institution_id: institutionId, exam_type: examType, name, publisher, exam_date: date, aliases: [alias ?? want] } as never)
    .select('id').single()
  if (error) throw new Error(error.message)
  return { id: (data as { id: string }).id, created: true }
}
