import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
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

type Stu = {
  enrollment_id: number
  student_id: number
  login_id: string
  name: string
  roll_no: string
  group: string
  status: string
}
type Sub = { id: number; code: string; phase: number }
const selectCls = 'min-h-10 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink'

function Detained({
  s,
  terms,
  phase,
  onDone,
}: {
  s: Stu
  terms: Term[]
  phase: number
  onDone: () => void
}) {
  const [hist, setHist] = useState<any>(null)
  const [tgt, setTgt] = useState('')
  const [roll, setRoll] = useState('')
  const [grp, setGrp] = useState('A')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const loadHist = () => api(`/students/${s.student_id}/history`).then(setHist)
  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true)
    try {
      await fn()
      setMsg(ok)
      onDone()
      void loadHist()
    } catch (e: any) {
      setMsg(e.message)
    } finally {
      setBusy(false)
    }
  }
  const options = terms.filter(t => t.is_active && (t.phase === phase || t.phase === phase + 1))

  return (
    <div className="space-y-1.5 border-t border-line py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-ink">
          {s.roll_no} · {s.name}
        </b>
        <Button onClick={() => void loadHist()} className="min-h-8 px-2.5 text-xs">
          Backlogs
        </Button>
        {phase === 3 && (
          <Button
            loading={busy}
            className="min-h-8 px-2.5 text-xs"
            onClick={() =>
              run(() => api(`/enrollments/${s.enrollment_id}/mark-passed`, { method: 'POST' }), 'Marked passed')
            }
          >
            Mark passed
          </Button>
        )}
        <select className={selectCls} value={tgt} onChange={e => setTgt(e.target.value)}>
          <option value="">Place into…</option>
          {options.map(t => (
            <option key={t.id} value={t.id}>
              {termLabel(t)}
            </option>
          ))}
        </select>
        <Input
          placeholder="Roll no."
          value={roll}
          onChange={e => setRoll(e.target.value)}
          className="w-28"
        />
        <select className={selectCls} value={grp} onChange={e => setGrp(e.target.value)}>
          <option>A</option>
          <option>B</option>
          <option value="all">All</option>
        </select>
        <Button
          variant="primary"
          loading={busy}
          disabled={!tgt || !roll}
          onClick={() =>
            run(
              () =>
                api(`/terms/${tgt}/place`, {
                  body: { login_id: s.login_id, roll_no: roll, group: grp },
                }),
              'Placed',
            )
          }
        >
          Place
        </Button>
        {msg && <span className="text-xs text-ink-muted">{msg}</span>}
      </div>
      {hist?.backlogs.map((b: any) => (
        <div key={b.id} className="ml-4 flex items-center gap-2 text-xs text-ink-muted">
          <span>
            {b.subject}: {b.cleared ? 'cleared' : 'pending'}
          </span>
          {!b.cleared && (
            <Button
              className="min-h-7 px-2 text-xs"
              onClick={() =>
                run(() => api(`/backlogs/${b.id}/clear`, { method: 'POST' }), 'Backlog cleared')
              }
            >
              Mark cleared
            </Button>
          )}
        </div>
      ))}
    </div>
  )
}

export default function Promotion() {
  const termsFetch = useFetch<Term[]>(() => api('/terms'), [])
  const subjectsFetch = useFetch<Sub[]>(() => api('/subjects'), [])
  const terms = termsFetch.data ?? []
  const subjects = subjectsFetch.data ?? []

  const [srcId, setSrcId] = useState<number>()
  const [tgtId, setTgtId] = useState<number | ''>('')
  const [query, setQuery] = useState('')
  const [fails, setFails] = useState<Record<number, number[]>>({})
  const [rolls, setRolls] = useState<Record<number, string>>({})
  const [groups, setGroups] = useState<Record<number, string>>({})
  const [prefix, setPrefix] = useState('')
  const [start, setStart] = useState('1')
  const [close, setClose] = useState(true)
  const [summary, setSummary] = useState<any>(null)
  const [busyMode, setBusyMode] = useState<'dry' | 'save' | 'prov' | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (terms.length && srcId === undefined) setSrcId(terms[0].id)
  }, [terms, srcId])

  const studentsFetch = useFetch<Stu[]>(() => api(`/terms/${srcId}/students`), [srcId], {
    enabled: srcId !== undefined,
  })
  const students = studentsFetch.data ?? []

  const src = terms.find(t => t.id === srcId)
  const targets = terms.filter(t => src && t.batch_no === src.batch_no && t.phase === src.phase + 1)
  const active = useMemo(
    () => students.filter(s => ['active', 'awaiting_result'].includes(s.status)),
    [students],
  )
  const visibleActive = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return active
    return active.filter(s => s.name.toLowerCase().includes(q) || s.roll_no.toLowerCase().includes(q))
  }, [active, query])

  const detained = students.filter(s => s.status === 'detained')
  const phaseSubs = subjects.filter(s => src && s.phase === src.phase)

  useEffect(() => {
    setFails({})
    setRolls({})
    setGroups({})
    setSummary(null)
    setMsg('')
    setTgtId('')
  }, [srcId])

  useEffect(() => {
    if (targets.length === 1) setTgtId(targets[0].id)
  }, [srcId, terms])

  useEffect(() => {
    if (!tgtId) return
    api(`/terms/${tgtId}/students`)
      .then((r: Stu[]) => {
        const prov = new Map(r.filter(x => x.status === 'provisional').map(x => [x.student_id, x.roll_no]))
        if (!prov.size) return
        setRolls(p => {
          const n = { ...p }
          students.forEach(s => {
            const v = prov.get(s.student_id)
            if (v && !n[s.enrollment_id]) n[s.enrollment_id] = v
          })
          return n
        })
      })
      .catch(() => {})
  }, [tgtId, students])

  const failsOf = (id: number) => fails[id] ?? []
  const moves = (id: number) => Boolean(src && src.phase < 3 && failsOf(id).length <= 2)
  const toggle = (id: number, sid: number) =>
    setFails({
      ...fails,
      [id]: failsOf(id).includes(sid) ? failsOf(id).filter(x => x !== sid) : [...failsOf(id), sid],
    })

  const autoRoll = () => {
    const next = { ...rolls }
    active
      .filter(s => moves(s.enrollment_id))
      .forEach((s, i) => {
        next[s.enrollment_id] = prefix + String(Number(start) + i).padStart(3, '0')
      })
    setRolls(next)
  }

  const outcomeCounts = useMemo(() => {
    if (!src) return { promoted: 0, backlog: 0, detained: 0 }
    return active.reduce(
      (acc, s) => {
        const n = failsOf(s.enrollment_id).length
        if (src.phase === 3 ? n > 0 : n > 2) acc.detained += 1
        else if (n > 0) acc.backlog += 1
        else acc.promoted += 1
        return acc
      },
      { promoted: 0, backlog: 0, detained: 0 },
    )
  }, [active, fails, src])

  const submit = async (dry: boolean) => {
    setErr('')
    setMsg('')
    if (!src) return
    if (src.phase < 3 && !tgtId) {
      setErr('Create the next professional for this batch first (Classes & students).')
      return
    }
    const missing = active.find(s => moves(s.enrollment_id) && !rolls[s.enrollment_id]?.trim())
    if (missing) {
      setErr(`Roll number missing for ${missing.name}`)
      return
    }
    if (!dry && !confirm('Save promotion results? This cannot be undone.')) return

    setBusyMode(dry ? 'dry' : 'save')
    const items = active.map(s => ({
      enrollment_id: s.enrollment_id,
      failed_subject_ids: failsOf(s.enrollment_id),
      roll_no: moves(s.enrollment_id) ? rolls[s.enrollment_id].trim() : null,
      group: moves(s.enrollment_id) ? (groups[s.enrollment_id] ?? s.group) : null,
    }))
    try {
      const r = await api(`/terms/${srcId}/promote?dry_run=${dry}`, {
        body: { target_term_id: tgtId || null, items, close_term: close },
      })
      setSummary(r)
      if (!dry) {
        setMsg('Saved.')
        studentsFetch.reload()
      }
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusyMode(null)
    }
  }

  const pendingNow = students.filter(s => s.status === 'active').length
  const provisional = async () => {
    if (!tgtId) return setErr('Choose the next professional first')
    if (!confirm(`Move ${pendingNow} students to the next professional provisionally?`)) return
    setErr('')
    setMsg('')
    setBusyMode('prov')
    const items = students
      .filter(s => s.status === 'active')
      .map(s => ({
        enrollment_id: s.enrollment_id,
        roll_no: rolls[s.enrollment_id]?.trim() || null,
        group: groups[s.enrollment_id] ?? null,
      }))
    try {
      const r = await api(`/terms/${srcId}/provisional`, { body: { target_term_id: tgtId, items } })
      setMsg(`${r.moved} students moved provisionally.`)
      studentsFetch.reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusyMode(null)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Promotion" description="Promote batches, record detainments, and clear backlogs." />

      {termsFetch.slow && termsFetch.loading && <ColdStartNotice />}

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-ink-muted">Class finishing:</span>
          <select
            className={selectCls}
            value={srcId ?? ''}
            onChange={e => setSrcId(Number(e.target.value))}
          >
            {terms.map(t => (
              <option key={t.id} value={t.id}>
                {termLabel(t)}
                {t.is_active ? '' : ' (closed)'}
              </option>
            ))}
          </select>
          {src && src.phase < 3 && (
            <>
              <span className="text-ink-muted">moves to:</span>
              <select
                className={selectCls}
                value={tgtId}
                onChange={e => setTgtId(Number(e.target.value))}
              >
                <option value="">— choose —</option>
                {targets.map(t => (
                  <option key={t.id} value={t.id}>
                    {termLabel(t)}
                  </option>
                ))}
              </select>
            </>
          )}
          {src && src.phase < 3 && pendingNow > 0 && (
            <Button loading={busyMode === 'prov'} onClick={() => void provisional()}>
              Promote provisionally (results awaited)
            </Button>
          )}
          <label className="ml-auto inline-flex min-h-10 cursor-pointer items-center gap-2 text-ink-muted">
            <input
              type="checkbox"
              checked={close}
              onChange={e => setClose(e.target.checked)}
              className="accent-accent"
            />
            Close this class afterwards
          </label>
        </div>
      </Card>

      {studentsFetch.loading && (
        <Card className="space-y-2 p-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </Card>
      )}

      {!studentsFetch.loading && active.length > 0 && (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-ink">Results ({active.length} students)</b>
                <span className="text-xs tabular-nums text-ink-muted">
                  · {outcomeCounts.promoted} clear · {outcomeCounts.backlog} backlog ·{' '}
                  {outcomeCounts.detained} detained
                </span>
              </div>
              <p className="text-xs text-ink-subtle">
                Tick failed subjects. More than 2 failed means detained
                {src?.phase === 3 ? '; in III Professional any failure means detained' : ''}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search roll or name..."
                className="h-9 w-44 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink"
              />
              {src && src.phase < 3 && (
                <>
                  <span className="text-xs text-ink-muted">Auto roll:</span>
                  <Input
                    placeholder="Prefix e.g. P24"
                    value={prefix}
                    onChange={e => setPrefix(e.target.value)}
                    className="w-28"
                  />
                  <Input value={start} onChange={e => setStart(e.target.value)} className="w-20" />
                  <Button onClick={autoRoll}>Fill</Button>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-surface-subtle">
                <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                  <th className="px-3 py-2">Roll</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Failed subjects</th>
                  <th className="px-3 py-2">Outcome</th>
                  {src && src.phase < 3 && (
                    <>
                      <th className="px-3 py-2">New roll</th>
                      <th className="px-3 py-2">Group</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleActive.map(s => {
                  const f = failsOf(s.enrollment_id)
                  const out =
                    src!.phase === 3
                      ? f.length
                        ? 'Detained'
                        : 'Passed'
                      : f.length > 2
                        ? 'Detained'
                        : f.length
                          ? 'Promoted + backlog'
                          : 'Promoted'
                  return (
                    <tr key={s.enrollment_id}>
                      <td className="px-3 py-2 tabular-nums">{s.roll_no}</td>
                      <td className="px-3 py-2 font-medium">{s.name}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          {phaseSubs.map(x => (
                            <label
                              key={x.id}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs ${
                                f.includes(x.id) ? 'bg-red-50 text-red-800' : 'text-ink-muted'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={f.includes(x.id)}
                                onChange={() => toggle(s.enrollment_id, x.id)}
                                className="accent-accent"
                              />
                              {x.code}
                            </label>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={out.startsWith('Detained') ? 'danger' : 'neutral'}>{out}</Badge>
                      </td>
                      {src!.phase < 3 && (
                        <>
                          <td className="px-3 py-2">
                            {moves(s.enrollment_id) && (
                              <Input
                                value={rolls[s.enrollment_id] ?? ''}
                                onChange={e => setRolls({ ...rolls, [s.enrollment_id]: e.target.value })}
                                className="w-28"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {moves(s.enrollment_id) && (
                              <select
                                className={selectCls}
                                value={groups[s.enrollment_id] ?? s.group}
                                onChange={e => setGroups({ ...groups, [s.enrollment_id]: e.target.value })}
                              >
                                <option>A</option>
                                <option>B</option>
                                <option value="all">All</option>
                              </select>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button loading={busyMode === 'dry'} onClick={() => void submit(true)}>
              Preview (dry run)
            </Button>
            <Button variant="primary" loading={busyMode === 'save'} onClick={() => void submit(false)}>
              Save promotion
            </Button>
          </div>

          {summary && (
            <p className="rounded-md border border-line bg-surface-subtle px-3 py-2 text-sm text-ink">
              {summary.dry_run ? 'Preview: ' : 'Saved: '}
              {Object.entries(summary.summary)
                .map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`)
                .join(' · ') || 'no changes'}
            </p>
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
      {studentsFetch.error && !studentsFetch.loading && (
        <ErrorState message={studentsFetch.error} onRetry={studentsFetch.reload} />
      )}

      {!studentsFetch.loading && detained.length > 0 && src && (
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-ink">Detained students from this class</h2>
          <p className="mt-0.5 text-xs text-ink-subtle">
            Place them into a junior batch&apos;s class when it reaches the right professional.
            Previous-professional backlogs must be cleared first.
          </p>
          <div className="mt-2">
            {detained.map(s => (
              <Detained
                key={s.enrollment_id}
                s={s}
                terms={terms}
                phase={src.phase}
                onDone={studentsFetch.reload}
              />
            ))}
          </div>
        </Card>
      )}

      {!studentsFetch.loading && !studentsFetch.error && students.length === 0 && (
        <Card>
          <EmptyState title="No students in this class" />
        </Card>
      )}
    </div>
  )
}