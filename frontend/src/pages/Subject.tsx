import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, download, putFile } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks/useFetch'
import {
  Badge,
  Button,
  Card,
  ColdStartNotice,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'

const selectCls = 'min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink'
const iso = (v: string) => (v ? new Date(v).toISOString() : null)
const fmt = (d: string) => new Date(d).toLocaleString()

function Materials({ oid, staff }: { oid: string; staff: boolean }) {
  const { data: rows, loading, error, slow, reload } = useFetch<any[]>(
    () => api(`/offerings/${oid}/materials`),
    [oid],
  )
  const [f, setF] = useState({ title: '', description: '', link: '' })
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const add = async () => {
    setErr('')
    setBusy(true)
    try {
      const body: any = { title: f.title, description: f.description || null }
      if (file) {
        const u = await putFile(`/offerings/${oid}/upload-url?kind=materials`, file)
        body.file_key = u.key
        body.file_name = u.name
      } else body.link = f.link
      await api(`/offerings/${oid}/materials`, { body })
      setF({ title: '', description: '', link: '' })
      setFile(null)
      reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {staff && (
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-2.5">
            <Input placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} className="w-48" />
            <Input placeholder="Description (optional)" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} className="w-56" />
            <input type="file" className="min-h-10 text-sm text-ink-muted file:mr-2 file:rounded-md file:border file:border-line-strong file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink" onChange={e => setFile(e.target.files?.[0] ?? null)} />
            <span className="pb-2 text-xs text-ink-subtle">or</span>
            <Input placeholder="https:// link" value={f.link} disabled={!!file} onChange={e => setF({ ...f, link: e.target.value })} className="w-52" />
            <Button variant="primary" loading={busy} disabled={!f.title} onClick={add}>
              {busy ? 'Uploading…' : 'Add'}
            </Button>
          </div>
        </Card>
      )}
      {slow && loading && <ColdStartNotice />}
      {err && <ErrorState message={err} />}
      {error && !loading && <ErrorState message={error} onRetry={reload} />}

      {loading ? (
        <Card className="p-4 space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      ) : !rows || rows.length === 0 ? (
        <Card><EmptyState title="No material yet" /></Card>
      ) : (
        <div className="space-y-2.5">
          {rows.map(m => (
            <Card key={m.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{m.title}</p>
                <p className="text-xs text-ink-subtle">by {m.by} · {fmt(m.created_at)}</p>
                {m.description && <p className="mt-1 text-sm text-ink-muted">{m.description}</p>}
              </div>
              <Button onClick={() => download(`/materials/${m.id}/download`)}>
                {m.link ? 'Open link' : `Download ${m.file_name}`}
              </Button>
              {staff && (
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (confirm('Delete this material?')) {
                      await api(`/materials/${m.id}`, { method: 'DELETE' }).catch(e => setErr(e.message))
                      reload()
                    }
                  }}
                >
                  Delete
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function SubRow({ s, max, onSaved }: { s: any; max: number; onSaved: () => void }) {
  const [m, setM] = useState(s.submission?.marks ?? '')
  const [r, setR] = useState(s.submission?.remarks ?? '')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const sub = s.submission

  return (
    <tr className="border-t border-line">
      <td className="px-2 py-2 tabular-nums">{s.roll_no}</td>
      <td className="px-2 py-2">{s.name}</td>
      <td className="px-2 py-2">
        {sub ? (
          <button className="text-accent underline" onClick={() => download(`/submissions/${sub.id}/download`)}>
            {sub.file_name}
          </button>
        ) : (
          <span className="text-ink-subtle">Not submitted</span>
        )}
        {sub?.late && <Badge tone="danger" className="ml-1.5">late</Badge>}
      </td>
      <td className="px-2 py-2">
        {sub && (
          <input
            type="number"
            min={0}
            max={max}
            className="w-20 rounded-md border border-line-strong bg-surface px-2 py-1 text-sm tabular-nums"
            value={m}
            onChange={e => setM(e.target.value)}
          />
        )}
      </td>
      <td className="px-2 py-2">
        {sub && (
          <input
            className="rounded-md border border-line-strong bg-surface px-2 py-1 text-sm"
            placeholder="Remarks"
            value={r}
            onChange={e => setR(e.target.value)}
          />
        )}
      </td>
      <td className="px-2 py-2">
        {sub && (
          <Button
            loading={saving}
            className="min-h-8 px-2.5 text-xs"
            onClick={async () => {
              setSaving(true)
              try {
                await api(`/submissions/${sub.id}/grade`, { body: { marks: Number(m), remarks: r || null } })
                setErr('')
                onSaved()
              } catch (e: any) {
                setErr(e.message)
              } finally {
                setSaving(false)
              }
            }}
          >
            Save
          </Button>
        )}
        {err && <span className="ml-1 text-xs text-red-700">{err}</span>}
      </td>
    </tr>
  )
}

function Assignments({ oid, staff, student }: { oid: string; staff: boolean; student: boolean }) {
  const { data: rows, loading, error, slow, reload } = useFetch<any[]>(
    () => api(`/offerings/${oid}/assignments`),
    [oid],
  )
  const [f, setF] = useState({ title: '', description: '', due: '', max: '10' })
  const [file, setFile] = useState<File | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [subs, setSubs] = useState<any[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const loadSubs = (id: number) => api(`/assignments/${id}/submissions`).then(setSubs).catch(e => setErr(e.message))

  const add = async () => {
    setErr('')
    setBusy(true)
    try {
      const body: any = { title: f.title, description: f.description || null, due_at: iso(f.due), max_marks: Number(f.max) }
      if (file) {
        const u = await putFile(`/offerings/${oid}/upload-url?kind=assignments`, file)
        body.file_key = u.key
        body.file_name = u.name
      }
      await api(`/offerings/${oid}/assignments`, { body })
      setF({ title: '', description: '', due: '', max: '10' })
      setFile(null)
      reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const submit = async (a: any, uploaded?: File) => {
    if (!uploaded) return
    setErr('')
    try {
      const u = await putFile(`/assignments/${a.id}/upload-url`, uploaded)
      await api(`/assignments/${a.id}/submit`, { body: { file_key: u.key, file_name: u.name } })
      reload()
    } catch (e: any) {
      setErr(e.message)
    }
  }

  return (
    <div className="space-y-4">
      {staff && (
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-2.5">
            <Input placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} className="w-44" />
            <Input placeholder="Instructions" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} className="w-52" />
            <Input label="Due" type="datetime-local" value={f.due} onChange={e => setF({ ...f, due: e.target.value })} className="w-auto" />
            <Input label="Max marks" type="number" value={f.max} onChange={e => setF({ ...f, max: e.target.value })} className="w-24" />
            <input type="file" className="min-h-10 text-sm text-ink-muted" onChange={e => setFile(e.target.files?.[0] ?? null)} />
            <Button variant="primary" loading={busy} disabled={!f.title || !f.due} onClick={add}>
              {busy ? 'Saving…' : 'Create'}
            </Button>
          </div>
        </Card>
      )}
      {slow && loading && <ColdStartNotice />}
      {err && <ErrorState message={err} />}
      {error && !loading && <ErrorState message={error} onRetry={reload} />}

      {loading ? (
        <Card className="p-4 space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      ) : !rows || rows.length === 0 ? (
        <Card><EmptyState title="No assignments yet" /></Card>
      ) : (
        <div className="space-y-2.5">
          {rows.map(a => (
            <Card key={a.id} className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <b className="text-sm text-ink">{a.title}</b>
                <span className="text-xs text-ink-subtle">Due {fmt(a.due_at)} · {a.max_marks} marks</span>
                {a.file_name && (
                  <Button onClick={() => download(`/assignments/${a.id}/download`)} className="min-h-8 px-2.5 text-xs">
                    {a.file_name}
                  </Button>
                )}
                {staff && (
                  <div className="ml-auto flex items-center gap-2">
                    <Button
                      className="min-h-8 px-2.5 text-xs"
                      onClick={() => {
                        if (open === a.id) setOpen(null)
                        else {
                          setOpen(a.id)
                          loadSubs(a.id)
                        }
                      }}
                    >
                      Submissions
                    </Button>
                    <Button
                      variant="danger"
                      className="min-h-8 px-2.5 text-xs"
                      onClick={async () => {
                        if (confirm('Delete this assignment?')) {
                          await api(`/assignments/${a.id}`, { method: 'DELETE' }).catch(e => setErr(e.message))
                          reload()
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </div>
              {a.description && <p className="text-sm text-ink-muted">{a.description}</p>}
              {student && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {a.submission ? (
                    <span>
                      Submitted: {a.submission.file_name}
                      {a.submission.late && <Badge tone="danger" className="ml-1.5">late</Badge>}
                    </span>
                  ) : (
                    <Badge tone="warning">Not submitted</Badge>
                  )}
                  {a.submission?.marks != null ? (
                    <b className="tabular-nums">
                      Marks: {a.submission.marks} / {a.max_marks}
                      {a.submission.remarks && ` · ${a.submission.remarks}`}
                    </b>
                  ) : (
                    <label className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-line-strong px-3 text-xs font-medium hover:bg-surface-subtle">
                      {a.submission ? 'Replace file' : 'Upload'}
                      <input type="file" hidden onChange={e => { submit(a, e.target.files?.[0]); e.target.value = '' }} />
                    </label>
                  )}
                </div>
              )}
              {open === a.id && (
                <div className="overflow-x-auto pt-2">
                  <table className="min-w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-surface-subtle text-left text-xs text-ink-muted">
                        <th className="px-2 py-2">Roll</th>
                        <th className="px-2 py-2">Name</th>
                        <th className="px-2 py-2">File</th>
                        <th className="px-2 py-2">Marks</th>
                        <th className="px-2 py-2">Remarks</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {subs.map(s => (
                        <SubRow key={s.roll_no + (s.submission?.marks ?? '')} s={s} max={a.max_marks} onSaved={() => loadSubs(a.id)} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function Tests({ oid, staff, student }: { oid: string; staff: boolean; student: boolean }) {
  const blank = { title: '', kind: 'written', test_type: 'periodical', max_marks: '20', held_on: '', duration_min: '30', opens_at: '', closes_at: '' }
  const { data: rows, loading, error, slow, reload } = useFetch<any[]>(() => api(`/offerings/${oid}/tests`), [oid])
  const [f, setF] = useState(blank)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const mcq = f.kind === 'mcq'

  const add = async () => {
    setErr('')
    setBusy(true)
    try {
      await api(`/offerings/${oid}/tests`, {
        body: {
          title: f.title,
          kind: f.kind,
          test_type: f.test_type,
          max_marks: mcq ? 0 : Number(f.max_marks),
          held_on: f.held_on || null,
          duration_min: mcq ? Number(f.duration_min) : null,
          opens_at: mcq ? iso(f.opens_at) : null,
          closes_at: mcq ? iso(f.closes_at) : null,
        },
      })
      setF(blank)
      reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const nowMs = Date.now()

  return (
    <div className="space-y-4">
      {staff && (
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-2.5">
            <Input placeholder="Test title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} className="w-48" />
            <select className={selectCls} value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}>
              <option value="written">Written</option>
              <option value="mcq">MCQ (online)</option>
            </select>
            <select className={selectCls} value={f.test_type} onChange={e => setF({ ...f, test_type: e.target.value })}>
              <option value="periodical">Periodical assessment</option>
              <option value="term_test">Term test</option>
              <option value="other">Other</option>
            </select>
            {!mcq ? (
              <>
                <Input label="Max marks" type="number" value={f.max_marks} onChange={e => setF({ ...f, max_marks: e.target.value })} className="w-24" />
                <Input label="Held on" type="date" value={f.held_on} onChange={e => setF({ ...f, held_on: e.target.value })} className="w-auto" />
              </>
            ) : (
              <>
                <Input label="Minutes" type="number" value={f.duration_min} onChange={e => setF({ ...f, duration_min: e.target.value })} className="w-24" />
                <Input label="Opens" type="datetime-local" value={f.opens_at} onChange={e => setF({ ...f, opens_at: e.target.value })} className="w-auto" />
                <Input label="Closes" type="datetime-local" value={f.closes_at} onChange={e => setF({ ...f, closes_at: e.target.value })} className="w-auto" />
              </>
            )}
            <Button variant="primary" loading={busy} disabled={!f.title} onClick={add}>
              Create
            </Button>
          </div>
        </Card>
      )}
      {slow && loading && <ColdStartNotice />}
      {err && <ErrorState message={err} />}
      {error && !loading && <ErrorState message={error} onRetry={reload} />}

      {loading ? (
        <Card className="p-4 space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      ) : !rows || rows.length === 0 ? (
        <Card><EmptyState title="No tests yet" /></Card>
      ) : (
        <div className="space-y-2.5">
          {rows.map(t => (
            <Card key={t.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-sm text-ink">{t.title}</b>
                  {staff && (
                    <Badge tone={t.published ? 'success' : 'neutral'}>
                      {t.published ? 'Published' : 'Draft'}
                    </Badge>
                  )}
                  {staff && t.results_released && <Badge tone="success">Results released</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-ink-subtle">
                  {t.kind === 'mcq' ? 'MCQ' : 'Written'} · {t.test_type.replace('_', ' ')} · {t.max_marks} marks
                  {t.kind === 'mcq' && ` · ${t.duration_min} min · ${fmt(t.opens_at)} → ${fmt(t.closes_at)}`}
                </p>
              </div>
              {!student && (
                <Link className="text-sm font-medium text-accent hover:underline" to={`/subjects/${oid}/tests/${t.id}`}>
                  {staff ? 'Manage' : 'View results'}
                </Link>
              )}
              {student && t.kind === 'mcq' && (
                t.my_status === 'submitted' ? (
                  <Badge tone="success">Submitted</Badge>
                ) : nowMs < new Date(t.opens_at).getTime() ? (
                  <span className="text-xs text-ink-subtle">Not open yet</span>
                ) : nowMs > new Date(t.closes_at).getTime() && !t.my_status ? (
                  <Badge tone="danger">Closed</Badge>
                ) : (
                  <Link
                    className="inline-flex min-h-9 items-center rounded-md bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover"
                    to={`/subjects/${oid}/tests/${t.id}/take`}
                  >
                    {t.my_status === 'in_progress' ? 'Continue' : 'Start'}
                  </Link>
                )
              )}
              {student && t.kind === 'written' && (
                <span className="text-xs text-ink-subtle">Marks appear in My results once released</span>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Subject() {
  const { oid } = useParams() as { oid: string }
  const { session } = useAuth()
  const role = session!.role
  const staff = ['super_admin', 'hod', 'teacher'].includes(role)
  const [tab, setTab] = useState<'materials' | 'assignments' | 'tests'>('materials')
  const offerings = useFetch<any[]>(() => api('/my-offerings'), [])
  const info = offerings.data?.find(o => o.id === Number(oid))

  return (
    <div className="space-y-5">
      <div>
        <Link to="/subjects" className="text-sm font-medium text-accent hover:underline">
          ← All subjects
        </Link>
      </div>
      <PageHeader
        title={info ? `${info.subject} · ${info.subject_name} · Batch ${info.batch_no}` : 'Subject'}
      />
      <div className="flex flex-wrap gap-1 border-b border-line pb-2">
        {(
          [
            ['materials', 'Study material'],
            ['assignments', 'Assignments'],
            ['tests', 'Tests'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`min-h-10 rounded-md px-3.5 text-sm font-medium transition-colors ${
              tab === k ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
            }`}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'materials' && <Materials oid={oid} staff={staff} />}
      {tab === 'assignments' && <Assignments oid={oid} staff={staff} student={role === 'student'} />}
      {tab === 'tests' && <Tests oid={oid} staff={staff} student={role === 'student'} />}
    </div>
  )
}