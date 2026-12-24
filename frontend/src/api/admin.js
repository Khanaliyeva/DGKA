import api from './axios'

// ==================== ANALYTICS ====================

export async function getDashboardAnalytics() {
  const { data } = await api.get('/dashboard/analytics')
  return data
}

// ==================== ARCHIVE & REGISTRY ====================

export async function getArchiveFolders() {
  const { data } = await api.get('/archive/folders')
  return data
}

export async function getArchiveRegistry(params = {}) {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  )
  const { data } = await api.get('/archive/registry', { params: clean })
  return data
}

export async function archiveDocument(documentId, payload) {
  const { data } = await api.post(`/archive/documents/${documentId}`, payload)
  return data
}

export async function restoreArchivedDocument(documentId) {
  const { data } = await api.post(`/archive/documents/${documentId}/restore`)
  return data
}

export async function deleteDocument(documentId) {
  const { data } = await api.delete(`/documents/${documentId}`)
  return data
}

// ==================== DEPARTMENTS & RBAC MATRIX ====================

export async function getDepartments(includeInactive = false) {
  const { data } = await api.get('/departments', {
    params: includeInactive ? { includeInactive: true } : undefined,
  })
  return data
}

export async function getDepartmentUsers(departmentId) {
  const { data } = await api.get(`/departments/${departmentId}/users`)
  return data
}

export async function getRolesMatrix() {
  const { data } = await api.get('/departments/roles-matrix')
  return data
}

// ==================== ADMIN: USERS, ROLES, DEPARTMENTS ====================

export async function getAdminUsers() {
  const { data } = await api.get('/admin/users')
  return data
}

export async function createAdminUser(payload) {
  const { data } = await api.post('/admin/users', payload)
  return data
}

export async function updateAdminUser(userId, payload) {
  const { data } = await api.put(`/admin/users/${userId}`, payload)
  return data
}

export async function removeAdminUser(userId) {
  const { data } = await api.delete(`/admin/users/${userId}`)
  return data
}

export async function getAdminRoles() {
  const { data } = await api.get('/admin/roles')
  return data
}

export async function updateRolePermissions(roleId, permissions) {
  const { data } = await api.put(`/admin/roles/${roleId}/permissions`, { permissions })
  return data
}

export async function createAdminDepartment(payload) {
  const { data } = await api.post('/admin/departments', payload)
  return data
}

export async function updateAdminDepartment(deptId, payload) {
  const { data } = await api.put(`/admin/departments/${deptId}`, payload)
  return data
}

export async function toggleAdminDepartmentStatus(deptId, isActive) {
  const { data } = await api.patch(`/admin/departments/${deptId}/status`, { isActive })
  return data
}

export async function deleteAdminDepartment(deptId) {
  const { data } = await api.delete(`/admin/departments/${deptId}`)
  return data
}

// ==================== SECURITY POLICY & BACKUP ====================

export async function getSecurityPolicy() {
  const { data } = await api.get('/security/policy')
  return data
}

export async function updateSecurityPolicy(payload) {
  const { data } = await api.put('/admin/security/policy', payload)
  return data
}

export async function downloadDatabaseBackup(format = 'json') {
  const response = await api.get('/admin/backup/export', {
    params: { format },
    responseType: 'blob',
  })

  const ext = format === 'sql' ? 'sql' : 'json'
  const blob = new Blob([response.data], {
    type: format === 'sql' ? 'application/sql' : 'application/json',
  })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `dgk_esd_backup_${new Date().toISOString().slice(0, 10)}.${ext}`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => window.URL.revokeObjectURL(url), 10_000)
}
