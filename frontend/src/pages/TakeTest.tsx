import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { useFetch } from '../hooks/useFetch'
import { Button, Card, ColdStartNotice, ErrorState, PageHeader, Skeleton } from '../components/ui'

const mmss = (ms: number) =>
  `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

export default function TakeTest() {
  const { oid, tid } = useParams() as { oid: string; tid: string }
  const { data, loading, error, slow, reload } = useFetch<any>(
    () => api(`/tests/${tid}/start`, { method: 'POST' }),
    [tid],
  )
  const [ans, setAns] = useState<Record<number, number>>({})
  const [left, setLeft] = useState<number | null>(null)
  const [done, setDone] = useState<any>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitErr, setSubmitErr] = useState('')
  const ansRef = useRef(ans)
  const doneRef = useRef(false)
  ansRef.current = ans

  const submit = async () => {
    if (doneRef.current) return
    doneRef.current = true
    setSubmitting(true)
    try {
      setDone(await api(`/tests/${tid}/submit`, { body: { answers: ansRef.current } }))
    } catch (e: any) {
      setSubmitErr(e.message)
      setDone({})
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (!data) return
    const end = new Date(data.deadline).getTime()
    const tick = () => {
      const l = Math.max(0, end - Date.now())
      setLeft(l)
      if (l === 0) submit()
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  if (loading) {
    return (
      <div className="space-y-4">
        {slow && <ColdStartNotice />}
        <Card className="p-5 space-y-3">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </Card>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="space-y-3">
        {slow && <ColdStartNotice />}
        <ErrorState message={error} onRetry={reload} />
        <Link className="inline-block text-sm font-medium text-accent hover:underline" to={`/subjects/${oid}`}>
          Back to subject
        </Link>
      </div>
    )
  }

  if (done) {
    return (
      <Card className="max-w-lg p-6 space-y-3">
        <PageHeader title={submitErr ? 'Test ended' : 'Submitted'} />
        {submitErr && <p className="text-sm text-red-700">{submitErr}</p>}
        {done.score != null && (
          <p className="text-sm tabular-nums text-ink">
            You scored <b>{done.score} / {done.max_marks}</b>.
          </p>
        )}
        {done.submitted && done.score == null && (
          <p className="text-sm text-ink-muted">Your marks will appear once the teacher releases results.</p>
        )}
        <Link className="inline-block text-sm font-medium text-accent hover:underline" to={`/subjects/${oid}`}>
          Back to subject
        </Link>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm tabular-nums text-ink-muted">
          {Object.keys(ans).length} / {data.questions.length} answered
        </span>
        <span className={`text-sm font-semibold tabular-nums ${left !== null && left < 60000 ? 'text-red-700' : 'text-ink'}`}>
          Time left: {left !== null && mmss(left)}
        </span>
        <Button
          variant="primary"
          loading={submitting}
          onClick={() => {
            if (confirm('Submit your answers?')) submit()
          }}
        >
          Submit
        </Button>
      </Card>

      {data.questions.map((q: any, i: number) => (
        <Card key={q.id} className="p-4 space-y-2">
          <p className="text-sm font-semibold text-ink">
            {i + 1}. {q.text}{' '}
            <span className="font-normal text-ink-subtle">
              ({q.marks} mark{q.marks > 1 ? 's' : ''})
            </span>
          </p>
          <div className="space-y-1.5">
            {q.options.map((o: string, k: number) => (
              <label
                key={k}
                className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors ${
                  ans[q.id] === k ? 'border-accent bg-accent-soft/60 text-ink' : 'border-line hover:bg-surface-subtle'
                }`}
              >
                <input
                  type="radio"
                  name={`q${q.id}`}
                  checked={ans[q.id] === k}
                  onChange={() => setAns({ ...ans, [q.id]: k })}
                  className="accent-accent"
                />
                <span>{o}</span>
              </label>
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}