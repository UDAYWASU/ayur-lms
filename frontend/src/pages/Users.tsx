import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth, type Role } from '../auth'

type U = { id: number; login_id: string; name: string; role: string; is_active: boolean }
type Dept = { id: number; name: string }
const CREATES: Record<string, Role> = { super_admin: 'principal', principal: 'hod', hod: 'teacher' }

export function downloadCsv(name: string, rows: Record<string, string>[]) {
  const keys = Object.keys(rows[0] ?? {})
  const csv = [keys.join(','), ...rows.map(r => keys.map(k => r[k]).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}

export default function Users() {
  const { session } = useAuth()
  const role = session!.role
  const target = CREATES[role]
  const [users, setUsers] = useState<U[]>([])
  const [depts, setDepts] = useState<Dept[]>([])
  const [f, setF] = useState({ login_id: '', name: '', department_id: '' })
  const [newDept, setNewDept] = useState('')
  const [issued, setIssued] = useState<{ login_id: string; temp_password: string } | null>(null)
  const [err, setErr] = useState('')

  const load = () => {
    api('/users').then(setUsers).catch(e => setErr(e.message))
    api('/departments').then(setDepts).catch(() => {})
  }
  useEffect(load, [])

  const run = async (fn: () => Promise<any>) => {
    setErr('')
    try { await fn(); load() } catch (e: any) { setErr(e.message) }
  }
  const needsDept = role !== 'hod'
  const create = () => run(async () => {
    const r = await api('/users', { body: {
      login_id: f.login_id, name: f.name, role: target,
      department_id: needsDept && f.department_id ? Number(f.department_id) : null } })
    setIssued({ login_id: r.login_id, temp_password: r.temp_password })
    setF({ login_id: '', name: '', department_id: '' })
  })
  const reset = (u: U) => run(async () => {
    const r = await api(`/users/${u.id}/reset-password`, { method: 'POST' })
    setIssued({ login_id: u.login_id, temp_password: r.temp_password })
  })
  const cls = 'rounded border p-2 text-sm'

  if (!target) return <p>Not available for your role.</p>
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Users</h1>

      {role === 'super_admin' && (
        <div className="flex items-center gap-2 rounded bg-white p-3 shadow">
          <span className="text-sm font-medium">Departments:</span>
          <span className="text-sm text-gray-600">{depts.map(d => d.name).join(', ') || 'none yet'}</span>
          <input className={`${cls} ml-auto`} placeholder="New department" value={newDept} onChange={e => setNewDept(e.target.value)} />
          <button className="rounded border px-3 py-2 text-sm" onClick={() => run(async () => {
            await api('/departments', { body: { name: newDept } }); setNewDept('') })}>Add</button>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
        <b className="mr-2 capitalize">New {target}</b>
        <input className={cls} placeholder="Login ID" value={f.login_id} onChange={e => setF({ ...f, login_id: e.target.value })} />
        <input className={cls} placeholder="Full name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        {needsDept && target !== 'principal' && (
          <select className={cls} value={f.department_id} onChange={e => setF({ ...f, department_id: e.target.value })}>
            <option value="">Department…</option>
            {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <button onClick={create} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white">Create</button>
      </div>

      {issued && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          Give this to the user now. It is shown only once:<br />
          <b>{issued.login_id}</b> / <code className="font-bold">{issued.temp_password}</code>
          <button className="ml-3 underline" onClick={() => setIssued(null)}>Dismiss</button>
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}

      <table className="w-full overflow-hidden rounded bg-white text-sm shadow">
        <thead className="bg-gray-50 text-left">
          <tr><th className="p-2">Name</th><th>Login ID</th><th>Role</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {users.map(u => (
            <tr key={u.id} className="border-t">
              <td className="p-2">{u.name}</td><td>{u.login_id}</td>
              <td className="capitalize">{u.role.replace('_', ' ')}</td>
              <td>{u.is_active ? 'Active' : <span className="text-red-600">Disabled</span>}</td>
              <td className="space-x-2 p-2 text-right">
                <button className="underline" onClick={() => reset(u)}>Reset password</button>
                <button className="underline" onClick={() => run(() => api(`/users/${u.id}/toggle-active`, { method: 'POST' }))}>
                  {u.is_active ? 'Disable' : 'Enable'}</button>
              </td>
            </tr>
          ))}
          {!users.length && <tr><td className="p-3 text-gray-500" colSpan={5}>No users yet.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}