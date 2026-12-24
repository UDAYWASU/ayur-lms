import { useEffect, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui'

const label = (k: string) => (k === 'practical' ? 'Practical + activity' : 'Theory')

export default function MyAttendance() {
  const [data, setData] = useState<any[] | null>(null)
  const [terms, setTerms] = useState<Term[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    api('/me/attendance')
      .then(setData)
      .catch(e => {
        setErr(e.message)
        setData([])
      })
    api('/terms')
      .then(setTerms)
      .catch(() => {})
  }, [])

  return (
    <div className="space-y-4">
      <PageHeader
        title="My attendance"
        description="Subject-wise attendance against theory (75%) and practical + activity (80%) minimums."
      />

      {err && <ErrorState message={err} />}

      {data === null && (
        <Card className="space-y-3 p-5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-32 w-full" />
        </Card>
      )}

      {data?.length === 0 && !err && (
        <Card>
          <EmptyState title="No attendance recorded yet" />
        </Card>
      )}

      {data?.map(t => {
        const term = terms.find(x => x.id === t.term_id)
        return (
          <Card key={t.term_id} className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-subtle/60 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">
                {term ? termLabel(term) : `Class ${t.term_id}`}
              </h2>
              <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                {Object.entries(t.overall).map(([k, o]: [string, any]) => {
                  const below = o.percent !== null && o.percent < o.required
                  return (
                    <span
                      key={k}
                      className="rounded-md border border-line bg-surface px-2.5 py-1 text-ink-muted"
                    >
                      {label(k)}:{' '}
                      <strong className={below ? 'text-red-700' : 'text-emerald-700'}>
                        {o.percent === null ? '—' : `${o.percent}%`}
                      </strong>{' '}
                      <span className="text-ink-subtle">(min {o.required}%)</span>
                    </span>
                  )
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-surface-subtle">
                  <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                    <th className="px-4 py-2">Subject</th>
                    <th className="px-4 py-2">Type</th>
                    <th className="px-4 py-2">Classes attended</th>
                    <th className="px-4 py-2 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {t.subjects.map((r: any, i: number) => (
                    <tr key={i} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-2.5 font-medium text-ink">{r.subject}</td>
                      <td className="px-4 py-2.5 text-ink-muted">{label(r.kind)}</td>
                      <td className="px-4 py-2.5 tabular-nums text-ink-muted">
                        {r.attended} / {r.total}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right tabular-nums ${
                          r.short ? 'font-semibold text-red-700' : 'font-medium text-emerald-700'
                        }`}
                      >
                        {r.percent}%{r.short ? ' · Short' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      })}
    </div>
  )
}