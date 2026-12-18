export type Term = { id: number; batch_no: number; phase: number; is_active: boolean }
export type SlotT = {
  id: number
  weekday: number
  start_time: string
  end_time: string
  subject_id: number | null
  code: string | null
  label: string | null
  batch_group: string
  kind: string
  teachers: { id: number; name: string }[]
}

export const termLabel = (t: Term) => `Batch ${t.batch_no} · ${['I', 'II', 'III'][t.phase - 1]} Prof`
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const hm = (t: string) => t.slice(0, 5)

const kindAccent: Record<string, string> = {
  theory: 'border-l-slate-400 bg-surface',
  practical: 'border-l-accent bg-accent-soft/40',
  activity: 'border-l-amber-500 bg-amber-50/40',
}

export function Grid({
  slots,
  onCell,
  onSlot,
}: {
  slots: SlotT[]
  onCell?: (day: number, start: string, end: string) => void
  onSlot?: (s: SlotT) => void
}) {
  const rows = [...new Set(slots.map(s => `${hm(s.start_time)}-${hm(s.end_time)}`))].sort()

  if (!rows.length && !onCell) {
    return (
      <div className="rounded-lg border border-line bg-surface px-4 py-10 text-center">
        <p className="text-sm font-medium text-ink">No timetable published yet</p>
        <p className="mt-1 text-xs text-ink-subtle">Slots will appear here once published for this term.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-0.5 rounded-full bg-slate-400" /> Theory
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-0.5 rounded-full bg-accent" /> Practical
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-0.5 rounded-full bg-amber-500" /> Activity
        </span>
      </div>

      <div className="print-full overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="min-w-full border-collapse text-xs">
          <thead>
            <tr className="bg-surface-subtle">
              <th className="sticky left-0 z-10 whitespace-nowrap border-b border-r border-line bg-surface-subtle px-3 py-2.5 text-left font-medium text-ink-muted">
                Time
              </th>
              {DAYS.map(d => (
                <th
                  key={d}
                  className="border-b border-r border-line px-3 py-2.5 text-left font-medium text-ink-muted last:border-r-0"
                >
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const [a, b] = r.split('-')
              return (
                <tr key={r} className="border-b border-line last:border-b-0">
                  <td className="sticky left-0 z-10 whitespace-nowrap border-r border-line bg-surface px-3 py-2.5 align-top font-medium tabular-nums text-ink">
                    {a} – {b}
                  </td>
                  {DAYS.map((_, d) => {
                    const cell = slots.filter(
                      s => s.weekday === d && hm(s.start_time) === a && hm(s.end_time) === b,
                    )
                    return (
                      <td
                        key={d}
                        onClick={() => !cell.length && onCell?.(d, a, b)}
                        className={`min-w-36 border-r border-line p-1.5 align-top last:border-r-0 ${
                          onCell && !cell.length ? 'cursor-pointer hover:bg-surface-subtle/60' : ''
                        }`}
                      >
                        <div className="space-y-1.5">
                          {cell.map(s => (
                            <div
                              key={s.id}
                              onClick={e => {
                                e.stopPropagation()
                                onSlot?.(s)
                              }}
                              className={`rounded-r-md border border-line border-l-2 px-2 py-1.5 ${
                                kindAccent[s.kind] ?? kindAccent.theory
                              } ${onSlot ? 'cursor-pointer transition-colors hover:border-line-strong' : ''}`}
                            >
                              <div className="font-medium text-ink">
                                {s.code ?? s.label}
                                {s.batch_group !== 'all' && (
                                  <span className="ml-1 font-normal text-ink-muted">({s.batch_group})</span>
                                )}
                              </div>
                              {s.teachers.length > 0 && (
                                <div className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                                  {s.teachers.map(t => t.name).join(', ')}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}