import { Component, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth, type Role } from './auth'
import Layout from './components/Layout'
import { Card, ErrorState } from './components/ui'
import Login from './pages/Login'
import ChangePassword from './pages/ChangePassword'
import Home from './pages/Home'
import Timetable from './pages/Timetable'
import TimetableEditor from './pages/TimetableEditor'
import Users from './pages/Users'
import Terms from './pages/Terms'
import Sessions from './pages/Sessions'
import Mark from './pages/Mark'
import Monitoring from './pages/Monitoring'
import MyAttendance from './pages/MyAttendance'
import Subjects from './pages/Subjects'
import Subject from './pages/Subject'
import TestManage from './pages/TestManage'
import TakeTest from './pages/TakeTest'
import Promotion from './pages/Promotion'
import Reports from './pages/Reports'
import Mentees from './pages/Mentees'
import MenteeDetail from './pages/MenteeDetail'
import Leaves from './pages/Leaves'
import Notices from './pages/Notices'

class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null }
  static getDerivedStateFromError(error: Error) {
    return { error: error.message || 'Unexpected rendering error.' }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-xl p-6">
          <Card className="p-4">
            <ErrorState
              message={this.state.error}
              onRetry={() => this.setState({ error: null })}
            />
          </Card>
        </div>
      )
    }
    return this.props.children
  }
}

function Guard({ roles }: { roles?: Role[] }) {
  const { session } = useAuth()
  if (!session) return <Navigate to="/login" replace />
  if (session.must_change_password) return <Navigate to="/change-password" replace />
  if (roles && !roles.includes(session.role)) return <Navigate to="/" replace />
  return <Layout />
}

export default function App() {
  return (
    <RouteErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route element={<Guard />}>
            <Route path="leaves" element={<Leaves />} />
            <Route path="subjects" element={<Subjects />} />
            <Route path="subjects/:oid" element={<Subject />} />
            <Route path="subjects/:oid/tests/:tid" element={<TestManage />} />
            <Route path="subjects/:oid/tests/:tid/take" element={<TakeTest />} />
            <Route path="users" element={<Users />} />
            <Route index element={<Home />} />
            <Route path="timetable" element={<Timetable />} />
          </Route>
          <Route element={<Guard roles={['super_admin']} />}>
            <Route path="promotion" element={<Promotion />} />
            <Route path="terms" element={<Terms />} />
            <Route path="timetable/edit" element={<TimetableEditor />} />
            <Route path="reports" element={<Reports />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
          <Route element={<Guard roles={['super_admin', 'principal', 'hod', 'teacher']} />}>
            <Route path="sessions" element={<Sessions />} />
            <Route path="sessions/:id" element={<Mark />} />
            <Route path="mentees" element={<Mentees />} />
            <Route path="mentees/:id" element={<MenteeDetail />} />
          </Route>
          <Route element={<Guard roles={['super_admin', 'principal', 'hod']} />}>
            <Route path="monitoring" element={<Monitoring />} />
          </Route>
          <Route element={<Guard roles={['student']} />}>
            <Route path="my-attendance" element={<MyAttendance />} />
          </Route>
        <Route element={<Guard roles={['super_admin', 'principal']} />}>
          <Route path="notices" element={<Notices />} />
        </Route>
        </Routes>
      </BrowserRouter>
    </RouteErrorBoundary>
  )
}