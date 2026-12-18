import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

export default function TakeTest() {
  const { oid, tid } = useParams() as { oid: string; tid: string }
  const [data, setData] = useState<any>(null)
  const [ans, setAns] = useState<Record<number, number>>({})
  const [left, setLeft] = useState<number | null>(null)
  const [done, setDone] = useState<any>(null)
  const [err, setErr] = useState('')
  const ansRef = useRef(ans)
  const doneRef = useRef(false)
  ansRef.current = ans

  useEffect(() => { api(`/tests/${tid}/start`, { method: 'POST' }).then(setData).catch(e => setErr(e.message)) }, [tid])

  const submit = async () => {
    if (doneRef.current) return
    doneRef.current = true
    try { setDone(await api(`/tests/${tid}/submit`, { body: { answers: ansRef.current } })) }
    catch (e: any) { setErr(e.message); setDone({}) }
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
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [data])

  if (err && !data) return <div className="space-y-2"><p className="text-red-600">{err}</p><Link className="underline" to={`/subjects/${oid}`}>Back</Link></div>
  if (!data) return <p>Starting…</p>
  if (done) return (
    <div className="space-y-2 rounded bg-white p-6 shadow">
      <h1 className="text-lg font-bold">{err ? 'Test ended' : 'Submitted'}</h1>
      {err && <p className="text-red-600">{err}</p>}
      {done.score != null && <p>You scored {done.score} / {done.max_marks}.</p>}
      {done.submitted && done.score == null && <p>Your marks will appear once the teacher releases results.</p>}
      <Link className="underline" to={`/subjects/${oid}`}>Back to subject</Link>
    </div>
  )
  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 flex items-center justify-between rounded bg-white p-3 shadow">
        <span className="text-sm">{Object.keys(ans).length} / {data.questions.length} answered</span>
        <b className={left !== null && left < 60000 ? 'text-red-600' : ''}>Time left: {left !== null && mmss(left)}</b>
        <button className="rounded bg-emerald-700 px-4 py-2 text-sm text-white" onClick={() => { if (confirm('Submit your answers?')) submit() }}>Submit</button>
      </div>
      {data.questions.map((q: any, i: number) => (
        <div key={q.id} className="space-y-1 rounded bg-white p-3 shadow">
          <b>{i + 1}. {q.text}</b> <span className="text-xs text-gray-500">({q.marks} mark{q.marks > 1 && 's'})</span>
          {q.options.map((o: string, k: number) => (
            <label key={k} className={`flex cursor-pointer items-center gap-2 rounded border p-2 text-sm ${ans[q.id] === k ? 'border-emerald-400 bg-emerald-50' : ''}`}>
              <input type="radio" name={`q${q.id}`} checked={ans[q.id] === k} onChange={() => setAns({ ...ans, [q.id]: k })} />{o}
            </label>
          ))}
        </div>
      ))}
    </div>
  )
}