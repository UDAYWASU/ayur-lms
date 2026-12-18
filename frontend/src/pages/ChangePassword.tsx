import { useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { Button, Card, ColdStartNotice, Input, PageHeader } from '../components/ui'

export default function ChangePassword() {
  const { session, changePassword, logout } = useAuth()
  const nav = useNavigate()
  const [o, setO] = useState('')
  const [n, setN] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [slow, setSlow] = useState(false)
  const timerRef = useRef<number | null>(null)

  if (!session) return <Navigate to="/login" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    setErr('')
    setSaving(true)
    setSlow(false)
    timerRef.current = window.setTimeout(() => setSlow(true), 4000)
    try {
      await changePassword(o, n)
      nav('/')
    } catch (x: unknown) {
      setErr(x instanceof Error ? x.message : 'Unable to update password.')
    } finally {
      if (timerRef.current) window.clearTimeout(timerRef.current)
      setSaving(false)
      setSlow(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8">
      <Card className="w-full max-w-sm p-6">
        <PageHeader
          title="Set a new password"
          description="Choose a password with at least 8 characters."
        />
        <form onSubmit={submit} className="mt-4 space-y-4">
          <Input
            label="Current (temporary) password"
            type="password"
            autoComplete="current-password"
            value={o}
            onChange={e => setO(e.target.value)}
            required
          />
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            placeholder="8+ characters"
            value={n}
            onChange={e => setN(e.target.value)}
            required
          />
          {slow && <ColdStartNotice />}
          {err && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {err}
            </div>
          )}
          <Button type="submit" variant="primary" loading={saving} className="w-full">
            {saving ? 'Saving…' : 'Save password'}
          </Button>
          <Button type="button" variant="ghost" onClick={logout} className="w-full">
            Log out
          </Button>
        </form>
      </Card>
    </div>
  )
}