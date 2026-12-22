import { useEffect, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { useFetch } from '../hooks/useFetch'
import {
  Card,
  ColdStartNotice,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'
import { Badge, hm, prof, today, type Sess } from './Sessions'

const ago = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA')
const SUMMARY_KEYS = ['conducted', 'substituted', 'missed', 'cancelled', 'scheduled'] as const

export default function Monitoring() {
  const [start, setStart] = useState(ago(6))
  const [end, setEnd] = useState(today())
  const [termId, setTermId] = useState<number>()
  const [shortOnly, setShortOnly] = useState(true)

  const mon = useFetch<{ summary: Record<string, number>; sessions: Sess[] }>(
    () => api(`/monitoring?start=${start}&end=${end}`),
    [start, end],
  )

  const termsFetch = useFetch<Term[]>(() => api('/terms'), [])
  useEffect(() => {
    if (termsFetch.data?.length && termId === undefined) {
      setTermId(termsFetch.data[0].id)
    }
  }, [termsFetch.data, termId])

  const repFetch = useFetch<any[]>(
    () => api(`/terms/${termId}/attendance-report`),
    [termId],
    { enabled: termId !== undefined },
  )

  const filteredRep = (repFetch.data ?? []).filter(r => !shortOnly || r.short)

  return (
    <div className="space-y-8">
      <PageHeader
        title="Lecture monitoring"
        description="Track session outcomes across a window of up to 31 days."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" aria-label="Start date" value={start} onChange={e => setStart(e.target.value)} className="w-auto" />
            <span className="text-xs text-ink-subtle">to</span>
            <Input type="date" aria-label="End date" value={end} max={today()} onChange={e => setEnd(e.target.value)} className="w-auto" />
          </div>
        }
      />

      {mon.slow && mon.loading && <ColdStartNotice />}

      <section className="space-y-3">
        {mon.error && !mon.loading && <ErrorState message={mon.error} onRetry={mon.reload} />}

        {mon.loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SUMMARY_KEYS.map(k => (
              <Card key={k} className="p-3.5 space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-6 w-10" />
              </Card>
            ))}
          </div>
        ) : mon.data && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SUMMARY_KEYS.map(k => (
              <Card key={k} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs capitalize text-ink-muted">{k}</span>
                  <Badge s={k} />
                </div>
                <p className="mt-1.5 text-xl font-semibold tabular-nums text-ink">
                  {mon.data?.summary[k] ?? 0}
                </p>
              </Card>
            ))}
          </div>
        )}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-surface-subtle">
                <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                  <th className="sticky top-0 px-3 py-2.5">Date</th>
                  <th className="sticky top-0 px-3 py-2.5">Time</th>
                  <th className="sticky top-0 px-3 py-2.5">Class</th>
                  <th className="sticky top-0 px-3 py-2.5">Scheduled</th>
                  <th className="sticky top-0 px-3 py-2.5">Taken by</th>
                  <th className="sticky top-0 px-3 py-2.5">Topic / reason</th>
                  <th className="sticky top-0 px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {mon.loading &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={7} className="p-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    </tr>
                  ))}
                {!mon.loading && mon.data && mon.data.sessions.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState title="No sessions in this date range" />
                    </td>
                  </tr>
                )}
                {!mon.loading &&
                  mon.data?.sessions.map(s => (
                    <tr key={s.id} className="hover:bg-surface-subtle/60">
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{s.date}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                        {hm(s.start_time)}–{hm(s.end_time)}
                      </td>
                      <td className="px-3 py-2.5">
                        {s.subject} · B{s.batch_no} {prof(s.phase)}
                        {s.group !== 'all' && ` (${s.group})`}
                      </td>
                      <td className="px-3 py-2.5 text-ink-muted">{s.teachers.join(', ')}</td>
                      <td className="px-3 py-2.5 text-ink-muted">{s.taken_by ?? '—'}</td>
                      <td className="px-3 py-2.5">{s.topic ?? '—'}</td>
                      <td className="px-3 py-2.5">
                        <Badge s={s.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Student attendance</h2>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Class term"
              className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
              value={termId ?? ''}
              onChange={e => setTermId(Number(e.target.value))}
            >
              {(termsFetch.data ?? []).map(t => (
                <option key={t.id} value={t.id}>
                  {termLabel(t)}
                </option>
              ))}
            </select>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink-muted">
              <input
                type="checkbox"
                checked={shortOnly}
                onChange={e => setShortOnly(e.target.checked)}
                className="rounded border-line-strong accent-accent"
              />
              Below minimum only
            </label>
          </div>
        </div>

        {repFetch.error && !repFetch.loading && (
          <ErrorState message={repFetch.error} onRetry={repFetch.reload} />
        )}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-surface-subtle">
                <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                  <th className="sticky top-0 px-3 py-2.5">Roll</th>
                  <th className="sticky top-0 px-3 py-2.5">Name</th>
                  <th className="sticky top-0 px-3 py-2.5">Subject</th>
                  <th className="sticky top-0 px-3 py-2.5">Type</th>
                  <th className="sticky top-0 px-3 py-2.5">Classes</th>
                  <th className="sticky top-0 px-3 py-2.5">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {repFetch.loading &&
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={6} className="p-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    </tr>
                  ))}
                {!repFetch.loading && filteredRep.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        title={shortOnly ? 'No attendance shortages' : 'No attendance recorded yet'}
                      />
                    </td>
                  </tr>
                )}
                {!repFetch.loading &&
                  filteredRep.map((r, i) => (
                    <tr key={i} className="hover:bg-surface-subtle/60">
                      <td className="px-3 py-2.5 tabular-nums">{r.roll_no}</td>
                      <td className="px-3 py-2.5">{r.name}</td>
                      <td className="px-3 py-2.5">{r.subject}</td>
                      <td className="px-3 py-2.5 text-ink-muted">{r.kind}</td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {+r.attended.toFixed(1)} / {+r.total.toFixed(1)}
                      </td>
                      <td className={`px-3 py-2.5 tabular-nums ${r.short ? 'font-semibold text-red-700' : 'text-ink'}`}>
                        {r.percent}%
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </div>
  )
}