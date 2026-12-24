import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api'
import { termLabel, type Term } from '../components/Grid'
import { today } from './Sessions'
import { downloadCsv } from './Users'
import collegeLogo from '../assets/college-logo.png'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '../components/ui'

type T = Term & { start_date?: string }
type Col = { h: string; v: (r: any) => string | number; to?: (r: any) => string }

const C = { green: '#047857', red: '#dc2626', blue: '#0284c7' }
const ago = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA')
const kindLabel = (k: string) =>
  k === 'practical' ? 'Practical + activity' : k === 'theory' ? 'Theory' : k
const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v}%`)
const selectCls = 'min-h-9 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink'

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch(collegeLogo)
    const blob = await res.blob()
    return await new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function buildStructuredPdf(opts: {
  reportTitle: string
  scopeLine: string
  generatedOn: string
  tab: string
  kpi?: Record<string, any>
  insights?: string[]
  rows: Record<string, string>[]
  sourceRows: Record<string, string>[]
}) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const logo = await loadLogoDataUrl()

  // Page 1: Institutional Cover & Scope
  if (logo) {
    doc.addImage(logo, 'PNG', 14, 16, 22, 22)
  }
  doc.setFontSize(9)
  doc.setTextColor(180, 83, 9)
  doc.text('P. R. POTE PATIL COLLEGE OF MEDICAL SCIENCES AYURVED, AMRAVATI', 42, 21)

  doc.setFontSize(18)
  doc.setTextColor(15, 23, 42)
  doc.text(opts.reportTitle, 42, 30)

  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  doc.text(opts.scopeLine, 14, 52)
  doc.text(`Generated: ${opts.generatedOn}`, 14, 58)
  doc.text('Statutory Thresholds: Theory 75% · Practical + Activity 80%', 14, 64)

  if (opts.kpi) {
    const kpiBody = [
      ['Overall Attendance', fmtPct(opts.kpi.overall)],
      ['Theory Attendance', fmtPct(opts.kpi.theory?.percent)],
      ['Practical + Activity', fmtPct(opts.kpi.practical?.percent)],
      ['Sessions Held', String(opts.kpi.classes ?? '—')],
      ['Students Evaluated', String(opts.kpi.students ?? '—')],
      ['Below Minimum', String(opts.kpi.short ?? '—')],
      ['Bunking Incidents', String(opts.kpi.bunks ?? '—')],
    ]
    autoTable(doc, {
      head: [['Key Metric', 'Value']],
      body: kpiBody,
      startY: 74,
      theme: 'grid',
      headStyles: { fillColor: [4, 120, 87] },
      styles: { fontSize: 9 },
    })
  }

  if (opts.insights?.length) {
    const y = ((doc as any).lastAutoTable?.finalY ?? 130) + 10
    doc.setFontSize(11)
    doc.setTextColor(15, 23, 42)
    doc.text('Key Findings', 14, y)
    doc.setFontSize(9.5)
    doc.setTextColor(51, 65, 85)
    opts.insights.forEach((line, i) => {
      doc.text(`• ${line}`, 16, y + 7 + i * 6, { maxWidth: 178 })
    })
  }

  // Page 2: Primary Report Data
  doc.addPage()
  doc.setFontSize(14)
  doc.setTextColor(15, 23, 42)
  doc.text(`${opts.reportTitle} — Summary`, 14, 16)
  if (opts.rows.length > 0) {
    const head = Object.keys(opts.rows[0])
    const body = opts.rows.map(r => head.map(h => r[h] ?? ''))
    autoTable(doc, {
      head: [head],
      body,
      startY: 22,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [4, 120, 87] },
    })
  }

  // Appendix: Source Data Used to Build This Report
  doc.addPage()
  doc.setFontSize(14)
  doc.setTextColor(15, 23, 42)
  doc.text('Appendix — Source Data Used in Report', 14, 16)
  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  doc.text(opts.scopeLine, 14, 22)

  const appendixRows = opts.sourceRows.length > 0 ? opts.sourceRows : opts.rows
  if (appendixRows.length > 0) {
    const head = Object.keys(appendixRows[0])
    const body = appendixRows.slice(0, 500).map(r => head.map(h => r[h] ?? ''))
    autoTable(doc, {
      head: [head],
      body,
      startY: 28,
      styles: { fontSize: 7.5 },
      headStyles: { fillColor: [30, 41, 59] },
    })
  }

  doc.save(`${opts.tab}-report-${opts.generatedOn}.pdf`)
}

export default function Reports() {
  const [terms, setTerms] = useState<T[]>([])
  const [tab, setTab] = useState('overview')
  const [termId, setTermId] = useState('')
  const [start, setStart] = useState(ago(29))
  const [end, setEnd] = useState(today())
  const [search, setSearch] = useState('')
  const [shortOnly, setShortOnly] = useState(false)
  const [sortBy, setSortBy] = useState<{ col: string; dir: 'asc' | 'desc' } | null>(null)
  const [res, setRes] = useState<{ key: string; data: any } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const key = [tab, termId, start, end].join('|')
  const data = res?.key === key ? res.data : null

  useEffect(() => {
    api('/terms')
      .then(setTerms)
      .catch(e => setErr(e.message))
  }, [])

  useEffect(() => {
    let live = true
    setErr('')
    const q = new URLSearchParams({ start, end })
    if (termId && tab !== 'teachers') q.set('term_id', termId)
    api(`/reports/${tab === 'overview' ? 'analytics' : tab}?${q}`)
      .then(r => {
        if (live) setRes({ key, data: r })
      })
      .catch(e => {
        if (live) {
          setErr(e.message)
          setRes({ key, data: tab === 'overview' ? { empty: true } : [] })
        }
      })
    return () => {
      live = false
    }
  }, [key])

  const termLabelFor = (id: number) => {
    const t = terms.find(x => x.id === id)
    return t ? termLabel(t) : ''
  }

  const TABS: Record<string, { label: string; cols: Col[] }> = {
    overview: { label: 'Overview', cols: [] },
    shortage: {
      label: 'Shortage',
      cols: [
        { h: 'Class', v: r => termLabelFor(r.term_id) },
        { h: 'Roll', v: r => r.roll_no },
        { h: 'Name', v: r => r.name, to: r => `/mentees/${r.student_id}` },
        { h: 'Subject', v: r => r.subject },
        { h: 'Type', v: r => kindLabel(r.kind) },
        { h: 'Attended', v: r => `${r.attended}/${r.total}` },
        { h: '%', v: r => r.percent },
        { h: 'Required %', v: r => r.required },
      ],
    },
    bunks: {
      label: 'Bunking',
      cols: [
        { h: 'Date', v: r => r.date },
        { h: 'Class', v: r => termLabelFor(r.term_id) },
        { h: 'Roll', v: r => r.roll_no },
        { h: 'Name', v: r => r.name, to: r => `/mentees/${r.student_id}` },
        { h: 'First class', v: r => r.first },
        { h: 'Missed later', v: r => (r.missed ?? []).join('; ') },
      ],
    },
    excused: {
      label: 'Excused',
      cols: [
        { h: 'Date', v: r => r.date },
        { h: 'Class', v: r => termLabelFor(r.term_id) },
        { h: 'Roll', v: r => r.roll_no },
        { h: 'Name', v: r => r.name, to: r => `/mentees/${r.student_id}` },
        { h: 'Subject', v: r => r.subject },
        { h: 'Reason', v: r => r.reason ?? '' },
      ],
    },
    daily: {
      label: 'Daily',
      cols: [
        { h: 'Date', v: r => r.date },
        { h: 'Class', v: r => termLabelFor(r.term_id) },
        { h: 'Sessions', v: r => r.sessions },
        { h: 'Present', v: r => r.present },
        { h: 'Absent', v: r => r.absent },
        { h: 'Excused', v: r => r.excused },
        { h: '%', v: r => r.percent },
      ],
    },
    teachers: {
      label: 'Teachers',
      cols: [
        { h: 'Teacher', v: r => r.teacher },
        { h: 'Scheduled', v: r => r.scheduled },
        { h: 'Conducted', v: r => r.conducted },
        { h: 'Missed', v: r => r.missed },
        { h: 'Cancelled', v: r => r.cancelled },
        { h: 'Sub out', v: r => r.substituted_out },
        { h: 'Sub in', v: r => r.substituted_in },
        { h: 'Pending', v: r => r.pending },
      ],
    },
    mentors: {
      label: 'Mentors',
      cols: [
        { h: 'Mentor', v: r => r.mentor },
        { h: 'Mentees', v: r => r.mentees },
        { h: 'Short', v: r => r.students_short },
        { h: 'Entries', v: r => r.shortage_entries },
      ],
    },
  }

  const cur = TABS[tab]
  const selectedTerm = terms.find(t => t.id === Number(termId))
  const scopeLine = `${selectedTerm ? termLabel(selectedTerm) : 'All classes'} · ${start} to ${end}`
  const generatedOn = new Date().toLocaleDateString('en-IN')

  const filteredTableRows = useMemo(() => {
    if (!Array.isArray(data)) return []
    const q = search.trim().toLowerCase()
    const base = q
      ? data.filter((r: any) =>
          cur.cols.some(c => String(c.v(r) ?? '').toLowerCase().includes(q)),
        )
      : data
    if (!sortBy) return base
    const col = cur.cols.find(c => c.h === sortBy.col)
    if (!col) return base
    return [...base].sort((a, b) => {
      const av = col.v(a)
      const bv = col.v(b)
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv))
      return sortBy.dir === 'asc' ? cmp : -cmp
    })
  }, [data, search, sortBy, cur.cols])

  const filteredRisk = useMemo(() => {
    const list: any[] = data?.at_risk ?? []
    const q = search.trim().toLowerCase()
    return list.filter(s => {
      if (shortOnly && s.short_subjects < 2) return false
      if (!q) return true
      return s.name.toLowerCase().includes(q) || String(s.roll_no).toLowerCase().includes(q)
    })
  }, [data?.at_risk, search, shortOnly])

  const ready =
    data && (tab === 'overview' ? !data.empty : filteredTableRows.length > 0)

  const toggleSort = (h: string) =>
    setSortBy(prev =>
      prev?.col === h
        ? { col: h, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { col: h, dir: 'asc' },
    )

  const exportCsv = () => {
    if (tab === 'overview') {
      const src = data?.source_data?.subject_summary ?? []
      downloadCsv(`overview-source-${end}.csv`, src)
      return
    }
    downloadCsv(
      `${tab}-report-${end}.csv`,
      filteredTableRows.map((r: any) =>
        Object.fromEntries(cur.cols.map(c => [c.h, String(c.v(r) ?? '')])),
      ),
    )
  }

  const exportPdf = async () => {
    if (!data) return
    setBusy(true)
    setErr('')
    try {
      const rows =
        tab === 'overview'
          ? filteredRisk.map(s => ({
              Roll: String(s.roll_no),
              Name: s.name,
              Class: termLabelFor(s.term_id),
              Attendance: fmtPct(s.percent),
              'Subjects Short': String(s.short_subjects),
              Bunks: String(s.bunks),
            }))
          : filteredTableRows.map((r: any) =>
              Object.fromEntries(cur.cols.map(c => [c.h, String(c.v(r) ?? '')])),
            )

      const sourceRows =
        tab === 'overview'
          ? (data.source_data?.subject_summary ?? []).map((r: any) => ({
              Class: termLabelFor(r.term_id ?? Number(termId)),
              Roll: String(r.roll_no),
              Student: r.name,
              Subject: r.subject,
              Type: r.kind,
              Attended: `${r.attended}/${r.total}`,
              Pct: fmtPct(r.percent),
              Min: `${r.required}%`,
              Short: r.short ? 'Yes' : 'No',
            }))
          : rows

      await buildStructuredPdf({
        reportTitle: `${cur.label} Report`,
        scopeLine,
        generatedOn,
        tab,
        kpi: data.kpi,
        insights: data.insights,
        rows,
        sourceRows,
      })
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports"
        description="Compliance analytics, shortage registers, and structured PDF/CSV exports."
      />

      <Card className="space-y-3 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(TABS).map(([k, t]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTab(k)
                  setSortBy(null)
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === k
                    ? 'bg-accent text-white'
                    : 'border border-line bg-surface-subtle text-ink-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter rows..."
            className="h-8 w-44 rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs">
          {tab !== 'teachers' && (
            <select
              aria-label="Class filter"
              className={selectCls}
              value={termId}
              onChange={e => setTermId(e.target.value)}
            >
              <option value="">All classes</option>
              {terms.map(t => (
                <option key={t.id} value={t.id}>
                  {termLabel(t)}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            className={selectCls}
            value={start}
            onChange={e => setStart(e.target.value)}
          />
          <span className="text-ink-subtle">to</span>
          <input
            type="date"
            className={selectCls}
            value={end}
            max={today()}
            onChange={e => setEnd(e.target.value)}
          />
          <Button
            className="min-h-8 px-2.5 text-xs"
            onClick={() => {
              setStart(ago(6))
              setEnd(today())
            }}
          >
            7d
          </Button>
          <Button
            className="min-h-8 px-2.5 text-xs"
            onClick={() => {
              setStart(ago(29))
              setEnd(today())
            }}
          >
            30d
          </Button>
          {selectedTerm?.start_date && (
            <Button
              className="min-h-8 px-2.5 text-xs"
              onClick={() => {
                setStart(selectedTerm.start_date!)
                setEnd(today())
              }}
            >
              Term start
            </Button>
          )}

          <div className="ml-auto flex items-center gap-2">
            <Button className="min-h-8 px-3 text-xs" disabled={!ready} onClick={exportCsv}>
              CSV
            </Button>
            <Button
              variant="primary"
              className="min-h-8 px-3 text-xs"
              disabled={!ready || busy}
              loading={busy}
              onClick={() => void exportPdf()}
            >
              {busy ? 'Building PDF…' : 'Download PDF'}
            </Button>
          </div>
        </div>
      </Card>

      {err && <ErrorState message={err} />}

      {data === null && (
        <Card className="space-y-3 p-5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-60 w-full" />
        </Card>
      )}

      {data && tab === 'overview' && (
        data.empty ? (
          <Card>
            <EmptyState title="No attendance recorded for these filters" />
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ['Overall', fmtPct(data.kpi.overall), false],
                [
                  'Theory (75%)',
                  fmtPct(data.kpi.theory?.percent),
                  data.kpi.theory?.percent !== null && data.kpi.theory?.percent < 75,
                ],
                [
                  'Practical (80%)',
                  fmtPct(data.kpi.practical?.percent),
                  data.kpi.practical?.percent !== null && data.kpi.practical?.percent < 80,
                ],
                ['Below min', String(data.kpi.short), data.kpi.short > 0],
              ].map(([label, val, bad]) => (
                <Card key={label as string} className="px-3.5 py-2.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                    {label}
                  </div>
                  <div
                    className={`mt-0.5 text-xl font-semibold tabular-nums ${
                      bad ? 'text-red-700' : 'text-ink'
                    }`}
                  >
                    {val}
                  </div>
                </Card>
              ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <Card className="p-4">
                <h3 className="text-sm font-semibold text-ink">Daily attendance trend</h3>
                <p className="mb-2 text-xs text-ink-subtle">Daily % vs 7-day rolling average</p>
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={data.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={v => String(v).slice(5)} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <ReferenceLine y={75} stroke={C.red} strokeDasharray="4 4" />
                    <Line dataKey="percent" name="Daily %" stroke={C.blue} dot={false} />
                    <Line dataKey="avg7" name="7d avg" stroke={C.green} strokeDasharray="4 3" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Card>

              <Card className="p-4">
                <h3 className="text-sm font-semibold text-ink">Subject compliance</h3>
                <p className="mb-2 text-xs text-ink-subtle">Theory (75%) and Practical + activity (80%)</p>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={data.subjects}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <ReferenceLine y={75} stroke={C.red} strokeDasharray="4 4" />
                    <Bar dataKey="theory" name="Theory" fill={C.blue} />
                    <Bar dataKey="practical" name="Practical" fill={C.green} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle/60 px-4 py-2.5">
                <h3 className="text-sm font-semibold text-ink">Students below minimum</h3>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-muted">
                  <input
                    type="checkbox"
                    checked={shortOnly}
                    onChange={e => setShortOnly(e.target.checked)}
                    className="accent-accent"
                  />
                  2+ subjects short
                </label>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-sm">
                  <thead className="bg-surface-subtle text-left text-xs font-medium text-ink-muted">
                    <tr className="border-b border-line">
                      <th className="px-4 py-2">Roll</th>
                      <th className="px-4 py-2">Name</th>
                      <th className="px-4 py-2">Class</th>
                      <th className="px-4 py-2">Attendance</th>
                      <th className="px-4 py-2">Short</th>
                      <th className="px-4 py-2">Bunks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredRisk.map((s: any) => (
                      <tr key={s.student_id} className="hover:bg-surface-subtle/60">
                        <td className="px-4 py-2 font-mono text-xs tabular-nums">{s.roll_no}</td>
                        <td className="px-4 py-2 font-medium">
                          <Link className="text-accent hover:underline" to={`/mentees/${s.student_id}`}>
                            {s.name}
                          </Link>
                        </td>
                        <td className="px-4 py-2 text-ink-muted">{termLabelFor(s.term_id)}</td>
                        <td className="px-4 py-2 font-semibold tabular-nums text-red-700">
                          {fmtPct(s.percent)}
                        </td>
                        <td className="px-4 py-2 tabular-nums">{s.short_subjects}</td>
                        <td className="px-4 py-2 tabular-nums">{s.bunks}</td>
                      </tr>
                    ))}
                    {filteredRisk.length === 0 && (
                      <tr>
                        <td colSpan={6}>
                          <EmptyState title="No students match this filter" />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )
      )}

      {data && tab !== 'overview' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-surface-subtle">
                <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                  {cur.cols.map(c => (
                    <th key={c.h} className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSort(c.h)}
                        className="inline-flex items-center gap-1 hover:text-ink"
                      >
                        {c.h}
                        {sortBy?.col === c.h && (
                          <span className="text-[10px]">
                            {sortBy.dir === 'asc' ? '▲' : '▼'}
                          </span>
                        )}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredTableRows.map((r: any, i: number) => (
                  <tr key={i} className="hover:bg-surface-subtle/60">
                    {cur.cols.map(c => (
                      <td key={c.h} className="px-4 py-2.5 tabular-nums">
                        {c.to ? (
                          <Link className="font-medium text-accent hover:underline" to={c.to(r)}>
                            {c.v(r)}
                          </Link>
                        ) : (
                          c.v(r)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {filteredTableRows.length === 0 && (
                  <tr>
                    <td colSpan={cur.cols.length}>
                      <EmptyState title="Nothing to report for these filters" />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}