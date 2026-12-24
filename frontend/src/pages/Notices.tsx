import { useEffect, useState } from 'react'
import { api } from '../api'

const cls = 'rounded border p-2 text-sm'

export default function Notices() {
  const [rows, setRows] = useState<any[] | null>(null)
  const [f, setF] = useState({ title: '', body: '', expires_on: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const load = () => api('/notices').then(setRows).catch(e => { setErr(e.message); setRows([]) })
  useEffect(() => { load() }, [])
  const run = async (fn: () => Promise<any>) => {
    setErr(''); setBusy(true)
    try { await fn(); await load() } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Notices</h1>
      <div className="space-y-2 rounded bg-white p-3 shadow">
        <p className="text-xs text-amber-700">Notices appear on the login page and are visible to anyone. Visitors may see changes after up to 5 minutes.</p>
        <input className={`${cls} w-full`} placeholder="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
        <textarea className={`${cls} w-full`} rows={3} placeholder="Message" value={f.body} onChange={e => setF({ ...f, body: e.target.value })} />
        <div className="flex items-center gap-2">
          <label className="text-xs">Hide after (optional)<input type="date" className={`${cls} ml-2`} value={f.expires_on}
            onChange={e => setF({ ...f, expires_on: e.target.value })} /></label>
          <button disabled={busy || f.title.trim().length < 3 || f.body.trim().length < 3}
            className="rounded bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-40"
            onClick={() => run(async () => { await api('/notices', { body: { ...f, expires_on: f.expires_on || null } }); setF({ title: '', body: '', expires_on: '' }) })}>
            Publish</button>
        </div>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {rows === null && <p className="text-gray-500">Loading…</p>}
      {rows?.map(n => (
        <div key={n.id} className="flex items-start gap-3 rounded bg-white p-3 shadow">
          <div className="flex-1">
            <b>{n.title}</b>
            <span className="ml-2 text-xs text-gray-500">{n.by} · {new Date(n.created_at).toLocaleDateString()}{n.expires_on && ` · until ${n.expires_on}`}</span>
            <p className="whitespace-pre-line text-sm text-gray-700">{n.body}</p>
          </div>
          <button className="text-sm text-red-600 underline" onClick={() => { if (confirm('Delete this notice?')) run(() => api(`/notices/${n.id}`, { method: 'DELETE' })) }}>Delete</button>
        </div>))}
      {rows?.length === 0 && !err && <p className="text-gray-500">No notices yet.</p>}
    </div>
  )
}