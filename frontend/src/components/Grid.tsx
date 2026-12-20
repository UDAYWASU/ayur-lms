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
const toMins = (t: string) => {
  const [h, m] = hm(t).split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

const kindAccent: Record<string, { card: string; dot: string; label: string }> = {
  theory: {
    card: 'border-l-slate-400 bg-surface',
    dot: 'bg-slate-400',
    label: 'Theory',
  },
  practical: {
    card: 'border-l-accent bg-accent-soft/40',
    dot: 'bg-accent',
    label: 'Practical',
  },
  activity: {
    card: 'border-l-amber-500 bg-amber-50/40',
    dot: 'bg-amber-500',
    label: 'Activity',
  },
}

export function Grid({
  slots,
  groupFilter = 'all',
  onCell,
  onSlot,
  onDuplicateSlot,
}: {
  slots: SlotT[]
  groupFilter?: 'all' | 'A' | 'B'
  onCell?: (day: number, start: string, end: string) => void
  onSlot?: (s: SlotT) => void
  onDuplicateSlot?: (s: SlotT) => void
}) {
  const visibleSlots =
    groupFilter === 'all'
      ? slots
      : slots.filter(s => s.batch_group === 'all' || s.batch_group === groupFilter)

  const rows = [...new Set(visibleSlots.map(s => `${hm(s.start_time)}-${hm(s.end_time)}`))].sort(
    (a, b) => {
      const [aStart, aEnd] = a.split('-')
      const [bStart, bEnd] = b.split('-')
      return toMins(aStart) - toMins(bStart) || toMins(aEnd) - toMins(bEnd)
    },
  )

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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <div className="flex flex-wrap items-center gap-4">
          {Object.entries(kindAccent).map(([key, cfg]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-0.5 rounded-full ${cfg.dot}`} /> {cfg.label}
            </span>
          ))}
        </div>
        {onCell && (
          <span className="text-[11px] text-ink-subtle">
            Click any empty cell to add · Click a slot to edit
          </span>
        )}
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
            {rows.length === 0 ? (
              <tr>
                <td colSpan={DAYS.length + 1} className="px-4 py-8 text-center text-ink-subtle">
                  No slots yet. Use <strong>+ Add slot</strong> above or click the quick-add row below.
                </td>
              </tr>
            ) : (
              rows.map(r => {
                const [a, b] = r.split('-')
                const durationMins = Math.max(0, toMins(b) - toMins(a))
                return (
                  <tr key={r} className="border-b border-line last:border-b-0">
                    <td className="sticky left-0 z-10 whitespace-nowrap border-r border-line bg-surface px-3 py-2.5 align-top tabular-nums">
                      <div className="font-medium text-ink">
                        {a} – {b}
                      </div>
                      {durationMins > 0 && (
                        <div className="mt-0.5 text-[10px] text-ink-subtle">{durationMins}m</div>
                      )}
                    </td>
                    {DAYS.map((_, d) => {
                      const cell = visibleSlots.filter(
                        s => s.weekday === d && hm(s.start_time) === a && hm(s.end_time) === b,
                      )
                      return (
                        <td
                          key={d}
                          onClick={() => !cell.length && onCell?.(d, a, b)}
                          className={`group/cell min-w-36 border-r border-line p-1.5 align-top last:border-r-0 ${
                            onCell && !cell.length
                              ? 'cursor-pointer hover:bg-surface-subtle/70'
                              : ''
                          }`}
                        >
                          {cell.length === 0 && onCell ? (
                            <div className="flex min-h-12 items-center justify-center rounded border border-dashed border-transparent text-[11px] text-ink-subtle opacity-0 transition-opacity group-hover/cell:border-line group-hover/cell:opacity-100">
                              + Add
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {cell.map(s => {
                                const accent = kindAccent[s.kind] ?? kindAccent.theory
                                return (
                                  <div
                                    key={s.id}
                                    role={onSlot ? 'button' : undefined}
                                    tabIndex={onSlot ? 0 : undefined}
                                    onClick={e => {
                                      e.stopPropagation()
                                      onSlot?.(s)
                                    }}
                                    onKeyDown={e => {
                                      if (!onSlot) return
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault()
                                        onSlot(s)
                                      }
                                    }}
                                    className={`group/slot relative rounded-r-md border border-line border-l-2 px-2 py-1.5 ${accent.card} ${
                                      onSlot
                                        ? 'cursor-pointer transition-colors hover:border-line-strong focus:outline-none focus:ring-2 focus:ring-accent/40'
                                        : ''
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <div className="font-medium text-ink">
                                        {s.code ?? s.label ?? 'Untitled'}
                                        {s.batch_group !== 'all' && (
                                          <span className="ml-1 rounded bg-surface-subtle px-1 py-0.5 text-[10px] font-normal text-ink-muted">
                                            {s.batch_group}
                                          </span>
                                        )}
                                      </div>
                                      {onDuplicateSlot && (
                                        <button
                                          type="button"
                                          title="Duplicate slot"
                                          onClick={e => {
                                            e.stopPropagation()
                                            onDuplicateSlot(s)
                                          }}
                                          className="rounded px-1 text-[10px] text-ink-subtle opacity-0 transition-opacity hover:bg-surface-subtle hover:text-ink group-hover/slot:opacity-100"
                                        >
                                          Copy
                                        </button>
                                      )}
                                    </div>
                                    {s.code && s.label && (
                                      <div className="truncate text-[10px] text-ink-subtle">{s.label}</div>
                                    )}
                                    {s.teachers.length > 0 && (
                                      <div className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                                        {s.teachers.map(t => t.name).join(', ')}
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}