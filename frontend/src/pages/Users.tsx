import { useState } from 'react'
import { api } from '../api'
import { useAuth, type Role } from '../auth'
import { useFetch } from '../hooks/useFetch'
import {
  Badge,
  Button,
  Card,
  ColdStartNotice,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'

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

  const [f, setF] = useState({ login_id: '', name: '', department_id: '' })
  const [newDept, setNewDept] = useState('')
  const [issued, setIssued] = useState<{ login_id: string; temp_password: string } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const usersFetch = useFetch<U[]>(() => api('/users'), [], { enabled: Boolean(target) })
  const deptsFetch = useFetch<Dept[]>(() => api('/departments'), [], { enabled: Boolean(target) })

  const users = usersFetch.data ?? []
  const depts = deptsFetch.data ?? []

  const run = async (key: string, fn: () => Promise<any>) => {
    setErr('')
    setBusyAction(key)
    try {
      await fn()
      usersFetch.reload()
      deptsFetch.reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusyAction(null)
    }
  }

  const needsDept = role !== 'hod'

  const create = () =>
    run('create', async () => {
      const r = await api('/users', {
        body: {
          login_id: f.login_id,
          name: f.name,
          role: target,
          department_id: needsDept && f.department_id ? Number(f.department_id) : null,
        },
      })
      setIssued({ login_id: r.login_id, temp_password: r.temp_password })
      setF({ login_id: '', name: '', department_id: '' })
    })

  const reset = (u: U) =>
    run(`reset-${u.id}`, async () => {
      const r = await api(`/users/${u.id}/reset-password`, { method: 'POST' })
      setIssued({ login_id: u.login_id, temp_password: r.temp_password })
    })

  if (!target) {
    return (
      <Card>
        <EmptyState title="Not available for your role" />
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Users" description="Provision staff accounts, manage departments, and reset passwords." />

      {usersFetch.slow && usersFetch.loading && <ColdStartNotice />}

      {role === 'super_admin' && (
        <Card className="flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">Departments</p>
            <p className="mt-1 text-sm text-ink-muted">
              {depts.map(d => d.name).join(', ') || 'None yet'}
            </p>
          </div>
          <Input
            placeholder="New department"
            value={newDept}
            onChange={e => setNewDept(e.target.value)}
            className="w-52"
          />
          <Button
            loading={busyAction === 'dept'}
            onClick={() =>
              run('dept', async () => {
                await api('/departments', { body: { name: newDept } })
                setNewDept('')
              })
            }
          >
            Add
          </Button>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label="Login ID"
            placeholder="Login ID"
            value={f.login_id}
            onChange={e => setF({ ...f, login_id: e.target.value })}
            className="w-40"
          />
          <Input
            label="Full name"
            placeholder="Full name"
            value={f.name}
            onChange={e => setF({ ...f, name: e.target.value })}
            className="w-52"
          />
          {needsDept && target !== 'principal' && (
            <div className="space-y-1.5">
              <label htmlFor="user-dept" className="block text-sm font-medium text-ink">
                Department
              </label>
              <select
                id="user-dept"
                className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
                value={f.department_id}
                onChange={e => setF({ ...f, department_id: e.target.value })}
              >
                <option value="">Department…</option>
                {depts.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Button variant="primary" loading={busyAction === 'create'} onClick={create}>
            Create {target.replace('_', ' ')}
          </Button>
        </div>
      </Card>

      {issued && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>
            Give this to the user now. Shown only once: <b>{issued.login_id}</b> /{' '}
            <code className="font-mono font-semibold">{issued.temp_password}</code>
          </span>
          <Button onClick={() => setIssued(null)} className="min-h-8 px-2.5 text-xs">
            Dismiss
          </Button>
        </div>
      )}

      {err && <ErrorState message={err} />}
      {usersFetch.error && !usersFetch.loading && (
        <ErrorState message={usersFetch.error} onRetry={usersFetch.reload} />
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead className="bg-surface-subtle">
              <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                <th className="px-4 py-2.5 sm:px-5">Name</th>
                <th className="px-4 py-2.5">Login ID</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right sm:px-5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {usersFetch.loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="p-3">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))}
              {!usersFetch.loading && users.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState title="No users yet" />
                  </td>
                </tr>
              )}
              {!usersFetch.loading &&
                users.map(u => (
                  <tr key={u.id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-2.5 font-medium text-ink sm:px-5">{u.name}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{u.login_id}</td>
                    <td className="px-4 py-2.5 capitalize text-ink-muted">{u.role.replace('_', ' ')}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={u.is_active ? 'success' : 'danger'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right sm:px-5">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button
                          loading={busyAction === `reset-${u.id}`}
                          onClick={() => reset(u)}
                          className="min-h-8 px-2.5 text-xs"
                        >
                          Reset password
                        </Button>
                        <Button
                          loading={busyAction === `toggle-${u.id}`}
                          onClick={() =>
                            run(`toggle-${u.id}`, () => api(`/users/${u.id}/toggle-active`, { method: 'POST' }))
                          }
                          className="min-h-8 px-2.5 text-xs"
                        >
                          {u.is_active ? 'Disable' : 'Enable'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}