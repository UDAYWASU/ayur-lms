import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'

export const Pc = ({ v, min }: { v: number | null; min: number }) =>
  v === null ? <span>—</span> : <span className={v < min ? 'font-bold text-red-600' : ''}>{v}%</span>

export default function Mentees() {
  const [rows, setRows] = useState<any[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { api('/mentees').then(setRows).catch(e => { setErr(e.message); setRows([]) }) }, [])
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">My mentees</h1>
      {err && <p className="text-red-600">{err}</p>}
      <div className="overflow-x-auto rounded bg-white shadow">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left"><tr>
            <th className="p-2">Roll</th><th>Name</th><th>Theory</th><th>Practical + activity</th>
            <th>Subjects short</th><th>Bunks</th><th>Excused</th></tr></thead>
          <tbody>
            {rows === null && <tr><td className="p-3 text-gray-500" colSpan={7}>Loading…</td></tr>}
            {rows?.map(r => (
              <tr key={r.student_id} className="border-t">
                <td className="p-2">{r.roll_no}</td>
                <td><Link className="underline" to={`/mentees/${r.student_id}`}>{r.name}</Link></td>
                <td><Pc v={r.theory} min={75} /></td><td><Pc v={r.practical} min={80} /></td>
                <td className={r.short_subjects ? 'font-bold text-red-600' : ''}>{r.short_subjects}</td>
                <td>{r.bunks}</td><td>{r.excused}</td>
              </tr>))}
            {rows?.length === 0 && !err && <tr><td className="p-3 text-gray-500" colSpan={7}>No mentees assigned to you yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}