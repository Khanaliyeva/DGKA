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

export const QR_PUBLIC_BASE_URL_STORAGE_KEY = 'dgk_esd_qr_public_base_url'

export function normalizeQrBaseUrl(rawInput) {
  let trimmed = (rawInput || '').trim().replace(/\/+$/, '')
  if (!trimmed) return ''

  if (!/^https?:\/\//i.test(trimmed)) {
    if (trimmed.startsWith('/')) {
      trimmed = `${window.location.origin}${trimmed}`
    } else {
      // Bare LAN IP without port (e.g. "192.168.1.25") -> default backend port 5000
      const isBareIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(trimmed)
      trimmed = isBareIpv4 ? `http://${trimmed}:5000` : `http://${trimmed}`
    }
  }

  return trimmed.replace(/\/+$/, '')
}

export function isLocalhostUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test((url || '').trim())
}

export function buildQrPdfUrl(documentId, qrPdfToken, overrideBaseUrl = '') {
  const envPublicBase = import.meta.env.VITE_QR_PUBLIC_BASE_URL || ''
  const rawBase = overrideBaseUrl || envPublicBase || api.defaults.baseURL || '/api'
  let normalizedBase = normalizeQrBaseUrl(rawBase)

  if (!normalizedBase) {
    normalizedBase = `${window.location.origin}/api`
  }

  if (!/\/api$/i.test(normalizedBase)) {
    normalizedBase = `${normalizedBase}/api`
  }

  const url = `${normalizedBase}/documents/${documentId}/qr-pdf`
  return qrPdfToken ? `${url}?token=${encodeURIComponent(qrPdfToken)}` : url
}

export async function openDocumentQrPdf(
  documentId,
  registrationNumber,
  currentVersion,
  { download = false } = {}
) {
  const response = await api.get(`/documents/${documentId}/qr-pdf`, {
    params: {
      ...(download ? { download: true } : {}),
      _ts: Date.now(),
    },
    headers: {
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
    },
    responseType: 'blob',
  })

  const blob = new Blob([response.data], { type: 'application/pdf' })
  const blobUrl = window.URL.createObjectURL(blob)
  const safeName = `${(registrationNumber || `DGK_${documentId}`).replace(/[^a-zA-Z0-9_-]/g, '_')}_v${currentVersion || 1}.pdf`

  if (download) {
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = safeName
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 15_000)
  } else {
    window.open(blobUrl, '_blank', 'noopener,noreferrer')
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 120_000)
  }
}
