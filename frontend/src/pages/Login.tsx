import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

export default function Login() {
  const { session, login } = useAuth()
  const nav = useNavigate()
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  if (session) return <Navigate to="/" replace />
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try { await login(id.trim(), pw); nav('/') } catch (x: any) { setErr(x.message) }
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded bg-white p-6 shadow">
        <h1 className="text-xl font-bold text-emerald-800">P. R. Pote Patil Ayurved · LMS</h1>
        <input className="w-full rounded border p-2" placeholder="Login ID" value={id} onChange={e => setId(e.target.value)} />
        <input className="w-full rounded border p-2" type="password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} />
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="w-full rounded bg-emerald-700 p-2 text-white hover:bg-emerald-800">Log in</button>
      </form>
    </div>
  )
}