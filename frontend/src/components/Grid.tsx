export type Term = { id: number; batch_no: number; phase: number; is_active: boolean }
export type SlotT = {
  id: number; weekday: number; start_time: string; end_time: string; subject_id: number | null
  code: string | null; label: string | null; batch_group: string; kind: string
  teachers: { id: number; name: string }[]
}
export const termLabel = (t: Term) => `Batch ${t.batch_no} · ${['I', 'II', 'III'][t.phase - 1]} Prof`
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const hm = (t: string) => t.slice(0, 5)
const color: Record<string, string> = {
  theory: 'bg-sky-50 border-sky-200', practical: 'bg-emerald-50 border-emerald-200',
  activity: 'bg-amber-50 border-amber-200',
}

export function Grid({ slots, onCell, onSlot }: {
  slots: SlotT[]
  onCell?: (day: number, start: string, end: string) => void
  onSlot?: (s: SlotT) => void
}) {
  const rows = [...new Set(slots.map(s => `${hm(s.start_time)}-${hm(s.end_time)}`))].sort()
  if (!rows.length && !onCell) return <p className="text-gray-500">No timetable published yet.</p>
  return (
    <div className="overflow-x-auto rounded bg-white shadow">
      <table className="min-w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="border bg-gray-50 p-2">Time</th>
            {DAYS.map(d => <th key={d} className="border bg-gray-50 p-2">{d}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const [a, b] = r.split('-')
            return (
              <tr key={r}>
                <td className="whitespace-nowrap border p-2 font-medium">{a} – {b}</td>
                {DAYS.map((_, d) => {
                  const cell = slots.filter(s => s.weekday === d && hm(s.start_time) === a && hm(s.end_time) === b)
                  return (
                    <td key={d} className={`min-w-32 border p-1 align-top ${onCell && !cell.length ? 'cursor-pointer hover:bg-gray-50' : ''}`}
                      onClick={() => !cell.length && onCell?.(d, a, b)}>
                      {cell.map(s => (
                        <div key={s.id} onClick={e => { e.stopPropagation(); onSlot?.(s) }}
                          className={`mb-1 rounded border p-1 ${color[s.kind]} ${onSlot ? 'cursor-pointer hover:shadow' : ''}`}>
                          <b>{s.code ?? s.label}</b>{s.batch_group !== 'all' && ` (${s.batch_group})`}
                          <div className="text-gray-600">{s.teachers.map(t => t.name).join(', ')}</div>
                        </div>
                      ))}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}