import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, putFile } from '../api'
import { useAuth } from '../auth'
import { Badge, hm, prof } from './Sessions'
import { Button, Card, ErrorState, Input, Skeleton } from '../components/ui'

type St = 'present' | 'absent' | 'excused'
type Rec = { status: St; reason: string }
type Stu = {
  enrollment_id: number
  roll_no: string
  name: string
  status: St | null
  reason: string | null
  on_leave: boolean
}

const OPT: [St, string, string][] = [
  ['present', 'P', 'bg-emerald-700 text-white border-emerald-700'],
  ['absent', 'A', 'bg-red-600 text-white border-red-600'],
  ['excused', 'E', 'bg-amber-600 text-white border-amber-600'],
]
const tone: Record<St, string> = {
  present: 'border-emerald-200 bg-emerald-50/50',
  absent: 'border-red-200 bg-red-50/50',
  excused: 'border-amber-200 bg-amber-50/60',
}

async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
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
  const [query, setQuery] = useState('')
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

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const load = () =>
    api(`/sessions/${id}`)
      .then(x => {
        setD(x)
        setRec(
          Object.fromEntries(
            x.students.map((s: Stu) => [
              s.enrollment_id,
              {
                status: s.status ?? (s.on_leave ? 'excused' : 'present'),
                reason: s.reason ?? (s.on_leave ? 'Approved leave' : ''),
              },
            ]),
          ),
        )
        setTopic(x.status === 'conducted' || x.status === 'substituted' ? x.topic ?? '' : '')
        setKind(x.kind)
        setOldUrl('')
        if (x.has_photo) api(`/sessions/${id}/photo`).then(r => setOldUrl(r.url)).catch(() => {})
      })
      .catch(e => setErr(e.message))

  useEffect(() => {
    void load()
  }, [id])

  useEffect(() => {
    if (canManage) {
      api('/users')
        .then((u: any[]) => setTeachers(u.filter(x => x.role === 'teacher' || x.role === 'hod')))
        .catch(() => {})
    }
  }, [canManage])

  const act = async (fn: () => Promise<any>, ok: string) => {
    setErr('')
    setMsg('')
    try {
      await fn()
      setMsg(ok)
      await load()
    } catch (e: any) {
      setErr(e.message)
    }
  }

  const pick = async (f?: File) => {
    if (!f) return
    setErr('')
    try {
      const s = await shrink(f)
      if (preview) URL.revokeObjectURL(preview)
      setPhoto(s)
      setPreview(URL.createObjectURL(s))
    } catch {
      setErr('Could not read that image')
    }
  }

  const visibleStudents = useMemo(() => {
    const list: Stu[] = d?.students ?? []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter(s => s.name.toLowerCase().includes(q) || s.roll_no.toLowerCase().includes(q))
  }, [d?.students, query])

  if (!d) {
    return err ? (
      <ErrorState message={err} />
    ) : (
      <Card className="space-y-3 p-5">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="h-48 w-full" />
      </Card>
    )
  }

  const count = (k: St) => Object.values(rec).filter(r => r.status === k).length
  const closed = d.status === 'cancelled' || d.status === 'missed'
  const setAll = (status: St) =>
    setRec(Object.fromEntries(Object.keys(rec).map(k => [k, { status, reason: '' }])))
  const setOne = (eid: number, patch: Partial<Rec>) =>
    setRec({ ...rec, [eid]: { ...rec[eid], ...patch } })

  const save = async () => {
    setErr('')
    setMsg('')
    const bad = d.students.find(
      (s: Stu) => rec[s.enrollment_id].status === 'excused' && rec[s.enrollment_id].reason.trim().length < 3,
    )
    if (bad) return setErr(`Write a reason for ${bad.name} (excused)`)
    if (!photo && !d.has_photo) return setErr('Attach a photo of the class before submitting')
    setBusy(true)
    try {
      const photo_key = photo ? (await putFile(`/sessions/${id}/photo-url`, photo)).key : null
      const records = Object.fromEntries(
        Object.entries(rec).map(([k, v]) => [
          k,
          { status: v.status, reason: v.status === 'excused' ? v.reason.trim() : null },
        ]),
      )
      await api(`/sessions/${id}/attendance`, { method: 'PUT', body: { topic, kind, records, photo_key } })
      setPhoto(null)
      setPreview('')
      setMsg('Saved')
      await load()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const selectCls = 'min-h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink'

  return (
    <div className="space-y-4">
      <Link to="/sessions" className="inline-block text-sm font-medium text-accent hover:underline">
        ← Back to classes
      </Link>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold text-ink">
            {d.subject} · Batch {d.batch_no} · {prof(d.phase)} Prof
          </h1>
          <Badge s={d.status} />
        </div>
        <p className="mt-1 text-sm text-ink-muted tabular-nums">
          {d.date} · {hm(d.start_time)} – {hm(d.end_time)} · {d.kind}
          {d.group !== 'all' && ` · Group ${d.group}`}
        </p>
        <p className="mt-0.5 text-xs text-ink-subtle">
          Scheduled: {d.teachers.join(', ') || '—'}
          {d.taken_by && ` · Taken by: ${d.taken_by}`}
        </p>
        {closed && d.topic && <p className="mt-2 text-sm text-ink">Reason: {d.topic}</p>}
      </Card>

      {canManage && (
        <Card className="flex flex-wrap items-center gap-2 p-3.5 text-sm">
          <span className="font-medium text-ink">Manage</span>
          <select className={selectCls} value={sub} onChange={e => setSub(e.target.value)}>
            <option value="">Substitute teacher…</option>
            {teachers.map(t => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Button
            className="min-h-9 text-xs"
            disabled={!sub}
            onClick={() =>
              act(
                () => api(`/sessions/${id}/substitute`, { body: { teacher_id: Number(sub) } }),
                'Substitute assigned',
              )
            }
          >
            Assign
          </Button>
          <span className="mx-1 text-line-strong">|</span>
          <select className={selectCls} value={st} onChange={e => setSt(e.target.value)}>
            <option value="cancelled">Cancelled</option>
            <option value="missed">Missed</option>
            <option value="scheduled">Reopen</option>
          </select>
          <Input
            placeholder="Reason (holiday, teacher absent…)"
            value={reason}
            onChange={e => setReason(e.target.value)}
            className="w-60"
          />
          <Button
            className="min-h-9 text-xs"
            onClick={() =>
              act(
                () => api(`/sessions/${id}/status`, { body: { status: st, reason } }),
                'Status updated',
              )
            }
          >
            Apply
          </Button>
        </Card>
      )}

      {!closed && (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
              <span className="font-semibold text-ink">
                P {count('present')} · A {count('absent')} · E {count('excused')}
              </span>
              {canMark && (
                <>
                  <Button className="min-h-8 px-2.5 text-xs" onClick={() => setAll('present')}>
                    All present
                  </Button>
                  <Button className="min-h-8 px-2.5 text-xs" onClick={() => setAll('absent')}>
                    All absent
                  </Button>
                </>
              )}
            </div>
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search roll or name..."
              className="h-9 w-52 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink"
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {visibleStudents.map(s => {
              const r = rec[s.enrollment_id]
              return (
                <div
                  key={s.enrollment_id}
                  className={`rounded-md border p-2.5 text-sm ${tone[r.status]}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs text-ink-muted">{s.roll_no}</span>{' '}
                      <span className="font-medium text-ink">{s.name}</span>
                      {s.on_leave && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                          on leave
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {OPT.map(([k, l, c]) => (
                        <button
                          key={k}
                          type="button"
                          disabled={!canMark}
                          onClick={() => setOne(s.enrollment_id, { status: k })}
                          className={`h-8 w-8 rounded border text-xs font-semibold transition-colors ${
                            r.status === k ? c : 'border-line-strong bg-surface text-ink-muted'
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                  {r.status === 'excused' && (
                    <input
                      className="mt-2 w-full rounded-md border border-line-strong bg-surface px-2 py-1 text-xs text-ink"
                      placeholder="Reason (required)"
                      disabled={!canMark}
                      value={r.reason}
                      onChange={e => setOne(s.enrollment_id, { reason: e.target.value })}
                    />
                  )}
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
            <span className="font-medium text-ink">
              Class photo{canMark && ' (required)'}
            </span>
            {canMark && (
              <>
                <label className="cursor-pointer rounded-md border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle">
                  Take photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={e => {
                      void pick(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
                <label className="cursor-pointer rounded-md border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-subtle">
                  Choose image
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={e => {
                      void pick(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
              </>
            )}
            {preview || oldUrl ? (
              <img src={preview || oldUrl} alt="Class" className="h-24 rounded-md border border-line" />
            ) : (
              <span className="text-xs text-ink-subtle">No photo yet</span>
            )}
          </div>

          {canMark && (
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
                value={kind}
                onChange={e => setKind(e.target.value)}
                title="Lecture type"
              >
                <option value="theory">Theory</option>
                <option value="practical">Practical</option>
                <option value="activity">Activity</option>
              </select>
              <Input
                placeholder="Topic covered (required)"
                value={topic}
                onChange={e => setTopic(e.target.value)}
                className="min-w-64 flex-1"
              />
              <Button variant="primary" loading={busy} onClick={() => void save()}>
                {busy ? 'Saving…' : 'Save attendance'}
              </Button>
            </div>
          )}
        </Card>
      )}

      {msg && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
        >
          {msg}
        </div>
      )}
      {err && <ErrorState message={err} />}
    </div>
  )
}