import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import { DAYS, Grid, termLabel, type SlotT, type Term } from '../components/Grid'
import { useFetch } from '../hooks/useFetch'
import {
  Button,
  Card,
  ColdStartNotice,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'

type Ver = { id: number; effective_from: string; status: string }
type Subject = { id: number; code: string; phase: number }
type Person = { id: number; name: string; role: string }
const today = () => new Date().toISOString().slice(0, 10)

function SlotModal({
  init,
  slotId,
  vid,
  phase,
  subjects,
  people,
  onClose,
  onSaved,
}: {
  init: any
  slotId?: number
  vid: number
  phase: number
  subjects: Subject[]
  people: Person[]
  onClose: () => void
  onSaved: () => void
}) {
  const [f, setF] = useState(init)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const save = async () => {
    setErr('')
    setBusy('save')
    const body = {
      weekday: Number(f.weekday),
      start_time: f.start_time,
      end_time: f.end_time,
      kind: f.kind,
      batch_group: f.batch_group,
      subject_id: f.subject_id ? Number(f.subject_id) : null,
      label: f.label || null,
      teacher_ids: f.teacher_ids,
    }
    try {
      if (slotId) await api(`/slots/${slotId}`, { method: 'PUT', body })
      else await api(`/versions/${vid}/slots`, { body })
      onSaved()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    setErr('')
    setBusy('delete')
    try {
      await api(`/slots/${slotId}`, { method: 'DELETE' })
      onSaved()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(null)
    }
  }

  const selectCls = 'min-h-10 w-full rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slot-modal-title"
    >
      <Card className="max-h-full w-full max-w-md space-y-3.5 overflow-y-auto p-5">
        <h2 id="slot-modal-title" className="text-base font-semibold text-ink">
          {slotId ? 'Edit slot' : 'Add slot'}
        </h2>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink-muted">Day</label>
            <select className={selectCls} value={f.weekday} onChange={e => set('weekday', e.target.value)}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Start (24h)"
            type="time"
            value={f.start_time}
            onChange={e => set('start_time', e.target.value)}
          />
          <Input
            label="End (24h)"
            type="time"
            value={f.end_time}
            onChange={e => set('end_time', e.target.value)}
          />
          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink-muted">Type</label>
            <select className={selectCls} value={f.kind} onChange={e => set('kind', e.target.value)}>
              <option value="theory">Theory</option>
              <option value="practical">Practical</option>
              <option value="activity">Activity</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink-muted">Group</label>
            <select className={selectCls} value={f.batch_group} onChange={e => set('batch_group', e.target.value)}>
              <option value="all">All</option>
              <option value="A">A</option>
              <option value="B">B</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-ink-muted">Subject</label>
            <select className={selectCls} value={f.subject_id ?? ''} onChange={e => set('subject_id', e.target.value)}>
              <option value="">— none —</option>
              {subjects
                .filter(s => s.phase === phase)
                .map(s => (
                  <option key={s.id} value={s.id}>
                    {s.code}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <Input
          placeholder="Label (only if no subject, e.g. Library, Sports)"
          value={f.label ?? ''}
          onChange={e => set('label', e.target.value)}
        />

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-ink-muted">Teachers</span>
          <div className="max-h-36 overflow-y-auto rounded-md border border-line p-2.5 text-sm space-y-1">
            {people.length === 0 && <span className="text-xs text-ink-subtle">No teachers created yet.</span>}
            {people.map(p => (
              <label key={p.id} className="flex min-h-8 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.teacher_ids.includes(p.id)}
                  onChange={e =>
                    set(
                      'teacher_ids',
                      e.target.checked
                        ? [...f.teacher_ids, p.id]
                        : f.teacher_ids.filter((i: number) => i !== p.id),
                    )
                  }
                  className="accent-accent"
                />
                <span>{p.name}</span>
              </label>
            ))}
          </div>
        </div>

        {err && <p className="text-xs text-red-700">{err}</p>}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="primary" loading={busy === 'save'} onClick={save}>
            Save
          </Button>
          {slotId && (
            <Button variant="danger" loading={busy === 'delete'} onClick={remove}>
              Delete
            </Button>
          )}
          <Button type="button" onClick={onClose} className="ml-auto">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  )
}

export default function TimetableEditor() {
  const metaFetch = useFetch<{ terms: Term[]; subjects: Subject[]; people: Person[] }>(async () => {
    const [terms, subjects, users] = await Promise.all([
      api('/terms') as Promise<Term[]>,
      api('/subjects') as Promise<Subject[]>,
      api('/users') as Promise<Person[]>,
    ])
    return {
      terms,
      subjects,
      people: users.filter(x => x.role === 'teacher' || x.role === 'hod'),
    }
  }, [])

  const [termId, setTermId] = useState<number>()
  const [vid, setVid] = useState<number>()
  const [from, setFrom] = useState(today())
  const [modal, setModal] = useState<{ init: any; slotId?: number } | null>(null)
  const [busyAction, setBusyAction] = useState<'draft' | 'publish' | null>(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (metaFetch.data?.terms.length && termId === undefined) {
      setTermId(metaFetch.data.terms[0].id)
    }
  }, [metaFetch.data, termId])

  const versionsFetch = useFetch<Ver[]>(() => api(`/terms/${termId}/versions`), [termId], {
    enabled: termId !== undefined,
  })
  const versions = versionsFetch.data ?? []

  useEffect(() => {
    if (!versionsFetch.data) return
    const next = versionsFetch.data.find(x => x.status === 'draft')?.id ?? versionsFetch.data[0]?.id
    setVid(next)
  }, [versionsFetch.data])

  const versionFetch = useFetch<{ status: string; slots: SlotT[] }>(
    () => api(`/versions/${vid}`),
    [vid],
    { enabled: vid !== undefined },
  )
  const data = versionFetch.data ?? null

  const terms = metaFetch.data?.terms ?? []
  const subjects = metaFetch.data?.subjects ?? []
  const people = metaFetch.data?.people ?? []
  const term = terms.find(t => t.id === termId)
  const editable = data?.status === 'draft'
  const blank = (d = 0, a = '09:30', b = '10:30') => ({
    weekday: d,
    start_time: a,
    end_time: b,
    kind: 'theory',
    batch_group: 'all',
    subject_id: null,
    label: '',
    teacher_ids: [] as number[],
  })

  const newDraft = async () => {
    if (!termId) return
    setErr('')
    setMsg('')
    setBusyAction('draft')
    try {
      const r = await api('/versions', {
        body: { term_id: termId, effective_from: from, copy_from: versions[0]?.id ?? null },
      })
      versionsFetch.reload()
      setVid(r.id)
      setMsg('Draft created (copied from the latest version). Edit it, then publish.')
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusyAction(null)
    }
  }

  const publish = async (force = false): Promise<void> => {
    if (!vid) return
    setErr('')
    setMsg('')
    setBusyAction('publish')
    try {
      await api(`/versions/${vid}/publish?force=${force}`, { method: 'POST' })
      versionsFetch.reload()
      versionFetch.reload()
      setMsg('Published.')
    } catch (e: any) {
      if (e instanceof ApiError && e.detail?.clashes) {
        if (confirm(`Clashes found:\n\n${e.detail.clashes.join('\n')}\n\nPublish anyway?`)) {
          setBusyAction(null)
          return publish(true)
        }
      } else {
        setErr(e.message)
      }
    } finally {
      setBusyAction(null)
    }
  }

  const saved = () => {
    setModal(null)
    versionFetch.reload()
  }

  const selectCls = 'min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink'

  return (
    <div className="space-y-5">
      <PageHeader title="Edit timetable" description="Manage draft versions, slot assignments, and publishing." />

      {metaFetch.slow && metaFetch.loading && <ColdStartNotice />}

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <select className={selectCls} value={termId ?? ''} onChange={e => setTermId(Number(e.target.value))}>
            {terms.map(t => (
              <option key={t.id} value={t.id}>
                {termLabel(t)}
              </option>
            ))}
          </select>
          <select className={selectCls} value={vid ?? ''} onChange={e => setVid(Number(e.target.value))}>
            {versions.map(v => (
              <option key={v.id} value={v.id}>
                #{v.id} · from {v.effective_from} · {v.status}
              </option>
            ))}
          </select>
          <Input label="Effective from" type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-auto" />
          <Button loading={busyAction === 'draft'} onClick={newDraft}>
            New draft (copy latest)
          </Button>
          {editable && (
            <>
              <Button onClick={() => setModal({ init: blank() })}>+ Add slot</Button>
              <Button variant="primary" loading={busyAction === 'publish'} onClick={() => publish()}>
                Publish
              </Button>
            </>
          )}
        </div>
      </Card>

      {msg && (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && <ErrorState message={err} />}
      {data && !editable && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          This version is published and read-only. Create a new draft to change it.
        </div>
      )}

      {versionFetch.loading && !data ? (
        <Card className="p-5">
          <Skeleton className="h-72 w-full" />
        </Card>
      ) : (
        data && (
          <Grid
            slots={data.slots}
            onCell={editable ? (d, a, b) => setModal({ init: blank(d, a, b) }) : undefined}
            onSlot={
              editable
                ? s =>
                    setModal({
                      slotId: s.id,
                      init: {
                        weekday: s.weekday,
                        start_time: s.start_time.slice(0, 5),
                        end_time: s.end_time.slice(0, 5),
                        kind: s.kind,
                        batch_group: s.batch_group,
                        subject_id: s.subject_id,
                        label: s.label ?? '',
                        teacher_ids: s.teachers.map(t => t.id),
                      },
                    })
                : undefined
            }
          />
        )
      )}

      {modal && term && vid && (
        <SlotModal
          {...modal}
          vid={vid}
          phase={term.phase}
          subjects={subjects}
          people={people}
          onClose={() => setModal(null)}
          onSaved={saved}
        />
      )}
    </div>
  )
}