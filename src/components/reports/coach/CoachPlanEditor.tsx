import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import AddToProgramPopover from '../../program/AddToProgramPopover'
import { evaluatePlan, suggestOutcome, type PlanExtras, type StudentReport } from '../../../lib/coachReportCore'
import { savePlan, saveReview } from '../../../lib/coachPlans'
import type { CoachPlan, CoachPlanFocus, CoachPlanReview, ExamType } from '../../../types/database'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const OUT = { tuttu: 'Tuttu', kismen: 'Kısmen', tutmadi: 'Tutmadı' } as const
type Outcome = keyof typeof OUT

type Props = {
  studentId: string; studentName: string; examType: ExamType
  report: StudentReport; extras: PlanExtras; current: CoachPlan | null
  onSaved: () => void; onClose: () => void
}

/** Plan kaydı (R1.8). Aktif plan (period_to ≥ bugün) varsa editör ondan dolar ve yerinde günceller, değerlendirme adımı yok.
 *  Süresi dolmuş/yoksa: önce (varsa) geçen planın sonucu istenir, sonra yeni plan yeni satır olarak yazılır. */
export default function CoachPlanEditor({ studentId, studentName, examType, report, extras, current, onSaved, onClose }: Props) {
  const active = current && current.period_to >= ymd(new Date()) ? current : null
  const needsReview = !!current && !active && !current.review
  const evals = current ? evaluatePlan(current, report, extras) : []
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>(() =>
    Object.fromEntries((current?.focus ?? []).map((f) => [f.key, suggestOutcome(f.metric.ref, evals.find((e) => e.key === f.key)?.delta ?? null)])))
  const [focus, setFocus] = useState<CoachPlanFocus[]>(() => (active ? active.focus : report.focus.slice(0, 2)).map((f) => ({ ...f })))
  const [commitment, setCommitment] = useState(active?.student_commitment ?? '')
  const [popover, setPopover] = useState<CoachPlanFocus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const patch = (i: number, p: Partial<CoachPlanFocus>) => setFocus(focus.map((f, j) => j === i ? { ...f, ...p } : f))

  async function save() {
    setBusy(true); setError(null)
    try {
      if (focus.some((f) => !f.action.trim())) throw new Error('Eylemi boş bir odak var; eylemi yaz ya da odağı kaldır.')
      if (needsReview && current) {
        const review: CoachPlanReview = { items: current.focus.map((f) => ({
          key: f.key, outcome: outcomes[f.key] ?? 'kismen', after: evals.find((e) => e.key === f.key)?.after ?? null,
        })) }
        await saveReview(current.id, review)
      }
      const today = new Date(); const end = new Date(); end.setDate(end.getDate() + 28)
      await savePlan(active
        ? { id: active.id, student_id: studentId, exam_type: examType, period_from: active.period_from, period_to: active.period_to, focus, student_commitment: commitment.trim() || null, review: active.review }
        : { student_id: studentId, exam_type: examType, period_from: ymd(today), period_to: ymd(end), focus, student_commitment: commitment.trim() || null, review: null })
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Plan kaydedilemedi.')
      setBusy(false)
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-panel cp-panel">
        <div className="modal-header"><h2>Koç planı — {studentName}</h2><button className="btn-icon" onClick={onClose} aria-label="Kapat"><X size={16} /></button></div>
        <div className="cp-body">
          {needsReview && current && (
            <section className="cp-sec">
              <h3>Geçen planın sonucu <small>{current.period_from} – {current.period_to}</small></h3>
              {current.focus.map((f) => (
                <div key={f.key} className="cp-rev">
                  <span><b>{f.label}</b><small>{f.action}{evals.find((e) => e.key === f.key)?.delta == null && ' (ölçülemedi — kontrol edin)'}</small></span>
                  <select value={outcomes[f.key]} onChange={(e) => setOutcomes({ ...outcomes, [f.key]: e.target.value as Outcome })}>
                    {(Object.keys(OUT) as Outcome[]).map((o) => <option key={o} value={o}>{OUT[o]}</option>)}
                  </select>
                </div>
              ))}
              <p className="cp-hint">Öneri rapordaki ölçüme göre doldu; değiştirebilirsin.</p>
            </section>
          )}
          <section className="cp-sec">
            <h3>{active ? 'Aktif plan' : 'Yeni plan'} <small>{active ? `${active.period_from} – ${active.period_to}` : 'bugünden 4 hafta'}</small></h3>
            {focus.map((f, i) => (
              <div key={f.key} className="cp-focus">
                <div className="cp-row"><b>{i + 1}. Odak</b>
                  <button className="btn btn-ghost btn-sm" onClick={() => setPopover(f)}><Plus size={12} /> Programa ekle</button>
                  <button className="btn-icon" onClick={() => setFocus(focus.filter((_, j) => j !== i))} aria-label="Odağı kaldır"><X size={14} /></button>
                </div>
                <label className="cp-f">Etiket<input value={f.label} onChange={(e) => patch(i, { label: e.target.value })} /></label>
                <label className="cp-f">Gerekçe<input value={f.reason} onChange={(e) => patch(i, { reason: e.target.value })} /></label>
                <label className="cp-f">Eylem<input value={f.action} onChange={(e) => patch(i, { action: e.target.value })} /></label>
              </div>
            ))}
            {!focus.length && <p className="cp-hint">Odak yok; yalnız öğrenci sözüyle de kaydedebilirsin.</p>}
            <label className="cp-f">Öğrenci: "Ben … yapacağım"
              <input value={commitment} onChange={(e) => setCommitment(e.target.value)} placeholder="her gün 20 paragraf sorusu çözeceğim" />
            </label>
          </section>
          {error && <div className="alert alert-error">{error}</div>}
        </div>
        <div className="cp-actions">
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Vazgeç</button>
          <button className="btn btn-primary" onClick={() => void save()} disabled={busy}>{busy ? 'Kaydediliyor…' : active ? 'Planı güncelle' : 'Planı kaydet'}</button>
        </div>
      </div>
      {popover && (
        <AddToProgramPopover
          studentId={studentId} studentName={studentName} originKind="gorusme" suggestedType="tekrar"
          examTopicId={popover.metric.kind === 'exam_topic' ? Number(popover.metric.ref) : null}
          onClose={() => setPopover(null)} onSuccess={() => setPopover(null)}
        />
      )}
    </div>
  )
}
