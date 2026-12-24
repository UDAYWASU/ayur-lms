import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui'

export const Pc = ({ v, min }: { v: number | null; min: number }) =>
  v === null ? (
    <span className="text-ink-subtle">—</span>
  ) : (
    <span className={v < min ? 'font-semibold text-red-700 tabular-nums' : 'tabular-nums'}>
      {v}%
    </span>
  )

export default function Mentees() {
  const [rows, setRows] = useState<any[] | null>(null)
  const [query, setQuery] = useState('')
  const [shortOnly, setShortOnly] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    api('/mentees')
      .then(setRows)
      .catch(e => {
        setErr(e.message)
        setRows([])
      })
  }, [])

  const filtered = useMemo(() => {
    const list = rows ?? []
    const q = query.trim().toLowerCase()
    return list.filter(r => {
      if (shortOnly && !r.short_subjects) return false
      if (!q) return true
      return r.name.toLowerCase().includes(q) || String(r.roll_no).toLowerCase().includes(q)
    })
  }, [rows, query, shortOnly])

  return (
    <div className="space-y-4">
      <PageHeader
        title="My mentees"
        description="Track theory/practical attendance thresholds, bunks, and excused absences."
      />

      {err && <ErrorState message={err} />}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-surface-subtle/60 px-4 py-2.5 text-xs">
          <span className="font-medium text-ink tabular-nums">
            {rows ? `${filtered.length} of ${rows.length} mentees` : 'Loading…'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-muted">
              <input
                type="checkbox"
                checked={shortOnly}
                onChange={e => setShortOnly(e.target.checked)}
                className="accent-accent"
              />
              Shortage only
            </label>
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search roll or name..."
              className="h-8 w-48 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead className="bg-surface-subtle">
              <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                <th className="px-4 py-2">Roll</th>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Theory</th>
                <th className="px-4 py-2">Practical + activity</th>
                <th className="px-4 py-2">Subjects short</th>
                <th className="px-4 py-2">Bunks</th>
                <th className="px-4 py-2">Excused</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows === null &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="p-3">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))}
              {filtered.map(r => (
                <tr key={r.student_id} className="hover:bg-surface-subtle/60">
                  <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-ink-muted">
                    {r.roll_no}
                  </td>
                  <td className="px-4 py-2.5 font-medium">
                    <Link className="text-accent hover:underline" to={`/mentees/${r.student_id}`}>
                      {r.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <Pc v={r.theory} min={75} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Pc v={r.practical} min={80} />
                  </td>
                  <td
                    className={`px-4 py-2.5 tabular-nums ${
                      r.short_subjects ? 'font-semibold text-red-700' : 'text-ink-muted'
                    }`}
                  >
                    {r.short_subjects}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-ink-muted">{r.bunks}</td>
                  <td className="px-4 py-2.5 tabular-nums text-ink-muted">{r.excused}</td>
                </tr>
              ))}
              {rows?.length === 0 && !err && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState title="No mentees assigned to you yet" />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}