import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { Button, Card, ColdStartNotice, Input } from '../components/ui'

export default function Login() {
  const { session, login } = useAuth()
  const nav = useNavigate()

  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const [err, setErr] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [slow, setSlow] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [])

  if (session) return <Navigate to="/" replace />

  const syncCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsOn(e.getModifierState('CapsLock'))
    }
  }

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
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1.05fr_1fr]">
      {/* Institutional context panel (desktop) */}
      <aside className="hidden flex-col justify-between border-r border-line bg-surface-subtle px-12 py-10 lg:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-md border border-line-strong bg-surface text-sm font-semibold tracking-wider text-ink"
              aria-hidden="true"
            >
              PRP
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                Amravati, Maharashtra
              </p>
              <p className="text-sm font-semibold text-ink">
                P. R. Pote Patil Ayurved College &amp; Hospital
              </p>
            </div>
          </div>

          <div className="max-w-md space-y-3 pt-8">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              BAMS Academic &amp; Clinical LMS
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Centralized portal for Phase I–III timetables, department postings, attendance records,
              and faculty administration.
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-6 text-xs text-ink-muted">
          <div className="flex items-center justify-between">
            <span>Academic Governance</span>
            <span className="font-medium text-ink">BAMS Curriculum Portal</span>
          </div>
          <p className="text-ink-subtle">
            Authorized institutional accounts only. Session activity may be audited for academic and
            clinical compliance.
          </p>
        </div>
      </aside>

      {/* Sign-in column */}
      <main className="flex flex-col justify-between px-4 py-8 sm:px-8">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
          {/* Compact header for mobile / tablet */}
          <div className="mb-6 space-y-1 lg:hidden">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded border border-line-strong bg-surface text-xs font-semibold text-ink">
                PRP
              </span>
              <span className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                Amravati
              </span>
            </div>
            <h1 className="pt-2 text-lg font-semibold tracking-tight text-ink">
              P. R. Pote Patil Ayurved
            </h1>
            <p className="text-sm text-ink-muted">BAMS LMS · Sign in to continue</p>
          </div>

          <Card className="border-line-strong p-6 sm:p-7">
            <div className="mb-5 space-y-1 border-b border-line pb-4">
              <h2 className="text-base font-semibold text-ink">Sign in</h2>
              <p className="text-xs text-ink-muted">
                Use your college enrollment number, faculty ID, or HOD credentials.
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4" noValidate={false}>
              <Input
                label="Login ID"
                name="login_id"
                autoComplete="username"
                placeholder="e.g. BAMS24-014 or FAC-102"
                value={id}
                onChange={e => setId(e.target.value)}
                required
              />

              <div className="space-y-1">
                <div className="relative">
                  <Input
                    label="Password"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={pw}
                    onChange={e => setPw(e.target.value)}
                    onKeyUp={syncCapsLock}
                    onKeyDown={syncCapsLock}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(v => !v)}
                    className="absolute right-2.5 top-[30px] rounded px-1.5 py-0.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? 'Hide' : 'Show'}
                  </button>
                </div>
                {capsOn && (
                  <p className="text-[11px] text-amber-800">Caps Lock is on.</p>
                )}
              </div>

              {slow && <ColdStartNotice />}

              {err && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-relaxed text-red-800"
                >
                  {err}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                loading={submitting}
                className="w-full"
              >
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </Card>

          <div className="mt-4 flex items-center justify-between px-1 text-xs text-ink-subtle">
            <span>Forgot password? Contact IT / Admin cell</span>
            <span>v1</span>
          </div>
        </div>

        <footer className="mx-auto w-full max-w-sm pt-8 text-center text-[11px] text-ink-subtle lg:hidden">
          P. R. Pote Patil Ayurved College &amp; Hospital, Amravati
        </footer>
      </main>
    </div>
  )
}