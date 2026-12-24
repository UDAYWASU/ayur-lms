import { useEffect, useState } from 'react'
import { api, upload } from '../api'
import { useAuth, type Role } from '../auth'

type U = { id: number; login_id: string; name: string; role: string; is_active: boolean; department_id: number | null }
type Dept = { id: number; name: string }
const CREATES: Record<string, Role> = { super_admin: 'principal', principal: 'hod', hod: 'teacher' }
const HINT: Record<string, string> = {
  super_admin: 'login_id,name,role,department  (role: principal, hod or teacher; department name for hod/teacher)',
  principal: 'login_id,name,department  (creates HODs)',
  hod: 'login_id,name  (creates teachers in your department)',
}
const cls = 'rounded border p-2 text-sm'

export function downloadCsv(name: string, rows: Record<string, string>[]) {
  const keys = Object.keys(rows[0] ?? {})
  const q = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [keys.map(q).join(','), ...rows.map(r => keys.map(k => q(r[k])).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}

function EditModal({ u, depts, canDept, onClose, onDone }: {
  u: U; depts: Dept[]; canDept: boolean; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ login_id: u.login_id, name: u.name, department_id: u.department_id ? String(u.department_id) : '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const showDept = canDept && (u.role === 'hod' || u.role === 'teacher')
  const save = async () => {
    setBusy(true); setErr('')
    try {
      await api(`/users/${u.id}`, { method: 'PUT', body: { login_id: f.login_id, name: f.name,
        department_id: f.department_id ? Number(f.department_id) : null } })
      onDone()
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  const del = async () => {
    if (!confirm(`Delete ${u.name}? This cannot be undone.`)) return
    setBusy(true); setErr('')
    try { await api(`/users/${u.id}`, { method: 'DELETE' }); onDone() } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm space-y-2 rounded bg-white p-4">
        <h2 className="font-bold">Edit {u.role.replace('_', ' ')}</h2>
        <label className="block text-sm">Name<input className={`${cls} w-full`} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="block text-sm">Login ID<input className={`${cls} w-full`} value={f.login_id} onChange={e => setF({ ...f, login_id: e.target.value })} /></label>
        {showDept && (
          <label className="block text-sm">Department
            <select className={`${cls} w-full`} value={f.department_id} onChange={e => setF({ ...f, department_id: e.target.value })}>
              <option value="">Choose…</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>)}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={save} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white disabled:opacity-50">Save</button>
          <button disabled={busy} onClick={del} className="rounded bg-red-600 px-3 py-2 text-sm text-white disabled:opacity-50">Delete</button>
          <button onClick={onClose} className="ml-auto rounded border px-3 py-2 text-sm">Cancel</button>
        </div>
      </div>
    </div>
  )
}

export default function Users() {
  const { session } = useAuth()
  const role = session!.role
  const [pick, setPick] = useState<Role>('principal')
  const target = role === 'super_admin' ? pick : CREATES[role]
  const [users, setUsers] = useState<U[] | null>(null)
  const [depts, setDepts] = useState<Dept[]>([])
  const [f, setF] = useState({ login_id: '', name: '', department_id: '' })
  const [newDept, setNewDept] = useState('')
  const [filter, setFilter] = useState('all')
  const [edit, setEdit] = useState<U | null>(null)
  const [issued, setIssued] = useState<{ login_id: string; temp_password: string } | null>(null)
  const [accounts, setAccounts] = useState<Record<string, string>[]>([])
  const [err, setErr] = useState('')

  const load = () => {
    api('/users').then(setUsers).catch(e => { setErr(e.message); setUsers([]) })
    api('/departments').then(setDepts).catch(() => {})
  }
  useEffect(load, [])
  const run = async (fn: () => Promise<any>) => {
    setErr('')
    try { await fn(); load() } catch (e: any) { setErr(e.message) }
  }
  const needsDept = role !== 'hod'
  const create = () => run(async () => {
    const r = await api('/users', { body: { login_id: f.login_id, name: f.name, role: target,
      department_id: needsDept && f.department_id ? Number(f.department_id) : null } })
    setIssued({ login_id: r.login_id, temp_password: r.temp_password })
    setF({ login_id: '', name: '', department_id: '' })
  })
  const reset = (u: U) => run(async () => {
    const r = await api(`/users/${u.id}/reset-password`, { method: 'POST' })
    setIssued({ login_id: u.login_id, temp_password: r.temp_password })
  })
  const onFile = (file?: File) => file && run(async () => {
    const r = await upload('/users/import', file)
    setAccounts(r.new_accounts)
  })
  const shown = (users ?? []).filter(u => filter === 'all' || u.role === filter)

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
        {role === 'super_admin'
          ? <select className={cls} value={pick} onChange={e => setPick(e.target.value as Role)}>
              <option value="principal">Principal</option><option value="hod">HOD</option><option value="teacher">Teacher</option></select>
          : <b className="mr-2 capitalize">New {target}</b>}
        <input className={cls} placeholder="Login ID" value={f.login_id} onChange={e => setF({ ...f, login_id: e.target.value })} />
        <input className={cls} placeholder="Full name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        {needsDept && target !== 'principal' && (
          <select className={cls} value={f.department_id} onChange={e => setF({ ...f, department_id: e.target.value })}>
            <option value="">Department…</option>
            {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <button onClick={create} className="rounded bg-emerald-700 px-3 py-2 text-sm text-white">Create</button>
        <span className="mx-1 text-gray-300">|</span>
        <label className="cursor-pointer rounded bg-sky-600 px-3 py-2 text-sm text-white">Import CSV
          <input type="file" accept=".csv" hidden onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
        <span className="text-xs text-gray-500">Header: {HINT[role]}</span>
      </div>

      {issued && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          Give this to the user now. It is shown only once:<br />
          <b>{issued.login_id}</b> / <code className="font-bold">{issued.temp_password}</code>
          <button className="ml-3 underline" onClick={() => setIssued(null)}>Dismiss</button>
        </div>
      )}
      {accounts.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          {accounts.length} account(s) created. Passwords are shown only once.
          <button className="ml-3 underline" onClick={() => downloadCsv('new-user-passwords.csv', accounts)}>Download CSV</button>
          <button className="ml-3 underline" onClick={() => setAccounts([])}>Dismiss</button>
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}

      {role === 'super_admin' && (
        <select className={cls} value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All roles</option><option value="principal">Principals</option><option value="hod">HODs</option>
          <option value="teacher">Teachers</option><option value="student">Students</option></select>
      )}

      <div className="overflow-x-auto rounded bg-white shadow">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr><th className="p-2">Name</th><th>Login ID</th><th>Role</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {users === null && <tr><td className="p-3 text-gray-500" colSpan={5}>Loading…</td></tr>}
            {shown.map(u => (
              <tr key={u.id} className="border-t">
                <td className="p-2">{u.name}</td><td>{u.login_id}</td>
                <td className="capitalize">{u.role.replace('_', ' ')}</td>
                <td>{u.is_active ? 'Active' : <span className="text-red-600">Disabled</span>}</td>
                <td className="space-x-2 p-2 text-right">
                  <button className="underline" onClick={() => setEdit(u)}>Edit</button>
                  <button className="underline" onClick={() => reset(u)}>Reset password</button>
                  <button className="underline" onClick={() => run(() => api(`/users/${u.id}/toggle-active`, { method: 'POST' }))}>
                    {u.is_active ? 'Disable' : 'Enable'}</button>
                </td>
              </tr>
            ))}
            {users?.length === 0 && !err && <tr><td className="p-3 text-gray-500" colSpan={5}>No users yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {edit && <EditModal u={edit} depts={depts} canDept={role !== 'hod'} onClose={() => setEdit(null)}
        onDone={() => { setEdit(null); load() }} />}
    </div>
  )
}