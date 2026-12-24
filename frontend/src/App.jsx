import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import ProtectedLayout from './layouts/ProtectedLayout'
import AdminPage from './pages/AdminPage'
import ArchivePage from './pages/ArchivePage'
import AuditLogsPage from './pages/AuditLogsPage'
import DashboardPage from './pages/DashboardPage'
import DepartmentsPage from './pages/DepartmentsPage'
import DocumentDetailPage from './pages/DocumentDetailPage'
import DocumentFormPage from './pages/DocumentFormPage'
import DocumentsListPage from './pages/DocumentsListPage'
import LoginPage from './pages/LoginPage'
import ProfilePage from './pages/ProfilePage'
import RegisterPage from './pages/RegisterPage'
import TasksPage from './pages/TasksPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Auth Routes */}
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* JWT Protected Routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<ProtectedLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />

              {/* Core ESD Document Modules */}
              <Route path="/documents" element={<DocumentsListPage key="all" />} />
              <Route
                path="/documents/incoming"
                element={<DocumentsListPage key="incoming" lockedDirection="Daxil olan" />}
              />
              <Route
                path="/documents/outgoing"
                element={<DocumentsListPage key="outgoing" lockedDirection="Çıxan" />}
              />
              <Route
                path="/documents/internal"
                element={<DocumentsListPage key="internal" lockedDirection="Daxili" />}
              />
              <Route path="/documents/new" element={<DocumentFormPage />} />
              <Route path="/documents/create" element={<DocumentFormPage />} />
              <Route path="/documents/:id" element={<DocumentDetailPage />} />
              <Route path="/documents/:id/edit" element={<DocumentFormPage />} />

              {/* Tasks, Archive & System Audit Log */}
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/archive" element={<ArchivePage />} />
              <Route path="/audit-logs" element={<AuditLogsPage />} />

              {/* Organization, Admin RBAC & Profile */}
              <Route path="/departments" element={<DepartmentsPage />} />
              <Route path="/roles-permissions" element={<DepartmentsPage initialView="rbac" />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          {/* Default Redirect */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
