import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { prof } from './Sessions'
import { Pc } from './Mentees'
import { Card, ErrorState, Skeleton } from '../components/ui'

const th = 'px-3 py-2 text-left text-xs font-medium text-ink-muted'
const kind = (k: string) =>
  k === 'practical' ? 'Practical + activity' : k === 'theory' ? 'Theory' : k
const day = (d: string) => new Date(d).toLocaleDateString('en-IN')

function Sec({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line bg-surface-subtle/60 px-4 py-2.5 text-sm font-semibold text-ink">
        {title}
      </div>
      <div className="overflow-x-auto p-3">{children}</div>
    </Card>
  )
}

const Empty = ({ n, text }: { n: number; text: string }) =>
  n ? null : <p className="py-1 text-xs text-ink-subtle">{text}</p>

export default function MenteeDetail() {
  const { id } = useParams()
  const [termId, setTermId] = useState('')
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setD(null)
    setErr('')
    api(`/mentees/${id}${termId ? `?term_id=${termId}` : ''}`)
      .then(r => {
        if (live) setD(r)
      })
      .catch(e => {
        if (live) setErr(e.message)
      })
    return () => {
      live = false
    }
  }, [id, termId])

  if (err) {
    return (
      <div className="space-y-3">
        <ErrorState message={err} />
        <Link className="text-sm font-medium text-accent hover:underline" to="/mentees">
          ← Back to mentees
        </Link>
      </div>
    )
  }

  if (!d) {
    return (
      <Card className="space-y-3 p-5">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-36 w-full" />
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Link to="/mentees" className="inline-block text-sm font-medium text-accent hover:underline">
        ← Back to mentees
      </Link>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">{d.student.name}</h1>
          <p className="text-xs text-ink-muted">
            <span className="font-mono">{d.student.login_id}</span> · Mentor:{' '}
            {d.student.mentor ?? 'none'}
          </p>
        </div>
        <select
          className="ml-auto min-h-9 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
          value={d.term_id}
          onChange={e => setTermId(e.target.value)}
        >
          {d.history.enrollments.map((e: any) => (
            <option key={e.term_id} value={e.term_id}>
              Batch {e.batch_no} · {prof(e.phase)} Prof · roll {e.roll_no} ({e.status})
            </option>
          ))}
        </select>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {(['theory', 'practical'] as const).map(k => {
          const o = d.overall[k]
          return (
            <Card key={k} className="p-4">
              <div className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                {kind(k)} · min {o.required}%
              </div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                <Pc v={o.percent} min={o.required} />
              </div>
              <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
                {o.attended} of {o.total} classes
              </div>
            </Card>
          )
        })}
      </div>

      <Sec title="Attendance by subject">
        <table className="min-w-full border-collapse text-sm">
          <thead className="bg-surface-subtle">
            <tr className="border-b border-line">
              <th className={th}>Subject</th>
              <th className={th}>Type</th>
              <th className={th}>Attended</th>
              <th className={th}>%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {d.subjects.map((r: any, i: number) => (
              <tr key={i}>
                <td className="px-3 py-2 font-medium text-ink">{r.subject}</td>
                <td className="px-3 py-2 text-ink-muted">{kind(r.kind)}</td>
                <td className="px-3 py-2 tabular-nums">
                  {r.attended} / {r.total}
                </td>
                <td className="px-3 py-2 tabular-nums">
                  <Pc v={r.percent} min={r.required} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Empty n={d.subjects.length} text="No attendance recorded yet." />
      </Sec>

      <Sec title="Bunking (present in first class, absent later the same day)">
        <table className="min-w-full border-collapse text-sm">
          <tbody className="divide-y divide-line">
            {d.bunks.map((b: any, i: number) => (
              <tr key={i}>
                <td className="px-3 py-2 tabular-nums text-ink-muted">{day(b.date)}</td>
                <td className="px-3 py-2 text-ink">Present: {b.first}</td>
                <td className="px-3 py-2 text-red-700">Absent: {b.missed.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Empty n={d.bunks.length} text="None." />
      </Sec>

      <Sec title="Excused absences">
        <table className="min-w-full border-collapse text-sm">
          <tbody className="divide-y divide-line">
            {d.excused.map((x: any, i: number) => (
              <tr key={i}>
                <td className="px-3 py-2 tabular-nums text-ink-muted">{day(x.date)}</td>
                <td className="px-3 py-2 text-ink">
                  {x.subject} · {x.kind}
                </td>
                <td className="px-3 py-2 text-ink-muted">{x.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Empty n={d.excused.length} text="None." />
      </Sec>

      <Sec title="Assignments">
        <table className="min-w-full border-collapse text-sm">
          <tbody className="divide-y divide-line">
            {d.assignments.map((a: any, i: number) => (
              <tr key={i}>
                <td className="px-3 py-2 font-medium text-ink">{a.subject}</td>
                <td className="px-3 py-2 text-ink">{a.title}</td>
                <td className="px-3 py-2 tabular-nums text-ink-muted">Due {day(a.due_at)}</td>
                <td className="px-3 py-2 text-xs">
                  {!a.submitted ? (
                    <span className="text-amber-800">Not submitted</span>
                  ) : a.late ? (
                    <span className="text-ink-muted">Submitted (late)</span>
                  ) : (
                    <span className="text-emerald-700">Submitted</span>
                  )}
                </td>
                <td className="px-3 py-2 tabular-nums">
                  {a.marks !== null ? `${a.marks} / ${a.max_marks}` : '—'}
                </td>
                <td className="px-3 py-2 text-xs text-ink-muted">{a.remarks}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Empty n={d.assignments.length} text="No assignments in this class yet." />
      </Sec>

      <Sec title="Tests">
        <table className="min-w-full border-collapse text-sm">
          <tbody className="divide-y divide-line">
            {d.tests.map((t: any, i: number) => (
              <tr key={i}>
                <td className="px-3 py-2 font-medium text-ink">{t.subject}</td>
                <td className="px-3 py-2 text-ink">{t.title}</td>
                <td className="px-3 py-2 capitalize text-ink-muted">{t.type.replace('_', ' ')}</td>
                <td className="px-3 py-2 tabular-nums">
                  {t.state === 'scored'
                    ? `${t.marks} / ${t.max_marks}`
                    : t.state === 'absent'
                      ? 'Absent'
                      : 'Not entered'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Empty n={d.tests.length} text="No published tests yet." />
      </Sec>

      <Sec title="Backlogs">
        <ul className="divide-y divide-line text-sm">
          {d.history.backlogs.map((b: any) => (
            <li key={b.id} className="py-1.5">
              {b.subject}:{' '}
              {b.cleared ? (
                <span className="text-emerald-700">cleared</span>
              ) : (
                <span className="font-semibold text-red-700">pending</span>
              )}
            </li>
          ))}
        </ul>
        <Empty n={d.history.backlogs.length} text="None." />
      </Sec>
    </div>
  )
}