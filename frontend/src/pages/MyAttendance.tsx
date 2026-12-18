import { useEffect, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'

export default function MyAttendance() {
  const [data, setData] = useState<{ term_id: number; subjects: any[] }[]>([])
  const [terms, setTerms] = useState<Term[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api('/me/attendance').then(setData).catch(e => setErr(e.message))
    api('/terms').then(setTerms)
  }, [])
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">My attendance</h1>
      {err && <p className="text-red-600">{err}</p>}
      {!data.length && <p className="text-gray-500">No attendance recorded yet.</p>}
      {data.map(t => (
        <div key={t.term_id} className="rounded bg-white p-3 shadow">
          <h2 className="mb-2 font-bold">{terms.find(x => x.id === t.term_id) ? termLabel(terms.find(x => x.id === t.term_id)!) : `Class ${t.term_id}`}</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500"><th>Subject</th><th>Type</th><th>Hours attended</th><th>%</th></tr></thead>
            <tbody>
              {t.subjects.map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="py-1">{r.subject}</td><td>{r.kind}</td>
                  <td>{+r.attended.toFixed(1)} / {+r.total.toFixed(1)}</td>
                  <td className={r.short ? 'font-bold text-red-600' : 'text-emerald-700'}>{r.percent}%{r.short && ' ⚠'}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}