import { useEffect, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'

const label = (k: string) => (k === 'practical' ? 'Practical + activity' : 'Theory')

export default function MyAttendance() {
  const [data, setData] = useState<any[] | null>(null)
  const [terms, setTerms] = useState<Term[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api('/me/attendance').then(setData).catch(e => { setErr(e.message); setData([]) })
    api('/terms').then(setTerms).catch(() => {})
  }, [])
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">My attendance</h1>
      {err && <p className="text-red-600">{err}</p>}
      {data === null && <p className="text-gray-500">Loading…</p>}
      {data?.length === 0 && !err && <p className="text-gray-500">No attendance recorded yet.</p>}
      {data?.map(t => {
        const term = terms.find(x => x.id === t.term_id)
        return (
          <div key={t.term_id} className="space-y-2 rounded bg-white p-3 shadow">
            <h2 className="font-bold">{term ? termLabel(term) : `Class ${t.term_id}`}</h2>
            <div className="flex flex-wrap gap-3 text-sm">
              {Object.entries(t.overall).map(([k, o]: [string, any]) => (
                <span key={k} className="rounded border px-3 py-2">
                  {label(k)}: <b className={o.percent !== null && o.percent < o.required ? 'text-red-600' : 'text-emerald-700'}>
                    {o.percent === null ? '—' : `${o.percent}%`}</b> <span className="text-gray-500">(min {o.required}%)</span></span>))}
            </div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500"><th>Subject</th><th>Type</th><th>Classes attended</th><th>%</th></tr></thead>
              <tbody>
                {t.subjects.map((r: any, i: number) => (
                  <tr key={i} className="border-t">
                    <td className="py-1">{r.subject}</td><td>{label(r.kind)}</td><td>{r.attended} / {r.total}</td>
                    <td className={r.short ? 'font-bold text-red-600' : 'text-emerald-700'}>{r.percent}%{r.short && ' ⚠'}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>)
      })}
    </div>
  )
}