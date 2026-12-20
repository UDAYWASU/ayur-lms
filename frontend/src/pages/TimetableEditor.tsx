import { useEffect, useMemo, useState } from 'react'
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

const addMinutes = (time: string, mins: number) => {
  const [h, m] = time.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return time
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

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
  onSaved: (keepOpenForNext?: boolean) => void
}) {
  const [f, setF] = useState(init)
  const [teacherSearch, setTeacherSearch] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<'save' | 'saveNext' | 'delete' | null>(null)
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        void save(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const phaseSubjects = useMemo(
    () => subjects.filter(s => s.phase === phase),
    [subjects, phase],
  )

  const filteredPeople = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase()
    if (!q) return people
    return people.filter(p => p.name.toLowerCase().includes(q))
  }, [people, teacherSearch])

  const timeInvalid = f.start_time && f.end_time && f.end_time <= f.start_time

  const save = async (keepOpenForNext = false) => {
    if (timeInvalid) {
      setErr('End time must be after start time.')
      return
    }
    setErr('')
    setBusy(keepOpenForNext ? 'saveNext' : 'save')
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
      onSaved(keepOpenForNext)
      if (keepOpenForNext) {
        setF((prev: any) => ({
          ...prev,
          start_time: prev.end_time,
          end_time: addMinutes(prev.end_time, 60),
        }))
      }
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
      onSaved(false)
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
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <Card className="max-h-full w-full max-w-lg space-y-3.5 overflow-y-auto p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="slot-modal-title" className="text-base font-semibold text-ink">
            {slotId ? 'Edit slot' : 'Add slot'}
          </h2>
          <span className="text-[11px] text-ink-subtle">Ctrl/Cmd + Enter to save</span>
        </div>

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
          <div className="col-span-2 sm:col-span-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-ink-subtle">Quick duration:</span>
            {[45, 60, 90, 120].map(mins => (
              <button
                key={mins}
                type="button"
                onClick={() => set('end_time', addMinutes(f.start_time || '09:30', mins))}
                className="rounded border border-line bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-muted hover:border-line-strong hover:text-ink"
              >
                +{mins}m
              </button>
            ))}
          </div>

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
              {phaseSubjects.map(s => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          placeholder="Label (optional, e.g. Library, Sports, Hall)"
          value={f.label ?? ''}
          onChange={e => set('label', e.target.value)}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">
              Teachers ({f.teacher_ids.length} selected)
            </span>
            {f.teacher_ids.length > 0 && (
              <button
                type="button"
                onClick={() => set('teacher_ids', [])}
                className="text-[11px] text-ink-subtle hover:text-ink"
              >
                Clear selection
              </button>
            )}
          </div>
          <Input
            placeholder="Filter teachers by name..."
            value={teacherSearch}
            onChange={e => setTeacherSearch(e.target.value)}
          />
          <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-line p-2.5 text-sm">
            {filteredPeople.length === 0 && (
              <span className="text-xs text-ink-subtle">
                {people.length === 0 ? 'No teachers created yet.' : 'No matching teachers.'}
              </span>
            )}
            {filteredPeople.map(p => (
              <label key={p.id} className="flex min-h-8 cursor-pointer items-center gap-2 rounded px-1 hover:bg-surface-subtle/60">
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
                <span className="ml-auto text-[11px] uppercase text-ink-subtle">{p.role}</span>
              </label>
            ))}
          </div>
        </div>

        {timeInvalid && (
          <p className="text-xs text-amber-700">End time is earlier than or equal to start time.</p>
        )}
        {err && <p className="text-xs text-red-700">{err}</p>}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="primary" loading={busy === 'save'} onClick={() => void save(false)}>
            Save
          </Button>
          {!slotId && (
            <Button loading={busy === 'saveNext'} onClick={() => void save(true)}>
              Save &amp; add next
            </Button>
          )}
          {slotId && (
            <Button variant="danger" loading={busy === 'delete'} onClick={() => void remove()}>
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
  const [groupFilter, setGroupFilter] = useState<'all' | 'A' | 'B'>('all')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<{ init: any; slotId?: number } | null>(null)
  const [clashes, setClashes] = useState<string[] | null>(null)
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
  const activeVersion = versions.find(v => v.id === vid)
  const editable = data?.status === 'draft'

  const filteredSlots = useMemo(() => {
    const list = data?.slots ?? []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      s =>
        s.code?.toLowerCase().includes(q) ||
        s.label?.toLowerCase().includes(q) ||
        s.teachers.some(t => t.name.toLowerCase().includes(q)),
    )
  }, [data?.slots, search])

  const stats = useMemo(() => {
    const list = data?.slots ?? []
    return {
      total: list.length,
      theory: list.filter(s => s.kind === 'theory').length,
      practical: list.filter(s => s.kind === 'practical').length,
      activity: list.filter(s => s.kind === 'activity').length,
    }
  }, [data?.slots])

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
      setClashes(null)
      versionsFetch.reload()
      versionFetch.reload()
      setMsg('Published.')
    } catch (e: any) {
      if (e instanceof ApiError && e.detail?.clashes) {
        setClashes(e.detail.clashes)
      } else {
        setErr(e.message)
      }
    } finally {
      setBusyAction(null)
    }
  }

  const saved = (keepOpenForNext = false) => {
    if (!keepOpenForNext) setModal(null)
    versionFetch.reload()
    setMsg('Slot saved.')
  }

  const selectCls = 'min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink'

  return (
    <div className="space-y-5">
      <PageHeader title="Edit timetable" description="Manage draft versions, slot assignments, and publishing." />

      {metaFetch.slow && metaFetch.loading && <ColdStartNotice />}

      <Card className="space-y-3 p-4">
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
          <Button loading={busyAction === 'draft'} onClick={() => void newDraft()}>
            New draft (copy latest)
          </Button>
          {editable && (
            <>
              <Button onClick={() => setModal({ init: blank() })}>+ Add slot</Button>
              <Button variant="primary" loading={busyAction === 'publish'} onClick={() => void publish()}>
                Publish
              </Button>
            </>
          )}
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 font-medium ${
                  editable
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {activeVersion?.status ?? data.status}
              </span>
              <span className="text-ink-muted">{stats.total} slots</span>
              <span className="text-ink-subtle">·</span>
              <span className="text-ink-subtle">{stats.theory} theory</span>
              <span className="text-ink-subtle">{stats.practical} practical</span>
              <span className="text-ink-subtle">{stats.activity} activity</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-line bg-surface-subtle p-0.5">
                {(['all', 'A', 'B'] as const).map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupFilter(g)}
                    className={`rounded px-2 py-1 text-xs transition-colors ${
                      groupFilter === g ? 'bg-surface font-medium text-ink shadow-xs' : 'text-ink-muted'
                    }`}
                  >
                    {g === 'all' ? 'All groups' : `Group ${g}`}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Filter subject or teacher..."
                className="h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-line-strong focus:outline-none"
              />
            </div>
          </div>
        )}
      </Card>

      {msg && (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && <ErrorState message={err} />}

      {clashes && (
        <Card className="space-y-3 border-amber-300 bg-amber-50/70 p-4">
          <div className="text-sm font-medium text-amber-950">
            Clashes detected while publishing
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
            {clashes.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <Button variant="primary" loading={busyAction === 'publish'} onClick={() => void publish(true)}>
              Publish anyway
            </Button>
            <Button type="button" onClick={() => setClashes(null)}>
              Review slots
            </Button>
          </div>
        </Card>
      )}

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
            slots={filteredSlots}
            groupFilter={groupFilter}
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
            onDuplicateSlot={
              editable
                ? s =>
                    setModal({
                      init: {
                        weekday: (s.weekday + 1) % DAYS.length,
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