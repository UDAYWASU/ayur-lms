import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { Button, Card, ColdStartNotice, Input, Skeleton } from '../components/ui'
import collegeLogo from '../assets/college-logo.png'
import trustLogo from '../assets/trustlogo.png'
import { api } from '../api'

type Notice = { id: number; title: string; body: string; date: string }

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
  const [notices, setNotices] = useState<Notice[] | null>(null)

  useEffect(() => {
    api('/notices/public')
      .then(setNotices)
      .catch(() => setNotices([]))
  }, [])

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
      {/* Institutional Header */}
      <header className="relative z-10 w-full border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex w-full max-w-7xl items-center px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex w-full items-center gap-3 sm:gap-5">
            <a href="/" className="shrink-0">
              <img
                src={collegeLogo}
                alt="P. R. Pote Patil College Logo"
                className="h-16 w-16 object-contain sm:h-20 sm:w-20 md:h-24 md:w-24"
              />
            </a>

            <div className="h-14 w-1 shrink-0 rounded-full bg-orange-500 sm:h-20" />

            <div className="min-w-0 flex-1">
              <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-600 sm:text-xs">
                P. R. Pote Patil
              </p>

              <h1 className="text-sm font-bold leading-tight text-blue-900 sm:text-xl md:text-2xl lg:text-3xl">
                College of Medical Sciences Ayurved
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

            <div className="hidden shrink-0 items-center border-l border-slate-200 pl-4 sm:flex md:pl-6">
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
      <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]">
        {/* Left column: Notices */}
        <aside className="border-b border-line bg-surface-subtle px-4 py-8 sm:px-8 lg:border-b-0 lg:border-r lg:px-10 lg:py-10">
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="flex items-baseline justify-between gap-2 border-b border-line pb-3">
              <div>
                <h2 className="text-base font-semibold text-ink">College Notices</h2>
                <p className="text-xs text-ink-muted">Academic &amp; clinical circulars</p>
              </div>
              {notices && notices.length > 0 && (
                <span className="text-xs tabular-nums text-ink-subtle">{notices.length}</span>
              )}
            </div>

            {notices === null && (
              <Card className="space-y-3 p-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-5/6" />
              </Card>
            )}

            {notices && notices.length === 0 && (
              <Card className="p-5 text-sm text-ink-muted">
                No public notices posted at this time.
              </Card>
            )}

            {notices && notices.length > 0 && (
              <div className="space-y-3">
                {notices.map(n => (
                  <Card key={n.id} className="p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-ink">{n.title}</h3>
                      <span className="text-xs tabular-nums text-ink-subtle">{n.date}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-muted">
                      {n.body}
                    </p>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right column: Sign-in */}
        <main className="flex flex-col justify-between px-4 py-8 sm:px-8 lg:py-10">
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
            <div className="mb-5">
              <h2 className="text-xl font-semibold tracking-tight text-ink">
                Ayurved Academic &amp; Clinical LMS
              </h2>
            </div>

            <Card className="border-line-strong p-6 sm:p-7">
              <div className="mb-5 border-b border-line pb-3.5">
                <h3 className="text-base font-semibold text-ink">Sign in</h3>
              </div>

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