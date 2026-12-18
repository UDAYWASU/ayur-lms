import { useEffect, useState } from 'react'
import { api, upload } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { downloadCsv } from './Users'

type Stu = { enrollment_id: number; login_id: string; name: string; roll_no: string; group: string; status: string }

export default function Terms() {
  const [terms, setTerms] = useState<Term[]>([])
  const [sel, setSel] = useState<number>()
  const [students, setStudents] = useState<Stu[]>([])
  const [f, setF] = useState({ batch_no: '', phase: '1', start_date: '' })
  const [accounts, setAccounts] = useState<{ login_id: string; temp_password: string }[]>([])
  const [err, setErr] = useState('')
  const cls = 'rounded border p-2 text-sm'

  const loadTerms = () => api('/terms').then((t: Term[]) => { setTerms(t); setSel(s => s ?? t[0]?.id) })
  useEffect(() => { loadTerms().catch(e => setErr(e.message)) }, [])
  const loadStudents = () => sel ? api(`/terms/${sel}/students`).then(setStudents) : undefined
  useEffect(() => { loadStudents()?.catch(e => setErr(e.message)) }, [sel])

  const addTerm = async () => {
    setErr('')
    try {
      const r = await api('/terms', { body: { batch_no: Number(f.batch_no), phase: Number(f.phase), start_date: f.start_date } })
      await loadTerms(); setSel(r.id)
    } catch (e: any) { setErr(e.message) }
  }
  const onFile = async (file?: File) => {
    if (!file || !sel) return
    setErr('')
    try {
      const r = await upload(`/terms/${sel}/students/import`, file)
      setAccounts(r.new_accounts)
      await loadStudents()
    } catch (e: any) { setErr(e.message) }
  }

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
        <span className="text-xs text-gray-500">Header: login_id,name,roll_no,group</span>
      </div>

      {accounts.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          {accounts.length} new accounts created. Passwords are shown only once.
          <button className="ml-3 underline" onClick={() => downloadCsv('student-passwords.csv', accounts)}>Download CSV</button>
          <button className="ml-3 underline" onClick={() => setAccounts([])}>Dismiss</button>
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}

      <table className="w-full overflow-hidden rounded bg-white text-sm shadow">
        <thead className="bg-gray-50 text-left">
          <tr><th className="p-2">Roll no.</th><th>Name</th><th>Login ID</th><th>Group</th><th>Status</th></tr>
        </thead>
        <tbody>
          {students.map(s => (
            <tr key={s.enrollment_id} className="border-t">
              <td className="p-2">{s.roll_no}</td><td>{s.name}</td><td>{s.login_id}</td><td>{s.group}</td><td>{s.status}</td>
            </tr>
          ))}
          {!students.length && <tr><td className="p-3 text-gray-500" colSpan={5}>No students in this class yet.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}