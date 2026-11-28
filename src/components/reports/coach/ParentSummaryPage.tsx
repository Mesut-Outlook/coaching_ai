import { parentSummaryText } from '../../../lib/coachReportCore'
import type { Report360Data } from '../../../lib/report360'
import { CardHead, type OutputProps } from './StudentCardPage'

/** Veli özeti: sayfa, WhatsApp metniyle (`parentSummaryText`) birebir aynı içeriği çizer — tek kaynak. */
export function ParentSummaryPage(p: OutputProps & { extras: Report360Data | null }) {
  const blocks = parentSummaryText(p.report, p.extras, { examType: p.examType }).split('\n\n').slice(1)
  return (
    <section className="cr-page">
      <CardHead p={p} title="VELİ ÖZETİ" />
      {blocks.map((b, i) => (
        <div key={i} className="cr-card" style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, fontFamily: b.includes('▇') || b.includes('░') ? 'monospace' : undefined }}>{b}</div>
      ))}
    </section>
  )
}
