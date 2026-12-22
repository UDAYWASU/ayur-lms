import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { today } from './Sessions'
import { downloadCsv } from './Users'

type Col = { h: string; v: (r: any) => string | number; to?: (r: any) => string }
const ago = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA')
const kindLabel = (k: string) => (k === 'practical' ? 'Practical + activity' : k === 'theory' ? 'Theory' : k)

export default function Reports() {
  const [terms, setTerms] = useState<Term[]>([])
  const [tab, setTab] = useState('shortage')
  const [termId, setTermId] = useState('')
  const [start, setStart] = useState(ago(29))
  const [end, setEnd] = useState(today())
  const [rows, setRows] = useState<any[] | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => { api('/terms').then(setTerms).catch(e => setErr(e.message)) }, [])
  useEffect(() => {
    let live = true
    setRows(null); setErr('')
    const p = new URLSearchParams({ start, end })
    if (termId && tab !== 'teachers') p.set('term_id', termId)
    api(`/reports/${tab}?${p}`)
      .then(r => { if (live) setRows(r) })
      .catch(e => { if (live) { setErr(e.message); setRows([]) } })
    return () => { live = false }
  }, [tab, termId, start, end])

  const cls = (r: any) => { const t = terms.find(x => x.id === r.term_id); return t ? termLabel(t) : '' }
  const stu = (r: any) => `/mentees/${r.student_id}`
  const TABS: Record<string, { label: string; cols: Col[] }> = {
    shortage: { label: 'Shortage', cols: [
      { h: 'Class', v: cls }, { h: 'Roll', v: r => r.roll_no }, { h: 'Name', v: r => r.name, to: stu },
      { h: 'Subject', v: r => r.subject }, { h: 'Type', v: r => kindLabel(r.kind) },
      { h: 'Attended', v: r => `${r.attended}/${r.total}` }, { h: '%', v: r => r.percent }, { h: 'Required %', v: r => r.required }] },
    bunks: { label: 'Bunking', cols: [
      { h: 'Date', v: r => r.date }, { h: 'Class', v: cls }, { h: 'Roll', v: r => r.roll_no },
      { h: 'Name', v: r => r.name, to: stu }, { h: 'Present in first class', v: r => r.first },
      { h: 'Absent from later', v: r => r.missed.join('; ') }] },
    excused: { label: 'Excused', cols: [
      { h: 'Date', v: r => r.date }, { h: 'Class', v: cls }, { h: 'Roll', v: r => r.roll_no },
      { h: 'Name', v: r => r.name, to: stu }, { h: 'Subject', v: r => r.subject },
      { h: 'Type', v: r => r.kind }, { h: 'Reason', v: r => r.reason ?? '' }] },
    daily: { label: 'Daily summary', cols: [
      { h: 'Date', v: r => r.date }, { h: 'Class', v: cls }, { h: 'Classes held', v: r => r.sessions },
      { h: 'Present', v: r => r.present }, { h: 'Absent', v: r => r.absent }, { h: 'Excused', v: r => r.excused },
      { h: 'Attendance %', v: r => r.percent }] },
    teachers: { label: 'Teachers', cols: [
      { h: 'Teacher', v: r => r.teacher }, { h: 'Scheduled', v: r => r.scheduled }, { h: 'Conducted', v: r => r.conducted },
      { h: 'Missed', v: r => r.missed }, { h: 'Cancelled', v: r => r.cancelled },
      { h: 'Substituted out', v: r => r.substituted_out }, { h: 'Substituted in', v: r => r.substituted_in },
      { h: 'Not marked yet', v: r => r.pending }] },
    mentors: { label: 'Mentors', cols: [
      { h: 'Mentor', v: r => r.mentor }, { h: 'Mentees', v: r => r.mentees },
      { h: 'Students with shortage', v: r => r.students_short }, { h: 'Shortage entries', v: r => r.shortage_entries }] },
  }
  const cur = TABS[tab]
  const csv = () => downloadCsv(`${tab}-report.csv`, rows!.map(r =>
    Object.fromEntries(cur.cols.map(c => [c.h, String(c.v(r))]))))

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Reports</h1>
      <div className="flex flex-wrap gap-1">
        {Object.entries(TABS).map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`rounded px-3 py-1 text-sm ${tab === k ? 'bg-emerald-700 text-white' : 'bg-white shadow'}`}>{t.label}</button>))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {tab !== 'teachers' && (
          <select className="rounded border p-1" value={termId} onChange={e => setTermId(e.target.value)}>
            <option value="">All classes</option>
            {terms.map(t => <option key={t.id} value={t.id}>{termLabel(t)}</option>)}</select>)}
        <input type="date" className="rounded border p-1" value={start} onChange={e => setStart(e.target.value)} />
        <span>to</span>
        <input type="date" className="rounded border p-1" value={end} max={today()} onChange={e => setEnd(e.target.value)} />
        <button className="rounded border bg-white px-3 py-1 disabled:opacity-40" disabled={!rows?.length} onClick={csv}>Download CSV</button>
        <span className="text-xs text-gray-500">
          {tab === 'shortage' && 'Counted over the chosen dates. Set the start to the class start date for the full-term figure. Minimums: theory 75%, practical + activity 80%.'}
          {tab === 'teachers' && 'Up to 62 days.'}
        </span>
      </div>
      {err && <p className="text-red-600">{err}</p>}
      <div className="overflow-x-auto rounded bg-white shadow">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left"><tr>{cur.cols.map(c => <th key={c.h} className="p-2">{c.h}</th>)}</tr></thead>
          <tbody>
            {rows === null && <tr><td className="p-3 text-gray-500" colSpan={cur.cols.length}>Loading…</td></tr>}
            {rows?.map((r, i) => (
              <tr key={i} className="border-t">
                {cur.cols.map(c => (
                  <td key={c.h} className="p-2">{c.to ? <Link className="underline" to={c.to(r)}>{c.v(r)}</Link> : c.v(r)}</td>))}
              </tr>))}
            {rows?.length === 0 && !err && <tr><td className="p-3 text-gray-500" colSpan={cur.cols.length}>Nothing to report for these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}