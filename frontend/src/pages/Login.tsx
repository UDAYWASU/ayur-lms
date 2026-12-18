import { useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { Button, Card, ColdStartNotice, Input } from '../components/ui'

export default function Login() {
  const { session, login } = useAuth()
  const nav = useNavigate()
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [slow, setSlow] = useState(false)
  const timerRef = useRef<number | null>(null)

  if (session) return <Navigate to="/" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    setErr('')
    setSubmitting(true)
    setSlow(false)
    timerRef.current = window.setTimeout(() => setSlow(true), 4000)

    try {
      await login(id.trim(), pw)
      nav('/')
    } catch (x: unknown) {
      setErr(x instanceof Error ? x.message : 'Unable to sign in. Please check your credentials.')
    } finally {
      if (timerRef.current) window.clearTimeout(timerRef.current)
      setSubmitting(false)
      setSlow(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          <div className="mx-auto mb-3 h-3 w-3 rounded-sm bg-accent" aria-hidden="true" />
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            P. R. Pote Patil Ayurved
          </h1>
          <p className="text-sm text-ink-muted">Sign in to the BAMS LMS</p>
        </div>

        <Card className="p-6">
          <form onSubmit={submit} className="space-y-4">
            <Input
              label="Login ID"
              name="login_id"
              autoComplete="username"
              placeholder="Enter your login ID"
              value={id}
              onChange={e => setId(e.target.value)}
              required
            />
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={pw}
              onChange={e => setPw(e.target.value)}
              required
            />

            {slow && <ColdStartNotice />}

            {err && (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {err}
              </div>
            )}

            <Button type="submit" variant="primary" loading={submitting} className="w-full">
              {submitting ? 'Signing in…' : 'Log in'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}