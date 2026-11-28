/** Koç planı (kapalı döngü) okuma/yazma. RLS: okuma reports.view, yazma exams.manage. */
import { supabase } from './supabase'
import type { CoachPlan, CoachPlanReview, ExamType } from '../types/database'

export type PlanPair = { current: CoachPlan | null; previous: CoachPlan | null }

export async function latestPlans(studentId: string, examType: ExamType): Promise<PlanPair> {
  const { data, error } = await supabase.from('coach_plans').select('*')
    .eq('student_id', studentId).eq('exam_type', examType).order('created_at', { ascending: false }).limit(2)
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as CoachPlan[]
  return { current: rows[0] ?? null, previous: rows[1] ?? null }
}

/** Kurum raporu için öğrenci başına okuma; 4'lü havuz (coachReport.ts ile aynı desen). Okunamayan öğrenciler `failed`'de döner (sessizce Taslak sayılmaz). */
export async function latestPlansFor(studentIds: string[], examType: ExamType): Promise<{ plans: Record<string, PlanPair>; failed: string[] }> {
  const out: Record<string, PlanPair> = {}
  const failed: string[] = []
  const queue = [...studentIds]
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try { out[id] = await latestPlans(id, examType) } catch { out[id] = { current: null, previous: null }; failed.push(id) }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return { plans: out, failed }
}

export async function savePlan(plan: Omit<CoachPlan, 'id' | 'created_at' | 'created_by'> & { id?: string }): Promise<CoachPlan> {
  const { id, ...fields } = plan
  // created_by: DB varsayılanı auth.uid()
  const q = id ? supabase.from('coach_plans').update(fields).eq('id', id) : supabase.from('coach_plans').insert(fields as never)
  const { data, error } = await q.select('*').single()
  if (error) throw new Error(error.message)
  return data as CoachPlan
}

export async function saveReview(planId: string, review: CoachPlanReview): Promise<void> {
  const { error } = await supabase.from('coach_plans').update({ review }).eq('id', planId)
  if (error) throw new Error(error.message)
}
