import { useEffect, useState } from 'react'
import { api, upload } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { downloadCsv } from './Users'

type Stu = { enrollment_id: number; student_id: number; login_id: string; name: string; roll_no: string
  group: string; status: string; mentor: string | null }
type Mentor = { id: number; name: string; login_id: string; role: string }
const blank = { login_id: '', name: '', roll_no: '', group: 'A', mentor: '' }
const cls = 'rounded border p-2 text-sm'

export default function Terms() {
  const [terms, setTerms] = useState<Term[]>([])
  const [mentors, setMentors] = useState<Mentor[]>([])
  const [sel, setSel] = useState<number>()
  const [students, setStudents] = useState<Stu[] | null>(null)
  const [f, setF] = useState({ batch_no: '', phase: '1', start_date: '' })
  const [one, setOne] = useState(blank)
  const [picked, setPicked] = useState<number[]>([])
  const [bulk, setBulk] = useState('')
  const [accounts, setAccounts] = useState<{ login_id: string; temp_password: string }[]>([])
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const loadTerms = () => api('/terms').then((t: Term[]) => { setTerms(t); setSel(s => s ?? t[0]?.id) })
  const loadStudents = () => {
    if (!sel) return
    setStudents(null)
    return api(`/terms/${sel}/students`).then(setStudents).catch(e => { setErr(e.message); setStudents([]) })
  }
  useEffect(() => {
    loadTerms().catch(e => setErr(e.message))
    api('/mentors/eligible').then(setMentors).catch(() => {})
  }, [])
  useEffect(() => { setPicked([]); loadStudents() }, [sel])

  const run = async (fn: () => Promise<any>, ok = '') => {
    setErr(''); setMsg('')
    try { await fn(); if (ok) setMsg(ok) } catch (e: any) { setErr(e.message) }
  }
  const addTerm = () => run(async () => {
    const r = await api('/terms', { body: { batch_no: Number(f.batch_no), phase: Number(f.phase), start_date: f.start_date } })
    await loadTerms(); setSel(r.id)
  })
  const onFile = (file?: File) => file && sel && run(async () => {
    const r = await upload(`/terms/${sel}/students/import`, file)
    setAccounts(r.new_accounts); await loadStudents()
  })
  const addOne = () => run(async () => {
    const r = await api(`/terms/${sel}/students`, { body: { ...one, mentor: one.mentor || null } })
    if (r.new_account) setAccounts(a => [...a, r.new_account])
    setOne(blank); await loadStudents()
  }, 'Student added')
  const assign = () => run(async () => {
    await api('/mentors/assign', { body: { student_ids: picked, mentor_id: bulk === 'none' ? null : Number(bulk) } })
    setPicked([]); await loadStudents()
  }, 'Mentor updated')
  const toggle = (id: number) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  const mentorOpts = mentors.map(m => <option key={m.id} value={m.id}>{m.name} ({m.role})</option>)

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Classes & students</h1>

      <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
        <b className="mr-2">New class</b>
        <input className={cls} type="number" placeholder="Batch no." value={f.batch_no} onChange={e => setF({ ...f, batch_no: e.target.value })} />
        <select className={cls} value={f.phase} onChange={e => setF({ ...f, phase: e.target.value })}>
          <option value="1">I Professional</option><option value="2">II Professional</option><option value="3">III Professional</option></select>
        <input className={cls} type="date" value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value })} />
        <button onClick={addTerm} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white">Create</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select className={cls} value={sel ?? ''} onChange={e => { setSel(Number(e.target.value)); setAccounts([]) }}>
          {terms.map(t => <option key={t.id} value={t.id}>{termLabel(t)}{t.is_active ? '' : ' (closed)'}</option>)}</select>
        <label className="cursor-pointer rounded bg-sky-600 px-3 py-2 text-sm text-white">
          Import students (CSV)
          <input type="file" accept=".csv" hidden onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <span className="text-xs text-gray-500">Header: login_id,name,roll_no,group,mentor (mentor = their login ID, optional)</span>
      </div>

      {sel && (
        <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
          <b className="mr-2">Add one student</b>
          <input className={cls} placeholder="Login ID" value={one.login_id} onChange={e => setOne({ ...one, login_id: e.target.value })} />
          <input className={cls} placeholder="Full name" value={one.name} onChange={e => setOne({ ...one, name: e.target.value })} />
          <input className={`${cls} w-28`} placeholder="Roll no." value={one.roll_no} onChange={e => setOne({ ...one, roll_no: e.target.value })} />
          <select className={cls} value={one.group} onChange={e => setOne({ ...one, group: e.target.value })}>
            <option>A</option><option>B</option><option value="all">All</option></select>
          <select className={cls} value={one.mentor} onChange={e => setOne({ ...one, mentor: e.target.value })}>
            <option value="">Mentor (optional)…</option>
            {mentors.map(m => <option key={m.id} value={m.login_id}>{m.name} ({m.role})</option>)}</select>
          <button onClick={addOne} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white">Add</button>
        </div>
      )}

      {accounts.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          {accounts.length} new account(s) created. Passwords are shown only once.
          <button className="ml-3 underline" onClick={() => downloadCsv('student-passwords.csv', accounts)}>Download CSV</button>
          <button className="ml-3 underline" onClick={() => setAccounts([])}>Dismiss</button>
        </div>
      )}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}

      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded bg-white p-3 text-sm shadow">
          <b>{picked.length} selected</b>
          <select className={cls} value={bulk} onChange={e => setBulk(e.target.value)}>
            <option value="">Set mentor to…</option><option value="none">— No mentor —</option>{mentorOpts}</select>
          <button className="rounded bg-emerald-700 px-3 py-2 text-white disabled:opacity-40" disabled={!bulk} onClick={assign}>Apply</button>
        </div>
      )}

      <div className="overflow-x-auto rounded bg-white shadow">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="p-2"><input type="checkbox" checked={!!students?.length && picked.length === students.length}
                onChange={e => setPicked(e.target.checked ? students!.map(s => s.student_id) : [])} /></th>
              <th>Roll no.</th><th>Name</th><th>Login ID</th><th>Group</th><th>Mentor</th><th>Status</th></tr>
          </thead>
          <tbody>
            {students === null && <tr><td className="p-3 text-gray-500" colSpan={7}>Loading…</td></tr>}
            {students?.map(s => (
              <tr key={s.enrollment_id} className="border-t">
                <td className="p-2"><input type="checkbox" checked={picked.includes(s.student_id)} onChange={() => toggle(s.student_id)} /></td>
                <td>{s.roll_no}</td><td>{s.name}</td><td>{s.login_id}</td><td>{s.group}</td>
                <td>{s.mentor ?? <span className="text-gray-400">—</span>}</td><td>{s.status}</td>
              </tr>))}
            {students?.length === 0 && <tr><td className="p-3 text-gray-500" colSpan={7}>No students in this class yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}