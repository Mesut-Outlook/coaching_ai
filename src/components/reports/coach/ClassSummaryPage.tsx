import { studentAnchor } from './anchor'
import { PROFILE_LABEL, studentPageCount, type ClassReport, type SignalKey, type SignalLevel } from '../../../lib/coachReportCore'
import type { ExamType } from '../../../types/database'
import { isLgsExamType } from '../../../lib/examSections'
import { formatNetTr } from '../../../lib/homeSummaryCore'
import type { Report360Data } from '../../../lib/report360'

const fmt = formatNetTr
const KEYS: SignalKey[] = ['sureklilik', 'gidisat', 'istikrar', 'konum', 'cevaplama']
const KEY_LABEL: Record<SignalKey, string> = { sureklilik: 'Süreklilik', gidisat: 'Gidişat', istikrar: 'İstikrar', konum: 'Sınıf İçi Konum', cevaplama: 'Cevaplama Stratejisi' }
const LEVEL_LABEL: Record<SignalLevel, string> = { iyi: 'İyi', dikkat: 'Dikkat', oncelik: 'Öncelik', az_veri: 'Az veri' }
const MARK: Record<SignalLevel, string> = { iyi: 'İ', dikkat: 'D', oncelik: 'Ö', az_veri: '–' }
const FOLLOW_LABEL = { yuksek: 'Yüksek', orta: 'Orta', dusuk: 'Düşük' } as const
const LGS_NOTE = 'LGS puanı değildir'
const FIRST = 12 // ilk sayfada KPI'lar yer kaplar
const REST = 17

export type SummarySort = 'ad' | 'takip'

/** `students` çağıranın sıraladığı sırayla gelir; sayfa numaraları bu sıraya göre hesaplanır. */
type Props = { report: ClassReport; students: ClassReport['students']; extras: Record<string, Report360Data | null>; institutionName: string; examType: ExamType; reportDate: string }

export function ClassSummaryPage({ report, students: rows, extras, institutionName, examType, reportDate }: Props) {
  const { summary, excluded } = report
  const lgs = isLgsExamType(examType)
  const star = lgs ? <abbr title={LGS_NOTE}>*</abbr> : null
  const pages: (typeof rows)[] = [rows.slice(0, FIRST)]
  for (let i = FIRST; i < rows.length; i += REST) pages.push(rows.slice(i, i + REST))
  const firstPage: Record<string, number> = {}
  let next = pages.length + 1
  for (const r of rows) { firstPage[r.studentId] = next; next += studentPageCount(r, extras[r.studentId]?.paretoLoss.bars ?? null) }
  const d = `${reportDate.slice(8, 10)}.${reportDate.slice(5, 7)}.${reportDate.slice(0, 4)}`
  return (
    <>
      {pages.map((chunk, pi) => (
        <section key={pi} className="cr-page">
          <div className="cr-head">
            <div className="cr-brand"><b>{institutionName || 'Koçluk Merkezi'}</b></div>
            <div className="cr-title"><b>KOÇ ANALİZ RAPORU</b><span>Sınıf özeti · {examType}{pages.length > 1 ? ` · ${pi + 1}/${pages.length}` : ''}</span></div>
            <div className="cr-student"><b>{summary.count} öğrenci</b></div>
          </div>
          <div className="cr-foot-fixed">
            <span>{institutionName} · Rapor tarihi {d}{lgs && ` · * Toplamlar katsayılı nettir, ${LGS_NOTE}.`}</span>
            <span>Sınıf özeti · Sayfa {pi + 1}/{pages.length}</span>
          </div>
          {pi === 0 && (
            <div className="cr-kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <div className="cr-kpi"><small>Öğrenci</small><b>{summary.count}</b></div>
              <div className="cr-kpi"><small>Sınıf ortalaması</small><b>{fmt(summary.classMean)}{star}</b></div>
              <div className="cr-kpi"><small>Sınıf son deneme ort.</small><b>{fmt(summary.classLastMean)}{star}</b></div>
              <div className="cr-kpi"><small>Yakın takip</small><b className={summary.followUpHigh ? 'cr-bad' : undefined}>{summary.followUpHigh}</b><span>takip önceliği yüksek</span></div>
            </div>
          )}
          <table className="cr-sum">
            <thead>
              <tr>
                <th>#</th><th className="l">Öğrenci</th><th>Deneme (katılım)</th><th>Son</th><th>Ort.</th><th>Zirve</th><th>Hedef</th><th>Gidişat</th>
                <th>Sinyaller</th><th>Veri</th><th>Takip önceliği</th><th className="l">Bu dönem</th><th>Sayfa</th>
              </tr>
            </thead>
            <tbody>
              {chunk.map((r, i) => (
                <tr key={r.studentId}>
                  <td>{(pi === 0 ? 0 : FIRST + (pi - 1) * REST) + i + 1}</td>
                  <td className="l"><b>{r.name}</b></td>
                  <td>{r.attendance ? `katılım ${r.attendance.joined}/${r.attendance.total}` : `${r.exams.length} deneme`}</td>
                  <td>{fmt(r.last)}</td><td>{fmt(r.mean)}</td><td>{fmt(r.peak)}</td><td>{fmt(r.target.value)}{r.target.suggested ? '°' : ''}</td>
                  <td className={r.trend == null ? undefined : r.trend >= 0 ? 'cr-good' : 'cr-bad'}>{r.trend == null ? '–' : `${r.trend > 0 ? '+' : ''}${fmt(r.trend)}`}</td>
                  <td className="cr-dots">
                    {KEYS.map((k) => {
                      const s = r.signals.find((x) => x.key === k)
                      const lv = s?.level ?? 'az_veri'
                      return <i key={k} className={`cr-lv-${lv}`} title={`${KEY_LABEL[k]}: ${LEVEL_LABEL[lv]}`}>{MARK[lv]}</i>
                    })}
                  </td>
                  <td className="cr-bad" title={r.dataWarnings.join(' ')}>{r.dataWarnings.length ? '▲' : ''}</td>
                  <td><span className={`cr-fu cr-fu-${r.followUp}`}>{FOLLOW_LABEL[r.followUp]}</span></td>
                  <td className="l">Bu dönem: {PROFILE_LABEL[r.profile]}</td>
                  <td><a href={`#${studentAnchor(r.studentId)}`}>{firstPage[r.studentId]}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
          {pi === pages.length - 1 && (
            <div className="cr-note">
              Sinyaller: Süreklilik, Gidişat, İstikrar, Sınıf İçi Konum, Cevaplama Stratejisi (İ iyi, D dikkat, Ö öncelik, – az veri; yeşil, sarı, kırmızı, gri). ° önerilen hedef. ▲ veri kontrolü gerekli (öğrenci raporunda ayrıntı).
              {excluded.length > 0 && <> Rapor dışı: {excluded.map((e) => `${e.name} (${e.reason})`).join(', ')}.</>}
            </div>
          )}
        </section>
      ))}
    </>
  )
}
