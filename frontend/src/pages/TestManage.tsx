import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { useFetch } from '../hooks/useFetch'
import {
  Badge,
  Button,
  Card,
  ColdStartNotice,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'

type QQ = { text: string; options: string[]; correct: number; marks: number }
const emptyQ = (): QQ => ({ text: '', options: ['', '', '', ''], correct: 0, marks: 1 })

export default function TestManage() {
  const { oid, tid } = useParams() as { oid: string; tid: string }
  const { session } = useAuth()
  const staff = ['super_admin', 'hod', 'teacher'].includes(session!.role)

  const [qs, setQs] = useState<QQ[]>([])
  const [marks, setMarks] = useState<Record<number, string>>({})
  const [absent, setAbsent] = useState<Record<number, boolean>>({})
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const testsFetch = useFetch<any[]>(() => api(`/offerings/${oid}/tests`), [oid, tid])
  const resFetch = useFetch<any>(() => api(`/tests/${tid}/results`), [tid])

  const t = testsFetch.data?.find(x => x.id === Number(tid)) ?? null
  const res = resFetch.data

  useEffect(() => {
    if (!res) return
    setMarks(Object.fromEntries(res.results.map((r: any) => [r.enrollment_id, r.marks ?? ''])))
    setAbsent(Object.fromEntries(res.results.map((r: any) => [r.enrollment_id, r.state === 'absent'])))
  }, [res])

  const qsFetch = useFetch<any[]>(() => api(`/tests/${tid}/questions`), [tid, t?.kind, staff], {
    enabled: Boolean(t?.kind === 'mcq' && staff),
  })

  useEffect(() => {
    if (!qsFetch.data) return
    setQs(
      qsFetch.data.length
        ? qsFetch.data.map(({ text, options, correct, marks: m }) => ({
            text,
            options,
            correct,
            marks: m,
          }))
        : [emptyQ()],
    )
  }, [qsFetch.data])

  const run = async (key: string, fn: () => Promise<any>, ok: string) => {
    setErr('')
    setMsg('')
    setBusyAction(key)
    try {
      await fn()
      setMsg(ok)
      testsFetch.reload()
      resFetch.reload()
      if (t?.kind === 'mcq' && staff) qsFetch.reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusyAction(null)
    }
  }

  const setQ = (i: number, patch: Partial<QQ>) =>
    setQs(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)))

  const loading = testsFetch.loading || (resFetch.loading && !res)
  const slow = (testsFetch.slow && testsFetch.loading) || (resFetch.slow && resFetch.loading)

  if (loading) {
    return (
      <div className="space-y-4">
        {slow && <ColdStartNotice />}
        <Skeleton className="h-4 w-28" />
        <Card className="p-5 space-y-3">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-40 w-full" />
        </Card>
      </div>
    )
  }

  if (!t) {
    return (
      <div className="space-y-4">
        <Link to={`/subjects/${oid}`} className="text-sm font-medium text-accent hover:underline">
          ← Back to subject
        </Link>
        <ErrorState
          message={testsFetch.error || err || 'Test not found.'}
          onRetry={() => {
            testsFetch.reload()
            resFetch.reload()
          }}
        />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <Link to={`/subjects/${oid}`} className="text-sm font-medium text-accent hover:underline">
          ← Back to subject
        </Link>
      </div>

      <PageHeader
        title={t.title}
        description={`${t.kind === 'mcq' ? 'MCQ' : 'Written'} · ${t.max_marks} marks`}
        actions={
          staff && (
            <>
              <Badge tone={t.published ? 'success' : 'neutral'}>
                {t.published ? 'Published' : 'Draft'}
              </Badge>
              <Button
                loading={busyAction === 'publish'}
                onClick={() =>
                  run(
                    'publish',
                    () => api(`/tests/${tid}/publish?on=${!t.published}`, { method: 'POST' }),
                    t.published ? 'Unpublished' : 'Published',
                  )
                }
              >
                {t.published ? 'Unpublish' : 'Publish to students'}
              </Button>
              <Button
                loading={busyAction === 'release'}
                onClick={() =>
                  run(
                    'release',
                    () => api(`/tests/${tid}/release?on=${!t.results_released}`, { method: 'POST' }),
                    'Updated',
                  )
                }
              >
                {t.results_released ? 'Hide results' : 'Release results'}
              </Button>
            </>
          )
        }
      />

      {msg && (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && <ErrorState message={err} />}
      {resFetch.error && !resFetch.loading && (
        <ErrorState message={resFetch.error} onRetry={resFetch.reload} />
      )}

      {staff && t.kind === 'mcq' && (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">
              Questions ({qs.reduce((a, q) => a + q.marks, 0)} marks)
            </h2>
            <span className="text-xs text-ink-subtle">Selected radio is the correct answer.</span>
          </div>

          <div className="space-y-3">
            {qs.map((q, i) => (
              <div key={i} className="rounded-lg border border-line bg-canvas/50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Input
                    placeholder={`Question ${i + 1}`}
                    value={q.text}
                    onChange={e => setQ(i, { text: e.target.value })}
                    className="flex-1"
                  />
                  <Input
                    type="number"
                    min={1}
                    aria-label={`Question ${i + 1} marks`}
                    value={q.marks}
                    onChange={e => setQ(i, { marks: Number(e.target.value) })}
                    className="w-20"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setQs(qs.filter((_, j) => j !== i))}
                    aria-label={`Remove question ${i + 1}`}
                    className="text-red-700 hover:bg-red-50 hover:text-red-800"
                  >
                    Remove
                  </Button>
                </div>

                <div className="space-y-1.5 pl-1">
                  {q.options.map((o, k) => (
                    <label key={k} className="flex min-h-10 items-center gap-2.5 text-sm">
                      <input
                        type="radio"
                        name={`c${i}`}
                        checked={q.correct === k}
                        onChange={() => setQ(i, { correct: k })}
                        className="accent-accent"
                      />
                      <Input
                        placeholder={`Option ${k + 1}`}
                        value={o}
                        onChange={e =>
                          setQ(i, {
                            options: q.options.map((x, y) => (y === k ? e.target.value : x)),
                          })
                        }
                        className="flex-1"
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setQs([...qs, emptyQ()])}>
              + Add question
            </Button>
            <Button
              variant="primary"
              loading={busyAction === 'questions'}
              onClick={() => {
                if (qs.some(q => !q.text.trim() || q.options.some(o => !o.trim()))) {
                  setErr('Fill every question and all 4 options')
                  return
                }
                run('questions', () => api(`/tests/${tid}/questions`, { method: 'PUT', body: qs }), 'Questions saved')
              }}
            >
              Save questions
            </Button>
          </div>
        </Card>
      )}

      {res && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-ink">
              {t.kind === 'written' && staff ? 'Enter marks' : 'Results'}
            </h2>
            <span className="text-xs tabular-nums text-ink-muted">
              Appeared {res.stats.appeared} · Average {res.stats.average ?? '—'} · Highest {res.stats.highest ?? '—'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-surface-subtle">
                <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                  <th className="px-4 py-2.5 sm:px-5">Roll</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5 sm:px-5">Marks / {res.max_marks}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {res.results.map((r: any) => (
                  <tr key={r.enrollment_id}>
                    <td className="px-4 py-2.5 tabular-nums sm:px-5">{r.roll_no}</td>
                    <td className="px-4 py-2.5 font-medium text-ink">{r.name}</td>
                    <td className="px-4 py-2.5 sm:px-5">
                      {t.kind === 'written' && staff ? (
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={res.max_marks}
                            disabled={absent[r.enrollment_id]}
                            className="min-h-9 w-24 rounded-md border border-line-strong bg-surface px-2.5 text-sm tabular-nums disabled:opacity-50"
                            value={marks[r.enrollment_id] ?? ''}
                            onChange={e => setMarks({ ...marks, [r.enrollment_id]: e.target.value })}
                          />
                          <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs text-ink-muted">
                            <input
                              type="checkbox"
                              checked={!!absent[r.enrollment_id]}
                              onChange={e => setAbsent({ ...absent, [r.enrollment_id]: e.target.checked })}
                              className="accent-accent"
                            />
                            Absent
                          </label>
                        </div>
                      ) : r.state === 'scored' ? (
                        <span className="tabular-nums">{r.marks}</span>
                      ) : r.state === 'absent' ? (
                        <Badge tone="warning">Absent</Badge>
                      ) : (
                        <span className="text-ink-subtle">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {t.kind === 'written' && staff && (
            <div className="border-t border-line px-4 py-3 sm:px-5">
              <Button
                variant="primary"
                loading={busyAction === 'marks'}
                onClick={() => {
                  const body: Record<number, number | null> = {}
                  res.results.forEach((r: any) => {
                    const id = r.enrollment_id
                    if (absent[id]) body[id] = null
                    else if (marks[id] !== '' && marks[id] != null) body[id] = Number(marks[id])
                  })
                  run('marks', () => api(`/tests/${tid}/marks`, { method: 'PUT', body }), 'Marks saved')
                }}
              >
                Save marks
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}