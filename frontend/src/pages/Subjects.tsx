import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks/useFetch'
import {
  Card,
  ColdStartNotice,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '../components/ui'
import { prof } from './Sessions'

export default function Subjects() {
  const { session } = useAuth()
  const isStudent = session?.role === 'student'

  const offerings = useFetch<any[]>(() => api('/my-offerings'), [])
  const results = useFetch<any[]>(() => api('/me/results'), [], { enabled: isStudent })

  const rows = offerings.data ?? []
  const res = results.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader title="Subjects" description="Course offerings, study material, assignments, and tests." />

      {offerings.slow && offerings.loading && <ColdStartNotice />}
      {offerings.error && !offerings.loading && (
        <ErrorState message={offerings.error} onRetry={offerings.reload} />
      )}

      {offerings.loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3.5 w-24" />
            </Card>
          ))}
        </div>
      ) : !offerings.error && rows.length === 0 ? (
        <Card>
          <EmptyState
            title="No subjects available yet"
            hint="Subjects appear once they are in a published timetable."
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(o => (
            <Link key={o.id} to={`/subjects/${o.id}`} className="group block">
              <Card className="p-4 transition-colors group-hover:border-line-strong">
                <p className="text-sm font-semibold text-ink">
                  {o.subject}{' '}
                  <span className="font-normal text-ink-muted">{o.subject_name}</span>
                </p>
                <p className="mt-1 text-xs text-ink-subtle">
                  Batch {o.batch_no} · {prof(o.phase)} Prof
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {isStudent && !results.loading && res.length > 0 && (
        <Card className="overflow-hidden">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-ink">My results</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-surface-subtle">
                <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                  <th className="px-4 py-2.5 sm:px-5">Subject</th>
                  <th className="px-4 py-2.5">Test</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 sm:px-5">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {res.map((r, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5 sm:px-5">{r.subject}</td>
                    <td className="px-4 py-2.5">{r.title}</td>
                    <td className="px-4 py-2.5 capitalize text-ink-muted">{r.type.replace('_', ' ')}</td>
                    <td className="px-4 py-2.5 tabular-nums sm:px-5">
                      {r.absent ? 'Absent' : `${r.marks} / ${r.max_marks}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}