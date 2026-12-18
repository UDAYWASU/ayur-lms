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
import { Badge, hm, prof, today, type Sess } from './Sessions'

type HomeData = {
  sessions: Sess[]
  summary: Record<string, number>
  short: { subject: string; kind: string; percent: number }[]
}

const SUMMARY_KEYS = ['conducted', 'substituted', 'missed', 'cancelled', 'scheduled'] as const

export default function Home() {
  const { session } = useAuth()
  const role = session!.role

  const { data, loading, error, slow, reload } = useFetch<HomeData>(async () => {
    const d = today()
    if (role === 'student') {
      const r = await api('/me/attendance')
      const short = r.flatMap((t: any) => t.subjects).filter((s: any) => s.short)
      return { sessions: [], summary: {}, short }
    }
    if (role === 'teacher') {
      const sessions = await api(`/sessions?on=${d}`)
      return { sessions, summary: {}, short: [] }
    }
    const r = await api(`/monitoring?start=${d}&end=${d}`)
    return { sessions: r.sessions, summary: r.summary, short: [] }
  }, [role])

  const sessions = data?.sessions ?? []
  const summary = data?.summary ?? {}
  const short = data?.short ?? []

  const nowHm = new Date().toTimeString().slice(0, 5)
  const unmarked = sessions.filter(s => s.status === 'scheduled' && hm(s.end_time) < nowHm)

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${session?.name}`}
        description={new Date().toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
      />

      {slow && loading && <ColdStartNotice />}

      {error && !loading && <ErrorState message={error} onRetry={reload} />}

      {loading && (
        <div className="space-y-4">
          {role !== 'student' && role !== 'teacher' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {SUMMARY_KEYS.map(k => (
                <Card key={k} className="p-4 space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-6 w-10" />
                </Card>
              ))}
            </div>
          )}
          <Card className="p-5 space-y-3">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-3/4" />
          </Card>
        </div>
      )}

      {!loading && !error && role === 'student' && (
        <Card>
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-ink">Attendance alerts</h2>
            <Link to="/my-attendance" className="text-xs font-medium text-accent hover:underline">
              Full attendance
            </Link>
          </div>
          {short.length === 0 ? (
            <EmptyState
              title="All subjects are at 75% or above"
              hint="No attendance shortages right now."
            />
          ) : (
            <ul className="divide-y divide-line">
              {short.map((s, i) => (
                <li
                  key={i}
                  className="flex min-h-11 items-center justify-between px-4 py-2.5 text-sm sm:px-5"
                >
                  <span className="text-ink">
                    {s.subject} <span className="text-ink-subtle">({s.kind})</span>
                  </span>
                  <span className="font-medium tabular-nums text-red-700">{s.percent}%</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {!loading && !error && role === 'teacher' && (
        <Card>
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-ink">Today&apos;s classes</h2>
          </div>
          {sessions.length === 0 ? (
            <EmptyState title="No classes today" hint="Your scheduled sessions will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {sessions.map(s => (
                <li key={s.id}>
                  <Link
                    to={`/sessions/${s.id}`}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm transition-colors hover:bg-surface-subtle sm:px-5"
                  >
                    <span className="text-ink">
                      <span className="tabular-nums font-medium">{hm(s.start_time)}</span>
                      <span className="mx-2 text-ink-subtle">·</span>
                      {s.subject}
                      <span className="mx-2 text-ink-subtle">·</span>
                      <span className="text-ink-muted">
                        B{s.batch_no} {prof(s.phase)}
                        {s.group !== 'all' && ` (${s.group})`}
                      </span>
                    </span>
                    <Badge s={s.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {!loading && !error && role !== 'student' && role !== 'teacher' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {SUMMARY_KEYS.map(k => (
              <Card key={k} className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium capitalize text-ink-muted">{k}</span>
                  <Badge s={k} />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
                  {summary[k] ?? 0}
                </p>
              </Card>
            ))}
          </div>

          <Card>
            <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
              <h2 className="text-sm font-semibold text-ink">
                Today: classes finished but not marked
              </h2>
              <Link to="/monitoring" className="text-xs font-medium text-accent hover:underline">
                Open monitoring
              </Link>
            </div>
            {unmarked.length === 0 ? (
              <EmptyState title="Nothing pending" hint="All finished classes for today are marked." />
            ) : (
              <ul className="divide-y divide-line">
                {unmarked.map(s => (
                  <li key={s.id}>
                    <Link
                      to={`/sessions/${s.id}`}
                      className="flex min-h-12 flex-col justify-center px-4 py-3 text-sm transition-colors hover:bg-surface-subtle sm:px-5"
                    >
                      <span className="text-ink">
                        <span className="tabular-nums font-medium">
                          {hm(s.start_time)}–{hm(s.end_time)}
                        </span>
                        <span className="mx-2 text-ink-subtle">·</span>
                        {s.subject}
                        <span className="mx-2 text-ink-subtle">·</span>
                        <span className="text-ink-muted">
                          B{s.batch_no} {prof(s.phase)}
                        </span>
                      </span>
                      {s.teachers.length > 0 && (
                        <span className="mt-0.5 text-xs text-ink-subtle">
                          {s.teachers.join(', ')}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}