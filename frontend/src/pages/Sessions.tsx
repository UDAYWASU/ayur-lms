import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useFetch } from '../hooks/useFetch'
import {
  Badge as UiBadge,
  Card,
  ColdStartNotice,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'

export type Sess = {
  id: number
  date: string
  start_time: string
  end_time: string
  subject: string
  batch_no: number
  phase: number
  group: string
  kind: string
  status: string
  teachers: string[]
  taken_by: string | null
  topic: string | null
}

const statusTone: Record<string, 'neutral' | 'success' | 'warning' | 'danger'> = {
  scheduled: 'neutral',
  conducted: 'success',
  substituted: 'warning',
  missed: 'danger',
  cancelled: 'warning',
}

export const Badge = ({ s }: { s: string }) => (
  <UiBadge tone={statusTone[s] ?? 'neutral'} className="capitalize">
    {s}
  </UiBadge>
)

export const today = () => new Date().toLocaleDateString('en-CA')
export const hm = (t: string) => t.slice(0, 5)
export const prof = (p: number) => ['I', 'II', 'III'][p - 1]

export default function Sessions() {
  const [day, setDay] = useState(today())
  const { data: rows, loading, error, slow, reload } = useFetch<Sess[]>(
    () => api(`/sessions?on=${day}`),
    [day],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        description="Select a date to view scheduled, conducted, or cancelled lectures."
        actions={
          <Input
            type="date"
            aria-label="Class date"
            value={day}
            max={today()}
            onChange={e => setDay(e.target.value)}
            className="w-auto"
          />
        }
      />

      {slow && loading && <ColdStartNotice />}
      {error && !loading && <ErrorState message={error} onRetry={reload} />}

      {loading && (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4 space-y-2.5">
              <div className="flex justify-between">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-3.5 w-56" />
              <Skeleton className="h-3.5 w-32" />
            </Card>
          ))}
        </div>
      )}

      {!loading && !error && rows && rows.length === 0 && (
        <Card>
          <EmptyState title="No classes on this day" hint="Try another date or check published timetables." />
        </Card>
      )}

      {!loading && !error && rows && rows.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map(s => (
            <Link key={s.id} to={`/sessions/${s.id}`} className="block group">
              <Card className="p-4 transition-colors group-hover:border-line-strong">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      {s.subject}{' '}
                      <span className="font-normal text-ink-muted">
                        · Batch {s.batch_no} · {prof(s.phase)} Prof
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                      {hm(s.start_time)} – {hm(s.end_time)} · {s.kind}
                      {s.group !== 'all' && ` · Group ${s.group}`}
                    </p>
                  </div>
                  <Badge s={s.status} />
                </div>
                <p className="mt-2 text-xs text-ink-subtle">{s.teachers.join(', ') || '—'}</p>
                {s.topic && <p className="mt-1.5 text-xs text-ink">Topic: {s.topic}</p>}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}