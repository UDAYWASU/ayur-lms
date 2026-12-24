import { useEffect, useState } from 'react'
import { api } from '../api'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '../components/ui'

export default function Notices() {
  const [rows, setRows] = useState<any[] | null>(null)
  const [f, setF] = useState({ title: '', body: '', expires_on: '' })
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const load = () =>
    api('/notices')
      .then(setRows)
      .catch(e => {
        setErr(e.message)
        setRows([])
      })

  useEffect(() => {
    void load()
  }, [])

  const run = async (fn: () => Promise<any>) => {
    setErr('')
    setBusy(true)
    try {
      await fn()
      setConfirmId(null)
      await load()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Notices"
        description="Publish public circulars shown on the Ayurved LMS sign-in page."
      />

      <Card className="space-y-3 p-4">
        <p className="text-xs text-amber-900">
          Public visibility: notices appear on the login page. Visitors may see changes after up to 5
          minutes.
        </p>
        <Input
          placeholder="Notice title"
          value={f.title}
          onChange={e => setF({ ...f, title: e.target.value })}
        />
        <textarea
          rows={3}
          placeholder="Message"
          value={f.body}
          onChange={e => setF({ ...f, body: e.target.value })}
          className="w-full rounded-md border border-line-strong bg-surface p-2.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
        />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Input
            label="Hide after (optional)"
            type="date"
            value={f.expires_on}
            onChange={e => setF({ ...f, expires_on: e.target.value })}
            className="w-44"
          />
          <Button
            variant="primary"
            loading={busy}
            disabled={f.title.trim().length < 3 || f.body.trim().length < 3}
            onClick={() =>
              run(async () => {
                await api('/notices', {
                  body: { ...f, expires_on: f.expires_on || null },
                })
                setF({ title: '', body: '', expires_on: '' })
              })
            }
          >
            Publish
          </Button>
        </div>
      </Card>

      {err && <ErrorState message={err} />}

      {rows === null && (
        <Card className="space-y-3 p-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-12 w-full" />
        </Card>
      )}

      <div className="space-y-3">
        {rows?.map(n => (
          <Card key={n.id} className="flex items-start justify-between gap-4 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="text-sm font-semibold text-ink">{n.title}</h2>
                <span className="text-xs text-ink-subtle">
                  {n.by} · {new Date(n.created_at).toLocaleDateString('en-IN')}
                  {n.expires_on ? ` · until ${n.expires_on}` : ''}
                </span>
              </div>
              <p className="mt-1.5 whitespace-pre-line text-sm text-ink-muted">{n.body}</p>
            </div>

            {confirmId === n.id ? (
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  variant="danger"
                  loading={busy}
                  className="min-h-8 px-2.5 text-xs"
                  onClick={() => run(() => api(`/notices/${n.id}`, { method: 'DELETE' }))}
                >
                  Confirm
                </Button>
                <Button
                  className="min-h-8 px-2.5 text-xs"
                  onClick={() => setConfirmId(null)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                className="min-h-8 shrink-0 px-2.5 text-xs text-red-700"
                onClick={() => setConfirmId(n.id)}
              >
                Delete
              </Button>
            )}
          </Card>
        ))}
      </div>

      {rows?.length === 0 && !err && (
        <Card>
          <EmptyState title="No notices yet" />
        </Card>
      )}
    </div>
  )
}