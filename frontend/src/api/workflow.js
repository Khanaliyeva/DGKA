import api from './axios'

// ==================== WORKFLOW & DIGITAL SIGNATURE ====================

export async function getMyPendingWorkflowSteps(allActive = false) {
  const { data } = await api.get('/workflow/my-pending', {
    params: allActive ? { allActive: true } : undefined,
  })
  return data
}

export async function getWorkflowSteps(documentId) {
  const { data } = await api.get(`/documents/${documentId}/workflow`)
  return data
}

export async function setupWorkflow(documentId, steps, executionMode = 'Sequential') {
  const { data } = await api.post(`/documents/${documentId}/workflow`, {
    executionMode,
    steps,
  })
  return data
}

export async function decideWorkflowStep(documentId, stepId, payload) {
  const { data } = await api.post(`/documents/${documentId}/workflow/steps/${stepId}/decision`, payload)
  return data
}

export async function forwardDocument(documentId, payload) {
  const { data } = await api.post(`/documents/${documentId}/workflow/forward`, payload)
  return data
}

export async function addWorkflowStep(documentId, payload) {
  const { data } = await api.post(`/documents/${documentId}/workflow/steps`, payload)
  return data
}

export async function updateWorkflowStep(documentId, stepId, payload) {
  const { data } = await api.put(`/documents/${documentId}/workflow/steps/${stepId}`, payload)
  return data
}

// ==================== RESOLUTIONS & TASKS ====================

export async function getTasks(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false)
  )
  const { data } = await api.get('/tasks', { params: cleanParams })
  return data
}

export async function getDocumentTasks(documentId) {
  const { data } = await api.get(`/documents/${documentId}/tasks`)
  return data
}

export async function createDocumentTask(documentId, payload) {
  const { data } = await api.post(`/documents/${documentId}/tasks`, payload)
  return data
}

export async function acceptTask(taskId) {
  const { data } = await api.post(`/tasks/${taskId}/accept`)
  return data
}

export async function updateTaskProgress(taskId, payload) {
  const { data } = await api.patch(`/tasks/${taskId}/progress`, payload)
  return data
}

// ==================== NOTIFICATIONS ====================

export async function getNotifications(limit = 30) {
  const { data } = await api.get('/notifications', { params: { limit } })
  return data
}

export async function getUnreadNotificationCount() {
  const { data } = await api.get('/notifications/unread-count')
  return data.unreadCount ?? 0
}

export async function markNotificationAsRead(id) {
  const { data } = await api.patch(`/notifications/${id}/read`)
  return data
}

export async function markAllNotificationsAsRead() {
  const { data } = await api.patch('/notifications/read-all')
  return data
}

// ==================== ATTACHMENTS ====================

export async function getDocumentAttachments(documentId) {
  const { data } = await api.get(`/documents/${documentId}/attachments`)
  return data
}

export async function uploadDocumentAttachment(documentId, file, onUploadProgress) {
  const formData = new FormData()
  formData.append('file', file)
  const { data } = await api.post(`/documents/${documentId}/attachments`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  })
  return data
}

export async function downloadDocumentAttachment(documentId, attachmentId, originalFileName, inline = false) {
  const response = await api.get(`/documents/${documentId}/attachments/${attachmentId}/download`, {
    params: { inline },
    responseType: 'blob',
  })

  const blob = new Blob([response.data], { type: response.headers['content-type'] || 'application/octet-stream' })
  const url = window.URL.createObjectURL(blob)

  if (inline) {
    window.open(url, '_blank', 'noopener,noreferrer')
    setTimeout(() => window.URL.revokeObjectURL(url), 60_000)
  } else {
    const link = document.createElement('a')
    link.href = url
    link.download = originalFileName || 'document-attachment'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => window.URL.revokeObjectURL(url), 10_000)
  }
}

export async function deleteDocumentAttachment(documentId, attachmentId) {
  const { data } = await api.delete(`/documents/${documentId}/attachments/${attachmentId}`)
  return data
}
