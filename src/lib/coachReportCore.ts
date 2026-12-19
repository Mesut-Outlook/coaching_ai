/**
 * Koç Analiz Raporu saf motoru — Supabase import etmez (report360Core deseni).
 * Ders adı listesi gömülü değil: gruplar katalogdaki `section_name`, sıra `sort_order`.
 * LGS: toplam `weightedNet` (katsayılı net) — "puan" değildir.
 */
import type { CoachPlanFocus, ExamType, Grade } from '../types/database'
import { calcNet, round2 } from './examReport'
import { SECTIONS_CONFIG, weightedNet, wrongPenaltyFor, isLgsExamType } from './examSections'
import { getMaxNetForExamType, type ErrorQuadrant, type Report360Data } from './report360Core'
import { buildExamTrendLines, generateParentSupportTips } from './parentSummaryCore'

export type Cohort = '9-10' | '11' | '12+M' | 'LGS'
export type SignalLevel = 'iyi' | 'dikkat' | 'oncelik' | 'az_veri'
export type SignalKey = 'sureklilik' | 'gidisat' | 'istikrar' | 'konum' | 'cevaplama'
export type Signal = { key: SignalKey; level: SignalLevel; value: string; detail: string }

export const COACH_REPORT_THRESHOLDS = {
  sureklilik: { iyi: 90, dikkat: 70 },
  gidisat: { iyi: 2, oncelik: -5 },
  istikrar: { iyi: 6, dikkat: 10 },
  cevaplama: { yanlis: 15, bos: 15 },
  minExamsForTrend: 4,
  minCohort: 5,
  starterMaxExams: 3,
  konum: { iyi: 67, oncelik: 33 },
  takip: { yuksek: 3 },
} as const
const T = COACH_REPORT_THRESHOLDS

export type CRSubjectResult = { exam_subject_id: number; correct: number; wrong: number; blank: number }
export type CRExam = {
  id: string; exam_date: string | null; name: string; publisher: string | null
  institution_exam_id: string | null; subjects: CRSubjectResult[]; hasTopics: boolean
}
export type CRCatalogSubject = { id: number; label: string; section_name: string; question_count: number; sort_order: number }
export type CRInstitutionExam = { id: string; name: string; exam_date: string }
export type CRStudent = { id: string; full_name: string; grade: Grade; target_net: number | null; exams: CRExam[] }
export type CoachReportInput = {
  examType: ExamType; periodFrom: string; periodTo: string; referenceDate: string
  catalog: CRCatalogSubject[]; institutionExams: CRInstitutionExam[]; students: CRStudent[]; examDate: string | null
}
export type ProfileKind = 'yildiz' | 'yuksek_dalgali' | 'tavan' | 'temel' | 'baslangic'
export const PROFILE_LABEL: Record<ProfileKind, string> = {
  yildiz: 'Yıldız', yuksek_dalgali: 'Yüksek · Dalgalı', tavan: 'İstikrarlı · Tavanı Yükseltilmeli', temel: 'temel güçlendirme', baslangic: 'Başlangıç · veri az',
}

export type HeatBand = 'negatif' | 'dusuk' | 'orta' | 'iyi' | 'cok_iyi'

export type StudentReport = {
  studentId: string; name: string; cohort: Cohort; kind: 'tam' | 'baslangic'
  exams: { id: string; date: string | null; label: string; total: number; relative: number | null }[]
  missed: { id: string; name: string; date: string }[]
  dataWarnings: string[]
  topicExamCount: number
  last: number; prevDelta: number | null; peak: number; peakExamLabel: string; mean: number
  recentMean: number; recentWindow: 1 | 3; olderMean: number | null; trend: number | null
  std: number | null; attendance: { joined: number; total: number } | null
  target: { value: number; suggested: boolean }; gapToMean: number; gapToLast: number
  shortTarget: number; ladder: [number, number, number, number]
  rank: { position: number; of: number } | null; levelScore: number | null; stabilityScore: number | null
  profile: ProfileKind; signals: Signal[]; followUp: 'yuksek' | 'orta' | 'dusuk'
  answering: { quadrant: ErrorQuadrant; wrongPct: number; blankPct: number }
  heatmap: {
    rows: { subjectId: number; label: string; questions: number; cells: (number | null)[]; mean: number; efficiency: number }[]
    total: (number | null)[]
  }
  lastExamSections: { section: string; correct: number; wrong: number; blank: number; net: number }[]
  path: { section: string; questions: number; mean: number; target: number; gain: number; effNow: number; effTarget: number }[]
  focus: CoachPlanFocus[]
  agenda: string[]
  strengths: string[]
  /** Öğrenci karnesi için ikinci tekil kişi; koç raporu `strengths` (3. kişi) değişmez. */
  strengthsYou: string[]
  diagnosis: string
}
export type ClassReport = {
  students: StudentReport[]
  excluded: { id: string; name: string; reason: string }[]
  summary: { count: number; classMean: number; classLastMean: number; followUpHigh: number }
}

export function cohortOf(grade: Grade): Cohort {
  if (grade === '7. Sınıf' || grade === '8. Sınıf') return 'LGS'
  if (grade === '9. Sınıf' || grade === '10. Sınıf') return '9-10'
  if (grade === '11. Sınıf') return '11'
  return '12+M'
}

export function suggestedTarget(peak: number, maxNet: number): number {
  return Math.min(maxNet, Math.ceil(peak / 5) * 5 + 10)
}

export function buildLadder(base: number, target: number): [number, number, number, number] {
  const s = (i: number) => Math.round(base + ((target - base) * i) / 4)
  return [s(1), s(2), s(3), s(4)]
}

export function heatBand(e: number): HeatBand {
  return e < 0 ? 'negatif' : e < 0.25 ? 'dusuk' : e < 0.5 ? 'orta' : e < 0.75 ? 'iyi' : 'cok_iyi'
}

/** exam_topic metriği için gereken en küçük 360 dilimi (priorityMatrix.points[].accuracyPct, %0..100). */
export type PlanExtras = { priorityMatrix: { points: { examTopicId: number; accuracyPct: number }[] } } | null

export function evaluatePlan(plan: { focus: CoachPlanFocus[] }, current: StudentReport, extras: PlanExtras = null) {
  return plan.focus.map((f) => {
    const before = f.metric.before
    let after: number | null = null
    if (f.metric.kind === 'section') {
      after = f.metric.ref === 'cevaplama'
        ? current.answering.wrongPct
        : (current.path.find((p) => p.section === f.metric.ref)?.effNow ?? null)
    } else {
      const pt = extras?.priorityMatrix.points.find((x) => String(x.examTopicId) === f.metric.ref)
      after = pt ? round2(pt.accuracyPct / 100) : null
    }
    return { key: f.key, before, after, delta: before != null && after != null ? round2(after - before) : null }
  })
}

/** R1.8 yaşam döngüsü: süresi (period_to) geçmiş son plan "geçen plan" olur; aktif plan yoksa rapor motor taslağını basar. */
export function resolvePlans<T extends { period_to: string }>(
  pair: { current: T | null; previous: T | null }, reportDate: string,
): { active: T | null; previous: T | null } {
  const { current, previous } = pair
  return current && current.period_to < reportDate ? { active: null, previous: current } : { active: current, previous }
}

/** Koça önerilen sonuç: verim ≥ +0,05 tuttu, > 0 kısmen, aksi tutmadı. Cevaplama: birim yanlış-yüzdesi puanı; ≥3 puan düşüş tuttu, herhangi düşüş kısmen. Ölçülemediyse kısmen. */
export function suggestOutcome(ref: string, delta: number | null): 'tuttu' | 'kismen' | 'tutmadi' {
  if (delta == null) return 'kismen'
  if (ref === 'cevaplama') return -delta >= 3 ? 'tuttu' : delta < 0 ? 'kismen' : 'tutmadi'
  const d = delta
  return d >= 0.05 ? 'tuttu' : d > 0 ? 'kismen' : 'tutmadi'
}

const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`
const fmt = (n: number) => n.toFixed(2).replace('.', ',')

type Prepared = {
  st: CRStudent; cohort: Cohort
  exams: (CRExam & { total: number; relative: number | null })[]
  dataWarnings: string[]
}

export function buildCoachReport(input: CoachReportInput): ClassReport {
  const { examType, catalog } = input
  const pen = wrongPenaltyFor(examType)
  const byId = new Map(catalog.map((c) => [c.id, c]))
  const inPeriod = (d: string | null) => d == null || (d >= input.periodFrom && d <= input.periodTo)
  const instExams = input.institutionExams
    .filter((i) => i.exam_date >= input.periodFrom && i.exam_date <= input.periodTo)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date))

  const sectionNets = (e: CRExam) => {
    const m = new Map<string, number>()
    for (const r of e.subjects) {
      const c = byId.get(r.exam_subject_id)
      if (c) m.set(c.section_name, (m.get(c.section_name) ?? 0) + (r.correct - r.wrong / pen))
    }
    return m
  }
  const totalOf = (e: CRExam) => {
    const secs = [...sectionNets(e)].map(([section_name, net]) => ({ section_name, net }))
    return round2(isLgsExamType(examType) ? weightedNet(secs) : secs.reduce((s, x) => s + x.net, 0))
  }

  const excluded: ClassReport['excluded'] = []
  const prepared: Prepared[] = []
  for (const st of input.students) {
    const inP = st.exams
      .filter((e) => inPeriod(e.exam_date))
      .sort((a, b) => (a.exam_date ?? '').localeCompare(b.exam_date ?? '') || a.id.localeCompare(b.id))
    // Ders sonucu girilmemiş (satır yok ya da hepsi 0 doğru/0 yanlış) denemeler hiçbir metriğe girmez.
    const isEmpty = (e: CRExam) => e.subjects.every((r) => r.correct === 0 && r.wrong === 0)
    const dataWarnings: string[] = inP.filter(isEmpty).map((e) => `"${e.name}" denemesinde ders sonucu yok; hesaba katılmadı.`)
    const exams = inP.filter((e) => !isEmpty(e)).map((e) => ({ ...e, total: totalOf(e), relative: null as number | null }))
    if (!inP.length) excluded.push({ id: st.id, name: st.full_name, reason: 'Dönemde deneme yok' })
    else if (!exams.length) excluded.push({ id: st.id, name: st.full_name, reason: 'Deneme ders sonucu girilmemiş' })
    else {
      const allSecs = new Set(exams.flatMap((e) => [...sectionNets(e).keys()]))
      for (const e of exams) {
        const mine = sectionNets(e)
        for (const s of allSecs) if (!mine.has(s)) dataWarnings.push(`${dm(e.exam_date ?? '0000-00-00')} denemesinde ${s} sonucu yok.`)
        for (const r of e.subjects) {
          const c = byId.get(r.exam_subject_id)
          if (c && r.correct - r.wrong / pen > c.question_count) dataWarnings.push(`${dm(e.exam_date ?? '0000-00-00')} ${c.label}: net ${fmt(round2(r.correct - r.wrong / pen))}, soru sayısı ${c.question_count}; veri hatalı olabilir.`)
        }
      }
      prepared.push({ st, cohort: cohortOf(st.grade), exams, dataWarnings })
    }
  }

  // Kohort ve göreli fark
  const cohortSize = new Map<Cohort, number>()
  for (const p of prepared) cohortSize.set(p.cohort, (cohortSize.get(p.cohort) ?? 0) + 1)
  const peers = new Map<string, number[]>()
  for (const p of prepared) for (const e of p.exams) {
    if (e.institution_exam_id) {
      const k = `${p.cohort}|${e.institution_exam_id}`
      peers.set(k, [...(peers.get(k) ?? []), e.total])
    }
  }
  for (const p of prepared) for (const e of p.exams) {
    const arr = e.institution_exam_id ? peers.get(`${p.cohort}|${e.institution_exam_id}`) : undefined
    if (arr && arr.length >= T.minCohort) e.relative = round2(e.total - avg(arr))
  }
  const means = new Map(prepared.map((p) => [p.st.id, avg(p.exams.map((e) => e.total))]))

  const weeksLeft = input.examDate
    ? Math.ceil((Date.parse(input.examDate) - Date.parse(input.referenceDate)) / 604800000)
    : null
  const maxNet = getMaxNetForExamType(examType)

  const students = prepared.map((p): StudentReport => {
    const { st, cohort, exams, dataWarnings } = p
    const totals = exams.map((e) => e.total)
    const n = totals.length
    const meanRaw = avg(totals)
    const lastExam = exams[n - 1]
    const peakExam = exams.reduce((b, e) => (e.total > b.total ? e : b))
    const win: 1 | 3 = n >= T.minExamsForTrend ? 3 : 1
    const recentRaw = avg(totals.slice(-win))
    const olderRaw = n > win ? avg(totals.slice(0, n - win)) : null
    const trendRaw = olderRaw == null ? null : recentRaw - olderRaw
    const stdRaw = n >= 2 ? Math.sqrt(avg(totals.map((t) => (t - meanRaw) ** 2))) : null
    const kind = n <= T.starterMaxExams ? 'baslangic' : 'tam'
    const enough = n >= T.minExamsForTrend

    // Katılım
    const linked = new Set(exams.map((e) => e.institution_exam_id).filter(Boolean))
    const attendance = instExams.length ? { joined: instExams.filter((i) => linked.has(i.id)).length, total: instExams.length } : null
    const missed = instExams.filter((i) => !linked.has(i.id)).map(({ id, name, exam_date }) => ({ id, name, date: exam_date }))

    // Hedef
    const suggested = st.target_net == null
    const targetValue = st.target_net ?? suggestedTarget(peakExam.total, maxNet)
    const ladder = buildLadder(recentRaw, targetValue)

    // Sıra
    const same = prepared.filter((q) => q.cohort === cohort)
    const rank = (cohortSize.get(cohort) ?? 0) >= T.minCohort
      ? { position: 1 + same.filter((q) => means.get(q.st.id)! > meanRaw).length, of: same.length }
      : null
    const levelScore = rank ? Math.round((100 * (rank.of - rank.position)) / (rank.of - 1)) : null
    const stabilityScore = stdRaw == null ? null : Math.min(100, Math.max(0, Math.round(100 - 4 * stdRaw)))
    const profile: ProfileKind = !rank || kind === 'baslangic' || levelScore == null || stabilityScore == null
      ? 'baslangic'
      : levelScore >= 50 ? (stabilityScore >= 50 ? 'yildiz' : 'yuksek_dalgali') : stabilityScore >= 50 ? 'tavan' : 'temel'

    // Cevaplama: son 3 deneme
    let S = 0, Y = 0, B = 0
    for (const e of exams.slice(-3)) for (const r of e.subjects) {
      const c = byId.get(r.exam_subject_id)
      if (c) { S += c.question_count; Y += r.wrong; B += r.blank }
    }
    const wrongPct = S ? round2((Y / S) * 100) : 0
    const blankPct = S ? round2((B / S) * 100) : 0
    const hw = wrongPct >= T.cevaplama.yanlis
    const hb = blankPct >= T.cevaplama.bos
    const quadrant: ErrorQuadrant = hw ? (hb ? 'konu_eksigi' : 'riskli_isaretleme') : hb ? 'sure_strateji' : 'saglam'

    // Gidişat: mümkünse göreli farktan
    const lastK = exams.slice(-T.minExamsForTrend)
    const useRel = n >= T.minExamsForTrend && lastK.every((e) => e.relative != null)
    const gSeries = useRel ? exams.filter((e) => e.relative != null).map((e) => e.relative as number) : totals
    const gTrend = gSeries.length > 3 ? avg(gSeries.slice(-3)) - avg(gSeries.slice(0, -3)) : null

    // Sinyaller
    const sig: Signal[] = []
    if (!attendance) sig.push({ key: 'sureklilik', level: 'az_veri', value: '–', detail: 'Dönemde kurum denemesi yok' })
    else {
      const pct = (100 * attendance.joined) / attendance.total
      sig.push({
        key: 'sureklilik', value: `%${Math.round(pct)}`, detail: `${attendance.joined}/${attendance.total} kurum denemesine girdi`,
        level: pct >= T.sureklilik.iyi ? 'iyi' : pct >= T.sureklilik.dikkat ? 'dikkat' : 'oncelik',
      })
    }
    sig.push(!enough || gTrend == null
      ? { key: 'gidisat', level: 'az_veri', value: trendRaw == null ? '–' : fmt(trendRaw), detail: `${T.minExamsForTrend} denemeden az veri` }
      : {
        key: 'gidisat', value: `${gTrend > 0 ? '+' : ''}${fmt(gTrend)}`,
        detail: useRel ? 'yayın farkı düzeltildi' : 'yayın farkı düzeltilmedi',
        level: gTrend >= T.gidisat.iyi ? 'iyi' : gTrend <= T.gidisat.oncelik ? 'oncelik' : 'dikkat',
      })
    sig.push(!enough || stdRaw == null
      ? { key: 'istikrar', level: 'az_veri', value: stdRaw == null ? '–' : fmt(stdRaw), detail: `${T.minExamsForTrend} denemeden az veri` }
      : {
        key: 'istikrar', value: `±${fmt(stdRaw)}`, detail: 'net standart sapması',
        level: stdRaw <= T.istikrar.iyi ? 'iyi' : stdRaw <= T.istikrar.dikkat ? 'dikkat' : 'oncelik',
      })
    sig.push(!rank || levelScore == null
      ? { key: 'konum', level: 'az_veri', value: '–', detail: `Sınıf grubunda ${T.minCohort}'ten az öğrenci` }
      : {
        key: 'konum', value: `${rank.position}/${rank.of}`, detail: 'dönem ortalamasına göre sınıf grubu sırası',
        level: levelScore >= T.konum.iyi ? 'iyi' : levelScore < T.konum.oncelik ? 'oncelik' : 'dikkat',
      })
    sig.push(S === 0 ? { key: 'cevaplama', level: 'az_veri', value: '–', detail: 'Alt ders sonucu yok' } : {
      key: 'cevaplama', value: `Y %${Math.round(wrongPct)} · B %${Math.round(blankPct)}`, detail: 'son 3 deneme',
      level: quadrant === 'saglam' ? 'iyi' : quadrant === 'konu_eksigi' ? 'oncelik' : 'dikkat',
    })
    const oncelikN = sig.filter((s) => s.level === 'oncelik').length
    const followUp = oncelikN >= T.takip.yuksek ? 'yuksek' : oncelikN >= 1 ? 'orta' : 'dusuk'

    // Isı haritası
    const present = [...new Set(exams.flatMap((e) => e.subjects.map((r) => r.exam_subject_id)))]
      .map((id) => byId.get(id)).filter((c): c is CRCatalogSubject => !!c)
      .sort((a, b) => a.sort_order - b.sort_order)
    const rows = present.map((c) => {
      const cells = exams.map((e) => {
        const r = e.subjects.find((x) => x.exam_subject_id === c.id)
        return r ? calcNet(r.correct, r.wrong, pen) : null
      })
      const mean = round2(avg(cells.filter((x): x is number => x != null)))
      return { subjectId: c.id, label: c.label, questions: c.question_count, cells, mean, efficiency: round2(mean / c.question_count) }
    })

    // Bölüm (section_name) toplamları
    const sectionOrder = new Map<string, number>()
    const sectionQ = new Map<string, number>()
    for (const c of present) {
      sectionOrder.set(c.section_name, Math.min(sectionOrder.get(c.section_name) ?? Infinity, c.sort_order))
      sectionQ.set(c.section_name, (sectionQ.get(c.section_name) ?? 0) + c.question_count)
    }
    const sections = [...sectionOrder.keys()].sort((a, b) => sectionOrder.get(a)! - sectionOrder.get(b)!)
    const secMean = new Map(sections.map((s) => {
      const per = exams.map((e) => sectionNets(e).get(s)).filter((x): x is number => x != null)
      return [s, avg(per)]
    }))
    // LGS: boşluklar katsayıyla tartılır, pay tartılı birimde bölünür, gain ham net'e geri çevrilir.
    const kOf = (sec: string) => (isLgsExamType(examType) ? (SECTIONS_CONFIG.LGS.find((t) => t.name === sec)?.katsayi ?? 1) : 1)
    const ks = sections.map(kOf)
    const gaps = sections.map((s) => Math.max(0, sectionQ.get(s)! - secMean.get(s)!))
    const wSum = gaps.reduce((a, g, i) => a + g * ks[i], 0)
    // Açık = hedef − bölüm ortalamaları toplamı (bölümler farklı deneme alt kümelerinden hesaplanır).
    const secMeanR = sections.map((s) => round2(secMean.get(s)!))
    const base = secMeanR.reduce((a, m, i) => a + m * ks[i], 0)
    const open = Math.max(0, round2(targetValue - base))
    const gains = gaps.map((g, i) => (wSum ? round2((open * g * ks[i]) / wSum / ks[i]) : 0))
    if (wSum) {
      // yuvarlama artığı en büyük boşluklu bölüme (tartılı birimde toplam = open)
      const big = gaps.indexOf(Math.max(...gaps))
      const rest = open - gains.reduce((a, g, i) => a + g * ks[i], 0)
      gains[big] = round2(gains[big] + rest / ks[big])
    }
    const path = sections.map((s, i) => {
      const q = sectionQ.get(s)!, m = secMeanR[i]
      return { section: s, questions: q, mean: m, target: round2(m + gains[i]), gain: gains[i], effNow: round2(m / q), effTarget: round2((m + gains[i]) / q) }
    })

    const ls = new Map<string, { correct: number; wrong: number; blank: number }>()
    for (const r of lastExam.subjects) {
      const c = byId.get(r.exam_subject_id)
      if (!c) continue
      const a = ls.get(c.section_name) ?? { correct: 0, wrong: 0, blank: 0 }
      a.correct += r.correct; a.wrong += r.wrong; a.blank += r.blank
      ls.set(c.section_name, a)
    }
    const lastExamSections = sections.filter((s) => ls.has(s)).map((s) => {
      const a = ls.get(s)!
      return { section: s, ...a, net: calcNet(a.correct, a.wrong, pen) }
    })

    // Odak (öneri, en çok 2)
    const act = weeksLeft != null && weeksLeft <= 12 ? 'tekrar + deneme' : 'konu tamamlama'
    const weakest = [...path].sort((a, b) => a.effNow - b.effNow)
    const wantAnswering = sig[4].level === 'oncelik'
    const focus: CoachPlanFocus[] = weakest.slice(0, wantAnswering ? 1 : 2).map((w) => ({
      key: `section:${w.section}`, label: w.section,
      reason: `${w.section} verimi %${Math.round(w.effNow * 100)}; hedef için +${fmt(w.gain)} net`,
      action: `${w.section}: ${act}`, metric: { kind: 'section', ref: w.section, before: w.effNow },
    }))
    if (wantAnswering) focus.push({
      key: 'cevaplama', label: 'Cevaplama stratejisi',
      reason: `Yanlış %${Math.round(wrongPct)} ve boş %${Math.round(blankPct)} birlikte yüksek`,
      action: 'Cevaplama stratejisi: bildiğin soruyu önce çöz, emin olmadığını ele',
      metric: { kind: 'section', ref: 'cevaplama', before: wrongPct },
    })

    // Güçlü yönler (en az 2)
    const best = [...path].sort((a, b) => b.effNow - a.effNow)[0]
    const cands: [string, string][] = []
    if (sig[1].level === 'iyi') cands.push([`Son denemelerde net artışı var (${sig[1].value}).`, `Son denemelerde netlerin artıyor (${sig[1].value}).`])
    if (lastExam.total === peakExam.total && n > 1) cands.push([`Son deneme dönemin zirvesi (${fmt(lastExam.total)} net).`, `Son denemen dönemin zirvesi (${fmt(lastExam.total)} net).`])
    if (sig[0].level === 'iyi') cands.push([`Kurum denemelerine düzenli katılıyor (${sig[0].value}).`, `Kurum denemelerine düzenli katıldın (${sig[0].value}).`])
    if (sig[2].level === 'iyi') cands.push([`Netleri istikrarlı (${sig[2].value}).`, `Netlerin istikrarlı seyrediyor (${sig[2].value}).`])
    if (best) cands.push([`${best.section} en verimli grubu (%${Math.round(best.effNow * 100)}).`, `${best.section} en verimli grubun (%${Math.round(best.effNow * 100)}).`])
    cands.push([`Dönemde ${n} deneme girdi.`, `Dönemde ${n} deneme girdin.`], [`Son denemede ${fmt(lastExam.total)} net yaptı.`, `Son denemede ${fmt(lastExam.total)} net yaptın.`])
    const strengths = cands.slice(0, 2).map((c) => c[0])
    const strengthsYou = cands.slice(0, 2).map((c) => c[1])

    const agenda = [
      'Son denemede seni en çok ne zorladı?',
      'Bu dönem kendini nasıl hissediyorsun? (uyku, motivasyon, kaygı)',
      ...[...missed].reverse().map((m) => `${dm(m.date)}'de neler oldu, bir sonraki denemeye engel var mı?`),
    ].slice(0, 4)

    const diagnosis = `${strengths[0]}${focus.length ? ` Öncelik: ${focus.map((f) => f.label).join(' ve ')}; hedef` : ' Hedef'} ${fmt(targetValue)}, dönem ortalaması ${fmt(meanRaw)}.`

    return {
      studentId: st.id, name: st.full_name, cohort, kind,
      exams: exams.map((e) => ({ id: e.id, date: e.exam_date, label: e.name, total: e.total, relative: e.relative })),
      missed, dataWarnings, topicExamCount: exams.filter((e) => e.hasTopics).length,
      last: round2(lastExam.total), prevDelta: n > 1 ? round2(lastExam.total - exams[n - 2].total) : null,
      peak: round2(peakExam.total), peakExamLabel: peakExam.name, mean: round2(meanRaw),
      recentMean: round2(recentRaw), recentWindow: win, olderMean: olderRaw == null ? null : round2(olderRaw),
      trend: trendRaw == null ? null : round2(trendRaw),
      std: stdRaw == null ? null : round2(stdRaw), attendance,
      target: { value: targetValue, suggested }, gapToMean: round2(targetValue - meanRaw), gapToLast: round2(targetValue - lastExam.total),
      shortTarget: ladder[0], ladder, rank, levelScore, stabilityScore, profile, signals: sig, followUp,
      answering: { quadrant, wrongPct, blankPct },
      heatmap: { rows, total: totals },
      lastExamSections, path, focus, agenda, strengths, strengthsYou, diagnosis,
    }
  })

  return {
    students, excluded,
    summary: {
      count: students.length,
      classMean: students.length ? round2(avg(students.map((s) => s.mean))) : 0,
      classLastMean: students.length ? round2(avg(students.map((s) => s.last))) : 0,
      followUpHigh: students.filter((s) => s.followUp === 'yuksek').length,
    },
  }
}

/** Güz: 1 Eyl–31 Oca, Bahar: 1 Şub–30 Haz. Yerel tarih (UTC kayması yok). Temmuz–Ağustos → yaklaşan Güz. */
export function defaultPeriod(today: Date): { from: string; to: string; label: string } {
  const y = today.getFullYear(), m = today.getMonth() + 1
  if (m >= 2 && m <= 6) return { from: `${y}-02-01`, to: `${y}-06-30`, label: `Bahar Dönemi ${y - 1}–${y}` }
  const y0 = m >= 7 ? y : y - 1
  return { from: `${y0}-09-01`, to: `${y0 + 1}-01-31`, label: `Güz Dönemi ${y0}–${y0 + 1}` }
}

// --- Öğrenci karnesi + veli özeti (aynı StudentReport'tan; sıra/profil/takip/risk ASLA yazılmaz) ---
export type OutputOpts = { examType: ExamType }
const LGS_FOOT = '* Toplamlar katsayılı nettir, LGS puanı değildir.'

/** Öğrenci karnesi düz metni. Plan yokken odaklar report.focus'tan, "Ben …" satırı elle doldurulmak üzere boş kalır. */
export function studentCardText(
  r: StudentReport,
  o: OutputOpts & { weeksLeft: number | null; commitment: string | null; focus: CoachPlanFocus[] | null },
): string {
  const star = isLgsExamType(o.examType) ? '*' : ''
  const focus = (o.focus ?? r.focus).slice(0, 2)
  const lines = [
    `${r.name} — Deneme Karnem`,
    '',
    'Netlerim: ' + r.exams.map((e) => `${e.date ? dm(e.date) : 'Tarihsiz'} ${fmt(e.total)}${star}`).join(' · '),
    '',
    'İyi giden 2 şey:',
    ...r.strengthsYou.slice(0, 2).map((s) => `• ${s}`),
    '',
    'Bu ayki 2 odak:',
    ...(focus.length ? focus.map((f) => `• ${f.action}`) : ['• Odak görüşmede birlikte belirlenecek.']),
    '',
    o.commitment ? `Ben ${o.commitment}` : 'Ben …… yapacağım.',
    '',
    `Kısa hedefim: sonraki 2 denemede ${fmt(r.shortTarget)}${star} net.`,
  ]
  if (o.weeksLeft != null && o.weeksLeft > 0) lines.push(`Sınava ${o.weeksLeft} hafta kaldı.`)
  if (star) lines.push('', LGS_FOOT)
  return lines.join('\n')
}

/** Gidişat cümlesi: yalnız öğrencinin kendi geçmişine göre. */
function trendSentence(r: StudentReport): string {
  const t = r.kind === 'tam' ? r.trend : r.prevDelta
  if (t == null) return 'Deneme geçmişi oluşuyor; birkaç denemeden sonra gidişat net görülecek.'
  if (t >= T.gidisat.iyi) return 'Son denemelerde kendi ortalamasının üzerine çıkıyor, gidişat olumlu.'
  if (t <= T.gidisat.oncelik) return 'Son denemelerde netlerde bir düşüş var; birlikte üzerinde çalışıyoruz.'
  return 'Netleri kendi seviyesinde dengeli seyrediyor.'
}

/** Veli özeti düz metni (sayfayla aynı içerik): gidişat, katılım, program tamamlama, 2–3 destek önerisi. Ders tablosu yok. */
/** Veli sayfası/metni için son 5 denemenin metin çubukları. */
export const parentTrendLines = (r: StudentReport, star = '') => buildExamTrendLines(r.exams.slice(-5).map((e) => ({ label: e.date ? dm(e.date) : 'Tarihsiz', net: e.total }))).map((l) => l + star)

/** Karnedeki grafiğin girdileri: dönem sonu hedefi değil, kısa hedef (R1.7). */
export const studentCardChartProps = (r: StudentReport) => ({ exams: r.exams, missed: r.missed, target: r.shortTarget, mean: r.mean })

export function parentSummaryText(r: StudentReport, extras: Pick<Report360Data, 'kpi'> | null, o: OutputOpts): string {
  const star = isLgsExamType(o.examType) ? '*' : ''
  const tc = extras?.kpi.taskCompletion4w
  const hasTc = !!tc && tc.totalTasks > 0
  const att = r.attendance
  const tips = generateParentSupportTips({
    completionPct: hasTc ? tc.currentPct : 100,
    hasSignificantExamDrop: r.prevDelta != null && r.prevDelta <= -3,
    hasAttendanceIssue: !!att && att.joined / att.total < 0.7,
  })
  const lines = [
    `${r.name} — Veli Özeti`,
    '',
    `Gidişat: ${trendSentence(r)}`,
    `Son deneme: ${fmt(r.last)}${star} net · Sonraki 2 deneme hedefi: ${fmt(r.shortTarget)}${star} net`,
    '',
    ...parentTrendLines(r, star),
    ...(att ? [`Deneme katılımı: ${att.joined}/${att.total}`] : []),
    ...(hasTc ? [`Program tamamlama (son 4 hafta): %${Math.round(tc.currentPct)}`] : []),
    '',
    'Evde nasıl destek olabilirsiniz?',
    ...tips.slice(0, 3).map((t) => `• ${t}`),
  ]
  if (star) lines.push('', LGS_FOOT)
  return lines.join('\n')
}

/** Koç raporu sayfa sayısı: tek kaynak (CoachReportPages ve kurum özeti). `lossBars`: 360 verisindeki kayıp çubukları (yoksa null). */
export function studentPageCount(r: Pick<StudentReport, 'kind' | 'topicExamCount'>, lossBars: { lossNet: number }[] | null): number {
  if (r.kind === 'baslangic') return 1
  return r.topicExamCount > 0 && !!lossBars && lossBars.some((b) => b.lossNet > 0) ? 3 : 2
}
