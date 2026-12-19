import type { ReactNode } from 'react'
import { evaluatePlan, studentPageCount, PROFILE_LABEL, heatBand, type SignalLevel, type StudentReport } from '../../../lib/coachReportCore'
import type { Report360Data } from '../../../lib/report360'
import type { CoachPlan, ExamType } from '../../../types/database'
import { isLgsExamType } from '../../../lib/examSections'
import { formatNetTr } from '../../../lib/homeSummaryCore'
import ParetoLossChart from '../../charts/ParetoLossChart'
import PriorityMatrixChart from '../../charts/PriorityMatrixChart'
import { NetTrendChart, ProfileQuadrant } from './charts'

const fmt = formatNetTr
const sgn = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`
const dm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : 'Tarihsiz')
const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
const LGS_NOTE = 'LGS puanı değildir'
const SIGNAL_LABEL = { sureklilik: 'Süreklilik', gidisat: 'Gidişat', istikrar: 'İstikrar', konum: 'Sınıf İçi Konum', cevaplama: 'Cevaplama Stratejisi' } as const
const LEVEL_LABEL: Record<SignalLevel, string> = { iyi: 'İYİ', dikkat: 'DİKKAT', oncelik: 'ÖNCELİK', az_veri: 'AZ VERİ' }
const FOLLOW_LABEL = { yuksek: 'Yüksek', orta: 'Orta', dusuk: 'Düşük' } as const
const HEAT = { negatif: '#F3BDBD', dusuk: '#FBE4D5', orta: '#FCF0C2', iyi: '#CFE8D0', cok_iyi: '#9ECDA6' } as const
const HEAT_LABEL = { negatif: 'negatif', dusuk: 'düşük', orta: 'orta', iyi: 'iyi', cok_iyi: 'çok iyi' } as const

type Props = {
  report: StudentReport; extras: Report360Data | null; institutionName: string; examType: ExamType
  examDate: string | null; reportDate: string; plan: CoachPlan | null; previousPlan: CoachPlan | null; planError?: boolean
  /** İlk sayfaya verilen `id` (kurum raporunda iç bağlantı hedefi). */
  anchorId?: string
  /** true: `.cr-print-root` sarmalayıcısı yok; üst bileşen sarar (toplu baskı). */
  bare?: boolean
}

function Header({ p, sub, pageNo, pageTotal }: { p: Props; sub: string; pageNo: number; pageTotal: number }) {
  const r = p.report
  const weeks = p.examDate ? Math.ceil((Date.parse(p.examDate) - Date.parse(p.reportDate)) / 604800000) : null
  return (
    <>
      <div className="cr-head">
        <div className="cr-brand"><b>{p.institutionName || 'Koçluk Merkezi'}</b></div>
        <div className="cr-title"><b>KOÇ ANALİZ RAPORU</b><span>{sub}</span></div>
        <div className="cr-student">
          <b>{r.name}</b>
          <span>
            Hedef: {p.examType} {fmt(r.target.value)} net{r.target.suggested ? ' (önerilen)' : ''}
            {isLgsExamType(p.examType) && <abbr title={LGS_NOTE}>*</abbr>}
            {weeks != null && weeks > 0 ? ` · sınava ${weeks} hafta` : ''}
          </span>
        </div>
      </div>
      <div className="cr-foot-fixed">
        <span>{p.institutionName} · Rapor tarihi {dmy(p.reportDate)}{isLgsExamType(p.examType) && ` · * Toplamlar katsayılı nettir, ${LGS_NOTE}.`}</span>
        <span>{r.name} · Sayfa {pageNo}/{pageTotal}</span>
      </div>
    </>
  )
}

function Kpi({ label, value, sub, tone, title, star }: { label: string; value: string; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad'; title?: string; star?: ReactNode }) {
  return (
    <div className="cr-kpi" title={title}>
      <small>{label}</small>
      <b className={tone ? `cr-${tone}` : undefined}>{value}{star}</b>
      {sub != null && <span>{sub}</span>}
    </div>
  )
}

function Kpis({ p }: { p: Props }) {
  const r = p.report
  const lgs = isLgsExamType(p.examType) ? LGS_NOTE : undefined
  const star = lgs ? <abbr title={lgs}>*</abbr> : null
  const delta = r.prevDelta
  const starter = r.kind === 'baslangic'
  const joinTone = r.attendance ? (r.attendance.joined / r.attendance.total >= 0.9 ? 'good' : r.attendance.joined / r.attendance.total >= 0.7 ? 'warn' : 'bad') : undefined
  return (
    <div className="cr-kpis">
      <Kpi label="Son deneme" value={fmt(r.last)} title={lgs} star={star}
        sub={delta == null ? undefined : <>önceki denemeye göre <i className={delta >= 0 ? 'cr-good' : 'cr-bad'}>{sgn(delta)}</i></>} />
      <Kpi label="Zirve" value={fmt(r.peak)} tone="good" sub={r.peakExamLabel} title={lgs} star={star} />
      <Kpi label="Dönem ortalaması" value={fmt(r.mean)} sub={`${r.exams.length} deneme`} title={lgs} star={star} />
      {starter
        ? <Kpi label="Hedefe mesafe" value={fmt(r.gapToMean)} sub={`Hedef ${fmt(r.target.value)} net${r.target.suggested ? ' (önerilen)' : ''}`} title={lgs} star={star} />
        : <Kpi label={`Son ${r.recentWindow} ortalama`} value={fmt(r.recentMean)} title={lgs} star={star}
            sub={r.olderMean != null && r.trend != null ? <>öncekiler ort. {fmt(r.olderMean)} · <i className={r.trend >= 0 ? 'cr-good' : 'cr-bad'}>{sgn(r.trend)}</i></> : undefined} />}
      {starter
        ? <Kpi label="Katılım" value={r.attendance ? `${r.attendance.joined}/${r.attendance.total}` : '–'} tone={joinTone} sub={r.missed.length ? `girmedi: ${r.missed.map((m) => dm(m.date)).join(', ')}` : undefined} />
        : <Kpi label="Hedefe mesafe" value={fmt(r.gapToMean)} sub={`ortalamaya göre · son denemeye göre ${fmt(r.gapToLast)}`} title={lgs} star={star} />}
      {starter
        ? <Kpi label="Yanlış oranı" value={`%${Math.round(r.answering.wrongPct)}`} tone={r.answering.quadrant === 'saglam' ? 'good' : 'bad'} sub="son 3 deneme" />
        : <Kpi label="Katılım" value={r.attendance ? `${r.attendance.joined}/${r.attendance.total}` : '–'} tone={joinTone}
            sub={r.attendance ? `%${Math.round((100 * r.attendance.joined) / r.attendance.total)}${r.missed.length ? ` · girmedi: ${r.missed.map((m) => dm(m.date)).join(', ')}` : ''}` : 'kurum denemesi yok'} />}
    </div>
  )
}

function Heatmap({ r }: { r: StudentReport }) {
  const last = r.exams.length - 1
  return (
    <div className="cr-card">
      <h4>TEST × DENEME ISI HARİTASI <small>Hücre: net · renk: verim (net/soru) · "·" cevap yok · kırmızı çerçeve: son deneme</small></h4>
      <table className="cr-heat">
        <thead>
          <tr>
            <th className="l">Test</th><th>Soru</th>
            {r.exams.map((e, i) => <th key={e.id} className={i === last ? 'cr-last' : undefined}>{dm(e.date)}<small>{e.label.length > 11 ? `${e.label.slice(0, 10)}…` : e.label}</small></th>)}
            <th>Ort.</th><th>Verim</th>
          </tr>
        </thead>
        <tbody>
          {r.heatmap.rows.map((row) => (
            <tr key={row.subjectId}>
              <td className="l">{row.label}</td><td className="q">{row.questions}</td>
              {row.cells.map((c, i) => (
                <td key={i} className={i === last ? 'cr-lastcell' : undefined} style={{ background: c == null ? '#F3F4F6' : HEAT[heatBand(c / row.questions)] }}>{c == null ? '·' : fmt(c)}</td>
              ))}
              <td className="dk">{fmt(row.mean)}</td><td className="dk">%{Math.round(row.efficiency * 100)}</td>
            </tr>
          ))}
          <tr className="tot">
            <td className="l">TOPLAM</td><td>{r.heatmap.rows.reduce((s, x) => s + x.questions, 0)}</td>
            {r.heatmap.total.map((t, i) => <td key={i}>{t == null ? "·" : fmt(t)}</td>)}
            <td>{fmt(r.mean)}</td><td />
          </tr>
        </tbody>
      </table>
      <div className="cr-legend">Verim: {(Object.keys(HEAT) as (keyof typeof HEAT)[]).map((k) => <span key={k}><i style={{ background: HEAT[k] }} />{HEAT_LABEL[k]}</span>)}</div>
    </div>
  )
}

function LastExamBars({ r }: { r: StudentReport }) {
  const lastExam = r.exams[r.exams.length - 1]
  return (
    <div className="cr-card">
      <h4>SON DENEME CEVAP DAĞILIMI <small>{lastExam ? dm(lastExam.date) : ''} · <i style={{ color: '#15803D' }}>D</i> <i style={{ color: '#B91C1C' }}>Y</i> B · sağda net</small></h4>
      {r.lastExamSections.map((s) => {
        const tot = Math.max(1, s.correct + s.wrong + s.blank)
        return (
          <div className="cr-dyb" key={s.section}>
            <span className="n">{s.section}</span>
            <div className="bar">
              <i style={{ width: `${(100 * s.correct) / tot}%`, background: '#2F9E5F' }}>{s.correct || ''}</i>
              <i style={{ width: `${(100 * s.wrong) / tot}%`, background: '#C73A3A' }}>{s.wrong || ''}</i>
              <i style={{ width: `${(100 * s.blank) / tot}%`, background: '#D1D5DB', color: '#374151' }}>{s.blank || ''}</i>
            </div>
            <b>{fmt(s.net)}</b>
          </div>
        )
      })}
    </div>
  )
}

function PathTable({ r, examType }: { r: StudentReport; examType: ExamType }) {
  const sum = (f: (x: StudentReport['path'][number]) => number) => Math.round(r.path.reduce((a, x) => a + f(x), 0) * 100) / 100
  const gain = sum((x) => x.gain), meanSum = sum((x) => x.mean), targetSum = sum((x) => x.target)
  const isLgs = isLgsExamType(examType)
  const unit = isLgs ? ' (ham net)' : ''
  return (
    <div className="cr-card">
      <h4>{fmt(r.target.value)} NETE DERS BAZINDA YOL{isLgs && <abbr title={LGS_NOTE}>*</abbr>} <small>boşluğa orantılı · koç düzenleyebilir{unit}</small></h4>
      <table className="cr-path">
        <thead><tr><th className="l">Bölüm</th><th>Ort.</th><th>Hedef</th><th>Artış</th><th>Verim</th></tr></thead>
        <tbody>
          {r.path.map((x) => (
            <tr key={x.section}>
              <td className="l">{x.section}</td><td>{fmt(x.mean)}</td><td><b>{fmt(x.target)}</b></td>
              <td className="cr-good">{sgn(x.gain)}</td><td>%{Math.round(x.effNow * 100)}→%{Math.round(x.effTarget * 100)}</td>
            </tr>
          ))}
          <tr className="tot">
            <td className="l">TOPLAM{isLgs ? ' (ham net)' : ''}</td><td>{fmt(meanSum)}</td><td>{fmt(targetSum)}</td><td>{sgn(gain)}</td><td />
          </tr>
        </tbody>
      </table>
      {Math.abs(meanSum - r.mean) > 0.01 && <div className="cr-fnote">TOPLAM ortalaması bölüm ortalamaları toplamıdır; dönem ortalaması {fmt(r.mean)}{!isLgs && ' (bölümler farklı deneme sayılarından hesaplanır)'}.</div>}
      <div className="cr-ladder-h">HEDEF MERDİVENİ <small>son {r.recentWindow} ort. {fmt(r.recentMean)} → {fmt(r.target.value)} net</small></div>
      <div className="cr-ladder">
        {r.ladder.map((v, i) => <div key={i} className={i === 3 ? 'top' : undefined} style={{ height: 26 + i * 6 }}><b>{v}</b></div>)}
      </div>
    </div>
  )
}

function Agenda({ r }: { r: StudentReport }) {
  return (
    <div className="cr-card">
      <h4>KOÇ GÖRÜŞME GÜNDEMİ</h4>
      <ol className="cr-agenda">{r.agenda.slice(0, 4).map((a, i) => <li key={i}>{a}</li>)}</ol>
    </div>
  )
}

function PlanBox({ r, plan, error }: { r: StudentReport; plan: CoachPlan | null; error?: boolean }) {
  const items = plan ? plan.focus : r.focus
  return (
    <div className="cr-card">
      <h4>4 HAFTALIK AKSİYON PLANI {!plan && <em className="cr-draft">{error ? 'Plan okunamadı' : 'Taslak — görüşmede birlikte tamamlanacak'}</em>}</h4>
      <ul className="cr-plan">
        {items.map((f, i) => <li key={f.key}><span className="box" /><span><b>{i + 1}. Odak</b> {f.action}<small>{f.reason}</small></span></li>)}
        {!items.length && <li><span className="box" /><span>Odak görüşmede belirlenecek.</span></li>}
      </ul>
      {plan?.student_commitment && <div className="cr-commit">Öğrenci sözü: {plan.student_commitment}</div>}
      <div className="cr-sign">Koç: ........................ · Veli görüşmesi: ☐ Planlandı ☐ Yapıldı</div>
    </div>
  )
}

function PrevPlanCard({ r, prev, extras }: { r: StudentReport; prev: CoachPlan; extras: Report360Data | null }) {
  const ev = evaluatePlan(prev, r, extras)
  const OUT = { tuttu: 'Tuttu', kismen: 'Kısmen', tutmadi: 'Tutmadı' } as const
  return (
    <div className="cr-card">
      <h4>GEÇEN PLANIN SONUCU <small>{dmy(prev.period_from)} – {dmy(prev.period_to)}</small></h4>
      <table className="cr-path">
        <tbody>
          {prev.focus.map((f) => {
            const e = ev.find((x) => x.key === f.key)
            const lowerBetter = f.metric.ref === 'cevaplama' // yanlış oranı: düşmesi iyi
            const scale = f.metric.ref === 'cevaplama' ? 1 : 100
            const d = e?.delta != null ? Math.round(e.delta * scale * 10) / 10 : null
            const good = d == null ? null : lowerBetter ? d < 0 : d > 0
            const out = prev.review?.items.find((i) => i.key === f.key)?.outcome
            return (
              <tr key={f.key}>
                <td className="l">{f.label}</td>
                <td>{e?.before != null ? `%${Math.round(e.before * scale)}` : '–'} → {e?.after != null ? `%${Math.round(e.after * scale)}` : '–'}</td>
                <td className={good == null ? undefined : good ? 'cr-good' : 'cr-bad'}>{d == null ? '' : `${d > 0 ? '+' : ''}${String(d).replace('.', ',')} puan`}</td>
                <td>{out ? OUT[out] : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ProcessStrip({ extras }: { extras: Report360Data | null }) {
  const k = extras?.kpi
  if (!k) return null
  const rows: [string, string][] = []
  const tc = k.taskCompletion4w
  if (tc.totalTasks > 0) rows.push(['Program tamamlama (4 hf)', `%${Math.round(tc.currentPct)} · önceki 4 haftaya göre ${tc.deltaPct >= 0 ? '+' : ''}${Math.round(tc.deltaPct)}`])
  if (k.taskAccuracy4w.accuracyPct != null) rows.push(['Ödev doğruluğu', `%${Math.round(k.taskAccuracy4w.accuracyPct)}`])
  // ponytail: geciken görev ve devamsızlık extras'ta yok; yeni sorgu eklenmedi
  if (!rows.length) return null
  return (
    <div className="cr-card">
      <h4>ÇALIŞMA SÜRECİ</h4>
      <div className="cr-process">{rows.map(([a, b]) => <div key={a}><small>{a}</small><b>{b}</b></div>)}</div>
    </div>
  )
}

function Page({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`cr-page${className ? ` ${className}` : ''}`}>{children}</section>
}

function Root({ bare, children }: { bare?: boolean; children: ReactNode }) {
  if (bare) return <>{children}</>
  return <div className="cr-print-root"><style>{'@page { size: A4 landscape; margin: 0 }'}</style>{children}</div>
}

export function CoachReportPages(p: Props) {
  const { report: r, extras, examType } = p
  const lgsMark = isLgsExamType(examType) ? <abbr title={LGS_NOTE}>*</abbr> : null
  const starter = r.kind === 'baslangic'
  const pages = studentPageCount(r, extras?.paretoLoss.bars ?? null)
  const hasTopics = pages === 3
  const sub = (n: number, t: string) => (starter ? 'Başlangıç Raporu · sınırlı deneme verisi (tek sayfa)' : `Sayfa ${n} · ${t}`)

  const diagnosis = (
    <div className="cr-card cr-diag">
      <h4>KOÇ TEŞHİSİ</h4>
      <p><b>{r.name.split(' ')[0]}</b>: {r.diagnosis}{lgsMark}</p>
            {r.dataWarnings.length > 0 && <div className="cr-warnline"><b>▲ Veri kontrolü:</b> {r.dataWarnings.slice(0, 3).join(' ')}{r.dataWarnings.length > 3 ? ` (+${r.dataWarnings.length - 3} uyarı daha)` : ''}</div>}
      {r.target.suggested && <div className="cr-note">Hedef net kayıtlı değil; zirve performansa göre önerilmiştir, koç günceller.</div>}
    </div>
  )

  let pareto: Report360Data['paretoLoss'] | null = null
  if (hasTopics && extras) {
    const pl = extras.paretoLoss
    const rest = pl.bars.slice(10)
    pareto = {
      ...pl, bars: pl.bars.slice(0, 10),
      otherBar: rest.length || pl.otherBar
        ? { lossNet: (pl.otherBar?.lossNet ?? 0) + rest.reduce((s, b) => s + b.lossNet, 0), topicCount: (pl.otherBar?.topicCount ?? 0) + rest.length }
        : null,
    }
  }

  return (
    <Root bare={p.bare}>
      <Page id={p.anchorId}>
        <Header p={p} sub={sub(1, 'Durum Fotoğrafı')} pageNo={1} pageTotal={pages} />
        <Kpis p={p} />
        {starter ? (
          <div className="cr-row" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
            <div className="cr-col"><Heatmap r={r} />{diagnosis}</div>
            <div className="cr-col"><LastExamBars r={r} /><Agenda r={r} /><PlanBox r={r} plan={p.plan} error={p.planError} /></div>
          </div>
        ) : (
          <>
            <div className="cr-row" style={{ gridTemplateColumns: '1.65fr 1fr' }}>
              <div className="cr-card">
                <h4>NET GELİŞİM GRAFİĞİ <small>Tarih sırasıyla tüm denemeler · kırmızı bant: girilmedi · kesik çizgi: eksik kayıt sonrası</small>{lgsMark}</h4>
                <NetTrendChart exams={r.exams} missed={r.missed} target={r.target.value} mean={r.mean} />
              </div>
              <div className="cr-card">
                <h4>KOÇ SİNYAL PANELİ <small>Takip önceliği: <b>{FOLLOW_LABEL[r.followUp]}</b></small></h4>
                {r.signals.map((s) => (
                  <div key={s.key} className={`cr-sig cr-lv-${s.level}`}>
                    <span className="dot" />
                    <div><b>{SIGNAL_LABEL[s.key]}</b><strong>{s.value}</strong><small>{s.detail}</small></div>
                    <em>{LEVEL_LABEL[s.level]}</em>
                  </div>
                ))}
              </div>
            </div>
            <div className="cr-row" style={{ gridTemplateColumns: '1.65fr 1fr' }}>
              <div className="cr-col">
                {p.previousPlan && <PrevPlanCard r={r} prev={p.previousPlan} extras={extras} />}
                {diagnosis}
                <ProcessStrip extras={extras} />
              </div>
              <div className="cr-card cr-profile">
                <h4>ÖĞRENCİ PROFİLİ</h4>
                <div className="body">
                  <ProfileQuadrant level={r.levelScore} stability={r.stabilityScore} />
                  <div>
                    <b>Bu dönem: {PROFILE_LABEL[r.profile]}</b>
                    <small>Seviye skoru {r.levelScore ?? '–'}/100{r.rank ? ` · sınıf grubunda ${r.rank.position}/${r.rank.of}` : ''}</small>
                    <small>İstikrar skoru {r.stabilityScore ?? '–'}/100</small>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </Page>

      {!starter && (
        <Page>
          <Header p={p} sub={sub(2, 'Ders Analizi ve Eylem Planı')} pageNo={2} pageTotal={pages} />
          <div className="cr-row" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
            <Heatmap r={r} />
            <LastExamBars r={r} />
          </div>
          <div className="cr-row" style={{ gridTemplateColumns: '1.1fr 1fr 1fr' }}>
            <PathTable r={r} examType={examType} />
            <Agenda r={r} />
            <PlanBox r={r} plan={p.plan} error={p.planError} />
          </div>
        </Page>
      )}

      {hasTopics && extras && pareto && (
        <Page>
          <Header p={p} sub={sub(3, 'Konu Düzeyi Analiz')} pageNo={3} pageTotal={pages} />
          <div className="cr-card"><h4>KARNE KONU VERİSİ <small>{r.exams.length} denemenin {r.topicExamCount} tanesinde konu verisi var</small></h4></div>
          <div className="cr-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <ParetoLossChart data={pareto} />
            <PriorityMatrixChart data={extras.priorityMatrix} />
          </div>
          <FocusTopics r={r} extras={extras} plan={p.plan} />
        </Page>
      )}
    </Root>
  )
}

function FocusTopics({ r, extras, plan }: { r: StudentReport; extras: Report360Data; plan: CoachPlan | null }) {
  const pts = [...extras.priorityMatrix.points].sort((a, b) => b.priorityScore - a.priorityScore)
  const rows = (plan ? plan.focus : r.focus).filter((f) => f.key !== 'cevaplama').map((f) => ({
    f, topics: pts.filter((x) => x.subjectName && f.label && (x.subjectName === f.label || x.subjectName.includes(f.label) || f.label.includes(x.subjectName))).slice(0, 4),
  })).filter((x) => x.topics.length)
  if (!rows.length) return null
  return (
    <div className="cr-card">
      <h4>ODAKLARIN SOMUT KONULARI</h4>
      {rows.map(({ f, topics }) => <p key={f.key} className="cr-ft"><b>{f.label}:</b> {topics.map((t) => t.examTopicName).join(' · ')}</p>)}
    </div>
  )
}
