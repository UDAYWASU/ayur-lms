import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth'

export default function Layout() {
  const { session, logout } = useAuth()
  const links = [['/', 'Home'], ['/timetable', 'Timetable']]
  const r = session?.role
  if (r === 'student') links.push(['/my-attendance', 'My attendance'])
  else links.push(['/sessions', 'Attendance'])
  if (r === 'super_admin' || r === 'principal' || r === 'hod') links.push(['/monitoring', 'Monitoring'], ['/users', 'Users'])
  if (r === 'super_admin') links.push(['/terms', 'Classes & students'], ['/timetable/edit', 'Edit timetable'])
  if (session?.role === 'super_admin') links.push(['/timetable/edit', 'Edit timetable'])
  return (
    <div className="min-h-screen">
      <header className="bg-emerald-800 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <b className="mr-4">Ayur LMS</b>
          <nav className="flex flex-1 flex-wrap gap-1">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) =>
                `rounded px-3 py-1 text-sm ${isActive ? 'bg-white/20' : 'hover:bg-white/10'}`}>{label}</NavLink>
            ))}
          </nav>
          <span className="text-sm">{session?.name} · {session?.role.replace('_', ' ')}</span>
          <button onClick={logout} className="rounded bg-white/15 px-3 py-1 text-sm hover:bg-white/25">Log out</button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4"><Outlet /></main>
    </div>
  )
}