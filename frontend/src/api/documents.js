import api from './axios'

export async function getDocumentMetadata() {
  const { data } = await api.get('/documents/metadata')
  return data
}

export async function getDocuments(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  )
  const { data } = await api.get('/documents', { params: cleanParams })
  return data
}

export async function getDocumentById(id, recordView = true) {
  const { data } = await api.get(`/documents/${id}`, { params: { recordView } })
  return data
}

export async function createDocument(payload) {
  const { data } = await api.post('/documents', payload)
  return data
}

export async function updateDocument(id, payload) {
  const { data } = await api.put(`/documents/${id}`, payload)
  return data
}

export async function updateDocumentStatus(id, status, changeNote = '') {
  const { data } = await api.patch(`/documents/${id}/status`, {
    status,
    changeNote: changeNote.trim() || null,
  })
  return data
}

export async function getDocumentVersions(id) {
  const { data } = await api.get(`/documents/${id}/versions`)
  return data
}

export async function getDocumentAuditLogs(id) {
  const { data } = await api.get(`/documents/${id}/audit-logs`)
  return data
}

export async function getAuditLogs(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  )
  const { data } = await api.get('/audit-logs', { params: cleanParams })
  return data
}
