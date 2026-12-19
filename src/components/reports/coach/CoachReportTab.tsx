import { useEffect, useState } from 'react'
import { Copy, MessageCircle, Printer, ClipboardList } from 'lucide-react'
import { loadCoachReport, defaultPeriod } from '../../../lib/coachReport'
import { parentSummaryText, resolvePlans, type ClassReport } from '../../../lib/coachReportCore'
import type { Report360Data } from '../../../lib/report360'
import { allowedExamTypesForGrade, defaultExamTypeForGrade } from '../../../lib/examSections'
import type { ExamType, Student } from '../../../types/database'
import { latestPlans, type PlanPair } from '../../../lib/coachPlans'
import { useAccess } from '../../../contexts/useAccess'
import CoachPlanEditor from './CoachPlanEditor'
import { openWhatsAppChat } from '../../../lib/whatsapp'
import { CoachReportPages } from './CoachReportPages'
import { StudentCardPage } from './StudentCardPage'
import { ParentSummaryPage } from './ParentSummaryPage'

type Output = 'koc' | 'ogrenci' | 'veli'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function CoachReportTab({ student }: { student: Student }) {
  const types = allowedExamTypesForGrade(student.grade)
  const [examType, setExamType] = useState<ExamType>(() => defaultExamTypeForGrade(student.grade))
  const [period, setPeriod] = useState(() => { const p = defaultPeriod(new Date()); return { from: p.from, to: p.to } })
  const [state, setState] = useState<
    | { status: 'loading' } | { status: 'error'; message: string }
    | { status: 'ok'; report: ClassReport; extras: Record<string, Report360Data | null>; extrasFailed: string[]; institutionName: string; examDate: string | null }
  >({ status: 'loading' })

  useEffect(() => {
    if (!student.institution_id) { setState({ status: 'error', message: 'Öğrencinin kurumu tanımlı değil.' }); return }
    if (period.from > period.to) return
    let live = true
    setState({ status: 'loading' })
    loadCoachReport({ institutionId: student.institution_id, examType, periodFrom: period.from, periodTo: period.to, studentIds: [student.id] })
      .then((r) => { if (live) setState({ status: 'ok', ...r }) })
      .catch((e: unknown) => { if (live) setState({ status: 'error', message: e instanceof Error ? e.message : 'Rapor yüklenemedi.' }) })
    return () => { live = false }
  }, [student.id, student.institution_id, examType, period.from, period.to])

  const { can } = useAccess()
  const [plans, setPlans] = useState<PlanPair>({ current: null, previous: null })
  const [plansState, setPlansState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [planKey, setPlanKey] = useState(0)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    let live = true
    setPlans({ current: null, previous: null }); setPlansState('loading')
    latestPlans(student.id, examType).then((p) => { if (live) { setPlans(p); setPlansState('ok') } }).catch(() => { if (live) setPlansState('error') })
    return () => { live = false }
  }, [student.id, examType, planKey])

  const [output, setOutput] = useState<Output>('koc')
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const reportDate = ymd(new Date())
  const rp = resolvePlans(plans, reportDate)
  const sr = state.status === 'ok' ? state.report.students[0] : undefined
  return (
    <div>
      <div className="cr-toolbar no-print">
        {types.length > 1 && (
          <label>Sınav türü
            <select value={examType} onChange={(e) => setExamType(e.target.value as ExamType)}>{types.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
        )}
        <label>Dönem başı<input type="date" value={period.from} onChange={(e) => e.target.value && setPeriod({ ...period, from: e.target.value })} /></label>
        <label>Dönem sonu<input type="date" value={period.to} onChange={(e) => e.target.value && setPeriod({ ...period, to: e.target.value })} /></label>
        <label>Çıktı
          <select value={output} onChange={(e) => setOutput(e.target.value as Output)}>
            <option value="koc">Koç raporu</option><option value="ogrenci">Öğrenci karnesi</option><option value="veli">Veli özeti</option>
          </select>
        </label>
        {output === 'veli' && sr && state.status === 'ok' && (() => {
          const text = parentSummaryText(sr, state.extras[sr.studentId] ?? null, { examType })
          return student.parent_phone_number
            ? <button className="btn btn-ghost btn-sm" onClick={() => openWhatsAppChat(student.parent_phone_number!, text)}><MessageCircle size={14} /> WhatsApp'a gönder</button>
            : <button className="btn btn-ghost btn-sm" onClick={() => { void navigator.clipboard.writeText(text).then(() => { setCopied('ok'); setTimeout(() => setCopied(null), 2000) }).catch(() => { setCopied('fail'); setTimeout(() => setCopied(null), 3000) }) }}><Copy size={14} /> {copied === 'ok' ? 'Kopyalandı' : copied === 'fail' ? 'Kopyalanamadı, metni elle seçin' : 'Metni kopyala'}</button>
        })()}
        {can('exams.manage') && <button className="btn btn-ghost btn-sm" disabled={!sr || plansState !== 'ok'} onClick={() => setEditing(true)}><ClipboardList size={14} /> Planı düzenle</button>}
        <button className="btn btn-primary btn-sm" disabled={!sr || period.from > period.to} onClick={() => window.print()}><Printer size={14} /> Yazdır / PDF</button>
      </div>
      {period.from > period.to && <div className="card" style={{ padding: 24, color: 'var(--critical-text)' }}>Dönem başı, dönem sonundan sonra olamaz.</div>}
      {period.from <= period.to && state.status === 'loading' && <div className="card" style={{ padding: 24, color: 'var(--ink-soft)' }}>Rapor hazırlanıyor…</div>}
      {period.from <= period.to && state.status === 'error' && <div className="card" style={{ padding: 24, color: 'var(--critical-text)' }}>{state.message}</div>}
      {period.from <= period.to && state.status === 'ok' && !sr && <div className="card" style={{ padding: 24, color: 'var(--ink-soft)' }}>Bu dönemde {examType} denemesi yok; rapor üretilemedi.</div>}
      {state.status === 'ok' && sr && state.extrasFailed.includes(sr.studentId) && <div className="alert alert-error no-print">Süreç ve konu verisi okunamadı; rapor yalnız deneme verisiyle üretildi. Sayfayı yenileyin.</div>}
      {plansState === 'error' && <div className="alert alert-error no-print">Plan okunamadı, sayfayı yenileyin.</div>}
      {editing && sr && state.status === 'ok' && (
        <CoachPlanEditor studentId={student.id} studentName={student.full_name} examType={examType} report={sr}
          extras={state.extras[sr.studentId] ?? null} current={plans.current}
          onSaved={() => { setEditing(false); setPlanKey((k) => k + 1) }} onClose={() => setEditing(false)} />
      )}
      {period.from <= period.to && state.status === 'ok' && sr && (
        <div className="cr-scroll">
          {output === 'koc' && (
            <CoachReportPages
              report={sr} extras={state.extras[sr.studentId] ?? null} institutionName={state.institutionName}
              examType={examType} examDate={state.examDate} reportDate={reportDate} plan={rp.active} previousPlan={rp.previous} planError={plansState === 'error'}
            />
          )}
          {output !== 'koc' && (() => {
            const weeksLeft = state.examDate ? Math.ceil((Date.parse(state.examDate) - Date.parse(reportDate)) / 604800000) : null
            const common = { report: sr, institutionName: state.institutionName, examType, weeksLeft, reportDate, plan: rp.active }
            return (
              <div className="cr-print-root">
                {output === 'ogrenci' ? <StudentCardPage {...common} /> : <ParentSummaryPage {...common} extras={state.extras[sr.studentId] ?? null} />}
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
}
