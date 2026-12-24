import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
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

const selectCls = 'min-h-9 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink'
const badgeTone: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}
const today = () => new Date().toLocaleDateString('en-CA')
const range = (r: any) =>
  `${r.from_date === r.to_date ? r.from_date : `${r.from_date} → ${r.to_date}`} (${r.days}d)`

export default function Leaves() {
  const { session } = useAuth()
  const role = session!.role
  const applies = ['student', 'teacher', 'hod'].includes(role)
  const reviews = role !== 'student'

  const [mine, setMine] = useState<any[] | null>(null)
  const [inbox, setInbox] = useState<any[] | null>(null)
  const [f, setF] = useState({ from_date: today(), to_date: today(), reason: '' })
  const [filter, setFilter] = useState('pending')
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const loadMine = () =>
    applies
      ? api('/leaves/mine')
          .then(setMine)
          .catch(e => {
            setErr(e.message)
            setMine([])
          })
      : undefined

  const loadInbox = () =>
    reviews
      ? api(`/leaves/inbox${filter === 'all' ? '' : `?status=${filter}`}`)
          .then(setInbox)
          .catch(e => {
            setErr(e.message)
            setInbox([])
          })
      : undefined

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 4000)
    Promise.resolve(loadMine()).finally(() => window.clearTimeout(t))
  }, [])

  useEffect(() => {
    setInbox(null)
    void loadInbox()
  }, [filter])

  const run = async (fn: () => Promise<any>, ok: string) => {
    setErr('')
    setMsg('')
    setBusy(true)
    try {
      await fn()
      setMsg(ok)
      await Promise.all([loadMine(), loadInbox()])
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const inboxCounts = useMemo(() => {
    const list = inbox ?? []
    return {
      total: list.length,
      actionable: list.filter(r => r.can_decide).length,
    }
  }, [inbox])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leave"
        description="Submit leave requests, track approvals, and review pending applications."
      />

      {slow && (mine === null || inbox === null) && <ColdStartNotice />}
      {msg && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
        >
          {msg}
        </div>
      )}
      {err && <ErrorState message={err} />}

      {applies && (
        <section className="space-y-3">
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Input
                label="From"
                type="date"
                value={f.from_date}
                onChange={e =>
                  setF(p => ({
                    ...p,
                    from_date: e.target.value,
                    to_date: p.to_date < e.target.value ? e.target.value : p.to_date,
                  }))
                }
                className="w-40"
              />
              <Input
                label="To"
                type="date"
                min={f.from_date}
                value={f.to_date}
                onChange={e => setF({ ...f, to_date: e.target.value })}
                className="w-40"
              />
              <Input
                label="Reason"
                placeholder="Brief reason (min 3 characters)"
                value={f.reason}
                onChange={e => setF({ ...f, reason: e.target.value })}
                className="min-w-60 flex-1"
              />
              <Button
                variant="primary"
                loading={busy}
                disabled={f.reason.trim().length < 3}
                onClick={() =>
                  run(async () => {
                    await api('/leaves', { body: f })
                    setF(p => ({ ...p, reason: '' }))
                  }, 'Leave request sent')
                }
              >
                Apply
              </Button>
            </div>
            <p className="text-xs text-ink-subtle">
              {role === 'student'
                ? 'Routing: goes to your mentor and the principal. Either can approve.'
                : 'Routing: goes to the principal.'}
            </p>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line bg-surface-subtle/60 px-4 py-2.5 text-xs font-medium text-ink">
              My requests
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-surface-subtle">
                  <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                    <th className="px-4 py-2">Dates</th>
                    <th className="px-4 py-2">Reason</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Decision</th>
                    <th className="px-4 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {mine === null &&
                    Array.from({ length: 3 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={5} className="p-3">
                          <Skeleton className="h-4 w-full" />
                        </td>
                      </tr>
                    ))}
                  {mine?.map(r => (
                    <tr key={r.id} className="hover:bg-surface-subtle/60">
                      <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{range(r)}</td>
                      <td className="px-4 py-2.5 text-ink">{r.reason}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={badgeTone[r.status] ?? 'neutral'}>{r.status}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted">
                        {r.decided_by ? `${r.decided_by}${r.note ? `: ${r.note}` : ''}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {r.status === 'pending' && (
                          <Button
                            className="min-h-7 px-2.5 text-xs"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => api(`/leaves/${r.id}/cancel`, { method: 'POST' }),
                                'Cancelled',
                              )
                            }
                          >
                            Cancel
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {mine?.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState title="No leave requests yet" />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      )}

      {reviews && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-ink">Requests to review</h2>
              {inbox && (
                <span className="text-xs tabular-nums text-ink-muted">
                  {inboxCounts.total} shown
                  {inboxCounts.actionable > 0 ? ` · ${inboxCounts.actionable} actionable` : ''}
                </span>
              )}
            </div>
            <select
              aria-label="Filter leave requests"
              className={selectCls}
              value={filter}
              onChange={e => setFilter(e.target.value)}
            >
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="all">All</option>
            </select>
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-surface-subtle">
                  <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                    <th className="px-4 py-2">Applicant</th>
                    <th className="px-4 py-2">Dates</th>
                    <th className="px-4 py-2">Reason</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {inbox === null &&
                    Array.from({ length: 3 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={5} className="p-3">
                          <Skeleton className="h-4 w-full" />
                        </td>
                      </tr>
                    ))}
                  {inbox?.map(r => (
                    <tr key={r.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-ink">{r.applicant}</div>
                        <div className="text-xs capitalize text-ink-subtle">{r.role}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{range(r)}</td>
                      <td className="px-4 py-2.5 text-ink">{r.reason}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={badgeTone[r.status] ?? 'neutral'}>{r.status}</Badge>
                        {r.decided_by && (
                          <div className="mt-0.5 text-[11px] text-ink-subtle">{r.decided_by}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {r.can_decide ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <input
                              className="h-8 w-36 rounded-md border border-line-strong bg-surface px-2 text-xs text-ink"
                              placeholder="Note (optional)"
                              value={notes[r.id] ?? ''}
                              onChange={e => setNotes({ ...notes, [r.id]: e.target.value })}
                            />
                            <Button
                              variant="primary"
                              disabled={busy}
                              className="min-h-8 px-2.5 text-xs"
                              onClick={() =>
                                run(
                                  () =>
                                    api(`/leaves/${r.id}/decide`, {
                                      body: { approve: true, note: notes[r.id] || null },
                                    }),
                                  'Approved',
                                )
                              }
                            >
                              Approve
                            </Button>
                            <Button
                              variant="danger"
                              disabled={busy}
                              className="min-h-8 px-2.5 text-xs"
                              onClick={() =>
                                run(
                                  () =>
                                    api(`/leaves/${r.id}/decide`, {
                                      body: { approve: false, note: notes[r.id] || null },
                                    }),
                                  'Rejected',
                                )
                              }
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-ink-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {inbox?.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState title="No requests in this view" />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {role === 'super_admin' && (
            <p className="text-xs text-ink-subtle">
              Read-only view for super admin. Decisions are made by mentors and the principal.
            </p>
          )}
        </section>
      )}
    </div>
  )
}