import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { Badge, hm, prof } from './Sessions'

type Stu = { enrollment_id: number; roll_no: string; name: string; present: boolean | null }

export default function Mark() {
  const { id } = useParams()
  const { session } = useAuth()
  const role = session!.role
  const canMark = role !== 'principal'
  const canManage = role === 'hod' || role === 'super_admin'
  const [d, setD] = useState<any>(null)
  const [rec, setRec] = useState<Record<number, boolean>>({})
  const [topic, setTopic] = useState('')
  const [teachers, setTeachers] = useState<{ id: number; name: string; role: string }[]>([])
  const [sub, setSub] = useState('')
  const [st, setSt] = useState('cancelled')
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const load = () => api(`/sessions/${id}`).then(x => {
    setD(x)
    setRec(Object.fromEntries(x.students.map((s: Stu) => [s.enrollment_id, s.present ?? true])))
    setTopic(x.status === 'conducted' || x.status === 'substituted' ? x.topic ?? '' : '')
  }).catch(e => setErr(e.message))
  useEffect(() => { load() }, [id])
  useEffect(() => {
    if (canManage) api('/users').then((u: any[]) => setTeachers(u.filter(x => x.role === 'teacher' || x.role === 'hod'))).catch(() => {})
  }, [canManage])

  const act = async (fn: () => Promise<any>, ok: string) => {
    setErr(''); setMsg('')
    try { await fn(); setMsg(ok); await load() } catch (e: any) { setErr(e.message) }
  }
  if (!d) return <p>{err || 'Loading…'}</p>
  const present = Object.values(rec).filter(Boolean).length
  const closed = d.status === 'cancelled' || d.status === 'missed'
  const setAll = (v: boolean) => setRec(Object.fromEntries(Object.keys(rec).map(k => [k, v])))

  return (
    <div className="space-y-3">
      <Link to="/sessions" className="text-sm text-emerald-700 underline">← Back to classes</Link>
      <div className="rounded bg-white p-4 shadow">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold">{d.subject} · Batch {d.batch_no} · {prof(d.phase)} Prof</h1><Badge s={d.status} />
        </div>
        <p className="text-sm text-gray-600">
          {d.date} · {hm(d.start_time)} – {hm(d.end_time)} · {d.kind}{d.group !== 'all' && ` · Group ${d.group}`}
        </p>
        <p className="text-sm text-gray-500">Scheduled: {d.teachers.join(', ') || '—'}{d.taken_by && ` · Taken by: ${d.taken_by}`}</p>
        {closed && d.topic && <p className="mt-1 text-sm">Reason: {d.topic}</p>}
      </div>

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 rounded bg-white p-3 text-sm shadow">
          <b>Manage</b>
          <select className="rounded border p-1" value={sub} onChange={e => setSub(e.target.value)}>
            <option value="">Substitute teacher…</option>
            {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="rounded border px-2 py-1 disabled:opacity-40" disabled={!sub}
            onClick={() => act(() => api(`/sessions/${id}/substitute`, { body: { teacher_id: Number(sub) } }), 'Substitute assigned')}>Assign</button>
          <span className="mx-2 text-gray-300">|</span>
          <select className="rounded border p-1" value={st} onChange={e => setSt(e.target.value)}>
            <option value="cancelled">Cancelled</option><option value="missed">Missed</option>
            <option value="scheduled">Reopen</option></select>
          <input className="rounded border p-1" placeholder="Reason (holiday, teacher absent…)" value={reason} onChange={e => setReason(e.target.value)} />
          <button className="rounded border px-2 py-1"
            onClick={() => act(() => api(`/sessions/${id}/status`, { body: { status: st, reason } }), 'Status updated')}>Apply</button>
        </div>
      )}

      {!closed && (
        <div className="rounded bg-white p-3 shadow">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <b className="text-sm">{present} / {d.students.length} present</b>
            {canMark && <>
              <button className="rounded border px-2 py-1 text-xs" onClick={() => setAll(true)}>All present</button>
              <button className="rounded border px-2 py-1 text-xs" onClick={() => setAll(false)}>All absent</button>
            </>}
            <span className="ml-auto text-xs text-gray-500">Tap a student to toggle</span>
          </div>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {d.students.map((s: Stu) => (
              <button key={s.enrollment_id} disabled={!canMark}
                onClick={() => setRec({ ...rec, [s.enrollment_id]: !rec[s.enrollment_id] })}
                className={`flex justify-between rounded border p-2 text-left text-sm ${
                  rec[s.enrollment_id] ? 'border-emerald-300 bg-emerald-50' : 'border-red-300 bg-red-50'}`}>
                <span>{s.roll_no} · {s.name}</span><b>{rec[s.enrollment_id] ? 'P' : 'A'}</b>
              </button>
            ))}
          </div>
          {canMark && (
            <div className="mt-3 flex flex-wrap gap-2">
              <input className="min-w-64 flex-1 rounded border p-2 text-sm" placeholder="Topic covered (required)"
                value={topic} onChange={e => setTopic(e.target.value)} />
              <button className="rounded bg-emerald-700 px-4 py-2 text-sm text-white"
                onClick={() => act(() => api(`/sessions/${id}/attendance`, { method: 'PUT', body: { topic, records: rec } }), 'Saved')}>
                Save attendance</button>
            </div>
          )}
        </div>
      )}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  )
}