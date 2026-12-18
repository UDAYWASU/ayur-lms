import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'

type QQ = { text: string; options: string[]; correct: number; marks: number }
const emptyQ = (): QQ => ({ text: '', options: ['', '', '', ''], correct: 0, marks: 1 })

export default function TestManage() {
  const { oid, tid } = useParams() as { oid: string; tid: string }
  const { session } = useAuth()
  const staff = ['super_admin', 'hod', 'teacher'].includes(session!.role)
  const [t, setT] = useState<any>(null)
  const [qs, setQs] = useState<QQ[]>([])
  const [res, setRes] = useState<any>(null)
  const [marks, setMarks] = useState<Record<number, string>>({})
  const [absent, setAbsent] = useState<Record<number, boolean>>({})
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const loadTest = () => api(`/offerings/${oid}/tests`).then((r: any[]) => setT(r.find(x => x.id === Number(tid))))
  const loadRes = () => api(`/tests/${tid}/results`).then(d => {
    setRes(d)
    setMarks(Object.fromEntries(d.results.map((r: any) => [r.enrollment_id, r.marks ?? ''])))
    setAbsent(Object.fromEntries(d.results.map((r: any) => [r.enrollment_id, r.state === 'absent'])))
  })
  useEffect(() => {
    loadTest().catch(e => setErr(e.message)); loadRes().catch(e => setErr(e.message))
  }, [tid])
  useEffect(() => {
    if (t?.kind === 'mcq' && staff) api(`/tests/${tid}/questions`).then((q: any[]) =>
      setQs(q.length ? q.map(({ text, options, correct, marks }) => ({ text, options, correct, marks })) : [emptyQ()])).catch(() => {})
  }, [t?.kind])

  const run = async (fn: () => Promise<any>, ok: string) => {
    setErr(''); setMsg('')
    try { await fn(); setMsg(ok); await loadTest(); await loadRes() } catch (e: any) { setErr(e.message) }
  }
  const setQ = (i: number, patch: Partial<QQ>) => setQs(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  if (!t) return <p>{err || 'Loading…'}</p>

  return (
    <div className="space-y-4">
      <Link to={`/subjects/${oid}`} className="text-sm text-emerald-700 underline">← Back to subject</Link>
      <div className="flex flex-wrap items-center gap-3 rounded bg-white p-4 shadow">
        <h1 className="text-lg font-bold">{t.title}</h1>
        <span className="text-sm text-gray-500">{t.kind === 'mcq' ? 'MCQ' : 'Written'} · {t.max_marks} marks</span>
        {staff && <>
          <button className="ml-auto rounded border px-3 py-1 text-sm" onClick={() =>
            run(() => api(`/tests/${tid}/publish?on=${!t.published}`, { method: 'POST' }), t.published ? 'Unpublished' : 'Published')}>
            {t.published ? 'Unpublish' : 'Publish to students'}</button>
          <button className="rounded border px-3 py-1 text-sm" onClick={() =>
            run(() => api(`/tests/${tid}/release?on=${!t.results_released}`, { method: 'POST' }), 'Updated')}>
            {t.results_released ? 'Hide results' : 'Release results'}</button>
        </>}
      </div>
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}

      {staff && t.kind === 'mcq' && (
        <div className="space-y-2 rounded bg-white p-4 shadow">
          <h2 className="font-bold">Questions ({qs.reduce((a, q) => a + q.marks, 0)} marks)</h2>
          {qs.map((q, i) => (
            <div key={i} className="space-y-1 rounded border p-2">
              <div className="flex gap-2">
                <input className="flex-1 rounded border p-1 text-sm" placeholder={`Question ${i + 1}`} value={q.text} onChange={e => setQ(i, { text: e.target.value })} />
                <input type="number" min={1} className="w-16 rounded border p-1 text-sm" title="Marks" value={q.marks} onChange={e => setQ(i, { marks: Number(e.target.value) })} />
                <button className="text-sm text-red-600" onClick={() => setQs(qs.filter((_, j) => j !== i))}>✕</button>
              </div>
              {q.options.map((o, k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="radio" name={`c${i}`} checked={q.correct === k} onChange={() => setQ(i, { correct: k })} />
                  <input className="flex-1 rounded border p-1" placeholder={`Option ${k + 1}`} value={o}
                    onChange={e => setQ(i, { options: q.options.map((x, y) => (y === k ? e.target.value : x)) })} />
                </label>
              ))}
            </div>
          ))}
          <div className="flex gap-2">
            <button className="rounded border px-3 py-1 text-sm" onClick={() => setQs([...qs, emptyQ()])}>+ Add question</button>
            <button className="rounded bg-emerald-700 px-3 py-1 text-sm text-white" onClick={() => {
              if (qs.some(q => !q.text.trim() || q.options.some(o => !o.trim()))) return setErr('Fill every question and all 4 options')
              run(() => api(`/tests/${tid}/questions`, { method: 'PUT', body: qs }), 'Questions saved')
            }}>Save questions</button>
            <span className="self-center text-xs text-gray-500">The selected radio is the correct answer.</span>
          </div>
        </div>
      )}

      {res && (
        <div className="space-y-2 rounded bg-white p-4 shadow">
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="font-bold">{t.kind === 'written' && staff ? 'Enter marks' : 'Results'}</h2>
            <span className="text-sm text-gray-600">Appeared {res.stats.appeared} · Average {res.stats.average ?? '—'} · Highest {res.stats.highest ?? '—'}</span>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500"><th>Roll</th><th>Name</th><th>Marks / {res.max_marks}</th></tr></thead>
            <tbody>
              {res.results.map((r: any) => (
                <tr key={r.enrollment_id} className="border-t">
                  <td className="py-1">{r.roll_no}</td><td>{r.name}</td>
                  <td>{t.kind === 'written' && staff ? (
                    <span className="flex items-center gap-2">
                      <input type="number" step="0.5" min={0} max={res.max_marks} disabled={absent[r.enrollment_id]} className="w-20 rounded border p-1"
                        value={marks[r.enrollment_id] ?? ''} onChange={e => setMarks({ ...marks, [r.enrollment_id]: e.target.value })} />
                      <label className="text-xs"><input type="checkbox" checked={!!absent[r.enrollment_id]}
                        onChange={e => setAbsent({ ...absent, [r.enrollment_id]: e.target.checked })} /> Absent</label>
                    </span>
                  ) : r.state === 'scored' ? r.marks : r.state === 'absent' ? 'Absent' : '—'}</td>
                </tr>))}
            </tbody>
          </table>
          {t.kind === 'written' && staff && (
            <button className="rounded bg-emerald-700 px-4 py-2 text-sm text-white" onClick={() => {
              const body: Record<number, number | null> = {}
              res.results.forEach((r: any) => {
                const id = r.enrollment_id
                if (absent[id]) body[id] = null
                else if (marks[id] !== '' && marks[id] != null) body[id] = Number(marks[id])
              })
              run(() => api(`/tests/${tid}/marks`, { method: 'PUT', body }), 'Marks saved')
            }}>Save marks</button>)}
        </div>
      )}
    </div>
  )
}