import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/layout/PageHeader'
import { useAccess } from '../contexts/AccessContext'
import type { ExamType } from '../types/database'
import { ALL_EXAM_TYPES } from '../lib/examSections'
import {
  aliasUpdates, resolveGroups, groupExams, matchStudent, parseSheetRows, planImport, rankInstitutionExams,
  type ExamGroup, type ImportAction, type ParsedSheet,
} from '../lib/excelImportCore'
import {
  setExamAliases, addStudentAlias, ensureInstitutionExam, loadExistingExams, loadImportContext, readWorkbook, saveAction,
  type ImportContext,
} from '../lib/excelImport'
import type { ExistingExam } from '../lib/excelImportCore'

type Step = 'dosya' | 'ogrenci' | 'deneme' | 'kontrol' | 'kaydet'
const STEPS: [Step, string][] = [['dosya', 'Dosya'], ['ogrenci', 'Öğrenciler'], ['deneme', 'Denemeler'], ['kontrol', 'Kontrol'], ['kaydet', 'Kaydet']]
const KIND_LABEL: Record<ImportAction['kind'], string> = { yeni: 'Yeni', guncelle: 'Güncelle', atla: 'Atla (aynı)', cakisma: 'Çakışma' }

export default function DenemeIceAktarPage() {
  const { activeInstitutionId } = useAccess()
  const [step, setStep] = useState<Step>('dosya')
  const [examType, setExamType] = useState<ExamType>('TYT')
  const [ctx, setCtx] = useState<ImportContext | null>(null)
  const [sheets, setSheets] = useState<ParsedSheet[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [rowErrors, setRowErrors] = useState<string[]>([])
  const [aliasErrors, setAliasErrors] = useState<string[]>([])
  const [warnings, setWarnings] = useState<string[]>([])
  const [studentMap, setStudentMap] = useState<Record<string, string | null>>({})
  const [aliasSheets, setAliasSheets] = useState<Set<string>>(new Set())
  const [groups, setGroups] = useState<ExamGroup[]>([])
  const [existing, setExisting] = useState<ExistingExam[]>([])
  const [resolutions, setResolutions] = useState<Record<string, 'koru' | 'bagla_guncelle'>>({})
  const [busy, setBusy] = useState(false)
  const [fatal, setFatal] = useState<string | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [failed, setFailed] = useState<{ action: ImportAction; message: string }[]>([])
  const [finished, setFinished] = useState(false)

  const nameOf = (id: string | null) => ctx?.students.find((s) => s.id === id)?.full_name ?? '—'
  const labelOf = (id: number) => ctx?.catalog.find((c) => c.id === id)?.label ?? `#${id}`

  async function onFile(file: File) {
    if (!activeInstitutionId) { setFatal('Etkin kurum seçili değil.'); return }
    setBusy(true); setFatal(null)
    try {
      const c = await loadImportContext(activeInstitutionId, examType)
      const wb = await readWorkbook(file)
      const errs: string[] = []; const rowErrs: string[] = []; const warns: string[] = []; const parsed: ParsedSheet[] = []
      for (const w of wb) {
        const r = parseSheetRows(w.sheetName, w.rows, c.catalog, examType)
        errs.push(...r.errors); rowErrs.push(...r.rowErrors); warns.push(...r.warnings)
        if (r.sheet.rows.length) parsed.push(r.sheet)
      }
      setCtx(c); setErrors(errs); setRowErrors(rowErrs); setWarnings(warns); setSheets(parsed)
      setStudentMap(Object.fromEntries(parsed.map((s) => [s.sheetName, matchStudent(s.sheetName, c.students)])))
      setAliasSheets(new Set())
      if (!errs.length) setStep('ogrenci')
    } catch (e) { setFatal(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  async function toDenemeler() {
    if (!ctx) return
    setBusy(true); setFatal(null)
    try {
      setGroups(groupExams(sheets, ctx.institutionExams))
      const ids = Object.values(studentMap).filter((x): x is string => !!x)
      setExisting(await loadExistingExams(ids, examType))
      setStep('deneme')
    } catch (e) { setFatal(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  const rGroups = useMemo(() => (ctx ? resolveGroups(groups, ctx.institutionExams) : groups), [groups, ctx])
  const plan = useMemo(() => (step === 'kontrol' || step === 'kaydet')
    ? planImport({ sheets, studentMap, groups: rGroups, existingExams: existing, labelOf }) : null, [step, sheets, studentMap, rGroups, existing]) // eslint-disable-line react-hooks/exhaustive-deps

  const effective = (a: ImportAction): ImportAction => (a.kind === 'cakisma' ? { ...a, resolution: resolutions[a.studentId + a.groupKey] ?? 'koru' } : a)
  const toSave = (plan?.actions ?? []).map(effective).filter((a) => a.kind === 'yeni' || a.kind === 'guncelle' || (a.kind === 'cakisma' && a.resolution === 'bagla_guncelle'))
  const count = (k: ImportAction['kind']) => (plan?.actions ?? []).filter((a) => a.kind === k).length

  async function runSave(list: ImportAction[]) {
    if (!ctx || !activeInstitutionId) return
    setBusy(true); setFatal(null); setFailed([]); setAliasErrors([]); setFinished(false); setStep('kaydet')
    setProgress({ done: 0, total: list.length })
    const instIds = new Map<string, string>()
    const bad: typeof failed = []
    try {
      for (const [i, a] of list.entries()) {
        const g = rGroups.find((x) => x.key === a.groupKey)!
        try {
          let iid = instIds.get(g.key) ?? g.institutionExamId
          if (!iid) { iid = await ensureInstitutionExam(activeInstitutionId, examType, g); instIds.set(g.key, iid) }
          await saveAction(a, g, examType, ctx.catalog, iid)
        } catch (e) { bad.push({ action: a, message: e instanceof Error ? e.message : String(e) }) }
        setProgress({ done: i + 1, total: list.length })
      }
      // Takma adlar: eşleme kullanıcı kararı olduğu için her durumda yazılır; hata kaydı durdurmaz
      const aliasErrs: string[] = []
      const attempt = async (label: string, fn: () => Promise<void>) => { try { await fn() } catch (e) { aliasErrs.push(`${label}: ${e instanceof Error ? e.message : String(e)}`) } }
      for (const sh of aliasSheets) {
        const st = ctx.students.find((x) => x.id === studentMap[sh])
        if (st) await attempt(`Öğrenci takma adı "${sh}"`, () => addStudentAlias(st, sh))
      }
      for (const [id, list] of aliasUpdates(rGroups, ctx.institutionExams)) {
        await attempt(`Deneme takma adları (${ctx.institutionExams.find((x) => x.id === id)?.name})`, () => setExamAliases(id, list))
      }
      setAliasErrors(aliasErrs)
    } catch (e) { setFatal(e instanceof Error ? e.message : String(e)) }
    setFailed(bad); setFinished(true); setBusy(false)
  }

  const canNext = (s: Step) => s === 'dosya' ? false : s === 'ogrenci' ? Object.values(studentMap).some(Boolean) : true

  return (
    <section className="screen">
      <PageHeader title="Excel'den deneme içe aktar" subtitle="Kurumun öğrenci bazlı deneme Excel'ini önizleyerek yükleyin; aynı dosyayı tekrar yüklemek kayıt çoğaltmaz." hideSearch
        actions={<Link to="/denemeler" className="btn btn-ghost">Denemelere dön</Link>} />
      <ol className="xi-steps">
        {STEPS.map(([k, l], i) => <li key={k} className={k === step ? 'xi-step xi-step-on' : 'xi-step'}>{i + 1}. {l}</li>)}
      </ol>
      {fatal && <div className="alert alert-error">{fatal}</div>}

      {step === 'dosya' && (
        <div className="card xi-card">
          <label className="xi-field">Sınav türü
            <select value={examType} onChange={(e) => setExamType(e.target.value as ExamType)}>
              {ALL_EXAM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="xi-field">Excel dosyası (.xlsx)
            <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f) }} />
          </label>
          {busy && <p>Okunuyor…</p>}
          {errors.length > 0 && <div className="alert alert-error"><b>İçe aktarma durdu:</b><ul>{errors.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
        </div>
      )}

      {step === 'ogrenci' && ctx && (
        <div className="card xi-card">
          <p>Her sayfa bir öğrenciye karşılık gelir. Eşleşmeyen sayfa için öğrenciyi seçin ya da atlayın. Yeni öğrenci eklemek için önce Öğrenciler sayfasından ekleyip dosyayı yeniden yükleyin.</p>
          <table className="table xi-table"><thead><tr><th>Sayfa</th><th>Deneme</th><th>Öğrenci</th></tr></thead><tbody>
            {sheets.map((sh) => (
              <tr key={sh.sheetName}>
                <td>{sh.sheetName}</td><td>{sh.rows.length}</td>
                <td><select value={studentMap[sh.sheetName] ?? ''} onChange={(e) => {
                  const v = e.target.value || null
                  setStudentMap({ ...studentMap, [sh.sheetName]: v })
                  setAliasSheets((prev) => { const n = new Set(prev); if (v && matchStudent(sh.sheetName, ctx.students) !== v) n.add(sh.sheetName); else n.delete(sh.sheetName); return n })
                }}>
                  <option value="">— Atla —</option>
                  {ctx.students.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select></td>
              </tr>))}
          </tbody></table>
          {rowErrors.length > 0 && <div className="alert alert-warning"><b>{rowErrors.length} satır hatalı olduğu için atlanacak:</b><ul>{rowErrors.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {warnings.length > 0 && <details className="xi-warn"><summary>{warnings.length} uyarı (D/Y/B ve net tutarlılığı)</summary><ul>{warnings.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
        </div>
      )}

      {step === 'deneme' && ctx && (
        <div className="card xi-card">
          <p>Her Excel denemesi için mevcut bir kurum denemesini seçin ya da yeni oluşturun. Seçtiğiniz yazım, o kaydın takma adlarına eklenir.</p>
          <table className="table xi-table"><thead><tr><th>Excel'deki ad</th><th>Kurum denemesi</th><th>Ad / Tarih</th></tr></thead><tbody>
            {groups.map((g) => {
              const patch = (v: Partial<ExamGroup>) => setGroups(groups.map((x) => (x.key === g.key ? { ...x, ...v } : x)))
              return (
                <tr key={g.key}>
                  <td>{g.excelName}{g.dates.length > 0 && <div className="xi-note">Excel tarihi: {g.dates.join(', ')}</div>}</td>
                  <td><select value={g.institutionExamId ?? ''} onChange={(e) => {
                    const ie = ctx.institutionExams.find((x) => x.id === e.target.value)
                    if (ie) patch({ institutionExamId: ie.id, date: ie.exam_date, displayName: ie.name })
                    else patch({ institutionExamId: null, displayName: g.excelName, date: g.dates.length === 1 ? g.dates[0] : null })
                  }}>
                    <option value="">Yeni kurum denemesi oluştur</option>
                    {rankInstitutionExams(g, ctx.institutionExams).map(({ exam, reason }) => (
                      <option key={exam.id} value={exam.id}>{exam.name} ({exam.exam_date}){reason === 'ad' ? ' — aynı ad' : reason === 'tarih' ? ' — yakın tarih' : ''}</option>))}
                  </select></td>
                  <td>{g.institutionExamId ? `${g.displayName} · ${g.date}` : (
                    <span className="xi-inline">
                      <input value={g.displayName} onChange={(e) => patch({ displayName: e.target.value })} />
                      <input type="date" value={g.date ?? ''} onChange={(e) => patch({ date: e.target.value || null })} />
                    </span>)}</td>
                </tr>)
            })}
          </tbody></table>
        </div>
      )}

      {step === 'kontrol' && plan && (
        <div className="card xi-card">
          <p><b>{count('yeni')}</b> yeni · <b>{count('guncelle')}</b> güncelleme · <b>{count('atla')}</b> aynı (atlanır) · <b>{count('cakisma')}</b> çakışma</p>
          {plan.blockers.length > 0 && <div className="alert alert-error"><ul>{plan.blockers.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          <table className="table xi-table"><thead><tr><th>Öğrenci</th><th>Deneme</th><th>Durum</th><th>Ayrıntı</th></tr></thead><tbody>
            {plan.actions.map((a) => {
              const k = a.studentId + a.groupKey
              return (
                <tr key={k}>
                  <td>{nameOf(a.studentId)}</td>
                  <td>{groups.find((g) => g.key === a.groupKey)?.displayName}</td>
                  <td><span className={`badge ${a.kind === 'yeni' ? 'badge-success' : a.kind === 'atla' ? 'badge-neutral' : 'badge-warning'}`}>{KIND_LABEL[a.kind]}</span></td>
                  <td>
                    {a.kind === 'cakisma' && (
                      <select value={resolutions[k] ?? 'koru'} onChange={(e) => setResolutions({ ...resolutions, [k]: e.target.value as 'koru' | 'bagla_guncelle' })}>
                        <option value="koru">Elle girişi koru (atla)</option>
                        <option value="bagla_guncelle">Bağla ve Excel ile güncelle</option>
                      </select>)}
                    {a.diff && a.diff.length > 0 && <ul className="xi-diff">{a.diff.map((d, i) => <li key={i}>{d}</li>)}</ul>}
                  </td>
                </tr>)
            })}
          </tbody></table>
          <p className="xi-note">Konu sonuçları olan denemelerde konu satırları aynen korunur.</p>
        </div>
      )}

      {step === 'kaydet' && (
        <div className="card xi-card">
          <progress className="xi-progress" max={Math.max(progress.total, 1)} value={progress.done} />
          <p>{progress.done} / {progress.total} deneme işlendi{busy ? '…' : ''}</p>
          {finished && failed.length === 0 && !fatal && <div className="alert alert-success">Tamamlandı. Aynı dosyayı yeniden yüklerseniz hepsi "aynı" görünür.</div>}
          {aliasErrors.length > 0 && <div className="alert alert-warning"><b>Takma adlar yazılamadı (kayıtlar etkilenmedi):</b><ul>{aliasErrors.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {failed.length > 0 && (
            <div className="alert alert-error"><b>{failed.length} kayıt başarısız:</b>
              <ul>{failed.map((f, i) => <li key={i}>{nameOf(f.action.studentId)} / {groups.find((g) => g.key === f.action.groupKey)?.displayName}: {f.message}</li>)}</ul>
              <button className="btn btn-primary" disabled={busy} onClick={() => void runSave(failed.map((f) => f.action))}>Başarısızları tekrar dene</button>
            </div>)}
        </div>
      )}

      {step !== 'dosya' && step !== 'kaydet' && (
        <div className="xi-nav">
          <button className="btn btn-ghost" onClick={() => setStep(STEPS[STEPS.findIndex(([k]) => k === step) - 1][0])}>Geri</button>
          {step === 'ogrenci' && <button className="btn btn-primary" disabled={!canNext(step) || busy} onClick={() => void toDenemeler()}>İleri</button>}
          {step === 'deneme' && <button className="btn btn-primary" onClick={() => setStep('kontrol')}>İleri</button>}
          {step === 'kontrol' && <button className="btn btn-primary" disabled={busy || !plan || plan.blockers.length > 0 || toSave.length === 0} onClick={() => void runSave(toSave)}>{toSave.length} denemeyi kaydet</button>}
        </div>
      )}
    </section>
  )
}
