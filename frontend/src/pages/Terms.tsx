import { useEffect, useState } from 'react'
import { api, upload } from '../api'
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
import { downloadCsv } from './Users'

type Stu = { enrollment_id: number; login_id: string; name: string; roll_no: string; group: string; status: string }

export default function Terms() {
  const [sel, setSel] = useState<number>()
  const [f, setF] = useState({ batch_no: '', phase: '1', start_date: '' })
  const [accounts, setAccounts] = useState<{ login_id: string; temp_password: string }[]>([])
  const [err, setErr] = useState('')
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)

  const termsFetch = useFetch<Term[]>(() => api('/terms'), [])
  useEffect(() => {
    if (termsFetch.data?.length && sel === undefined) {
      setSel(termsFetch.data[0].id)
    }
  }, [termsFetch.data, sel])

  const studentsFetch = useFetch<Stu[]>(
    () => api(`/terms/${sel}/students`),
    [sel],
    { enabled: sel !== undefined },
  )

  const addTerm = async () => {
    setErr('')
    setCreating(true)
    try {
      const r = await api('/terms', {
        body: { batch_no: Number(f.batch_no), phase: Number(f.phase), start_date: f.start_date },
      })
      termsFetch.reload()
      setSel(r.id)
      setF({ batch_no: '', phase: '1', start_date: '' })
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setCreating(false)
    }
  }

  const onFile = async (file?: File) => {
    if (!file || !sel) return
    setErr('')
    setImporting(true)
    try {
      const r = await upload(`/terms/${sel}/students/import`, file)
      setAccounts(r.new_accounts)
      studentsFetch.reload()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setImporting(false)
    }
  }

  const students = studentsFetch.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader title="Classes & students" description="Create batch terms and import student rosters via CSV." />

      {(termsFetch.slow && termsFetch.loading) && <ColdStartNotice />}

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Input label="Batch no." type="number" placeholder="e.g. 24" value={f.batch_no} onChange={e => setF({ ...f, batch_no: e.target.value })} className="w-28" />
          <div className="space-y-1.5">
            <label htmlFor="term-phase" className="block text-sm font-medium text-ink">Professional</label>
            <select
              id="term-phase"
              className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
              value={f.phase}
              onChange={e => setF({ ...f, phase: e.target.value })}
            >
              <option value="1">I Professional</option>
              <option value="2">II Professional</option>
              <option value="3">III Professional</option>
            </select>
          </div>
          <Input label="Start date" type="date" value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value })} className="w-auto" />
          <Button variant="primary" loading={creating} onClick={addTerm}>
            Create
          </Button>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Selected class"
          className="min-h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
          value={sel ?? ''}
          onChange={e => {
            setSel(Number(e.target.value))
            setAccounts([])
          }}
        >
          {(termsFetch.data ?? []).map(t => (
            <option key={t.id} value={t.id}>
              {termLabel(t)}
              {t.is_active ? '' : ' (closed)'}
            </option>
          ))}
        </select>
        <label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink hover:bg-surface-subtle">
          {importing ? 'Importing…' : 'Import students (CSV)'}
          <input
            type="file"
            accept=".csv"
            hidden
            disabled={importing}
            onChange={e => {
              onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <span className="text-xs text-ink-subtle">Header: login_id,name,roll_no,group</span>
      </div>

      {accounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>{accounts.length} new accounts created. Temporary passwords are shown only once.</span>
          <Button onClick={() => downloadCsv('student-passwords.csv', accounts)} className="min-h-9 px-3 text-xs">
            Download CSV
          </Button>
          <Button variant="ghost" onClick={() => setAccounts([])} className="min-h-9 px-3 text-xs">
            Dismiss
          </Button>
        </div>
      )}

      {err && <ErrorState message={err} />}
      {studentsFetch.error && !studentsFetch.loading && (
        <ErrorState message={studentsFetch.error} onRetry={studentsFetch.reload} />
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead className="bg-surface-subtle">
              <tr className="border-b border-line text-left text-xs font-medium text-ink-muted">
                <th className="px-4 py-2.5">Roll no.</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Login ID</th>
                <th className="px-4 py-2.5">Group</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {studentsFetch.loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="p-3">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  </tr>
                ))}
              {!studentsFetch.loading && students.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <EmptyState title="No students in this class yet" />
                  </td>
                </tr>
              )}
              {!studentsFetch.loading &&
                students.map(s => (
                  <tr key={s.enrollment_id} className="hover:bg-surface-subtle/60">
                    <td className="px-4 py-2.5 tabular-nums">{s.roll_no}</td>
                    <td className="px-4 py-2.5 font-medium text-ink">{s.name}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{s.login_id}</td>
                    <td className="px-4 py-2.5">{s.group}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={s.status === 'active' ? 'success' : 'warning'}>{s.status}</Badge>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}