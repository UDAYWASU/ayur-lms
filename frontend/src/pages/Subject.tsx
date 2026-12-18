import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, download, putFile } from '../api'
import { useAuth } from '../auth'

const cls = 'rounded border p-2 text-sm'
const iso = (v: string) => (v ? new Date(v).toISOString() : null)
const fmt = (d: string) => new Date(d).toLocaleString()
const Btn = ({ children, ...p }: any) => <button {...p} className={`rounded bg-emerald-700 px-3 py-2 text-sm text-white disabled:opacity-40 ${p.className ?? ''}`}>{children}</button>

function Materials({ oid, staff }: { oid: string; staff: boolean }) {
  const [rows, setRows] = useState<any[]>([])
  const [f, setF] = useState({ title: '', description: '', link: '' })
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => api(`/offerings/${oid}/materials`).then(setRows).catch(e => setErr(e.message))
  useEffect(() => { load() }, [oid])
  const add = async () => {
    setErr(''); setBusy(true)
    try {
      const body: any = { title: f.title, description: f.description || null }
      if (file) {
        const u = await putFile(`/offerings/${oid}/upload-url?kind=materials`, file)
        body.file_key = u.key; body.file_name = u.name
      } else body.link = f.link
      await api(`/offerings/${oid}/materials`, { body })
      setF({ title: '', description: '', link: '' }); setFile(null); load()
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
          <input className={cls} placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
          <input className={cls} placeholder="Description (optional)" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} />
          <input type="file" className="text-sm" onChange={e => setFile(e.target.files?.[0] ?? null)} />
          <span className="text-sm text-gray-500">or</span>
          <input className={cls} placeholder="https:// link" value={f.link} disabled={!!file} onChange={e => setF({ ...f, link: e.target.value })} />
          <Btn disabled={busy || !f.title} onClick={add}>{busy ? 'Uploading…' : 'Add'}</Btn>
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      {!rows.length && <p className="text-gray-500">No material yet.</p>}
      {rows.map(m => (
        <div key={m.id} className="flex items-center gap-3 rounded bg-white p-3 shadow">
          <div className="flex-1">
            <b>{m.title}</b> <span className="text-xs text-gray-500">by {m.by} · {fmt(m.created_at)}</span>
            {m.description && <div className="text-sm text-gray-600">{m.description}</div>}
          </div>
          <button className="text-sm underline" onClick={() => download(`/materials/${m.id}/download`)}>
            {m.link ? 'Open link' : `Download ${m.file_name}`}</button>
          {staff && <button className="text-sm text-red-600 underline" onClick={async () => {
            if (confirm('Delete this material?')) { await api(`/materials/${m.id}`, { method: 'DELETE' }).catch(e => setErr(e.message)); load() } }}>Delete</button>}
        </div>
      ))}
    </div>
  )
}

function SubRow({ s, max, onSaved }: { s: any; max: number; onSaved: () => void }) {
  const [m, setM] = useState(s.submission?.marks ?? '')
  const [r, setR] = useState(s.submission?.remarks ?? '')
  const [err, setErr] = useState('')
  const sub = s.submission
  return (
    <tr className="border-t">
      <td className="p-1">{s.roll_no}</td><td>{s.name}</td>
      <td>{sub ? <button className="underline" onClick={() => download(`/submissions/${sub.id}/download`)}>{sub.file_name}</button> : <span className="text-gray-400">Not submitted</span>}
        {sub?.late && <span className="ml-1 text-xs text-red-600">late</span>}</td>
      <td>{sub && <input type="number" min={0} max={max} className="w-16 rounded border p-1" value={m} onChange={e => setM(e.target.value)} />}</td>
      <td>{sub && <input className="rounded border p-1" placeholder="Remarks" value={r} onChange={e => setR(e.target.value)} />}</td>
      <td>{sub && <button className="underline" onClick={async () => {
        try { await api(`/submissions/${sub.id}/grade`, { body: { marks: Number(m), remarks: r || null } }); setErr(''); onSaved() }
        catch (e: any) { setErr(e.message) } }}>Save</button>}<span className="text-xs text-red-600"> {err}</span></td>
    </tr>
  )
}

function Assignments({ oid, staff, student }: { oid: string; staff: boolean; student: boolean }) {
  const [rows, setRows] = useState<any[]>([])
  const [f, setF] = useState({ title: '', description: '', due: '', max: '10' })
  const [file, setFile] = useState<File | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [subs, setSubs] = useState<any[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => api(`/offerings/${oid}/assignments`).then(setRows).catch(e => setErr(e.message))
  useEffect(() => { load() }, [oid])
  const loadSubs = (id: number) => api(`/assignments/${id}/submissions`).then(setSubs).catch(e => setErr(e.message))
  const add = async () => {
    setErr(''); setBusy(true)
    try {
      const body: any = { title: f.title, description: f.description || null, due_at: iso(f.due), max_marks: Number(f.max) }
      if (file) {
        const u = await putFile(`/offerings/${oid}/upload-url?kind=assignments`, file)
        body.file_key = u.key; body.file_name = u.name
      }
      await api(`/offerings/${oid}/assignments`, { body })
      setF({ title: '', description: '', due: '', max: '10' }); setFile(null); load()
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  const submit = async (a: any, file?: File) => {
    if (!file) return
    setErr('')
    try {
      const u = await putFile(`/assignments/${a.id}/upload-url`, file)
      await api(`/assignments/${a.id}/submit`, { body: { file_key: u.key, file_name: u.name } })
      load()
    } catch (e: any) { setErr(e.message) }
  }
  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
          <input className={cls} placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
          <input className={cls} placeholder="Instructions" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} />
          <label className="text-xs">Due<input type="datetime-local" className={`${cls} block`} value={f.due} onChange={e => setF({ ...f, due: e.target.value })} /></label>
          <label className="text-xs">Max marks<input type="number" className={`${cls} block w-20`} value={f.max} onChange={e => setF({ ...f, max: e.target.value })} /></label>
          <input type="file" className="text-sm" onChange={e => setFile(e.target.files?.[0] ?? null)} />
          <Btn disabled={busy || !f.title || !f.due} onClick={add}>{busy ? 'Saving…' : 'Create'}</Btn>
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      {!rows.length && <p className="text-gray-500">No assignments yet.</p>}
      {rows.map(a => (
        <div key={a.id} className="rounded bg-white p-3 shadow">
          <div className="flex flex-wrap items-center gap-3">
            <b>{a.title}</b><span className="text-xs text-gray-500">Due {fmt(a.due_at)} · {a.max_marks} marks</span>
            {a.file_name && <button className="text-sm underline" onClick={() => download(`/assignments/${a.id}/download`)}>{a.file_name}</button>}
            {staff && <>
              <button className="ml-auto text-sm underline" onClick={() => { if (open === a.id) setOpen(null); else { setOpen(a.id); loadSubs(a.id) } }}>Submissions</button>
              <button className="text-sm text-red-600 underline" onClick={async () => {
                if (confirm('Delete this assignment?')) { await api(`/assignments/${a.id}`, { method: 'DELETE' }).catch(e => setErr(e.message)); load() } }}>Delete</button>
            </>}
          </div>
          {a.description && <p className="text-sm text-gray-600">{a.description}</p>}
          {student && (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              {a.submission ? <span>Submitted: {a.submission.file_name}{a.submission.late && <b className="text-red-600"> (late)</b>}</span> : <span className="text-amber-700">Not submitted</span>}
              {a.submission?.marks != null
                ? <b>Marks: {a.submission.marks} / {a.max_marks}{a.submission.remarks && ` · ${a.submission.remarks}`}</b>
                : <label className="cursor-pointer rounded border px-2 py-1">{a.submission ? 'Replace file' : 'Upload'}
                    <input type="file" hidden onChange={e => { submit(a, e.target.files?.[0]); e.target.value = '' }} /></label>}
            </div>
          )}
          {open === a.id && (
            <table className="mt-2 w-full text-sm">
              <thead><tr className="text-left text-gray-500"><th>Roll</th><th>Name</th><th>File</th><th>Marks</th><th>Remarks</th><th></th></tr></thead>
              <tbody>{subs.map(s => <SubRow key={s.roll_no + (s.submission?.marks ?? '')} s={s} max={a.max_marks} onSaved={() => loadSubs(a.id)} />)}</tbody>
            </table>
          )}
        </div>
      ))}
    </div>
  )
}

function Tests({ oid, staff, student }: { oid: string; staff: boolean; student: boolean }) {
  const blank = { title: '', kind: 'written', test_type: 'periodical', max_marks: '20', held_on: '', duration_min: '30', opens_at: '', closes_at: '' }
  const [rows, setRows] = useState<any[]>([])
  const [f, setF] = useState(blank)
  const [err, setErr] = useState('')
  const load = () => api(`/offerings/${oid}/tests`).then(setRows).catch(e => setErr(e.message))
  useEffect(() => { load() }, [oid])
  const mcq = f.kind === 'mcq'
  const add = async () => {
    setErr('')
    try {
      await api(`/offerings/${oid}/tests`, { body: {
        title: f.title, kind: f.kind, test_type: f.test_type,
        max_marks: mcq ? 0 : Number(f.max_marks), held_on: f.held_on || null,
        duration_min: mcq ? Number(f.duration_min) : null, opens_at: mcq ? iso(f.opens_at) : null, closes_at: mcq ? iso(f.closes_at) : null } })
      setF(blank); load()
    } catch (e: any) { setErr(e.message) }
  }
  const nowMs = Date.now()
  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
          <input className={cls} placeholder="Test title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
          <select className={cls} value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="written">Written</option><option value="mcq">MCQ (online)</option></select>
          <select className={cls} value={f.test_type} onChange={e => setF({ ...f, test_type: e.target.value })}>
            <option value="periodical">Periodical assessment</option><option value="term_test">Term test</option><option value="other">Other</option></select>
          {!mcq && <>
            <label className="text-xs">Max marks<input type="number" className={`${cls} block w-20`} value={f.max_marks} onChange={e => setF({ ...f, max_marks: e.target.value })} /></label>
            <label className="text-xs">Held on<input type="date" className={`${cls} block`} value={f.held_on} onChange={e => setF({ ...f, held_on: e.target.value })} /></label></>}
          {mcq && <>
            <label className="text-xs">Minutes<input type="number" className={`${cls} block w-20`} value={f.duration_min} onChange={e => setF({ ...f, duration_min: e.target.value })} /></label>
            <label className="text-xs">Opens<input type="datetime-local" className={`${cls} block`} value={f.opens_at} onChange={e => setF({ ...f, opens_at: e.target.value })} /></label>
            <label className="text-xs">Closes<input type="datetime-local" className={`${cls} block`} value={f.closes_at} onChange={e => setF({ ...f, closes_at: e.target.value })} /></label></>}
          <Btn disabled={!f.title} onClick={add}>Create</Btn>
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      {!rows.length && <p className="text-gray-500">No tests yet.</p>}
      {rows.map(t => (
        <div key={t.id} className="flex flex-wrap items-center gap-3 rounded bg-white p-3 shadow">
          <b>{t.title}</b>
          <span className="text-xs text-gray-500">{t.kind === 'mcq' ? 'MCQ' : 'Written'} · {t.test_type.replace('_', ' ')} · {t.max_marks} marks
            {t.kind === 'mcq' && ` · ${t.duration_min} min · ${fmt(t.opens_at)} → ${fmt(t.closes_at)}`}</span>
          {staff && <span className="text-xs">{t.published ? '✔ published' : 'draft'}{t.results_released && ' · results released'}</span>}
          <span className="ml-auto" />
          {!student && <Link className="text-sm underline" to={`/subjects/${oid}/tests/${t.id}`}>{staff ? 'Manage' : 'View results'}</Link>}
          {student && t.kind === 'mcq' && (
            t.my_status === 'submitted' ? <span className="text-sm text-emerald-700">Submitted</span>
            : nowMs < new Date(t.opens_at).getTime() ? <span className="text-sm text-gray-500">Not open yet</span>
            : nowMs > new Date(t.closes_at).getTime() && !t.my_status ? <span className="text-sm text-red-600">Closed</span>
            : <Link className="rounded bg-emerald-700 px-3 py-1 text-sm text-white" to={`/subjects/${oid}/tests/${t.id}/take`}>
                {t.my_status === 'in_progress' ? 'Continue' : 'Start'}</Link>)}
          {student && t.kind === 'written' && <span className="text-sm text-gray-500">Marks appear in My results once released</span>}
        </div>
      ))}
    </div>
  )
}

export default function Subject() {
  const { oid } = useParams() as { oid: string }
  const { session } = useAuth()
  const role = session!.role
  const staff = ['super_admin', 'hod', 'teacher'].includes(role)
  const [tab, setTab] = useState('materials')
  const [info, setInfo] = useState<any>(null)
  useEffect(() => { api('/my-offerings').then((r: any[]) => setInfo(r.find(o => o.id === Number(oid)))) }, [oid])
  return (
    <div className="space-y-3">
      <Link to="/subjects" className="text-sm text-emerald-700 underline">← All subjects</Link>
      <h1 className="text-xl font-bold">{info ? `${info.subject} · ${info.subject_name} · Batch ${info.batch_no}` : 'Subject'}</h1>
      <div className="flex gap-1">
        {[['materials', 'Study material'], ['assignments', 'Assignments'], ['tests', 'Tests']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded px-3 py-1 text-sm ${tab === k ? 'bg-emerald-700 text-white' : 'bg-white shadow'}`}>{l}</button>))}
      </div>
      {tab === 'materials' && <Materials oid={oid} staff={staff} />}
      {tab === 'assignments' && <Assignments oid={oid} staff={staff} student={role === 'student'} />}
      {tab === 'tests' && <Tests oid={oid} staff={staff} student={role === 'student'} />}
    </div>
  )
}