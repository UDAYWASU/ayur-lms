import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { Badge, hm, prof, today, type Sess } from './Sessions'

export default function Home() {
  const { session } = useAuth()
  const role = session!.role
  const [sessions, setSessions] = useState<Sess[]>([])
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [short, setShort] = useState<any[]>([])
  const [err, setErr] = useState('')

  useEffect(() => {
    const d = today()
    const p = role === 'student'
      ? api('/me/attendance').then(r => setShort(r.flatMap((t: any) => t.subjects).filter((s: any) => s.short)))
      : role === 'teacher'
        ? api(`/sessions?on=${d}`).then(setSessions)
        : api(`/monitoring?start=${d}&end=${d}`).then(r => { setSummary(r.summary); setSessions(r.sessions) })
    p.catch(e => setErr(e.message))
  }, [role])

  const nowHm = new Date().toTimeString().slice(0, 5)
  const unmarked = sessions.filter(s => s.status === 'scheduled' && hm(s.end_time) < nowHm)
  const card = 'rounded bg-white p-4 shadow'

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Welcome, {session?.name}</h1>
      {err && <p className="text-red-600">{err}</p>}

      {role === 'student' && (
        <div className={card}>
          <h2 className="mb-2 font-bold">Attendance alerts</h2>
          {short.length === 0
            ? <p className="text-emerald-700">All subjects are at 75% or above.</p>
            : <ul className="text-sm">{short.map((s, i) => (
                <li key={i} className="text-red-600">{s.subject} ({s.kind}): {s.percent}%</li>))}</ul>}
          <Link to="/my-attendance" className="mt-2 inline-block text-sm underline">Full attendance</Link>
        </div>
      )}

      {role === 'teacher' && (
        <div className={card}>
          <h2 className="mb-2 font-bold">Today's classes</h2>
          {!sessions.length && <p className="text-gray-500">No classes today.</p>}
          {sessions.map(s => (
            <Link key={s.id} to={`/sessions/${s.id}`} className="flex items-center justify-between border-t py-2 text-sm">
              <span>{hm(s.start_time)} · {s.subject} · B{s.batch_no} {prof(s.phase)}{s.group !== 'all' && ` (${s.group})`}</span>
              <Badge s={s.status} />
            </Link>))}
        </div>
      )}

      {role !== 'student' && role !== 'teacher' && (
        <>
          <div className="flex flex-wrap gap-3 text-sm">
            {['conducted', 'substituted', 'missed', 'cancelled', 'scheduled'].map(k => (
              <span key={k} className="rounded bg-white px-3 py-2 shadow"><Badge s={k} /> <b className="ml-1">{summary[k] ?? 0}</b></span>))}
          </div>
          <div className={card}>
            <h2 className="mb-2 font-bold">Today: classes finished but not marked</h2>
            {!unmarked.length && <p className="text-emerald-700">Nothing pending.</p>}
            {unmarked.map(s => (
              <Link key={s.id} to={`/sessions/${s.id}`} className="block border-t py-2 text-sm">
                {hm(s.start_time)}–{hm(s.end_time)} · {s.subject} · B{s.batch_no} {prof(s.phase)} · {s.teachers.join(', ')}
              </Link>))}
            <Link to="/monitoring" className="mt-2 inline-block text-sm underline">Open monitoring</Link>
          </div>
        </>
      )}
    </div>
  )
}