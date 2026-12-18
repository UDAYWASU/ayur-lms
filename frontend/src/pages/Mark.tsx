import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks/useFetch'
import {
  Button,
  Card,
  ColdStartNotice,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'
import { Badge, hm, prof } from './Sessions'

type Stu = { enrollment_id: number; roll_no: string; name: string; present: boolean | null }

export default function Mark() {
  const { id } = useParams()
  const { session } = useAuth()
  const role = session!.role
  const canMark = role !== 'principal'
  const canManage = role === 'hod' || role === 'super_admin'

  const [rec, setRec] = useState<Record<number, boolean>>({})
  const [topic, setTopic] = useState('')
  const [sub, setSub] = useState('')
  const [st, setSt] = useState('cancelled')
  const [reason, setReason] = useState('')
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const { data: d, loading, error, slow, reload } = useFetch<any>(
    () => api(`/sessions/${id}`),
    [id],
  )

  const { data: teachers } = useFetch<{ id: number; name: string; role: string }[]>(
    async () => {
      const u: any[] = await api('/users')
      return u.filter(x => x.role === 'teacher' || x.role === 'hod')
    },
    [canManage],
    { enabled: canManage },
  )

  useEffect(() => {
    if (!d) return
    setRec(Object.fromEntries(d.students.map((s: Stu) => [s.enrollment_id, s.present ?? true])))
    setTopic(d.status === 'conducted' || d.status === 'substituted' ? d.topic ?? '' : '')
  }, [d])

  const act = async (key: string, fn: () => Promise<any>, ok: string) => {
    setErr('')
    setMsg('')
    setBusyAction(key)
    try {
      await fn()
      setMsg(ok)
      reload()
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Action failed.')
    } finally {
      setBusyAction(null)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-28" />
        <Card className="p-5 space-y-3">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-4 w-80" />
        </Card>
        <Card className="p-5 space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </Card>
      </div>
    )
  }

  if (error || !d) {
    return (
      <div className="space-y-4">
        {slow && <ColdStartNotice />}
        <Link to="/sessions" className="text-sm font-medium text-accent hover:underline">
          ← Back to classes
        </Link>
        <ErrorState message={error ?? 'Session not found.'} onRetry={reload} />
      </div>
    )
  }

  const present = Object.values(rec).filter(Boolean).length
  const closed = d.status === 'cancelled' || d.status === 'missed'
  const setAll = (v: boolean) => setRec(Object.fromEntries(Object.keys(rec).map(k => [k, v])))

  return (
    <div className="space-y-5">
      <div>
        <Link to="/sessions" className="text-sm font-medium text-accent hover:underline">
          ← Back to classes
        </Link>
      </div>

      <PageHeader
        title={`${d.subject} · Batch ${d.batch_no} · ${prof(d.phase)} Prof`}
        description={`${d.date} · ${hm(d.start_time)} – ${hm(d.end_time)} · ${d.kind}${d.group !== 'all' ? ` · Group \${d.group}` : ''} · Scheduled: ${d.teachers.join(', ') || '—'}${d.taken_by ? ` · Taken by: \${d.taken_by}` : ''}`}
        actions={<Badge s={d.status} />}
      />

      {closed && d.topic && (
        <Card className="px-4 py-3 text-sm text-ink-muted">
          <span className="font-medium text-ink">Reason:</span> {d.topic}
        </Card>
      )}

      {slow && <ColdStartNotice />}

      {canManage && (
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <div className="space-y-1">
              <label htmlFor="sub-teacher" className="block text-xs font-medium text-ink-muted">
                Substitute teacher
              </label>
              <select
                id="sub-teacher"
                className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
                value={sub}
                onChange={e => setSub(e.target.value)}
              >
                <option value="">Choose teacher…</option>
                {(teachers ?? []).map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <Button
              disabled={!sub}
              loading={busyAction === 'sub'}
              onClick={() =>
                act('sub', () => api(`/sessions/${id}/substitute`, { body: { teacher_id: Number(sub) } }), 'Substitute assigned')
              }
            >
              Assign
            </Button>

            <div className="hidden h-7 w-px bg-line sm:block" />

            <div className="space-y-1">
              <label htmlFor="session-status" className="block text-xs font-medium text-ink-muted">
                Status
              </label>
              <select
                id="session-status"
                className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
                value={st}
                onChange={e => setSt(e.target.value)}
              >
                <option value="cancelled">Cancelled</option>
                <option value="missed">Missed</option>
                <option value="scheduled">Reopen</option>
              </select>
            </div>
            <Input
              aria-label="Status reason"
              placeholder="Reason (holiday, teacher absent…)"
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="w-56"
            />
            <Button
              loading={busyAction === 'status'}
              onClick={() =>
                act('status', () => api(`/sessions/${id}/status`, { body: { status: st, reason } }), 'Status updated')
              }
            >
              Apply
            </Button>
          </div>
        </Card>
      )}

      {!closed && (
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold tabular-nums text-ink">
                {present} / {d.students.length} present
              </span>
              {canMark && (
                <>
                  <Button type="button" onClick={() => setAll(true)} className="min-h-9 px-2.5 text-xs">
                    All present
                  </Button>
                  <Button type="button" onClick={() => setAll(false)} className="min-h-9 px-2.5 text-xs">
                    All absent
                  </Button>
                </>
              )}
            </div>
            <span className="text-xs text-ink-subtle">Tap a student to toggle</span>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {d.students.map((s: Stu) => {
              const isPresent = Boolean(rec[s.enrollment_id])
              return (
                <button
                  key={s.enrollment_id}
                  type="button"
                  disabled={!canMark}
                  onClick={() => setRec({ ...rec, [s.enrollment_id]: !isPresent })}
                  className={`flex min-h-11 items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                    isPresent
                      ? 'border-emerald-200 bg-emerald-50/70 text-ink'
                      : 'border-red-200 bg-red-50/70 text-ink'
                  } disabled:cursor-default`}
                >
                  <span className="truncate">
                    <span className="tabular-nums text-ink-muted">{s.roll_no}</span> · {s.name}
                  </span>
                  <span className={`ml-2 shrink-0 text-xs font-semibold ${isPresent ? 'text-emerald-800' : 'text-red-800'}`}>
                    {isPresent ? 'P' : 'A'}
                  </span>
                </button>
              )
            })}
          </div>

          {canMark && (
            <div className="mt-4 flex flex-col gap-2.5 border-t border-line pt-4 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Topic covered"
                  placeholder="Required before saving"
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                />
              </div>
              <Button
                variant="primary"
                loading={busyAction === 'save'}
                onClick={() =>
                  act(
                    'save',
                    () => api(`/sessions/${id}/attendance`, { method: 'PUT', body: { topic, records: rec } }),
                    'Saved',
                  )
                }
              >
                Save attendance
              </Button>
            </div>
          )}
        </Card>
      )}

      {msg && (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && <ErrorState message={err} />}
    </div>
  )
}