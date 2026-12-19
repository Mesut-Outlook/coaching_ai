import { studentCardChartProps, type StudentReport } from '../../../lib/coachReportCore'
import type { CoachPlan, ExamType } from '../../../types/database'
import { isLgsExamType } from '../../../lib/examSections'
import { formatNetTr } from '../../../lib/homeSummaryCore'
import { NetTrendChart } from './charts'

export type OutputProps = {
  report: StudentReport; institutionName: string; examType: ExamType
  weeksLeft: number | null; reportDate: string; plan: CoachPlan | null
  anchorId?: string
}

export function CardHead({ p, title }: { p: OutputProps; title: string }) {
  const lgs = isLgsExamType(p.examType)
  return (
    <>
      <div className="cr-head">
        <div className="cr-brand"><b>{p.institutionName || 'Koçluk Merkezi'}</b></div>
        <div className="cr-title"><b>{title}</b></div>
        <div className="cr-student"><b>{p.report.name}</b></div>
      </div>
      <div className="cr-foot-fixed">
        <span>{p.institutionName} · {p.reportDate.slice(8, 10)}.{p.reportDate.slice(5, 7)}.{p.reportDate.slice(0, 4)}{lgs && ' · * Toplamlar katsayılı nettir, LGS puanı değildir.'}</span>
      </div>
    </>
  )
}

/** Öğrenci karnesi: tek sayfa, yalnız kendi gelişimi. Sıra, profil, takip önceliği ve başka öğrenci YOK. */
export function StudentCardPage(p: OutputProps) {
  const r = p.report
  const star = isLgsExamType(p.examType) ? <abbr title="LGS puanı değildir">*</abbr> : null
  const focus = (p.plan ? p.plan.focus : r.focus).slice(0, 2)
  const commit = p.plan?.student_commitment
  return (
    <section id={p.anchorId} className="cr-page">
      <CardHead p={p} title="DENEME KARNEM" />
      <div className="cr-row" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
        <div className="cr-card">
          <h4>NETLERİM <small>yalnız kendi denemelerim</small></h4>
          <NetTrendChart own star={isLgsExamType(p.examType)} {...studentCardChartProps(r)} />
        </div>
        <div className="cr-col">
          <div className="cr-card">
            <h4>İYİ GİDEN 2 ŞEY</h4>
            <ul className="cr-agenda">{r.strengthsYou.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
          <div className="cr-card">
            <h4>BU AYKİ 2 ODAK</h4>
            <ul className="cr-plan">
              {focus.map((f) => <li key={f.key}><span className="box" /><span>{f.action}</span></li>)}
              {!focus.length && <li><span className="box" /><span>Odak görüşmede birlikte belirlenecek.</span></li>}
            </ul>
          </div>
        </div>
      </div>
      <div className="cr-row" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
        <div className="cr-card">
          <h4>BEN …… YAPACAĞIM</h4>
          <div style={{ fontSize: 13, minHeight: 40, borderBottom: '1px dotted #9CA3AF', paddingTop: 6 }}>{commit ?? ''}</div>
        </div>
        <div className="cr-card">
          <h4>KISA HEDEFİM</h4>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{formatNetTr(r.shortTarget)}{star} net</div>
          <small>sonraki 2 denemede{p.weeksLeft != null && p.weeksLeft > 0 ? ` · sınava ${p.weeksLeft} hafta kaldı` : ''}</small>
        </div>
      </div>
    </section>
  )
}
