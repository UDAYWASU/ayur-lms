import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { prof } from './Sessions'
import { Pc } from './Mentees'

const th = 'p-2 text-left'
const kind = (k: string) => (k === 'practical' ? 'Practical + activity' : k === 'theory' ? 'Theory' : k)
const day = (d: string) => new Date(d).toLocaleDateString()

function Sec({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded bg-white p-3 shadow"><h2 className="mb-2 font-bold">{title}</h2>
    <div className="overflow-x-auto">{children}</div></section>
}
const Empty = ({ n, text }: { n: number; text: string }) => (n ? null : <p className="text-sm text-gray-500">{text}</p>)

export default function MenteeDetail() {
  const { id } = useParams()
  const [termId, setTermId] = useState('')
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setD(null); setErr('')
    api(`/mentees/${id}${termId ? `?term_id=${termId}` : ''}`)
      .then(r => { if (live) setD(r) }).catch(e => { if (live) setErr(e.message) })
    return () => { live = false }
  }, [id, termId])

  if (err) return <div className="space-y-2"><p className="text-red-600">{err}</p><Link className="underline" to="/mentees">Back</Link></div>
  if (!d) return <p className="text-gray-500">Loading…</p>

  return (
    <div className="space-y-3">
      <Link to="/mentees" className="text-sm text-emerald-700 underline">← Back</Link>
      <div className="flex flex-wrap items-center gap-3 rounded bg-white p-4 shadow">
        <h1 className="text-lg font-bold">{d.student.name}</h1>
        <span className="text-sm text-gray-600">{d.student.login_id} · Mentor: {d.student.mentor ?? 'none'}</span>
        <select className="ml-auto rounded border p-1 text-sm" value={d.term_id} onChange={e => setTermId(e.target.value)}>
          {d.history.enrollments.map((e: any) => (
            <option key={e.term_id} value={e.term_id}>Batch {e.batch_no} · {prof(e.phase)} Prof · roll {e.roll_no} ({e.status})</option>))}
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {(['theory', 'practical'] as const).map(k => {
          const o = d.overall[k]
          return (
            <div key={k} className="rounded bg-white p-4 shadow">
              <div className="text-sm text-gray-500">{kind(k)} · minimum {o.required}%</div>
              <div className="text-2xl font-bold"><Pc v={o.percent} min={o.required} /></div>
              <div className="text-sm text-gray-500">{o.attended} of {o.total} classes</div>
            </div>)
        })}
      </div>

      <Sec title="Attendance by subject">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr><th className={th}>Subject</th><th className={th}>Type</th><th className={th}>Attended</th><th className={th}>%</th></tr></thead>
          <tbody>{d.subjects.map((r: any, i: number) => (
            <tr key={i} className="border-t"><td className="p-2">{r.subject}</td><td>{kind(r.kind)}</td>
              <td>{r.attended} / {r.total}</td><td><Pc v={r.percent} min={r.required} /></td></tr>))}</tbody>
        </table>
        <Empty n={d.subjects.length} text="No attendance recorded yet." />
      </Sec>

      <Sec title="Bunking (present in first class, absent later the same day)">
        <table className="w-full text-sm"><tbody>{d.bunks.map((b: any, i: number) => (
          <tr key={i} className="border-t"><td className="p-2">{day(b.date)}</td><td>Present: {b.first}</td>
            <td className="text-red-600">Absent: {b.missed.join(', ')}</td></tr>))}</tbody></table>
        <Empty n={d.bunks.length} text="None." />
      </Sec>

      <Sec title="Excused absences">
        <table className="w-full text-sm"><tbody>{d.excused.map((x: any, i: number) => (
          <tr key={i} className="border-t"><td className="p-2">{day(x.date)}</td><td>{x.subject} · {x.kind}</td><td>{x.reason}</td></tr>))}</tbody></table>
        <Empty n={d.excused.length} text="None." />
      </Sec>

      <Sec title="Assignments">
        <table className="w-full text-sm"><tbody>{d.assignments.map((a: any, i: number) => (
          <tr key={i} className="border-t"><td className="p-2">{a.subject}</td><td>{a.title}</td><td>Due {day(a.due_at)}</td>
            <td>{!a.submitted ? <span className="text-amber-700">Not submitted</span> : a.late ? 'Submitted (late)' : 'Submitted'}</td>
            <td>{a.marks !== null ? `${a.marks} / ${a.max_marks}` : '—'}</td><td>{a.remarks}</td></tr>))}</tbody></table>
        <Empty n={d.assignments.length} text="No assignments in this class yet." />
      </Sec>

      <Sec title="Tests">
        <table className="w-full text-sm"><tbody>{d.tests.map((t: any, i: number) => (
          <tr key={i} className="border-t"><td className="p-2">{t.subject}</td><td>{t.title}</td><td>{t.type.replace('_', ' ')}</td>
            <td>{t.state === 'scored' ? `${t.marks} / ${t.max_marks}` : t.state === 'absent' ? 'Absent' : 'Not entered'}</td></tr>))}</tbody></table>
        <Empty n={d.tests.length} text="No published tests yet." />
      </Sec>

      <Sec title="Backlogs">
        <ul className="text-sm">{d.history.backlogs.map((b: any) => (
          <li key={b.id}>{b.subject}: {b.cleared ? 'cleared' : <b className="text-red-600">pending</b>}</li>))}</ul>
        <Empty n={d.history.backlogs.length} text="None." />
      </Sec>
    </div>
  )
}