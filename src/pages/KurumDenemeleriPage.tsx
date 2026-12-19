import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/layout/PageHeader'
import { useAccess } from '../contexts/useAccess'
import type { ExamType, InstitutionExam } from '../types/database'
import { ALL_EXAM_TYPES } from '../lib/examSections'
import { normalizeExamName, suggestClusters } from '../lib/institutionExamsCore'
import {
  findOrCreateInstitutionExam, linkExams, upsertInstitutionExam, deleteInstitutionExam, countLinkedExams, listInstitutionExams, listUnlinkedExams, type UnlinkedExam,
} from '../lib/institutionExams'

export default function KurumDenemeleriPage() {
  const { memberships, activeInstitutionId } = useAccess()
  const institutions = memberships.filter((m, i, a) => a.findIndex((x) => x.institution_id === m.institution_id) === i)
  const [instId, setInstId] = useState(activeInstitutionId ?? institutions[0]?.institution_id ?? '')
  useEffect(() => { if (!instId) setInstId(activeInstitutionId ?? institutions[0]?.institution_id ?? '') }, [instId, activeInstitutionId, institutions])
  const [examType, setExamType] = useState<ExamType>('TYT')
  const [list, setList] = useState<InstitutionExam[]>([])
  const [unlinked, setUnlinked] = useState<UnlinkedExam[]>([])
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [off, setOff] = useState<Set<string>>(new Set()) // işaretlenmeyen deneme id'leri
  const [form, setForm] = useState({ name: '', publisher: '', exam_date: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [conflicts, setConflicts] = useState<string[]>([])

  const load = useCallback(async () => {
    if (!instId) return
    setBusy(true)
    try {
      const [l, u] = await Promise.all([listInstitutionExams(instId, examType), listUnlinkedExams(instId, examType)])
      setList(l); setUnlinked(u.exams); setNames(u.students); setOff(new Set())
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Yüklenemedi.' }) }
    finally { setBusy(false) }
  }, [instId, examType])
  useEffect(() => { void load() }, [load])

  const [edit, setEdit] = useState<{ id: string; name: string; publisher: string; exam_date: string } | null>(null)
  const [del, setDel] = useState<{ exam: InstitutionExam; linked: number } | null>(null)

  async function saveEdit() {
    const cur = edit && list.find((x) => x.id === edit.id)
    if (!cur || !edit.name.trim() || !edit.exam_date) return
    setBusy(true); setMsg(null)
    try {
      await upsertInstitutionExam({ ...cur, name: edit.name.trim(), publisher: edit.publisher.trim() || null, exam_date: edit.exam_date })
      setEdit(null); await load()
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      setMsg({ ok: false, text: /duplicate|unique|23505/i.test(m) ? 'Bu tarihte aynı adlı başka bir kurum denemesi var.' : (m || 'Kaydedilemedi.') })
    } finally { setBusy(false) }
  }
  async function askDelete(exam: InstitutionExam) {
    setBusy(true); setMsg(null)
    try { setDel({ exam, linked: await countLinkedExams(exam.id) }) }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Sayılamadı.' }) }
    finally { setBusy(false) }
  }
  async function confirmDelete() {
    if (!del) return
    setBusy(true); setMsg(null)
    try { await deleteInstitutionExam(del.exam.id); setDel(null); await load() }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Silinemedi.' }) }
    finally { setBusy(false) }
  }

  const clusters = useMemo(() => suggestClusters(unlinked), [unlinked])
  const byId = useMemo(() => new Map(unlinked.map((e) => [e.id, e])), [unlinked])

  async function add() {
    if (!instId || !form.name.trim() || !form.exam_date) return
    setBusy(true); setMsg(null)
    try {
      const r = await findOrCreateInstitutionExam(instId, examType, form.name.trim(), form.exam_date, form.publisher.trim() || null)
      if (!r.created) { setMsg({ ok: false, text: 'Bu tarihte aynı adlı kurum denemesi zaten var.' }); return }
      setForm({ name: '', publisher: '', exam_date: '' }); await load()
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Kaydedilemedi.' }) }
    finally { setBusy(false) }
  }

  async function link(c: (typeof clusters)[number], targetId: string) {
    if (!instId) return
    const ids = c.examIds.filter((id) => !off.has(id))
    if (!ids.length) return
    setBusy(true); setMsg(null); setConflicts([])
    try {
      let id = targetId
      if (!id) { // aynı tarih+ad zaten varsa onu kullan, yoksa oluştur
        const want = normalizeExamName(c.name)
        id = list.find((x) => x.exam_date === c.date && normalizeExamName(x.name) === want)?.id
          ?? (await findOrCreateInstitutionExam(instId, examType, c.name, c.date)).id
      }
      const r = await linkExams(id, ids)
      setConflicts(r.conflicts.map((x) => { const e = byId.get(x); return `${names.get(e?.student_id ?? '') ?? '?'} — ${e?.name ?? x}` }))
      setMsg({ ok: true, text: `${r.linked} deneme bağlandı${r.conflicts.length ? `, ${r.conflicts.length} çakışma` : ''}.` })
      await load()
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Bağlanamadı.' }) }
    finally { setBusy(false) }
  }

  return (
    <section className="screen">
      <PageHeader title="Kurum denemeleri" subtitle="Kurumun ortak denemelerini tanımlayın; elle girilmiş denemeleri bunlara bağlayın." hideSearch
        actions={<Link to="/denemeler" className="btn btn-ghost">Denemelere dön</Link>} />
      <div className="card ie-card">
        {institutions.length > 1 && (
          <label className="ie-field">Kurum
            <select value={instId} onChange={(e) => setInstId(e.target.value)}>
              {institutions.map((m) => <option key={m.institution_id} value={m.institution_id}>{m.institution_name}</option>)}
            </select>
          </label>
        )}
        <label className="ie-field">Sınav türü
          <select value={examType} onChange={(e) => setExamType(e.target.value as ExamType)}>
            {ALL_EXAM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        {msg && <div className={msg.ok ? 'alert alert-success' : 'alert alert-error'}>{msg.text}</div>}
        {conflicts.length > 0 && <div className="alert alert-error"><b>Zaten bağlı olduğu için atlandı:</b><ul>{conflicts.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
      </div>

      <div className="card ie-card">
        <h3>Kurum denemeleri</h3>
        <div className="ie-row">
          <input placeholder="Ad" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input placeholder="Yayın (isteğe bağlı)" value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} />
          <input type="date" value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} />
          <button className="btn btn-primary" disabled={busy || !form.name.trim() || !form.exam_date} onClick={() => void add()}>Ekle</button>
        </div>
        {list.length === 0 ? <p className="ie-note">Henüz kurum denemesi yok.</p> : (
          <table className="table ie-table"><thead><tr><th>Ad</th><th>Yayın</th><th>Tarih</th><th /></tr></thead><tbody>
            {list.map((e) => edit?.id === e.id ? (
              <tr key={e.id}>
                <td><input value={edit.name} onChange={(ev) => setEdit({ ...edit, name: ev.target.value })} /></td>
                <td><input value={edit.publisher} onChange={(ev) => setEdit({ ...edit, publisher: ev.target.value })} /></td>
                <td><input type="date" value={edit.exam_date} onChange={(ev) => setEdit({ ...edit, exam_date: ev.target.value })} /></td>
                <td>
                  <button className="btn btn-primary btn-sm" disabled={busy || !edit.name.trim() || !edit.exam_date} onClick={() => void saveEdit()}>Kaydet</button>{' '}
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEdit(null)}>Vazgeç</button>
                </td>
              </tr>
            ) : (
              <tr key={e.id}><td>{e.name}</td><td>{e.publisher ?? '—'}</td><td>{e.exam_date}</td>
                <td>
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEdit({ id: e.id, name: e.name, publisher: e.publisher ?? '', exam_date: e.exam_date })}>Düzenle</button>{' '}
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void askDelete(e)}>Sil</button>
                </td>
              </tr>
            ))}
          </tbody></table>
        )}
        {del && (
          <div className="alert alert-error">
            <b>"{del.exam.name}" silinsin mi?</b> {del.linked > 0 ? `${del.linked} öğrenci denemesinin bağı kopacak; denemeler silinmez, "bağlanmamış" listesine döner.` : 'Bağlı deneme yok.'}{' '}
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void confirmDelete()}>Evet, sil</button>{' '}
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setDel(null)}>Vazgeç</button>
          </div>
        )}
      </div>

      <div className="card ie-card">
        <h3>Bağlanmamış denemeler</h3>
        <p className="ie-note">Aynı tarih (±3 gün) ve benzer adlı denemeler gruplanır. İşaretli olanlar seçilen kurum denemesine bağlanır; bir öğrenci aynı kurum denemesine yalnız bir kez bağlanabilir.</p>
        {busy && clusters.length === 0 && <p>Yükleniyor…</p>}
        {!busy && clusters.length === 0 && <p className="ie-note">Bağlanacak deneme yok.</p>}
        {clusters.map((c) => <ClusterCard key={c.key} c={c} byId={byId} names={names} list={list} off={off} setOff={setOff} busy={busy} onLink={link} />)}
      </div>
    </section>
  )
}

function ClusterCard({ c, byId, names, list, off, setOff, busy, onLink }: {
  c: { key: string; name: string; date: string; examIds: string[] }
  byId: Map<string, UnlinkedExam>; names: Map<string, string>; list: InstitutionExam[]
  off: Set<string>; setOff: (s: Set<string>) => void; busy: boolean
  onLink: (c: { key: string; name: string; date: string; examIds: string[] }, target: string) => void
}) {
  const same = list.find((x) => x.exam_date === c.date && normalizeExamName(x.name) === normalizeExamName(c.name))
  const [target, setTarget] = useState(same?.id ?? '')
  const toggle = (id: string) => { const n = new Set(off); if (n.has(id)) n.delete(id); else n.add(id); setOff(n) }
  return (
    <div className="ie-cluster">
      <div className="ie-row">
        <b>{c.name}</b><span className="ie-note">{c.date} · {c.examIds.length} deneme</span>
        <select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Yeni kurum denemesi oluştur</option>
          {list.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.exam_date})</option>)}
        </select>
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => onLink(c, target)}>Bağla</button>
      </div>
      <ul className="ie-list">
        {c.examIds.map((id) => { const e = byId.get(id); return e && (
          <li key={id}><label><input type="checkbox" checked={!off.has(id)} onChange={() => toggle(id)} /> {names.get(e.student_id) ?? '?'} — {e.name}{e.publisher ? ` (${e.publisher})` : ''} · {e.exam_date}</label></li>) })}
      </ul>
    </div>
  )
}
