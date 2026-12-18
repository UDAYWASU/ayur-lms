import { createContext, useContext, useState, type ReactNode } from 'react'
import { api } from './api'

export type Role = 'super_admin' | 'principal' | 'hod' | 'teacher' | 'student'
export interface Session { token: string; name: string; role: Role; must_change_password: boolean }
interface Ctx {
  session: Session | null
  login: (id: string, pw: string) => Promise<void>
  changePassword: (o: string, n: string) => Promise<void>
  logout: () => void
}
const AuthCtx = createContext<Ctx>(null!)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => JSON.parse(localStorage.getItem('session') || 'null'))
  const save = (s: Session | null) => {
    if (s) { localStorage.setItem('token', s.token); localStorage.setItem('session', JSON.stringify(s)) }
    else localStorage.clear()
    setSession(s)
  }
  return (
    <AuthCtx.Provider value={{
      session,
      login: async (login_id, password) => save(await api('/auth/login', { body: { login_id, password } })),
      changePassword: async (old_password, new_password) =>
        save(await api('/auth/change-password', { body: { old_password, new_password } })),
      logout: () => save(null),
    }}>{children}</AuthCtx.Provider>
  )
}