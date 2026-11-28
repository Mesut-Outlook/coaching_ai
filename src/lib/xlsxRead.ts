/**
 * Bağımlılıksız .xlsx okuyucu (ZIP + SpreadsheetML). XML çözümleme saf fonksiyonlardır (DOMParser yok → Node'da test edilir).
 * Yalnız değerleri okur (formül/stil/makro çalıştırılmaz).
 */
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e])
}

/** `<t>` metinlerini birleştirir (zengin metin `<r>` parçaları dahil; `<rPh>` fonetik yok sayılır). */
function textOf(xml: string): string {
  return decodeXml([...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => m[1] ?? '').join(''))
}

export function parseSharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textOf(m[1] ?? ''))
}

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`(?:^|[\\s:])${name}="([^"]*)"`))
  return m ? decodeXml(m[1]) : null
}

export function parseWorkbook(xml: string, relsXml: string): { name: string; path: string }[] {
  const targets = new Map<string, string>()
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id'); const t = attr(m[0], 'Target')
    if (id && t) targets.set(id, t.startsWith('/') ? t.slice(1) : t.startsWith('xl/') ? t : `xl/${t}`)
  }
  const out: { name: string; path: string }[] = []
  for (const m of xml.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], 'name'); const rid = attr(m[0], 'id')
    const path = rid ? targets.get(rid) : undefined
    if (name != null && path) out.push({ name, path })
  }
  return out
}

/** "AT12" → sütun indeksi 45 (0 tabanlı). */
export function colIndex(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/[^A-Za-z]/g, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64
  return n - 1
}

const BAD = (m: string) => new Error(`Excel dosyası beklenmeyen biçimde: ${m}`)
const MAX_ROW = 1048576, MAX_COL = 16384, MAX_BYTES = 50 * 1024 * 1024

export function parseSheetXml(xml: string, shared: string[]): unknown[][] {
  const rows: unknown[][] = []
  let rowSeq = 0
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rAttr = attr(rm[1], 'r')
    const r = rAttr ? parseInt(rAttr, 10) - 1 : rowSeq
    if (!Number.isInteger(r) || r < 0 || r >= MAX_ROW) throw BAD(`satır numarası ${rAttr}`)
    rowSeq = r + 1
    const row: unknown[] = (rows[r] = rows[r] ?? [])
    let colSeq = 0
    for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], 'r')
      const c = ref ? colIndex(ref) : colSeq
      if (c < 0 || c >= MAX_COL) throw BAD(`sütun ${ref}`)
      colSeq = c + 1
      const t = attr(cm[1], 't')
      const body = cm[2] ?? ''
      const v = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1]
      let val: unknown = null
      if (t === 'inlineStr') val = textOf(body.match(/<is\b[^>]*>([\s\S]*?)<\/is>/)?.[1] ?? '')
      else if (v == null) val = null
      else if (t === 's') val = shared[parseInt(v, 10)] ?? null
      else if (t === 'str' || t === 'e') val = decodeXml(v)
      else if (t === 'b') val = v.trim() === '1'
      else { const n = Number(v); val = Number.isFinite(n) ? n : decodeXml(v) }
      while (row.length < c) row.push(null)
      row[c] = val
    }
  }
  for (let i = 0; i < rows.length; i++) rows[i] = rows[i] ?? []
  return rows
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_BYTES) { await reader.cancel(); throw BAD('açılmış veri 50 MB sınırını aşıyor') }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let o = 0
  for (const x of parts) { out.set(x, o); o += x.length }
  return out
}

/** ZIP merkez dizininden {ad → ham/açılmış veri} okur (stored + deflate). */
async function unzip(buf: ArrayBuffer): Promise<Map<string, () => Promise<string>>> {
  const u8 = new Uint8Array(buf)
  const dv = new DataView(buf)
  let eocd = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('Geçerli bir .xlsx dosyası değil')
  const count = dv.getUint16(eocd + 10, true)
  let p = dv.getUint32(eocd + 16, true)
  const dec = new TextDecoder()
  const files = new Map<string, () => Promise<string>>()
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Bozuk ZIP dizini')
    const method = dv.getUint16(p + 10, true)
    const csize = dv.getUint32(p + 20, true)
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true)
    const lho = dv.getUint32(p + 42, true)
    if (dv.getUint32(p + 24, true) > MAX_BYTES || csize > MAX_BYTES) throw BAD('dosya içindeki bir parça 50 MB sınırını aşıyor')
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen))
    files.set(name, async () => {
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true)
      const raw = u8.subarray(start, start + csize)
      if (method === 0) return dec.decode(raw)
      if (method === 8) return dec.decode(await inflateRaw(raw))
      throw new Error(`Desteklenmeyen sıkıştırma (${method})`)
    })
    p += 46 + nlen + elen + clen
  }
  return files
}

export async function readXlsx(buf: ArrayBuffer): Promise<{ name: string; rows: unknown[][] }[]> {
  const f = await unzip(buf)
  const get = async (n: string) => { const g = f.get(n); if (!g) throw new Error(`Dosyada ${n} yok`); return g() }
  const shared = f.has('xl/sharedStrings.xml') ? parseSharedStrings(await get('xl/sharedStrings.xml')) : []
  const sheets = parseWorkbook(await get('xl/workbook.xml'), await get('xl/_rels/workbook.xml.rels'))
  const out: { name: string; rows: unknown[][] }[] = []
  for (const s of sheets) out.push({ name: s.name, rows: parseSheetXml(await get(s.path), shared) })
  return out
}
