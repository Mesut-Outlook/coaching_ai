import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import PageHeader from '../components/layout/PageHeader'
import { useAccess } from '../contexts/useAccess'
import { loadCoachReport, defaultPeriod } from '../lib/coachReport'
import { resolvePlans, type ClassReport } from '../lib/coachReportCore'
import type { Report360Data } from '../lib/report360'
import type { ExamType } from '../types/database'
import { ALL_EXAM_TYPES } from '../lib/examSections'
import { latestPlansFor, type PlanPair } from '../lib/coachPlans'
import { CoachReportPages } from '../components/reports/coach/CoachReportPages'
import { StudentCardPage } from '../components/reports/coach/StudentCardPage'
import { ClassSummaryPage, type SummarySort } from '../components/reports/coach/ClassSummaryPage'
import { studentAnchor } from '../components/reports/coach/anchor'

type Output = 'koc' | 'karne'
type Loaded = { plans: Record<string, PlanPair>; planFailed: string[]; report: ClassReport; extras: Record<string, Report360Data | null>; extrasFailed: string[]; institutionName: string; examDate: string | null }
const FOLLOW_RANK = { yuksek: 0, orta: 1, dusuk: 2 } as const
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function KurumRaporuPage() {
  const { memberships, activeInstitutionId } = useAccess()
  const institutions = memberships.filter((m, i, a) => a.findIndex((x) => x.institution_id === m.institution_id) === i)
  const [instId, setInstId] = useState(activeInstitutionId ?? institutions[0]?.institution_id ?? '')
  const [examType, setExamType] = useState<ExamType>('TYT')
  const [period, setPeriod] = useState(() => { const p = defaultPeriod(new Date()); return { from: p.from, to: p.to } })
  const [output, setOutput] = useState<Output>('koc')
  const [sort, setSort] = useState<SummarySort>('ad')
  const [progress, setProgress] = useState<[number, number]>([0, 0])
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | ({ status: 'ok' } & Loaded)>({ status: 'loading' })
  const badPeriod = period.from > period.to

  useEffect(() => { if (!instId) setInstId(activeInstitutionId ?? institutions[0]?.institution_id ?? '') }, [instId, activeInstitutionId, institutions])

  useEffect(() => {
    if (!instId) { setState({ status: 'error', message: 'Kurum seçilmedi.' }); return }
    if (badPeriod) return
    let live = true
    setState({ status: 'loading' }); setProgress([0, 0])
    loadCoachReport({ institutionId: instId, examType, periodFrom: period.from, periodTo: period.to }, (d, t) => { if (live) setProgress([d, t]) })
      .then(async (r) => { const { plans, failed } = await latestPlansFor(r.report.students.map((x) => x.studentId), examType); if (live) setState({ status: 'ok', plans, planFailed: failed, ...r }) })
      .catch((e: unknown) => { if (live) setState({ status: 'error', message: e instanceof Error ? e.message : 'Rapor yüklenemedi.' }) })
    return () => { live = false }
  }, [instId, examType, period.from, period.to, badPeriod])

  const ok = !badPeriod && state.status === 'ok' && state.report.students.length > 0
  const reportDate = ymd(new Date())
  const sorted = state.status === 'ok'
    ? [...state.report.students].sort((a, b) => (output === 'koc' && sort === 'takip' ? FOLLOW_RANK[a.followUp] - FOLLOW_RANK[b.followUp] : 0) || a.name.localeCompare(b.name, 'tr'))
    : []
  const weeksLeft = state.status === 'ok' && state.examDate ? Math.ceil((Date.parse(state.examDate) - Date.parse(reportDate)) / 604800000) : null

  return (
    <section className="screen">
      <PageHeader title="Kurum raporu" subtitle="Sınıf özeti ve her öğrencinin koç raporu tek PDF'te. Önerilen: ayda bir, görüşmelerden önce." />
      <div className="cr-toolbar no-print">
        {institutions.length > 1 && (
          <label>Kurum
            <select value={instId} onChange={(e) => setInstId(e.target.value)}>
              {institutions.map((m) => <option key={m.institution_id} value={m.institution_id}>{m.institution_name}</option>)}
            </select>
          </label>
        )}
        <label>Sınav türü
          <select value={examType} onChange={(e) => setExamType(e.target.value as ExamType)}>{ALL_EXAM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
        </label>
        <label>Dönem başı<input type="date" value={period.from} onChange={(e) => e.target.value && setPeriod({ ...period, from: e.target.value })} /></label>
        <label>Dönem sonu<input type="date" value={period.to} onChange={(e) => e.target.value && setPeriod({ ...period, to: e.target.value })} /></label>
        <label>Çıktı
          <select value={output} onChange={(e) => setOutput(e.target.value as Output)}>
            <option value="koc">Koç raporu (özet + öğrenciler)</option><option value="karne">Öğrenci karneleri (toplu)</option>
          </select>
        </label>
        {output === 'koc' && (
          <label>Özet sırası
            <select value={sort} onChange={(e) => setSort(e.target.value as SummarySort)}><option value="ad">Ada göre</option><option value="takip">Takip önceliğine göre</option></select>
          </label>
        )}
        {output === 'karne' && <span className="ie-note">Her karneyi yalnız kendi öğrencisi/velisiyle paylaşın — bu PDF tüm öğrencileri içerir.</span>}
        <button className="btn btn-primary btn-sm" disabled={!ok} onClick={() => window.print()}><Printer size={14} /> Tümünü yazdır</button>
      </div>
      {badPeriod && <div className="card" style={{ padding: 24, color: 'var(--critical-text)' }}>Dönem başı, dönem sonundan sonra olamaz.</div>}
      {!badPeriod && state.status === 'loading' && (
        <div className="card" style={{ padding: 24, color: 'var(--ink-soft)' }}>
          Rapor hazırlanıyor… {progress[1] > 0 && `${progress[0]}/${progress[1]} öğrenci`}
          <div className="cr-progress"><i style={{ width: `${progress[1] ? (100 * progress[0]) / progress[1] : 0}%` }} /></div>
        </div>
      )}
      {!badPeriod && state.status === 'error' && <div className="card" style={{ padding: 24, color: 'var(--critical-text)' }}>{state.message}</div>}
      {!badPeriod && state.status === 'ok' && !ok && <div className="card" style={{ padding: 24, color: 'var(--ink-soft)' }}>Bu dönemde {examType} denemesi olan öğrenci yok.</div>}
      {ok && state.status === 'ok' && state.extrasFailed.length > 0 && <div className="alert alert-error no-print">{state.extrasFailed.length} öğrencinin süreç/konu verisi okunamadı; bu öğrencilerin raporu yalnız deneme verisiyle üretildi. Sayfayı yenileyin.</div>}
      {ok && state.status === 'ok' && state.planFailed.length > 0 && <div className="alert alert-error no-print">{state.planFailed.length} öğrencinin planı okunamadı; bu öğrencilerde plan kutusu "Plan okunamadı" gösterir. Sayfayı yenileyin.</div>}
      {ok && state.status === 'ok' && (
        <div className="cr-scroll">
          <div className="cr-print-root">
            <style>{'@page { size: A4 landscape; margin: 0 }'}</style>
            {output === 'koc' && <ClassSummaryPage report={state.report} students={sorted} extras={state.extras} institutionName={state.institutionName} examType={examType} reportDate={reportDate} />}
            {sorted.map((r) => { const pl = resolvePlans(state.plans[r.studentId] ?? { current: null, previous: null }, reportDate); return output === 'koc'
              ? <CoachReportPages key={r.studentId} bare anchorId={studentAnchor(r.studentId)} report={r} extras={state.extras[r.studentId] ?? null}
                  institutionName={state.institutionName} examType={examType} examDate={state.examDate} reportDate={reportDate} plan={pl.active} previousPlan={pl.previous} planError={state.planFailed.includes(r.studentId)} />
              : <StudentCardPage key={r.studentId} anchorId={studentAnchor(r.studentId)} report={r} institutionName={state.institutionName}
                  examType={examType} weeksLeft={weeksLeft} reportDate={reportDate} plan={pl.active} /> })}
          </div>
        </div>
      )}
    </section>
  )
}
