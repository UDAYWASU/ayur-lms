import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'

const cls = 'rounded border p-2 text-sm'
const tone: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800', approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800', cancelled: 'bg-gray-100 text-gray-600' }
const Tag = ({ s }: { s: string }) => <span className={`rounded px-2 py-0.5 text-xs capitalize ${tone[s]}`}>{s}</span>
const today = () => new Date().toLocaleDateString('en-CA')
const range = (r: any) => (r.from_date === r.to_date ? r.from_date : `${r.from_date} → ${r.to_date}`) + ` (${r.days}d)`

export default function Leaves() {
  const { session } = useAuth()
  const role = session!.role
  const applies = ['student', 'teacher', 'hod'].includes(role)
  const reviews = role !== 'student'
  const [mine, setMine] = useState<any[] | null>(null)
  const [inbox, setInbox] = useState<any[] | null>(null)
  const [f, setF] = useState({ from_date: today(), to_date: today(), reason: '' })
  const [filter, setFilter] = useState('pending')
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const loadMine = () => applies ? api('/leaves/mine').then(setMine).catch(e => { setErr(e.message); setMine([]) }) : undefined
  const loadInbox = () => reviews
    ? api(`/leaves/inbox${filter === 'all' ? '' : `?status=${filter}`}`).then(setInbox).catch(e => { setErr(e.message); setInbox([]) })
    : undefined
  useEffect(() => { loadMine() }, [])
  useEffect(() => { setInbox(null); loadInbox() }, [filter])

  const run = async (fn: () => Promise<any>, ok: string) => {
    setErr(''); setMsg(''); setBusy(true)
    try { await fn(); setMsg(ok); await Promise.all([loadMine(), loadInbox()]) } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Leave</h1>
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}

      {applies && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-end gap-2 rounded bg-white p-3 shadow">
            <label className="text-xs">From<input type="date" className={`${cls} block`} value={f.from_date} onChange={e => setF({ ...f, from_date: e.target.value })} /></label>
            <label className="text-xs">To<input type="date" className={`${cls} block`} value={f.to_date} min={f.from_date} onChange={e => setF({ ...f, to_date: e.target.value })} /></label>
            <input className={`${cls} min-w-60 flex-1`} placeholder="Reason" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} />
            <button disabled={busy || f.reason.trim().length < 3} className="rounded bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-40"
              onClick={() => run(async () => { await api('/leaves', { body: f }); setF({ ...f, reason: '' }) }, 'Leave request sent')}>Apply</button>
            <span className="w-full text-xs text-gray-500">
              {role === 'student' ? 'Goes to your mentor and the principal. Either can approve.' : 'Goes to the principal.'}</span>
          </div>
          <div className="overflow-x-auto rounded bg-white shadow">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left"><tr><th className="p-2">Dates</th><th>Reason</th><th>Status</th><th>Decision</th><th></th></tr></thead>
              <tbody>
                {mine === null && <tr><td className="p-3 text-gray-500" colSpan={5}>Loading…</td></tr>}
                {mine?.map(r => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2">{range(r)}</td><td>{r.reason}</td><td><Tag s={r.status} /></td>
                    <td>{r.decided_by ? `${r.decided_by}${r.note ? `: ${r.note}` : ''}` : '—'}</td>
                    <td>{r.status === 'pending' && <button className="underline" onClick={() => run(() => api(`/leaves/${r.id}/cancel`, { method: 'POST' }), 'Cancelled')}>Cancel</button>}</td>
                  </tr>))}
                {mine?.length === 0 && <tr><td className="p-3 text-gray-500" colSpan={5}>No leave requests yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {reviews && (
        <section className="space-y-2">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold">Requests to review</h2>
            <select className={cls} value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="pending">Pending</option><option value="approved">Approved</option>
              <option value="rejected">Rejected</option><option value="all">All</option></select>
          </div>
          <div className="overflow-x-auto rounded bg-white shadow">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left"><tr><th className="p-2">Applicant</th><th>Dates</th><th>Reason</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {inbox === null && <tr><td className="p-3 text-gray-500" colSpan={5}>Loading…</td></tr>}
                {inbox?.map(r => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2">{r.applicant} <span className="text-xs text-gray-500">{r.role}</span></td>
                    <td>{range(r)}</td><td>{r.reason}</td>
                    <td><Tag s={r.status} />{r.decided_by && <span className="ml-1 text-xs text-gray-500">{r.decided_by}</span>}</td>
                    <td className="space-x-1 p-2">
                      {r.can_decide && <>
                        <input className="w-32 rounded border p-1 text-xs" placeholder="Note (optional)" value={notes[r.id] ?? ''}
                          onChange={e => setNotes({ ...notes, [r.id]: e.target.value })} />
                        <button disabled={busy} className="rounded bg-emerald-700 px-2 py-1 text-xs text-white"
                          onClick={() => run(() => api(`/leaves/${r.id}/decide`, { body: { approve: true, note: notes[r.id] || null } }), 'Approved')}>Approve</button>
                        <button disabled={busy} className="rounded bg-red-600 px-2 py-1 text-xs text-white"
                          onClick={() => run(() => api(`/leaves/${r.id}/decide`, { body: { approve: false, note: notes[r.id] || null } }), 'Rejected')}>Reject</button></>}
                    </td>
                  </tr>))}
                {inbox?.length === 0 && <tr><td className="p-3 text-gray-500" colSpan={5}>Nothing here.</td></tr>}
              </tbody>
            </table>
          </div>
          {role === 'super_admin' && <p className="text-xs text-gray-500">You can view all requests. Decisions are made by mentors and the principal.</p>}
        </section>
      )}
    </div>
  )
}