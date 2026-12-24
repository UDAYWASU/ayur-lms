import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { today } from './Sessions'
import { downloadCsv } from './Users'

type T = Term & { start_date?: string }
type Col = { h: string; v: (r: any) => string | number; to?: (r: any) => string }
const C = { green: '#047857', red: '#dc2626', amber: '#f59e0b', blue: '#0284c7' }
const ago = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA')
const kindLabel = (k: string) => (k === 'practical' ? 'Practical + activity' : k === 'theory' ? 'Theory' : k)
const p = (v: number | null) => (v === null || v === undefined ? '—' : `${v}%`)

async function sectionsPdf(root: HTMLElement, title: string, sub: string, file: string) {
  const { jsPDF } = await import('jspdf')
  const html2canvas = (await import('html2canvas-pro')).default
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setFontSize(15); doc.text(title, 10, 14)
  doc.setFontSize(9); doc.setTextColor(100); doc.text(sub, 10, 20)
  let y = 26
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-pdf]'))) {
    const c = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' })
    let w = 190, h = (c.height * 190) / c.width
    if (h > 272) { w = (190 * 272) / h; h = 272 }
    if (y + h > 287) { doc.addPage(); y = 12 }
    doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 10, y, w, h)
    y += h + 4
  }
  doc.save(file)
}

async function tablePdf(title: string, sub: string, head: string[], body: string[][], file: string) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  doc.setFontSize(14); doc.text(title, 14, 14)
  doc.setFontSize(9); doc.setTextColor(100); doc.text(sub, 14, 20)
  autoTable(doc, { head: [head], body, startY: 25, styles: { fontSize: 8 }, headStyles: { fillColor: [4, 120, 87] } })
  doc.save(file)
}

const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section data-pdf className="rounded bg-white p-3 shadow">
    <h3 className="font-bold">{title}</h3>
    {note && <p className="mb-1 text-xs text-gray-500">{note}</p>}
    {children}
  </section>
)

function Bars({ data, bars, vertical, refs, height = 240, domain }: {
  data: any[]; bars: { key: string; color: string; name?: string }[]; vertical?: boolean
  refs?: number[]; height?: number; domain?: [number, number] }) {
  const tick = { fontSize: 11 }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={vertical ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis {...((vertical ? { type: 'number', domain } : { dataKey: 'name' }) as any)} tick={tick} />
        <YAxis {...((vertical ? { type: 'category', dataKey: 'name', width: 110 } : { domain }) as any)} tick={tick} />
        <Tooltip />
        {bars.length > 1 && <Legend />}
        {refs?.map(v => vertical
          ? <ReferenceLine key={v} x={v} stroke={C.red} strokeDasharray="4 4" />
          : <ReferenceLine key={v} y={v} stroke={C.red} strokeDasharray="4 4" />)}
        {bars.map(b => (
          <Bar key={b.key} dataKey={b.key} name={b.name ?? b.key} fill={b.color} isAnimationActive={false}>
            {data.some(d => d.fill) && data.map((d, i) => <Cell key={i} fill={d.fill ?? b.color} />)}
          </Bar>))}
      </BarChart>
    </ResponsiveContainer>
  )
}

function Overview({ d, terms }: { d: any; terms: T[] }) {
  if (d.empty) return <p className="rounded bg-white p-4 text-gray-500 shadow">No attendance recorded for these filters.</p>
  const k = d.kpi
  const tiles: [string, string, boolean?][] = [
    ['Overall attendance', p(k.overall)], ['Theory (min 75%)', p(k.theory.percent), k.theory.percent !== null && k.theory.percent < 75],
    ['Practical + activity (min 80%)', p(k.practical.percent), k.practical.percent !== null && k.practical.percent < 80],
    ['Classes held', String(k.classes)], ['Students', String(k.students)],
    ['Below minimum', String(k.short), k.short > 0], ['Borderline (within 5 pts)', String(k.borderline)],
    ['Bunking incidents', String(k.bunks), k.bunks > 0], ['Excused entries', String(k.excused)]]
  const cls = (id: number) => { const t = terms.find(x => x.id === id); return t ? termLabel(t) : '' }
  return (
    <div className="space-y-3">
      <Card title="Summary">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {tiles.map(([l, v, bad]) => (
            <div key={l} className="rounded border p-2"><div className="text-xs text-gray-500">{l}</div>
              <div className={`text-xl font-bold ${bad ? 'text-red-600' : ''}`}>{v}</div></div>))}
        </div>
      </Card>
      <Card title="Key insights">
        <ul className="list-disc space-y-1 pl-5 text-sm">{d.insights.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
      </Card>
      <Card title="Daily attendance trend" note="Blue: each day. Green dashed: 7-day average. Red line: 75%.">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={d.daily} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} /><Tooltip /><Legend />
            <ReferenceLine y={75} stroke={C.red} strokeDasharray="4 4" />
            <Line dataKey="percent" name="Daily %" stroke={C.blue} dot={false} isAnimationActive={false} />
            <Line dataKey="avg7" name="7-day average" stroke={C.green} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>
      <Card title="Attendance by subject" note="Red lines: 75% (theory) and 80% (practical + activity).">
        <Bars data={d.subjects} domain={[0, 100]} refs={[75, 80]}
          bars={[{ key: 'theory', color: C.blue, name: 'Theory' }, { key: 'practical', color: C.green, name: 'Practical + activity' }]} />
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="By weekday" note="Which days students skip most."><Bars data={d.weekday} domain={[0, 100]} refs={[75]} bars={[{ key: 'percent', color: C.blue, name: 'Attendance %' }]} /></Card>
        <Card title="By time of day" note="Attendance by the hour a class starts."><Bars data={d.hour} domain={[0, 100]} refs={[75]} bars={[{ key: 'percent', color: C.green, name: 'Attendance %' }]} /></Card>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Students by attendance band" note="Red bands are below 75%."><Bars data={d.bands} bars={[{ key: 'value', color: C.green, name: 'Students' }]} /></Card>
        <Card title="Present / absent / excused">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart><Pie data={d.mix} dataKey="value" nameKey="name" outerRadius={80} label isAnimationActive={false}>
              {d.mix.map((m: any, i: number) => <Cell key={i} fill={m.fill} />)}</Pie><Tooltip /><Legend /></PieChart>
          </ResponsiveContainer>
        </Card>
      </div>
      {d.offenders.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          <Card title="Most frequent bunkers" note="Present in the first class of the day, absent later.">
            <Bars vertical data={d.offenders} height={Math.max(180, d.offenders.length * 28)} bars={[{ key: 'value', color: C.red, name: 'Incidents' }]} /></Card>
          <Card title="Subjects students leave during">
            <Bars data={d.hotspots} bars={[{ key: 'value', color: C.amber, name: 'Incidents' }]} /></Card>
        </div>)}
      <Card title="Students below the minimum (lowest first)">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-gray-500"><tr><th>Roll</th><th>Name</th><th>Class</th><th>Overall %</th><th>Subjects short</th><th>Bunks</th></tr></thead>
          <tbody>{d.at_risk.map((s: any, i: number) => (
            <tr key={i} className="border-t"><td className="py-1">{s.roll_no}</td><td>{s.name}</td><td>{cls(s.term_id)}</td>
              <td className="font-bold text-red-600">{s.percent}%</td><td>{s.short_subjects}</td><td>{s.bunks}</td></tr>))}</tbody>
        </table></div>
        {d.at_risk.length === 0 && <p className="text-sm text-emerald-700">Everyone meets the minimum.</p>}
      </Card>
    </div>
  )
}

export default function Reports() {
  const [terms, setTerms] = useState<T[]>([])
  const [tab, setTab] = useState('overview')
  const [termId, setTermId] = useState('')
  const [start, setStart] = useState(ago(29))
  const [end, setEnd] = useState(today())
  const [res, setRes] = useState<{ key: string; data: any } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const key = [tab, termId, start, end].join('|')
  const data = res?.key === key ? res.data : null

  useEffect(() => { api('/terms').then(setTerms).catch(e => setErr(e.message)) }, [])
  useEffect(() => {
    let live = true
    setErr('')
    const q = new URLSearchParams({ start, end })
    if (termId && tab !== 'teachers') q.set('term_id', termId)
    api(`/reports/${tab === 'overview' ? 'analytics' : tab}?${q}`)
      .then(r => { if (live) setRes({ key, data: r }) })
      .catch(e => { if (live) { setErr(e.message); setRes({ key, data: tab === 'overview' ? { empty: true } : [] }) } })
    return () => { live = false }
  }, [key])

  const cls = (r: any) => { const t = terms.find(x => x.id === r.term_id); return t ? termLabel(t) : '' }
  const stu = (r: any) => `/mentees/${r.student_id}`
  const TABS: Record<string, { label: string; cols: Col[] }> = {
    overview: { label: 'Overview', cols: [] },
    shortage: { label: 'Shortage', cols: [
      { h: 'Class', v: cls }, { h: 'Roll', v: r => r.roll_no }, { h: 'Name', v: r => r.name, to: stu },
      { h: 'Subject', v: r => r.subject }, { h: 'Type', v: r => kindLabel(r.kind) },
      { h: 'Attended', v: r => `${r.attended}/${r.total}` }, { h: '%', v: r => r.percent }, { h: 'Required %', v: r => r.required }] },
    bunks: { label: 'Bunking', cols: [
      { h: 'Date', v: r => r.date }, { h: 'Class', v: cls }, { h: 'Roll', v: r => r.roll_no },
      { h: 'Name', v: r => r.name, to: stu }, { h: 'Present in first class', v: r => r.first },
      { h: 'Absent from later', v: r => (r.missed ?? []).join('; ') }] },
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
  const term = terms.find(t => t.id === Number(termId))
  const sub = `${term ? termLabel(term) : 'All classes'} · ${start} to ${end} · generated ${new Date().toLocaleDateString()}`
  const ready = data && !(tab === 'overview' ? data.empty : !data.length)

  const csv = () => downloadCsv(`${tab}-report.csv`, data.map((r: any) => Object.fromEntries(cur.cols.map(c => [c.h, String(c.v(r))]))))
  const pdf = async () => {
    setBusy(true); setErr('')
    try {
      if (tab === 'overview') await sectionsPdf(root.current!, 'Attendance report', sub, `attendance-overview-${end}.pdf`)
      else await tablePdf(`${cur.label} report`, sub, cur.cols.map(c => c.h),
        data.map((r: any) => cur.cols.map(c => String(c.v(r)))), `${tab}-report-${end}.pdf`)
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }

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
        <button className="rounded border bg-white px-2 py-1" onClick={() => { setStart(ago(6)); setEnd(today()) }}>7 days</button>
        <button className="rounded border bg-white px-2 py-1" onClick={() => { setStart(ago(29)); setEnd(today()) }}>30 days</button>
        {term?.start_date && <button className="rounded border bg-white px-2 py-1" onClick={() => { setStart(term.start_date!); setEnd(today()) }}>Since class start</button>}
        <span className="ml-auto" />
        {tab !== 'overview' && <button className="rounded border bg-white px-3 py-1 disabled:opacity-40" disabled={!ready} onClick={csv}>CSV</button>}
        <button className="rounded bg-emerald-700 px-3 py-1 text-white disabled:opacity-40" disabled={!ready || busy} onClick={pdf}>
          {busy ? 'Preparing PDF…' : 'Download PDF'}</button>
      </div>
      {tab === 'shortage' && <p className="text-xs text-gray-500">Counted over the chosen dates. Use "Since class start" for the full-term figure. Minimums: theory 75%, practical + activity 80%.</p>}
      {err && <p className="text-red-600">{err}</p>}

      {data === null && <p className="text-gray-500">Loading…</p>}
      {data && tab === 'overview' && <div ref={root}><Overview d={data} terms={terms} /></div>}
      {data && tab !== 'overview' && (
        <div className="overflow-x-auto rounded bg-white shadow">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left"><tr>{cur.cols.map(c => <th key={c.h} className="p-2">{c.h}</th>)}</tr></thead>
            <tbody>
              {data.map((r: any, i: number) => (
                <tr key={i} className="border-t">
                  {cur.cols.map(c => <td key={c.h} className="p-2">{c.to ? <Link className="underline" to={c.to(r)}>{c.v(r)}</Link> : c.v(r)}</td>)}
                </tr>))}
              {data.length === 0 && !err && <tr><td colSpan={cur.cols.length} className="p-3 text-gray-500">Nothing to report for these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}