import { foldTr } from './turkishSearch'

/** Kurum denemesi adı eşleştirme anahtarı: katla + küçük harf + noktalama/"deneme sınavı" temizliği + tekli boşluk. */
export function normalizeExamName(s: string): string {
  return foldTr(s)
    .replace(/deneme sinavi/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const DAY = 86400000
const days = (d: string) => Date.parse(d + 'T00:00:00Z') / DAY
/** Kümeleme anahtarı: normalize + "ve" bağlacı atılır ("hız ve renk" = "hız renk"). */
const clusterKey = (s: string) => normalizeExamName(s).split(' ').filter((w) => w && w !== 've').join(' ')
/** Sözcük sınırlı kapsama: "cap" ⊂ "cap tyt 1" evet, "ap" ⊂ "cap" hayır. Boş anahtar asla eşleşmez ("".includes tuzağı). */
const similar = (a: string, b: string) => !!a && !!b && (a === b || ` ${b} `.includes(` ${a} `) || ` ${a} `.includes(` ${b} `))

/** Elle girilmiş denemeleri kümeler: ilk üyeye ±3 gün + ad eşitliği/kapsaması. Boş adlılar hiçbir kümeye girmez. */
export function suggestClusters(exams: { id: string; name: string; publisher: string | null; exam_date: string; student_id: string }[]):
  { key: string; name: string; date: string; examIds: string[] }[] {
  type C = { date: string; keys: Set<string>; names: string[]; ids: string[] }
  const cs: C[] = []
  for (const e of [...exams].sort((a, b) => a.exam_date.localeCompare(b.exam_date))) {
    const k = clusterKey(e.name)
    if (!k) continue
    const c = cs.find((x) => Math.abs(days(x.date) - days(e.exam_date)) <= 3 && [...x.keys].some((y) => similar(y, k)))
    if (c) { c.keys.add(k); c.names.push(e.name.trim().replace(/\s+/g, ' ')); c.ids.push(e.id) }
    else cs.push({ date: e.exam_date, keys: new Set([k]), names: [e.name.trim().replace(/\s+/g, ' ')], ids: [e.id] })
  }
  return cs.map((c) => {
    const n = new Map<string, number>()
    for (const x of c.names) n.set(x, (n.get(x) ?? 0) + 1)
    const name = [...n.entries()].sort((a, b) => b[1] - a[1])[0][0]
    return { key: `${c.date}|${clusterKey(name)}`, name, date: c.date, examIds: c.ids }
  })
}
