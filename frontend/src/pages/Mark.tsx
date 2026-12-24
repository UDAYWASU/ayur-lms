import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, putFile } from '../api'
import { useAuth } from '../auth'
import { Badge, hm, prof } from './Sessions'

type St = 'present' | 'absent' | 'excused'
type Rec = { status: St; reason: string }
type Stu = { enrollment_id: number; roll_no: string; name: string; status: St | null; reason: string | null; on_leave: boolean }
const OPT: [St, string, string][] = [
  ['present', 'P', 'bg-emerald-600 text-white'], ['absent', 'A', 'bg-red-600 text-white'],
  ['excused', 'E', 'bg-amber-500 text-white']]
const tone: Record<St, string> = {
  present: 'border-emerald-300 bg-emerald-50', absent: 'border-red-300 bg-red-50', excused: 'border-amber-300 bg-amber-50' }

async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const blob: Blob = await new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', 0.8))
  return new File([blob], 'class-photo.jpg', { type: 'image/jpeg' })
}

export default function Mark() {
  const { id } = useParams()
  const { session } = useAuth()
  const role = session!.role
  const canMark = role !== 'principal'
  const canManage = role === 'hod' || role === 'super_admin'
  const [d, setD] = useState<any>(null)
  const [rec, setRec] = useState<Record<number, Rec>>({})
  const [topic, setTopic] = useState('')
  const [kind, setKind] = useState('theory')
  const [teachers, setTeachers] = useState<{ id: number; name: string; role: string }[]>([])
  const [sub, setSub] = useState('')
  const [st, setSt] = useState('cancelled')
  const [reason, setReason] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [oldUrl, setOldUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const load = () => api(`/sessions/${id}`).then(x => {
    setD(x)
    setRec(Object.fromEntries(x.students.map((s: Stu) => [s.enrollment_id, {
      status: s.status ?? (s.on_leave ? 'excused' : 'present'),
      reason: s.reason ?? (s.on_leave ? 'Approved leave' : '') }])))
    setTopic(x.status === 'conducted' || x.status === 'substituted' ? x.topic ?? '' : '')
    setKind(x.kind)
    setOldUrl('')
    if (x.has_photo) api(`/sessions/${id}/photo`).then(r => setOldUrl(r.url)).catch(() => {})
  }).catch(e => setErr(e.message))
  useEffect(() => { load() }, [id])
  useEffect(() => {
    if (canManage) api('/users').then((u: any[]) => setTeachers(u.filter(x => x.role === 'teacher' || x.role === 'hod'))).catch(() => {})
  }, [canManage])

  const act = async (fn: () => Promise<any>, ok: string) => {
    setErr(''); setMsg('')
    try { await fn(); setMsg(ok); await load() } catch (e: any) { setErr(e.message) }
  }
  const pick = async (f?: File) => {
    if (!f) return
    setErr('')
    try { const s = await shrink(f); setPhoto(s); setPreview(URL.createObjectURL(s)) }
    catch { setErr('Could not read that image') }
  }
  if (!d) return <p>{err || 'Loading…'}</p>
  const count = (k: St) => Object.values(rec).filter(r => r.status === k).length
  const closed = d.status === 'cancelled' || d.status === 'missed'
  const setAll = (status: St) => setRec(Object.fromEntries(Object.keys(rec).map(k => [k, { status, reason: '' }])))
  const setOne = (eid: number, patch: Partial<Rec>) => setRec({ ...rec, [eid]: { ...rec[eid], ...patch } })

  const save = async () => {
    setErr(''); setMsg('')
    const bad = d.students.find((s: Stu) => rec[s.enrollment_id].status === 'excused' && rec[s.enrollment_id].reason.trim().length < 3)
    if (bad) return setErr(`Write a reason for ${bad.name} (excused)`)
    if (!photo && !d.has_photo) return setErr('Attach a photo of the class before submitting')
    setBusy(true)
    try {
      const photo_key = photo ? (await putFile(`/sessions/${id}/photo-url`, photo)).key : null
      const records = Object.fromEntries(Object.entries(rec).map(([k, v]) =>
        [k, { status: v.status, reason: v.status === 'excused' ? v.reason.trim() : null }]))
      await api(`/sessions/${id}/attendance`, { method: 'PUT', body: { topic, kind, records, photo_key } })
      setPhoto(null); setPreview(''); setMsg('Saved'); await load()
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }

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
            <b className="text-sm">P {count('present')} · A {count('absent')} · E {count('excused')}</b>
            {canMark && <>
              <button className="rounded border px-2 py-1 text-xs" onClick={() => setAll('present')}>All present</button>
              <button className="rounded border px-2 py-1 text-xs" onClick={() => setAll('absent')}>All absent</button>
            </>}
          </div>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {d.students.map((s: Stu) => {
              const r = rec[s.enrollment_id]
              return (
                <div key={s.enrollment_id} className={`rounded border p-2 text-sm ${tone[r.status]}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span>{s.roll_no} · {s.name}{s.on_leave && <span className="ml-1 text-xs text-amber-700">on leave</span>}</span>
                    <span className="flex gap-1">
                      {OPT.map(([k, l, c]) => (
                        <button key={k} disabled={!canMark} onClick={() => setOne(s.enrollment_id, { status: k })}
                          className={`h-8 w-8 rounded text-xs font-bold ${r.status === k ? c : 'border bg-white'}`}>{l}</button>))}
                    </span>
                  </div>
                  {r.status === 'excused' && (
                    <input className="mt-1 w-full rounded border bg-white p-1 text-sm" placeholder="Reason (required)"
                      disabled={!canMark} value={r.reason} onChange={e => setOne(s.enrollment_id, { reason: e.target.value })} />)}
                </div>)
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <b>Class photo{canMark && ' (required)'}</b>
            {canMark && <>
              <label className="cursor-pointer rounded border px-3 py-2">Take photo
                <input type="file" accept="image/*" capture="environment" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} /></label>
              <label className="cursor-pointer rounded border px-3 py-2">Choose image
                <input type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} /></label></>}
            {(preview || oldUrl)
              ? <img src={preview || oldUrl} alt="Class" className="h-24 rounded border" />
              : <span className="text-gray-500">No photo yet</span>}
          </div>

          {canMark && (
            <div className="mt-3 flex flex-wrap gap-2">
              <select className="rounded border p-2 text-sm" value={kind} onChange={e => setKind(e.target.value)} title="Lecture type">
                <option value="theory">Theory</option><option value="practical">Practical</option><option value="activity">Activity</option></select>
              <input className="min-w-64 flex-1 rounded border p-2 text-sm" placeholder="Topic covered (required)"
                value={topic} onChange={e => setTopic(e.target.value)} />
              <button disabled={busy} className="rounded bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-50" onClick={save}>
                {busy ? 'Saving…' : 'Save attendance'}</button>
            </div>
          )}
        </div>
      )}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  )
}