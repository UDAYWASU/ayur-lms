import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { useFetch } from '../hooks/useFetch'
import {
  Badge,
  Card,
  ColdStartNotice,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '../components/ui'

export default function MyAttendance() {
  const att = useFetch<{ term_id: number; subjects: any[] }[]>(() => api('/me/attendance'), [])
  const terms = useFetch<Term[]>(() => api('/terms'), [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="My attendance"
        description="Minimum requirement is 75% per subject and lecture type."
      />

      {att.slow && att.loading && <ColdStartNotice />}
      {att.error && !att.loading && <ErrorState message={att.error} onRetry={att.reload} />}

      {att.loading && (
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card>
        </div>
      )}

      {!att.loading && !att.error && (!att.data || att.data.length === 0) && (
        <Card>
          <EmptyState title="No attendance recorded yet" hint="Sessions will appear once marked by faculty." />
        </Card>
      )}

      {!att.loading &&
        !att.error &&
        att.data?.map(t => {
          const matched = terms.data?.find(x => x.id === t.term_id)
          return (
            <Card key={t.term_id} className="overflow-hidden">
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <h2 className="text-sm font-semibold text-ink">
                  {matched ? termLabel(matched) : `Class ${t.term_id}`}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-sm">
                  <thead className="bg-surface-subtle">
                    <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                      <th className="px-4 py-2.5 sm:px-5">Subject</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Hours attended</th>
                      <th className="px-4 py-2.5 sm:px-5">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {t.subjects.map((r, i) => (
                      <tr key={i}>
                        <td className="px-4 py-2.5 font-medium text-ink sm:px-5">{r.subject}</td>
                        <td className="px-4 py-2.5 text-ink-muted">{r.kind}</td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {+r.attended.toFixed(1)} / {+r.total.toFixed(1)}
                        </td>
                        <td className="px-4 py-2.5 sm:px-5">
                          <span className="inline-flex items-center gap-2 tabular-nums">
                            <span className={r.short ? 'font-semibold text-red-700' : 'font-semibold text-accent'}>
                              {r.percent}%
                            </span>
                            {r.short && <Badge tone="danger">Shortage</Badge>}
                          </span>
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