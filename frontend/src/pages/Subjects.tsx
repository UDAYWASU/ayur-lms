import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { prof } from './Sessions'

export default function Subjects() {
  const { session } = useAuth()
  const [rows, setRows] = useState<any[]>([])
  const [res, setRes] = useState<any[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    api('/my-offerings').then(setRows).catch(e => setErr(e.message))
    if (session?.role === 'student') api('/me/results').then(setRes).catch(() => {})
  }, [])
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Subjects</h1>
      {err && <p className="text-red-600">{err}</p>}
      {!rows.length && <p className="text-gray-500">Nothing here yet. Subjects appear once they are in a published timetable.</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(o => (
          <Link key={o.id} to={`/subjects/${o.id}`} className="rounded bg-white p-3 shadow hover:shadow-md">
            <b>{o.subject}</b> <span className="text-sm text-gray-600">{o.subject_name}</span>
            <div className="text-sm text-gray-500">Batch {o.batch_no} · {prof(o.phase)} Prof</div>
          </Link>
        ))}
      </div>
      {res.length > 0 && (
        <div className="rounded bg-white p-3 shadow">
          <h2 className="mb-2 font-bold">My results</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500"><th>Subject</th><th>Test</th><th>Type</th><th>Marks</th></tr></thead>
            <tbody>
              {res.map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="py-1">{r.subject}</td><td>{r.title}</td><td>{r.type.replace('_', ' ')}</td>
                  <td>{r.absent ? 'Absent' : `${r.marks} / ${r.max_marks}`}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}