/**
 * Koç Analiz Raporu saf motoru öz-testi. Çalıştırma: npm run test:coach-report
 */
import assert from 'node:assert/strict'
import {
  buildCoachReport, buildLadder, studentCardText, parentSummaryText, studentCardChartProps, defaultPeriod, evaluatePlan, suggestOutcome, heatBand, resolvePlans, cohortOf, studentPageCount,
  type CRCatalogSubject, type CRExam, type CRStudent, type CoachReportInput, type StudentReport,
} from '../src/lib/coachReportCore'
import { round2 } from '../src/lib/examReport'
import { getMaxNetForExamType } from '../src/lib/report360Core'
import type { Grade } from '../src/types/database'

const fmtTr = (n: number) => n.toFixed(2).replace('.', ',')
const near = (a: number | null, b: number, eps = 0.011) => assert.ok(a != null && Math.abs(a - b) <= eps, `${a} ≈ ${b}`)

const CAT: CRCatalogSubject[] = [
  { id: 1, label: 'Türkçe', section_name: 'Türkçe', question_count: 40, sort_order: 1 },
  { id: 2, label: 'Matematik', section_name: 'Matematik', question_count: 40, sort_order: 2 },
]
const sub = (id: number, c: number, w: number, q = 40) => ({ exam_subject_id: id, correct: c, wrong: w, blank: q - c - w })
/** Toplamı `total` olan (D/Y ile net = D − Y/4) iki derslik deneme: Türkçe sabit 20 net, kalan Matematik'te. */
function ex(id: string, date: string | null, total: number, inst: string | null = null): CRExam {
  const rest = total - 20
  const f = rest - Math.floor(rest)
  const mat = f === 0 ? sub(2, rest, 0) : sub(2, Math.floor(rest) + 1, Math.round((1 - f) * 4))
  return { id, exam_date: date, name: id, publisher: null, institution_exam_id: inst, subjects: [sub(1, 20, 0), mat], hasTopics: false }
}
const stu = (id: string, grade: Grade, exams: CRExam[], target: number | null = null): CRStudent => ({ id, full_name: id, grade, target_net: target, exams })
const base = (students: CRStudent[], extra: Partial<CoachReportInput> = {}): CoachReportInput => ({
  examType: 'TYT', periodFrom: '2026-09-01', periodTo: '2026-11-30', referenceDate: '2026-11-28',
  catalog: CAT, institutionExams: [], students, examDate: null, ...extra,
})
const one = (s: CRStudent, extra: Partial<CoachReportInput> = {}): StudentReport => buildCoachReport(base([s], extra)).students[0]

// --- Ada ---
const adaInst = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-24', '2026-11-01']
  .map((d, i) => ({ id: `i${i}`, name: `K${i}`, exam_date: d }))
const ada = one(stu('Ada', '12. Sınıf', [
  ex('TYT-0', null, 32, 'i0'), ex('a1', '2026-09-13', 43.75, 'i1'), ex('a2', '2026-09-20', 45.25, 'i2'),
  ex('a3', '2026-10-04', 51.5, 'i4'), ex('a4', '2026-10-11', 54.25, 'i5'), ex('a5', '2026-10-18', 41, 'i6'),
  ex('a6', '2026-10-24', 58.75, 'i7'), ex('a7', '2026-11-01', 59.75, 'i8'),
]), { institutionExams: adaInst })
assert.equal(ada.exams[0].id, 'TYT-0') // tarihsiz başta
assert.equal(ada.last, 59.75); assert.equal(ada.mean, 48.28); assert.equal(ada.recentMean, 53.17)
assert.equal(ada.olderMean, 45.35); assert.equal(ada.trend, 7.82); near(ada.std, 8.91)
assert.deepEqual(ada.attendance, { joined: 8, total: 9 }); assert.equal(ada.missed[0].date, '2026-09-27')
assert.deepEqual(ada.target, { value: 70, suggested: true }); assert.equal(ada.gapToMean, 21.72); assert.equal(ada.gapToLast, 10.25)
assert.deepEqual(ada.ladder, [57, 62, 66, 70]); assert.equal(ada.shortTarget, 57); assert.equal(ada.kind, 'tam')
assert.equal(ada.recentWindow, 3)
assert.equal(ada.heatmap.total[7], 59.75)
assert.equal(ada.signals.length, 5)

// --- Ali ---
const ali = one(stu('Ali', '12. Sınıf', [ex('x1', '2026-09-13', 55.5), ex('x2', '2026-09-20', 69), ex('x3', '2026-09-27', 60.5)]))
assert.equal(ali.mean, 61.67); assert.equal(ali.recentWindow, 1); assert.equal(ali.olderMean, 62.25); assert.equal(ali.trend, -1.75)
near(ali.std, 5.57); assert.equal(ali.target.value, 80); assert.deepEqual(ali.ladder, [65, 70, 75, 80]); assert.equal(ali.kind, 'baslangic')
assert.equal(ali.signals.find((s) => s.key === 'gidisat')!.level, 'az_veri')
assert.equal(ali.signals.find((s) => s.key === 'istikrar')!.level, 'az_veri')
assert.equal(ali.profile, 'baslangic')

// --- kohort sırası: 36 kişi, ortalaması 100-i'ye göre benzersiz ---
const big = Array.from({ length: 36 }, (_, i) => stu(`s${i + 1}`, '12. Sınıf', [ex(`e${i}`, '2026-10-01', 90 - i * 1)]))
const bigR = buildCoachReport(base(big, { examType: 'TYT' })).students
// ex(): total>40 olmalı; 90-35=55 ok
assert.equal(bigR.find((s) => s.name === 's21')!.levelScore, 43)
assert.equal(bigR.find((s) => s.name === 's13')!.levelScore, 66)
assert.equal(bigR.find((s) => s.name === 's21')!.rank!.position, 21)

// --- kohort < 5 ---
const small = buildCoachReport(base(
  [1, 2, 3].map((i) => stu(`k${i}`, '11. Sınıf', [ex(`k${i}e`, '2026-10-01', 40 + i, 'ii')])),
  { institutionExams: [{ id: 'ii', name: 'K', exam_date: '2026-10-01' }] },
)).students
for (const s of small) {
  assert.equal(s.rank, null); assert.equal(s.signals.find((x) => x.key === 'konum')!.level, 'az_veri')
  assert.ok(s.exams.every((e) => e.relative === null))
}

// --- 1 deneme: NaN yok ---
const solo = one(stu('Tek', '12. Sınıf', [ex('t1', '2026-10-01', 45)]))
assert.equal(solo.std, null)
const walk = (v: unknown): void => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `sonlu değil: ${v}`)
  else if (Array.isArray(v)) v.forEach(walk)
  else if (v && typeof v === 'object') Object.values(v).forEach(walk)
}
walk(solo)

// --- hiç deneme yok ---
const none = buildCoachReport(base([stu('Yok', '12. Sınıf', [])]))
assert.equal(none.students.length, 0); assert.equal(none.excluded[0].reason, 'Dönemde deneme yok')

// --- göreli fark ---
const relR = buildCoachReport(base(
  [40, 50, 60, 60, 70, 80].map((t, i) => stu(`r${i}`, '12. Sınıf', [ex(`re${i}`, '2026-10-01', t, 'ki')])),
)).students
assert.equal(relR[5].exams[0].relative, 20)

// --- cevaplama ---
const ans = (c: number, w: number, label: string) =>
  one(stu(label, '12. Sınıf', [{
    id: 'c', exam_date: '2026-10-01', name: 'c', publisher: null, institution_exam_id: null, hasTopics: false,
    subjects: [{ exam_subject_id: 1, correct: c, wrong: w, blank: 40 - c - w }],
  }]))
const riskli = ans(30, 8, 'q1') // Y %20, B %5
assert.equal(riskli.answering.quadrant, 'riskli_isaretleme'); assert.equal(riskli.signals[4].level, 'dikkat')
const konu = ans(24, 8, 'q2') // Y %20, B %20
assert.equal(konu.answering.quadrant, 'konu_eksigi'); assert.equal(konu.signals[4].level, 'oncelik')
assert.ok(konu.focus.some((f) => f.key === 'cevaplama')); assert.ok(konu.focus.length <= 2)

// --- topicExamCount: yalnız dönem içi ve hasTopics olanlar ---
const tc = one(stu('tc', '12. Sınıf', [
  { ...ex('t1', '2026-10-01', 20), hasTopics: true }, { ...ex('t2', '2026-10-08', 20), hasTopics: false },
  { ...ex('t3', '2026-08-01', 20), hasTopics: true }, // dönem dışı
]))
assert.equal(tc.topicExamCount, 1)

// --- canlı düzeltmeler: path toplamı, veri uyarıları ---
{
  // 3 deneme; Matematik bölümü yalnız birinde var → Σ bölüm ort. ≠ dönem ort.; Σ hedef == hedef
  const mk = (id: string, d: string, subs: CRExam['subjects']): CRExam => ({ id, exam_date: d, name: id, publisher: null, institution_exam_id: null, hasTopics: false, subjects: subs })
  const r = one(stu('dq', '12. Sınıf', [
    mk('a', '2026-09-10', [sub(1, 30, 0), sub(2, 20, 0)]), mk('b', '2026-09-17', [sub(1, 30, 0)]),
    mk('c', '2026-09-24', [sub(1, 30, 0), sub(2, 20, 0)]), mk('d', '2026-10-01', [sub(1, 30, 0), sub(2, 20, 0)]),
  ]))
  near(r.path.reduce((s, x) => s + x.target, 0), r.target.value, 0.011)
  assert.ok(r.dataWarnings.some((w) => w.includes('sonucu yok')))
  // (c) hiç ders sonucu olmayan deneme dışlanır; tek deneme ise öğrenci rapor dışı
  const only = buildCoachReport(base([stu('z', '12. Sınıf', [mk('e', '2026-10-01', [])])]))
  assert.equal(only.students.length, 0); assert.equal(only.excluded[0].reason, 'Deneme ders sonucu girilmemiş')
  const two = one(stu('z2', '12. Sınıf', [mk('e', '2026-10-01', []), mk('f', '2026-10-08', [sub(1, 20, 0), sub(2, 10, 0)])]))
  assert.equal(two.exams.length, 1); assert.ok(two.dataWarnings.some((w) => w.includes('hesaba katılmadı')))
  // (a) net > soru sayısı
  const big = one(stu('z3', '12. Sınıf', [mk('g', '2026-10-01', [sub(1, 55, 0), sub(2, 10, 0)])]))
  assert.ok(big.dataWarnings.some((w) => w.includes('veri hatalı')))
}

// --- takip: 3 oncelik (kohort sonu, düşük istikrar, ters gidişat, konu eksiği) ---
const hi = buildCoachReport(base([
  stu('h', '12. Sınıf', [
    { id: 'h1', exam_date: '2026-09-10', name: 'h1', publisher: null, institution_exam_id: 'a', hasTopics: false, subjects: [sub(1, 40, 0), sub(2, 40, 0)] },
    { id: 'h2', exam_date: '2026-09-17', name: 'h2', publisher: null, institution_exam_id: 'b', hasTopics: false, subjects: [sub(1, 40, 0), sub(2, 40, 0)] },
    { id: 'h3', exam_date: '2026-09-24', name: 'h3', publisher: null, institution_exam_id: 'c', hasTopics: false, subjects: [sub(1, 40, 0), sub(2, 40, 0)] },
    { id: 'h4', exam_date: '2026-10-01', name: 'h4', publisher: null, institution_exam_id: 'd', hasTopics: false, subjects: [sub(1, 20, 12), sub(2, 20, 12)] },
    { id: 'h5', exam_date: '2026-10-08', name: 'h5', publisher: null, institution_exam_id: 'e', hasTopics: false, subjects: [sub(1, 15, 10), sub(2, 15, 10)] },
    { id: 'h6', exam_date: '2026-10-15', name: 'h6', publisher: null, institution_exam_id: 'f', hasTopics: false, subjects: [sub(1, 15, 10), sub(2, 15, 10)] },
  ]),
], { institutionExams: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((id, i) => ({ id, name: id, exam_date: `2026-09-${String(10 + i).padStart(2, '0')}` })) })).students[0]
assert.ok(hi.signals.filter((s) => s.level === 'oncelik').length >= 3, JSON.stringify(hi.signals))
assert.equal(hi.followUp, 'yuksek')

// --- heatBand ---
assert.equal(heatBand(-0.1), 'negatif'); assert.equal(heatBand(0.3), 'orta'); assert.equal(heatBand(0.8), 'cok_iyi')

// --- path toplamı ---
for (const r of [ada, ali, konu]) near(r.path.reduce((s, p) => s + p.gain, 0), r.target.value - r.mean, 0.011)

// --- agenda ---
assert.equal(ada.agenda[0], 'Son denemede seni en çok ne zorladı?')
assert.equal(ada.agenda[1], 'Bu dönem kendini nasıl hissediyorsun? (uyku, motivasyon, kaygı)')
assert.ok(ada.agenda.length <= 4); assert.ok(ada.agenda[2].startsWith('27.09'))

// --- strengths / diagnosis ---
assert.equal(ada.strengths.length, 2); assert.ok(ada.diagnosis.startsWith(ada.strengths[0]))

// --- LGS ---
const lgsCat: CRCatalogSubject[] = [
  { id: 1, label: 'Türkçe', section_name: 'Türkçe', question_count: 20, sort_order: 1 },
  { id: 2, label: 'İnkılap', section_name: 'T.C. İnkılap Tarihi ve Atatürkçülük', question_count: 10, sort_order: 2 },
]
const lgs = one(stu('L', '8. Sınıf', [{
  id: 'l1', exam_date: '2026-10-01', name: 'l1', publisher: null, institution_exam_id: null, hasTopics: false,
  subjects: [{ exam_subject_id: 1, correct: 17, wrong: 3, blank: 0 }, { exam_subject_id: 2, correct: 8, wrong: 0, blank: 2 }],
}]), { examType: 'LGS', catalog: lgsCat })
assert.equal(lgs.cohort, 'LGS')
assert.equal(lgs.last, 16 * 4 + 8) // (17 − 3/3)×4 + 8×1 — katsayılı net, puan değil
assert.ok(lgs.target.value <= getMaxNetForExamType('LGS'))
assert.equal(cohortOf('Mezun'), '12+M'); assert.equal(cohortOf('9. Sınıf'), '9-10')

// --- evaluatePlan ---
const plan = { focus: [{ key: 'section:Matematik', label: 'Matematik', reason: '', action: '', metric: { kind: 'section' as const, ref: 'Matematik', before: 0.32 } }] }
const cur = { ...ada, path: [{ ...ada.path[0], section: 'Matematik', effNow: 0.45 }] } as StudentReport
const ev = evaluatePlan(plan, cur)
assert.equal(ev[0].delta, 0.13); assert.equal(ev[0].after, 0.45)
// exam_topic metriği: priorityMatrix başarı %'si 0..1'e çevrilir; veri yoksa after null
const tplan = { focus: [{ key: 'et:7', label: 'Üslü', reason: '', action: '', metric: { kind: 'exam_topic' as const, ref: '7', before: 0.4 } }] }
const ex7 = { priorityMatrix: { points: [{ examTopicId: 7, accuracyPct: 55 }, { examTopicId: 8, accuracyPct: 90 }] } }
assert.equal(evaluatePlan(tplan, cur, ex7)[0].after, 0.55); assert.equal(evaluatePlan(tplan, cur, ex7)[0].delta, 0.15)
assert.equal(evaluatePlan(tplan, cur, null)[0].after, null); assert.equal(evaluatePlan(tplan, cur, null)[0].delta, null)
// suggestOutcome: eşik +0,05; cevaplamada ters
assert.equal(suggestOutcome('Matematik', 0.05), 'tuttu'); assert.equal(suggestOutcome('Matematik', 0.04), 'kismen')
assert.equal(suggestOutcome('Matematik', 0), 'tutmadi'); assert.equal(suggestOutcome('Matematik', -0.1), 'tutmadi')
assert.equal(suggestOutcome('cevaplama', -3), 'tuttu'); assert.equal(suggestOutcome('cevaplama', -2.9), 'kismen')
assert.equal(suggestOutcome('cevaplama', -0.06), 'kismen'); assert.equal(suggestOutcome('cevaplama', 0), 'tutmadi')
assert.equal(suggestOutcome('cevaplama', 0.03), 'tutmadi'); assert.equal(suggestOutcome('Matematik', null), 'kismen')

// --- path: yuvarlama artığı (5 bölüm, bağımsız yuvarlama kayardı) ---
const c5: CRCatalogSubject[] = [1, 2, 3, 4, 5].map((i) => ({ id: i, label: `D${i}`, section_name: `G${i}`, question_count: 10 + i, sort_order: i }))
const p5 = one(stu('P5', '12. Sınıf', [{
  id: 'p', exam_date: '2026-10-01', name: 'p', publisher: null, institution_exam_id: null, hasTopics: false,
  subjects: c5.map((c) => ({ exam_subject_id: c.id, correct: 3 + c.id % 3, wrong: 0, blank: c.question_count - 3 - (c.id % 3) })),
}], 47.77), { catalog: c5 })
assert.equal(p5.path.length, 5)
assert.equal(round2(p5.path.reduce((s, x) => s + x.gain, 0)), round2(p5.target.value - p5.mean))
// gapSum = 0: tam puan
const full = one(stu('F', '12. Sınıf', [{
  id: 'f', exam_date: '2026-10-01', name: 'f', publisher: null, institution_exam_id: null, hasTopics: false,
  subjects: [sub(1, 40, 0)],
}], 40), { catalog: CAT })
assert.equal(full.path.length, 1); assert.equal(full.path[0].gain, 0)

// --- LGS path: ham net gain + tartılı toplam ---
const lgsCat2: CRCatalogSubject[] = [
  { id: 1, label: 'Türkçe', section_name: 'Türkçe', question_count: 20, sort_order: 1 },
  { id: 2, label: 'İnkılap', section_name: 'T.C. İnkılap Tarihi ve Atatürkçülük', question_count: 10, sort_order: 2 },
]
const lp = one(stu('LP', '8. Sınıf', [{
  id: 'l', exam_date: '2026-10-01', name: 'l', publisher: null, institution_exam_id: null, hasTopics: false,
  subjects: [{ exam_subject_id: 1, correct: 12, wrong: 0, blank: 8 }, { exam_subject_id: 2, correct: 2, wrong: 0, blank: 8 }],
}], 100), { examType: 'LGS', catalog: lgsCat2 })
// tartılı: mean = 12*4+2 = 50, open = 50; boşluklar 8*4=32 ve 8*1=8 -> paylar 40 / 10 -> ham gain 10 / 10
assert.equal(lp.mean, 50)
assert.equal(lp.path[0].gain, 10); assert.equal(lp.path[1].gain, 10)
assert.equal(lp.path[0].target, 22); assert.equal(lp.path[0].effTarget, 1.1)
near(lp.path[0].gain * 4 + lp.path[1].gain * 1, lp.target.value - lp.mean)

// --- sonuçsuz deneme: cevaplama az_veri, boş "Öncelik:" parçası yok ---
const empty = one(stu('E', '12. Sınıf', [{ id: 'z', exam_date: '2026-10-01', name: 'z', publisher: null, institution_exam_id: null, hasTopics: false, subjects: [{ exam_subject_id: 99, correct: 5, wrong: 0, blank: 0 }] }]))
assert.equal(empty.signals[4].level, 'az_veri'); assert.ok(!/Öncelik:\s*;/.test(empty.diagnosis)); assert.ok(!empty.diagnosis.includes('Öncelik'))

// --- gidişat: son 4 deneme relative dolu değilse ham net ---
const mixed = buildCoachReport(base([
  ...[40, 50, 60, 60, 70, 80].map((t, i) => stu(`m${i}`, '12. Sınıf', [ex(`me${i}a`, '2026-09-01', 50), ex(`me${i}b`, '2026-09-08', 50), ex(`me${i}c`, '2026-09-15', 50), ex(`me${i}d`, '2026-10-01', t, 'kk')])),
])).students[5]
assert.equal(mixed.signals[1].detail, 'yayın farkı düzeltilmedi')


// --- öğrenci karnesi + veli özeti: sıra/profil/risk sızmaz, LGS "puan" demez ---
const FORBID = /\d+\.\s*\/\s*\d+|risk|Temel İnşa|Yıldız|sıra|puan/i
const kpiX = { kpi: { weeksLeft: 12, taskCompletion4w: { currentPct: 82, previousPct: 70, deltaPct: 12, totalTasks: 20, completedTasks: 16 } } }
const card = studentCardText(ada, { examType: 'TYT', weeksLeft: 12, commitment: 'Her gün 20 paragraf çözeceğim', focus: null })
const parent = parentSummaryText(ada, kpiX as never, { examType: 'TYT' })
assert.ok(!parent.includes('Hedef:') && parent.includes('Sonraki 2 deneme hedefi') && !parent.includes(fmtTr(ada.target.value) + ' net'))
assert.ok(ada.strengthsYou.some((x) => /\(.*\)\.$/.test(x)), 'parantezli bitiş fixture üretmiyor')
for (const t of [card, parent]) assert.ok(!FORBID.test(t), `yasak içerik: ${t.match(FORBID)?.[0]}`)
assert.ok(card.includes('İyi giden') && card.includes('Her gün 20 paragraf') && card.includes('12 hafta') && card.includes('57'))
assert.ok(parent.includes('%82') && parent.includes('8/9') && parent.includes('Evde'))
assert.equal(studentCardChartProps(ada).target, ada.shortTarget); assert.notEqual(ada.shortTarget, ada.target.value)
assert.ok(!card.includes(fmtTr(ada.target.value) + ' net') || ada.shortTarget === ada.target.value)
for (const sy of ada.strengthsYou) assert.ok(!/(yaptı|katılıyor|girdi|istikrarlı|artışı var|grubu)( \(.*\))?\.$/.test(sy), sy)
assert.ok(ada.strengthsYou.some((x) => /yaptın|katıldın|girdin|zirven|artıyor|istikrarlı|grubun/.test(x)))
assert.equal(ada.strengths.length, ada.strengthsYou.length)
const cardNoPlan = studentCardText(ada, { examType: 'TYT', weeksLeft: null, commitment: null, focus: null })
assert.ok(cardNoPlan.includes('Ben ……'))
const lgsCard = studentCardText(lp, { examType: 'LGS', weeksLeft: null, commitment: null, focus: null })
assert.ok(lgsCard.includes('LGS puanı değildir') && !/puan(?!ı değildir)/i.test(lgsCard))
assert.ok(!FORBID.test(parentSummaryText(lp, null, { examType: 'LGS' }).replace('LGS puanı değildir', '')))

assert.deepEqual(buildLadder(60, 80), [65, 70, 75, 80])
const g = defaultPeriod(new Date(2026, 10, 28))
assert.deepEqual(g, { from: '2026-09-01', to: '2027-01-31', label: 'Güz Dönemi 2026–2027' })
assert.deepEqual(defaultPeriod(new Date(2027, 2, 10)), { from: '2027-02-01', to: '2027-06-30', label: 'Bahar Dönemi 2026–2027' })
assert.equal(defaultPeriod(new Date(2027, 0, 15)).from, '2026-09-01') // Ocak hâlâ Güz
assert.equal(defaultPeriod(new Date(2026, 7, 10)).from, '2026-09-01') // Ağustos: yaklaşan Güz
assert.equal(studentPageCount({ kind: 'baslangic', topicExamCount: 5 }, [{ lossNet: 2 }]), 1)
assert.equal(studentPageCount({ kind: 'tam', topicExamCount: 0 }, [{ lossNet: 2 }]), 2)
assert.equal(studentPageCount({ kind: 'tam', topicExamCount: 2 }, null), 2)
assert.equal(studentPageCount({ kind: 'tam', topicExamCount: 2 }, [{ lossNet: 0 }]), 2)
assert.equal(studentPageCount({ kind: 'tam', topicExamCount: 2 }, [{ lossNet: 1.5 }]), 3)
console.log('✓ coachReport öz-testi geçti')

// resolvePlans: süresi geçen plan 'geçen plan' olur
{
  const A = { period_to: '2026-11-20' }, B = { period_to: '2026-10-01' }
  assert.deepEqual(resolvePlans({ current: A, previous: B }, '2026-11-28'), { active: null, previous: A })
  assert.deepEqual(resolvePlans({ current: A, previous: B }, '2026-11-20'), { active: A, previous: B })
  assert.deepEqual(resolvePlans({ current: null, previous: null }, '2026-11-28'), { active: null, previous: null })
}
