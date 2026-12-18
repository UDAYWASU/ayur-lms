import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

export default function ChangePassword() {
  const { session, changePassword, logout } = useAuth()
  const nav = useNavigate()
  const [o, setO] = useState('')
  const [n, setN] = useState('')
  const [err, setErr] = useState('')
  if (!session) return <Navigate to="/login" replace />
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try { await changePassword(o, n); nav('/') } catch (x: any) { setErr(x.message) }
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Set a new password</h1>
        <input className="w-full rounded border p-2" type="password" placeholder="Current (temporary) password" value={o} onChange={e => setO(e.target.value)} />
        <input className="w-full rounded border p-2" type="password" placeholder="New password (8+ characters)" value={n} onChange={e => setN(e.target.value)} />
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="w-full rounded bg-emerald-700 p-2 text-white">Save password</button>
        <button type="button" onClick={logout} className="w-full text-sm text-gray-500">Log out</button>
      </form>
    </div>
  )
}