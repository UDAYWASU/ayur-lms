import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { Button, Card, ColdStartNotice, Input } from '../components/ui'
import collegeLogo from '../assets/college-logo.png' // Adjust path & extension as needed
import trustLogo from '../assets/trustlogo.png'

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
    <div className="flex min-h-screen flex-col bg-canvas">

{/* Modern Institutional Header */}
<header className="relative z-10 w-full border-b border-slate-200 bg-white shadow-sm">
  <div className="mx-auto flex w-full max-w-7xl items-center px-4 py-3 sm:px-6 lg:px-8">

    {/* College identity */}
    <div className="flex w-full items-center gap-3 sm:gap-5">

      {/* College logo */}
      <a href="/" className="shrink-0">
        <img
          src={collegeLogo}
          alt="P. R. Pote Patil College Logo"
          className="h-16 w-16 object-contain sm:h-20 sm:w-20 md:h-24 md:w-24"
        />
      </a>

      {/* Orange divider */}
      <div className="h-14 w-1 shrink-0 rounded-full bg-orange-500 sm:h-20" />

      {/* College details */}
      <div className="min-w-0 flex-1">
        <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-600 sm:text-xs">
          P. R. Pote Patil
        </p>

        <h1 className="text-sm font-bold leading-tight text-blue-900 sm:text-xl md:text-2xl lg:text-3xl">
          College of Medical Sciences Ayurveda
        </h1>

        <p className="mt-1 text-[11px] font-medium text-slate-600 sm:text-sm">
          Amravati, Maharashtra
        </p>

        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-slate-500 sm:text-xs">
          <span>Recognised by NCISM, New Delhi</span>
          <span className="hidden text-orange-400 sm:inline">•</span>
          <span>Affiliated to MUHS, Nashik</span>
        </div>
      </div>

      {/* Optional trust logo */}
      <div className="hidden shrink-0 items-center border-l border-slate-200 pl-4 sm:flex md:pl-6">
        {/* Add trust logo when available */}
        <img
          src={trustLogo}
          alt="Trust Logo"
          className="h-16 w-16 object-contain md:h-20 md:w-20"
        />
      </div>

    </div>
  </div>
</header>



      {/* Main content area */}
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        {/* Institutional context panel (desktop) */}
        <aside className="hidden flex-col justify-between border-r border-line bg-surface-subtle px-12 py-12 lg:flex">
          <div className="max-w-md space-y-4">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
              Amravati, Maharashtra
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-ink">
              BAMS Academic &amp; Clinical LMS
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Centralized portal for Phase I–III timetables, department postings, attendance records,
              and faculty administration.
            </p>
          </div>

          <div className="space-y-3 border-t border-line pt-6 text-xs text-ink-muted">
            <div className="flex items-center justify-between">
              <span>Academic Governance</span>
              <span className="font-medium text-ink">BAMS Curriculum Portal</span>
            </div>
            <p className="text-ink-subtle">
              Authorized institutional accounts only. Session activity may be audited for academic
              and clinical compliance.
            </p>
          </div>
        </aside>

        {/* Sign-in column */}
        <main className="flex flex-col justify-between px-4 py-8 sm:px-8">
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
            {/* Compact title for mobile / tablet */}
            <div className="mb-5 text-center lg:hidden">
              <h1 className="text-lg font-semibold tracking-tight text-ink">
                BAMS Academic &amp; Clinical LMS
              </h1>
              <p className="mt-1 text-xs text-ink-muted">Sign in to continue</p>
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
    </div>
  )
}