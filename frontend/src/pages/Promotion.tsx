import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'

type Stu = { enrollment_id: number; student_id: number; login_id: string; name: string; roll_no: string; group: string; status: string }
type Sub = { id: number; code: string; phase: number }
const cls = 'rounded border p-1 text-sm'

function Detained({ s, terms, phase, onDone }: { s: Stu; terms: Term[]; phase: number; onDone: () => void }) {
  const [hist, setHist] = useState<any>(null)
  const [tgt, setTgt] = useState('')
  const [roll, setRoll] = useState('')
  const [grp, setGrp] = useState('A')
  const [msg, setMsg] = useState('')
  const loadHist = () => api(`/students/${s.student_id}/history`).then(setHist)
  const run = async (fn: () => Promise<any>, ok: string) => {
    try { await fn(); setMsg(ok); onDone(); loadHist() } catch (e: any) { setMsg(e.message) }
  }
  const options = terms.filter(t => t.is_active && (t.phase === phase || t.phase === phase + 1))
  return (
    <div className="space-y-1 border-t py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <b>{s.roll_no} · {s.name}</b>
        <button className="underline" onClick={loadHist}>Backlogs</button>
        {phase === 3 && <button className="underline" onClick={() => run(() => api(`/enrollments/${s.enrollment_id}/mark-passed`, { method: 'POST' }), 'Marked passed')}>Mark passed</button>}
        <select className={cls} value={tgt} onChange={e => setTgt(e.target.value)}>
          <option value="">Place into…</option>{options.map(t => <option key={t.id} value={t.id}>{termLabel(t)}</option>)}</select>
        <input className={`${cls} w-28`} placeholder="Roll no." value={roll} onChange={e => setRoll(e.target.value)} />
        <select className={cls} value={grp} onChange={e => setGrp(e.target.value)}><option>A</option><option>B</option><option value="all">All</option></select>
        <button className="rounded bg-emerald-700 px-2 py-1 text-white disabled:opacity-40" disabled={!tgt || !roll}
          onClick={() => run(() => api(`/terms/${tgt}/place`, { body: { login_id: s.login_id, roll_no: roll, group: grp } }), 'Placed')}>Place</button>
        {msg && <span className="text-xs text-gray-600">{msg}</span>}
      </div>
      {hist?.backlogs.map((b: any) => (
        <div key={b.id} className="ml-4 text-xs">
          {b.subject}: {b.cleared ? 'cleared' : <>pending <button className="underline" onClick={() =>
            run(() => api(`/backlogs/${b.id}/clear`, { method: 'POST' }), 'Backlog cleared')}>Mark cleared</button></>}
        </div>))}
    </div>
  )
}

export default function Promotion() {
  const [terms, setTerms] = useState<Term[]>([])
  const [subjects, setSubjects] = useState<Sub[]>([])
  const [srcId, setSrcId] = useState<number>()
  const [tgtId, setTgtId] = useState<number | ''>('')
  const [students, setStudents] = useState<Stu[]>([])
  const [fails, setFails] = useState<Record<number, number[]>>({})
  const [rolls, setRolls] = useState<Record<number, string>>({})
  const [groups, setGroups] = useState<Record<number, string>>({})
  const [prefix, setPrefix] = useState('')
  const [start, setStart] = useState('1')
  const [close, setClose] = useState(true)
  const [summary, setSummary] = useState<any>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const src = terms.find(t => t.id === srcId)
  const targets = terms.filter(t => src && t.batch_no === src.batch_no && t.phase === src.phase + 1)
  const active = useMemo(() => students.filter(s => s.status === 'active'), [students])
  const detained = students.filter(s => s.status === 'detained')
  const phaseSubs = subjects.filter(s => src && s.phase === src.phase)

  const loadStudents = () => srcId ? api(`/terms/${srcId}/students`).then((r: Stu[]) => {
    setStudents(r)
    setGroups(g => ({ ...Object.fromEntries(r.map(s => [s.enrollment_id, s.group])), ...g }))
  }) : undefined
  useEffect(() => {
    api('/terms').then((t: Term[]) => { setTerms(t); setSrcId(t[0]?.id) })
    api('/subjects').then(setSubjects)
  }, [])
  useEffect(() => {
    setFails({}); setRolls({}); setGroups({}); setSummary(null); setMsg(''); setTgtId('')
    loadStudents()?.catch(e => setErr(e.message))
  }, [srcId])
  useEffect(() => { if (targets.length === 1) setTgtId(targets[0].id) }, [srcId, terms])

  const failsOf = (id: number) => fails[id] ?? []
  const moves = (id: number) => src && src.phase < 3 && failsOf(id).length <= 2
  const toggle = (id: number, sid: number) =>
    setFails({ ...fails, [id]: failsOf(id).includes(sid) ? failsOf(id).filter(x => x !== sid) : [...failsOf(id), sid] })
  const autoRoll = () => {
    const w = 3
    const next = { ...rolls }
    active.filter(s => moves(s.enrollment_id)).forEach((s, i) => { next[s.enrollment_id] = prefix + String(Number(start) + i).padStart(w, '0') })
    setRolls(next)
  }

  const submit = async (dry: boolean) => {
    setErr(''); setMsg('')
    if (src!.phase < 3 && !tgtId) return setErr('Create the next professional for this batch first (Classes & students).')
    const missing = active.find(s => moves(s.enrollment_id) && !rolls[s.enrollment_id]?.trim())
    if (missing) return setErr(`Roll number missing for ${missing.name}`)
    if (!dry && !confirm('Save promotion results? This cannot be undone.')) return
    const items = active.map(s => ({
      enrollment_id: s.enrollment_id, failed_subject_ids: failsOf(s.enrollment_id),
      roll_no: moves(s.enrollment_id) ? rolls[s.enrollment_id].trim() : null,
      group: moves(s.enrollment_id) ? groups[s.enrollment_id] : null }))
    try {
      const r = await api(`/terms/${srcId}/promote?dry_run=${dry}`, { body: { target_term_id: tgtId || null, items, close_term: close } })
      setSummary(r)
      if (!dry) { setMsg('Saved.'); loadStudents() }
    } catch (e: any) { setErr(e.message) }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Promotion</h1>
      <div className="flex flex-wrap items-center gap-2 rounded bg-white p-3 shadow">
        <span className="text-sm">Class finishing:</span>
        <select className={cls} value={srcId ?? ''} onChange={e => setSrcId(Number(e.target.value))}>
          {terms.map(t => <option key={t.id} value={t.id}>{termLabel(t)}{t.is_active ? '' : ' (closed)'}</option>)}</select>
        {src && src.phase < 3 && <>
          <span className="text-sm">moves to:</span>
          <select className={cls} value={tgtId} onChange={e => setTgtId(Number(e.target.value))}>
            <option value="">— choose —</option>{targets.map(t => <option key={t.id} value={t.id}>{termLabel(t)}</option>)}</select></>}
        <label className="ml-auto text-sm"><input type="checkbox" checked={close} onChange={e => setClose(e.target.checked)} /> Close this class afterwards</label>
      </div>

      {active.length > 0 && (
        <div className="space-y-2 rounded bg-white p-3 shadow">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <b>Results ({active.length} students)</b>
            <span className="text-gray-500">Tick the subjects each student failed. More than 2 failed means detained{src?.phase === 3 && '; in III Professional any failure means detained'}.</span>
            {src && src.phase < 3 && <span className="ml-auto flex items-center gap-1">
              Auto roll numbers: <input className={`${cls} w-20`} placeholder="Prefix e.g. P24" value={prefix} onChange={e => setPrefix(e.target.value)} />
              start <input className={`${cls} w-16`} value={start} onChange={e => setStart(e.target.value)} />
              <button className="rounded border px-2 py-1" onClick={autoRoll}>Fill</button></span>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500"><th>Roll</th><th>Name</th><th>Failed subjects</th><th>Outcome</th>{src && src.phase < 3 && <><th>New roll</th><th>Group</th></>}</tr></thead>
              <tbody>
                {active.map(s => {
                  const f = failsOf(s.enrollment_id)
                  const out = src!.phase === 3 ? (f.length ? 'Detained' : 'Passed') : f.length > 2 ? 'Detained' : f.length ? 'Promoted + backlog' : 'Promoted'
                  return (
                    <tr key={s.enrollment_id} className="border-t">
                      <td className="py-1">{s.roll_no}</td><td>{s.name}</td>
                      <td className="space-x-2">{phaseSubs.map(x => (
                        <label key={x.id} className={`rounded px-1 ${f.includes(x.id) ? 'bg-red-100' : ''}`}>
                          <input type="checkbox" checked={f.includes(x.id)} onChange={() => toggle(s.enrollment_id, x.id)} /> {x.code}</label>))}</td>
                      <td className={out.startsWith('Detained') ? 'text-red-600' : ''}>{out}</td>
                      {src!.phase < 3 && <>
                        <td>{moves(s.enrollment_id) && <input className={`${cls} w-24`} value={rolls[s.enrollment_id] ?? ''} onChange={e => setRolls({ ...rolls, [s.enrollment_id]: e.target.value })} />}</td>
                        <td>{moves(s.enrollment_id) && <select className={cls} value={groups[s.enrollment_id] ?? s.group} onChange={e => setGroups({ ...groups, [s.enrollment_id]: e.target.value })}>
                          <option>A</option><option>B</option><option value="all">All</option></select>}</td></>}
                    </tr>)
                })}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button className="rounded border px-4 py-2 text-sm" onClick={() => submit(true)}>Preview (dry run)</button>
            <button className="rounded bg-emerald-700 px-4 py-2 text-sm text-white" onClick={() => submit(false)}>Save promotion</button>
          </div>
          {summary && <p className="text-sm">{summary.dry_run ? 'Preview: ' : 'Saved: '}
            {Object.entries(summary.summary).map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`).join(' · ') || 'no changes'}</p>}
        </div>
      )}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}

      {detained.length > 0 && src && (
        <div className="rounded bg-white p-3 shadow">
          <h2 className="font-bold">Detained students from this class</h2>
          <p className="mb-1 text-xs text-gray-500">Place them into a junior batch's class when it reaches the right professional. Previous-professional backlogs must be cleared first.</p>
          {detained.map(s => <Detained key={s.enrollment_id} s={s} terms={terms} phase={src.phase} onDone={loadStudents} />)}
        </div>
      )}
      {!students.length && <p className="text-gray-500">No students in this class.</p>}
    </div>
  )
}