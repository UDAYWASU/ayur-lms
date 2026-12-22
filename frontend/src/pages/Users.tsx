import { useMemo, useState } from 'react'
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

type U = {
  id: number
  login_id: string
  name: string
  role: string
  is_active: boolean
  department_id?: number | null
  department_name?: string | null
}
type Dept = { id: number; name: string }
const CREATES: Record<string, Role> = { super_admin: 'principal', principal: 'hod', hod: 'teacher' }

export function downloadCsv(name: string, rows: Record<string, string>[]) {
  const keys = Object.keys(rows[0] ?? {})
  if (!keys.length) return
  const q = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [keys.map(q).join(','), ...rows.map(r => keys.map(k => q(r[k])).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}

export default function Users() {
  const { session } = useAuth()
const role = session!.role

const [pick, setPick] = useState<Role>('principal')
const target = role === 'super_admin' ? pick : CREATES[role]

  const [f, setF] = useState({ login_id: '', name: '', department_id: '' })
  const [newDept, setNewDept] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all')
  const [issued, setIssued] = useState<{ login_id: string; temp_password: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const usersFetch = useFetch<U[]>(() => api('/users'), [], { enabled: Boolean(target) })
  const deptsFetch = useFetch<Dept[]>(() => api('/departments'), [], { enabled: Boolean(target) })

  const users = usersFetch.data ?? []
  const depts = deptsFetch.data ?? []

  const deptMap = useMemo(() => new Map(depts.map(d => [d.id, d.name])), [depts])
  const deptLabel = (u: U) =>
    u.department_name ?? (u.department_id ? deptMap.get(u.department_id) : undefined) ?? '—'

  const rolesPresent = useMemo(
    () => [...new Set(users.map(u => u.role))].sort(),
    [users],
  )

  const stats = useMemo(() => {
    const active = users.filter(u => u.is_active).length
    const byRole = users.reduce<Record<string, number>>((acc, u) => {
      acc[u.role] = (acc[u.role] ?? 0) + 1
      return acc
    }, {})
    return { total: users.length, active, disabled: users.length - active, byRole }
  }, [users])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter === 'active' && !u.is_active) return false
      if (statusFilter === 'disabled' && u.is_active) return false
      if (!q) return true
      return (
        u.name.toLowerCase().includes(q) ||
        u.login_id.toLowerCase().includes(q) ||
        deptLabel(u).toLowerCase().includes(q)
      )
    })
  }, [users, search, roleFilter, statusFilter, deptMap])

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
          login_id: f.login_id.trim(),
          name: f.name.trim(),
          role: target,
          department_id: needsDept && f.department_id ? Number(f.department_id) : null,
        },
      })
      setIssued({ login_id: r.login_id, temp_password: r.temp_password })
      setCopied(false)
      setF({ login_id: '', name: '', department_id: '' })
    })

  const reset = (u: U) =>
    run(`reset-${u.id}`, async () => {
      const r = await api(`/users/${u.id}/reset-password`, { method: 'POST' })
      setIssued({ login_id: u.login_id, temp_password: r.temp_password })
      setCopied(false)
    })

  const copyIssued = async () => {
    if (!issued) return
    await navigator.clipboard.writeText(
      `Login ID: ${issued.login_id}\nTemporary Password: ${issued.temp_password}`,
    )
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  const exportCsv = () => {
    downloadCsv(
      'users.csv',
      filteredUsers.map(u => ({
        name: u.name,
        login_id: u.login_id,
        role: u.role,
        department: deptLabel(u),
        status: u.is_active ? 'active' : 'disabled',
      })),
    )
  }

  if (!target) {
    return (
      <Card>
        <EmptyState title="Not available for your role" />
      </Card>
    )
  }

  const selectCls = 'min-h-9 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink'

  return (
    <div className="space-y-4">
      <PageHeader
        title="Users"
        description="Provision staff accounts, manage departments, and reset passwords."
        actions={
          <Button
            type="button"
            onClick={exportCsv}
            disabled={filteredUsers.length === 0}
            className="min-h-9 text-xs"
          >
            Export CSV ({filteredUsers.length})
          </Button>
        }
      />

      {usersFetch.slow && usersFetch.loading && <ColdStartNotice />}

      {/* Compact summary strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Card className="px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">Total</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{stats.total}</p>
        </Card>
        <Card className="px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">Active</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-700">{stats.active}</p>
        </Card>
        <Card className="px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">Disabled</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink-muted">{stats.disabled}</p>
        </Card>
        <Card className="px-3.5 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">Departments</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-ink">{depts.length}</p>
        </Card>
      </div>

      {role === 'super_admin' && (
        <Card className="flex flex-wrap items-end justify-between gap-3 p-3.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              Departments ({depts.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {depts.length === 0 ? (
                <span className="text-xs text-ink-subtle">None yet</span>
              ) : (
                depts.map(d => (
                  <span
                    key={d.id}
                    className="rounded border border-line bg-surface-subtle px-2 py-0.5 text-xs text-ink-muted"
                  >
                    {d.name}
                  </span>
                ))
              )}
            </div>
          </div>
          <div className="flex items-end gap-2">
            <Input
              placeholder="New department"
              value={newDept}
              onChange={e => setNewDept(e.target.value)}
              className="w-48"
            />
            <Button
              loading={busyAction === 'dept'}
              disabled={!newDept.trim()}
              onClick={() =>
                run('dept', async () => {
                  await api('/departments', { body: { name: newDept.trim() } })
                  setNewDept('')
                })
              }
            >
              Add
            </Button>
          </div>
        </Card>
      )}

      {/* Create account bar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <Input
            label="Login ID"
            placeholder="e.g. FAC-104"
            value={f.login_id}
            onChange={e => setF({ ...f, login_id: e.target.value })}
            className="w-36"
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
{role === 'super_admin' && (
  <div className="space-y-1.5">
    <label className="block text-sm font-medium text-ink">
      Create account type
    </label>
    <select
      className={selectCls}
      value={pick}
      onChange={e => setPick(e.target.value as Role)}
    >
      <option value="principal">Principal</option>
      <option value="hod">HOD</option>
      <option value="teacher">Teacher</option>
    </select>
  </div>
)}
<Button
  variant="primary"
  loading={busyAction === 'create'}
  disabled={!f.login_id.trim() || !f.name.trim()}
  onClick={create}
>
  Create {target.replace('_', ' ')}
</Button>
        </div>
      </Card>

      {issued && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
          <span>
            Shown once — give to user now: <b>{issued.login_id}</b> /{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs font-semibold">
              {issued.temp_password}
            </code>
          </span>
          <div className="flex items-center gap-2">
            <Button onClick={() => void copyIssued()} className="min-h-8 px-2.5 text-xs">
              {copied ? 'Copied' : 'Copy'}
            </Button>
            <Button onClick={() => setIssued(null)} className="min-h-8 px-2.5 text-xs">
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {err && <ErrorState message={err} />}
      {usersFetch.error && !usersFetch.loading && (
        <ErrorState message={usersFetch.error} onRetry={usersFetch.reload} />
      )}

      {/* Table with inline search & filters */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-surface-subtle/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span className="font-medium text-ink">
              Showing {filteredUsers.length} of {users.length}
            </span>
            {Object.entries(stats.byRole).map(([r, count]) => (
              <span key={r} className="hidden capitalize text-ink-subtle sm:inline">
                · {r.replace('_', ' ')}: <span className="tabular-nums text-ink-muted">{count}</span>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, ID, dept..."
              className="min-h-9 w-48 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:outline-none"
            />
            <select
              aria-label="Filter by role"
              className={selectCls}
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
            >
              <option value="all">All roles</option>
              {rolesPresent.map(r => (
                <option key={r} value={r}>
                  {r.replace('_', ' ')}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              className={selectCls}
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')}
            >
              <option value="all">All status</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-xs sm:text-sm">
            <thead className="bg-surface-subtle">
              <tr className="border-b border-line text-left text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Login ID</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Department</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {usersFetch.loading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="p-2.5">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))}
              {!usersFetch.loading && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      title={users.length === 0 ? 'No users yet' : 'No matching users'}
                    />
                  </td>
                </tr>
              )}
              {!usersFetch.loading &&
                filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-2 font-medium text-ink">{u.name}</td>
                    <td className="px-4 py-2 font-mono text-xs text-ink-muted">{u.login_id}</td>
                    <td className="px-4 py-2 capitalize text-ink-muted">
                      {u.role.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2 text-ink-muted">{deptLabel(u)}</td>
                    <td className="px-4 py-2">
                      <Badge tone={u.is_active ? 'success' : 'danger'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Button
                          loading={busyAction === `reset-${u.id}`}
                          onClick={() => reset(u)}
                          className="min-h-7 px-2 py-0.5 text-xs"
                        >
                          Reset pw
                        </Button>
                        <Button
                          loading={busyAction === `toggle-${u.id}`}
                          onClick={() =>
                            run(`toggle-${u.id}`, () =>
                              api(`/users/${u.id}/toggle-active`, { method: 'POST' }),
                            )
                          }
                          className="min-h-7 px-2 py-0.5 text-xs"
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