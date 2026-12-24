import { Navigate, useSearchParams } from 'react-router-dom'

export default function AdminPage() {
  const [searchParams] = useSearchParams()
  const requestedTab = (searchParams.get('tab') || '').toLowerCase()

  if (requestedTab === 'users') {
    return <Navigate to="/departments?tab=users" replace />
  }
  if (requestedTab === 'departments') {
    return <Navigate to="/departments" replace />
  }
  if (requestedTab === 'security') {
    return <Navigate to="/audit-logs?tab=security" replace />
  }

  return <Navigate to="/departments?tab=rbac" replace />
}
