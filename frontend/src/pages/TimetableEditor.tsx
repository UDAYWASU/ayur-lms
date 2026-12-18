import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import { DAYS, Grid, termLabel, type SlotT, type Term } from '../components/Grid'

type Ver = { id: number; effective_from: string; status: string }
type Subject = { id: number; code: string; phase: number }
type Person = { id: number; name: string; role: string }
const today = () => new Date().toISOString().slice(0, 10)

function SlotModal({ init, slotId, vid, phase, subjects, people, onClose, onSaved }: {
  init: any; slotId?: number; vid: number; phase: number
  subjects: Subject[]; people: Person[]; onClose: () => void; onSaved: () => void
}) {
  const [f, setF] = useState(init)
  const [err, setErr] = useState('')
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }))
  const save = async () => {
    const body = { weekday: Number(f.weekday), start_time: f.start_time, end_time: f.end_time, kind: f.kind,
      batch_group: f.batch_group, subject_id: f.subject_id ? Number(f.subject_id) : null,
      label: f.label || null, teacher_ids: f.teacher_ids }
    try {
      if (slotId) await api(`/slots/${slotId}`, { method: 'PUT', body })
      else await api(`/versions/${vid}/slots`, { body })
      onSaved()
    } catch (e: any) { setErr(e.message) }
  }
  const remove = async () => {
    try { await api(`/slots/${slotId}`, { method: 'DELETE' }); onSaved() } catch (e: any) { setErr(e.message) }
  }
  const cls = 'w-full rounded border p-1'
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-full w-full max-w-md space-y-2 overflow-y-auto rounded bg-white p-4">
        <h2 className="font-bold">{slotId ? 'Edit slot' : 'Add slot'}</h2>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <label>Day<select className={cls} value={f.weekday} onChange={e => set('weekday', e.target.value)}>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
          <label>Start (24h)<input type="time" className={cls} value={f.start_time} onChange={e => set('start_time', e.target.value)} /></label>
          <label>End (24h)<input type="time" className={cls} value={f.end_time} onChange={e => set('end_time', e.target.value)} /></label>
          <label>Type<select className={cls} value={f.kind} onChange={e => set('kind', e.target.value)}>
            <option value="theory">Theory</option><option value="practical">Practical</option><option value="activity">Activity</option></select></label>
          <label>Group<select className={cls} value={f.batch_group} onChange={e => set('batch_group', e.target.value)}>
            <option value="all">All</option><option value="A">A</option><option value="B">B</option></select></label>
          <label>Subject<select className={cls} value={f.subject_id ?? ''} onChange={e => set('subject_id', e.target.value)}>
            <option value="">— none —</option>
            {subjects.filter(s => s.phase === phase).map(s => <option key={s.id} value={s.id}>{s.code}</option>)}</select></label>
        </div>
        <input className={cls} placeholder="Label (only if no subject, e.g. Library, Sports)" value={f.label ?? ''} onChange={e => set('label', e.target.value)} />
        <div className="text-sm font-medium">Teachers</div>
        <div className="max-h-36 overflow-y-auto rounded border p-2 text-sm">
          {people.length === 0 && <span className="text-gray-500">No teachers created yet.</span>}
          {people.map(p => (
            <label key={p.id} className="flex items-center gap-2">
              <input type="checkbox" checked={f.teacher_ids.includes(p.id)}
                onChange={e => set('teacher_ids', e.target.checked ? [...f.teacher_ids, p.id] : f.teacher_ids.filter((i: number) => i !== p.id))} />
              {p.name}
            </label>
          ))}
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button onClick={save} className="rounded bg-emerald-700 px-3 py-1 text-white">Save</button>
          {slotId && <button onClick={remove} className="rounded bg-red-600 px-3 py-1 text-white">Delete</button>}
          <button onClick={onClose} className="ml-auto rounded border px-3 py-1">Cancel</button>
        </div>
      </div>
    </div>
  )
}

export default function TimetableEditor() {
  const [terms, setTerms] = useState<Term[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [termId, setTermId] = useState<number>()
  const [versions, setVersions] = useState<Ver[]>([])
  const [vid, setVid] = useState<number>()
  const [data, setData] = useState<{ status: string; slots: SlotT[] } | null>(null)
  const [from, setFrom] = useState(today())
  const [modal, setModal] = useState<{ init: any; slotId?: number } | null>(null)
  const [msg, setMsg] = useState('')

  const loadVersions = async (tid: number, pick?: number) => {
    const v: Ver[] = await api(`/terms/${tid}/versions`)
    setVersions(v)
    setVid(pick ?? v.find(x => x.status === 'draft')?.id ?? v[0]?.id)
  }
const loadData = (id?: number) =>
  id
    ? api(`/versions/${id}`).then(setData)
    : Promise.resolve(setData(null))

  useEffect(() => {
    api('/terms').then((t: Term[]) => { setTerms(t); setTermId(t[0]?.id) })
    api('/subjects').then(setSubjects)
    api('/users').then((u: Person[]) => setPeople(u.filter(x => x.role === 'teacher' || x.role === 'hod')))
  }, [])
  useEffect(() => { if (termId) loadVersions(termId).catch(e => setMsg(e.message)) }, [termId])
  useEffect(() => { loadData(vid).catch(e => setMsg(e.message)) }, [vid])

  const term = terms.find(t => t.id === termId)
  const editable = data?.status === 'draft'
  const blank = (d = 0, a = '09:30', b = '10:30') => ({ weekday: d, start_time: a, end_time: b, kind: 'theory',
    batch_group: 'all', subject_id: null, label: '', teacher_ids: [] as number[] })

  const newDraft = async () => {
    try {
      const r = await api('/versions', { body: { term_id: termId, effective_from: from, copy_from: versions[0]?.id ?? null } })
      await loadVersions(termId!, r.id)
      setMsg('Draft created (copied from the latest version). Edit it, then publish.')
    } catch (e: any) { setMsg(e.message) }
  }
  const publish = async (force = false): Promise<void> => {
    try {
      await api(`/versions/${vid}/publish?force=${force}`, { method: 'POST' })
      await loadVersions(termId!, vid)
      await loadData(vid)
      setMsg('Published.')
    } catch (e: any) {
      if (e instanceof ApiError && e.detail?.clashes) {
        if (confirm(`Clashes found:\n\n${e.detail.clashes.join('\n')}\n\nPublish anyway?`)) return publish(true)
      } else setMsg(e.message)
    }
  }
  const saved = () => { setModal(null); loadData(vid) }

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Edit timetable</h1>
      <div className="flex flex-wrap items-center gap-2 rounded bg-white p-3 shadow">
        <select className="rounded border p-1" value={termId ?? ''} onChange={e => setTermId(Number(e.target.value))}>
          {terms.map(t => <option key={t.id} value={t.id}>{termLabel(t)}</option>)}</select>
        <select className="rounded border p-1" value={vid ?? ''} onChange={e => setVid(Number(e.target.value))}>
          {versions.map(v => <option key={v.id} value={v.id}>#{v.id} · from {v.effective_from} · {v.status}</option>)}</select>
        <span className="ml-4 text-sm">Effective from</span>
        <input type="date" className="rounded border p-1" value={from} onChange={e => setFrom(e.target.value)} />
        <button onClick={newDraft} className="rounded border px-3 py-1 hover:bg-gray-50">New draft (copy latest)</button>
        {editable && <>
          <button onClick={() => setModal({ init: blank() })} className="rounded bg-sky-600 px-3 py-1 text-white">+ Add slot</button>
          <button onClick={() => publish()} className="rounded bg-emerald-700 px-3 py-1 text-white">Publish</button>
        </>}
      </div>
      {msg && <p className="text-sm text-gray-700">{msg}</p>}
      {data && !editable && <p className="text-sm text-amber-700">This version is published and read-only. Create a new draft to change it.</p>}
      {data && <Grid slots={data.slots}
        onCell={editable ? (d, a, b) => setModal({ init: blank(d, a, b) }) : undefined}
        onSlot={editable ? s => setModal({ slotId: s.id, init: { weekday: s.weekday, start_time: s.start_time.slice(0, 5),
          end_time: s.end_time.slice(0, 5), kind: s.kind, batch_group: s.batch_group, subject_id: s.subject_id,
          label: s.label ?? '', teacher_ids: s.teachers.map(t => t.id) } }) : undefined} />}
      {modal && term && vid && <SlotModal {...modal} vid={vid} phase={term.phase} subjects={subjects} people={people}
        onClose={() => setModal(null)} onSaved={saved} />}
    </div>
  )
}