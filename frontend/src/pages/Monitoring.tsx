import { useEffect, useState } from 'react'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { Badge, hm, prof, today, type Sess } from './Sessions'

const ago = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA')

export default function Monitoring() {
  const [start, setStart] = useState(ago(6))
  const [end, setEnd] = useState(today())
  const [data, setData] = useState<{ summary: Record<string, number>; sessions: Sess[] } | null>(null)
  const [terms, setTerms] = useState<Term[]>([])
  const [termId, setTermId] = useState<number>()
  const [rep, setRep] = useState<any[]>([])
  const [shortOnly, setShortOnly] = useState(true)
  const [err, setErr] = useState('')

  useEffect(() => {
    setErr('')
    api(`/monitoring?start=${start}&end=${end}`).then(setData).catch(e => setErr(e.message))
  }, [start, end])
  useEffect(() => { api('/terms').then((t: Term[]) => { setTerms(t); setTermId(t[0]?.id) }) }, [])
  useEffect(() => { if (termId) api(`/terms/${termId}/attendance-report`).then(setRep).catch(e => setErr(e.message)) }, [termId])

  const th = 'p-2 text-left'
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold">Lecture monitoring</h1>
          <input type="date" className="rounded border p-1" value={start} onChange={e => setStart(e.target.value)} />
          <span>to</span>
          <input type="date" className="rounded border p-1" value={end} max={today()} onChange={e => setEnd(e.target.value)} />
          <span className="text-xs text-gray-500">(up to 31 days)</span>
        </div>
        {err && <p className="text-red-600">{err}</p>}
        {data && <div className="flex flex-wrap gap-3 text-sm">
          {['conducted', 'substituted', 'missed', 'cancelled', 'scheduled'].map(k =>
            <span key={k} className="rounded bg-white px-3 py-2 shadow"><Badge s={k} /> <b className="ml-1">{data.summary[k] ?? 0}</b></span>)}
        </div>}
        <div className="overflow-x-auto rounded bg-white shadow">
          <table className="w-full text-sm">
            <thead className="bg-gray-50"><tr>
              <th className={th}>Date</th><th className={th}>Time</th><th className={th}>Class</th><th className={th}>Scheduled</th>
              <th className={th}>Taken by</th><th className={th}>Topic / reason</th><th className={th}>Status</th></tr></thead>
            <tbody>
              {data?.sessions.map(s => (
                <tr key={s.id} className="border-t">
                  <td className="p-2">{s.date}</td><td>{hm(s.start_time)}–{hm(s.end_time)}</td>
                  <td>{s.subject} · B{s.batch_no} {prof(s.phase)}{s.group !== 'all' && ` (${s.group})`}</td>
                  <td>{s.teachers.join(', ')}</td><td>{s.taken_by ?? '—'}</td><td>{s.topic ?? '—'}</td><td><Badge s={s.status} /></td>
                </tr>))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">Student attendance</h2>
          <select className="rounded border p-1" value={termId ?? ''} onChange={e => setTermId(Number(e.target.value))}>
            {terms.map(t => <option key={t.id} value={t.id}>{termLabel(t)}</option>)}</select>
          <label className="text-sm"><input type="checkbox" checked={shortOnly} onChange={e => setShortOnly(e.target.checked)} /> Below 75% only</label>
        </div>
        <div className="overflow-x-auto rounded bg-white shadow">
          <table className="w-full text-sm">
            <thead className="bg-gray-50"><tr>
              <th className={th}>Roll</th><th className={th}>Name</th><th className={th}>Subject</th><th className={th}>Type</th>
              <th className={th}>Hours</th><th className={th}>%</th></tr></thead>
            <tbody>
              {rep.filter(r => !shortOnly || r.short).map((r, i) => (
                <tr key={i} className="border-t">
                  <td className="p-2">{r.roll_no}</td><td>{r.name}</td><td>{r.subject}</td><td>{r.kind}</td>
                  <td>{+r.attended.toFixed(1)} / {+r.total.toFixed(1)}</td>
                  <td className={r.short ? 'font-bold text-red-600' : ''}>{r.percent}%</td>
                </tr>))}
              {!rep.length && <tr><td colSpan={6} className="p-3 text-gray-500">No attendance recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}