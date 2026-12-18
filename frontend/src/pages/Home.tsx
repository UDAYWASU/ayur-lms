import { useAuth } from '../auth'

export default function Home() {
  const { session } = useAuth()
  return (
    <div className="rounded bg-white p-6 shadow">
      <h1 className="text-xl font-bold">Welcome, {session?.name}</h1>
      <p className="mt-2 text-gray-600">Attendance, study material, assignments and tests will appear here as we build them.</p>
    </div>
  )
}