import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'

type NavGroup = {
  label: string
  items: [string, string][]
}

function getNavGroups(role?: string): NavGroup[] {
  const main: [string, string][] = [['/', 'Home'], ['/timetable', 'Timetable'], ['/subjects', 'Subjects'], ['/leaves', 'Leave']]
  if (role === 'student') main.push(['/my-attendance', 'My attendance'])
  else main.push(['/sessions', 'Attendance'])

  const groups: NavGroup[] = [{ label: 'Workspace', items: main }]

if (role === 'super_admin' || role === 'principal' || role === 'hod') {
  const admin: [string, string][] = [
    ['/monitoring', 'Monitoring'],
    ['/users', 'Users'],
  ]

  if (role === 'super_admin') {
    admin.push(
      ['/terms', 'Classes & students'],
      ['/promotion', 'Promotion'],
      ['/timetable/edit', 'Edit timetable'],
      ['/reports', 'Reports'],
    )
  }

  if (role === 'super_admin' || role === 'principal') {
    admin.push(['/notices', 'Notices'])
  }

  groups.push({ label: 'Administration', items: admin })
}

if (role === 'teacher' || role === 'hod' || role === 'principal') {
  main.push(['/mentees', 'Mentees'])
}

  return groups
}

function formatRole(role?: string) {
  return role ? role.replace(/_/g, ' ') : ''
}

export default function Layout() {
  const { session, logout } = useAuth()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const groups = getNavGroups(session?.role)

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center border-b border-line px-4">
        <span className="h-2.5 w-2.5 rounded-sm bg-accent" aria-hidden="true" />
        <div className="ml-2.5 min-w-0">
          <p className="truncate text-sm font-semibold text-ink">Ayur LMS</p>
          <p className="truncate text-[11px] text-ink-subtle">BAMS Portal</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {groups.map(group => (
          <div key={group.label}>
            <p className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map(([to, label]) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                      `flex min-h-10 items-center rounded-md px-2.5 text-sm transition-colors ${
                        isActive
                          ? 'bg-accent-soft font-medium text-accent'
                          : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <div className="mb-2 px-2">
          <p className="truncate text-sm font-medium text-ink">{session?.name}</p>
          <p className="truncate text-xs capitalize text-ink-subtle">{formatRole(session?.role)}</p>
        </div>
        <button
          onClick={logout}
          className="flex min-h-10 w-full items-center justify-center rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink"
        >
          Log out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-canvas lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-60 lg:border-r lg:border-line lg:bg-surface">
        {sidebarContent}
      </aside>

      {/* Mobile top bar */}
      <header
        data-app-shell
        className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden"
      >
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-accent" aria-hidden="true" />
          <span className="text-sm font-semibold text-ink">Ayur LMS</span>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen(o => !o)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-line text-ink hover:bg-surface-subtle"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            {menuOpen ? (
              <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
      </header>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-ink/25" onClick={() => setMenuOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:ml-60 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}