import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'

export type Sess = {
  id: number; date: string; start_time: string; end_time: string; subject: string; batch_no: number
  phase: number; group: string; kind: string; status: string; teachers: string[]
  taken_by: string | null; topic: string | null
}
const badge: Record<string, string> = {
  scheduled: 'bg-gray-100 text-gray-700', conducted: 'bg-emerald-100 text-emerald-800',
  substituted: 'bg-sky-100 text-sky-800', missed: 'bg-red-100 text-red-800', cancelled: 'bg-amber-100 text-amber-800',
}
export const Badge = ({ s }: { s: string }) =>
  <span className={`rounded px-2 py-0.5 text-xs capitalize ${badge[s]}`}>{s}</span>
export const today = () => new Date().toLocaleDateString('en-CA')
export const hm = (t: string) => t.slice(0, 5)
export const prof = (p: number) => ['I', 'II', 'III'][p - 1]

export default function Sessions() {
  const [day, setDay] = useState(today())
  const [rows, setRows] = useState<Sess[] | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    setRows(null); setErr('')
    api(`/sessions?on=${day}`).then(setRows).catch(e => setErr(e.message))
  }, [day])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">Classes</h1>
        <input type="date" className="rounded border p-1" value={day} max={today()} onChange={e => setDay(e.target.value)} />
      </div>
      {err && <p className="text-red-600">{err}</p>}
      {rows && !rows.length && <p className="text-gray-500">No classes on this day.</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {rows?.map(s => (
          <Link key={s.id} to={`/sessions/${s.id}`} className="rounded bg-white p-3 shadow hover:shadow-md">
            <div className="flex items-center justify-between">
              <b>{s.subject} <span className="font-normal text-gray-600">· Batch {s.batch_no} · {prof(s.phase)} Prof</span></b>
              <Badge s={s.status} />
            </div>
            <div className="text-sm text-gray-600">
              {hm(s.start_time)} – {hm(s.end_time)} · {s.kind}{s.group !== 'all' && ` · Group ${s.group}`}
            </div>
            <div className="text-sm text-gray-500">{s.teachers.join(', ')}</div>
            {s.topic && <div className="mt-1 text-sm">Topic: {s.topic}</div>}
          </Link>
        ))}
      </div>
    </div>
  )
}