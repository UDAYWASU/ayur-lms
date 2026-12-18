import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth, type Role } from './auth'
import Layout from './components/Layout'
import Login from './pages/Login'
import ChangePassword from './pages/ChangePassword'
import Home from './pages/Home'
import Timetable from './pages/Timetable'
import TimetableEditor from './pages/TimetableEditor'
import Users from './pages/Users'
import Terms from './pages/Terms'

function Guard({ roles }: { roles?: Role[] }) {
  const { session } = useAuth()
  if (!session) return <Navigate to="/login" replace />
  if (session.must_change_password) return <Navigate to="/change-password" replace />
  if (roles && !roles.includes(session.role)) return <Navigate to="/" replace />
  return <Layout />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route element={<Guard />}>
          <Route path="users" element={<Users />} />
          <Route index element={<Home />} />
          <Route path="timetable" element={<Timetable />} />
        </Route>
        <Route element={<Guard roles={['super_admin']} />}>
          <Route path="terms" element={<Terms />} />
          <Route path="timetable/edit" element={<TimetableEditor />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}