export const DOCUMENT_TYPES = ['Əmr', 'Məktub', 'Protokol', 'Müqavilə', 'Akt']

export const DOCUMENT_DIRECTIONS = ['Daxil olan', 'Çıxan', 'Daxili']

export const DOCUMENT_STATUSES = [
  'Qaralama',
  'Razılaşdırmada',
  'İcrada',
  'Təsdiqlənmiş',
  'Təsdiqləndi / İmzalandı',
  'Arxiv',
]

export const DOCUMENT_PRIORITIES = ['Adi', 'Təcili', 'Məxfi']

export const WORKFLOW_ACTION_OPTIONS = [
  { value: 'Razılıq', label: 'Razılıq (Elektron İmza ilə)' },
  { value: 'İmza', label: 'İmza (Elektron İmza)' },
  { value: 'Rəy', label: 'Rəy / Məlumat (Review)' },
  { value: 'Məlumatlandırma', label: 'Məlumatlandırma (Notify)' },
]

export const INTERMEDIATE_ACTION_OPTIONS = WORKFLOW_ACTION_OPTIONS

export const DISPATCH_ACTION_OPTIONS = [
  { value: 'Məlumatlandırma', label: 'Məlumatlandırma' },
  { value: 'Razılıq', label: 'Razılıq' },
  { value: 'Rəy', label: 'Rəy' },
]

export function isCompletedWorkflowStatus(status) {
  return (
    status === 'Təsdiqləndi' ||
    status === 'İmzalandı' ||
    status === 'Rəy verildi' ||
    status === 'Tanış olundu'
  )
}

export const STATUS_BADGE_STYLES = {
  Qaralama: 'bg-slate-100 text-slate-700 border-slate-200',
  Razılaşdırmada: 'bg-sky-100 text-sky-800 border-sky-200',
  İcrada: 'bg-amber-100 text-amber-800 border-amber-200',
  Təsdiqlənmiş: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Təsdiqləndi / İmzalandı': 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Arxiv: 'bg-indigo-100 text-indigo-800 border-indigo-200',
}

export const DIRECTION_BADGE_STYLES = {
  'Daxil olan': 'bg-teal-50 text-teal-800 border-teal-200',
  Çıxan: 'bg-orange-50 text-orange-800 border-orange-200',
  Daxili: 'bg-blue-50 text-blue-800 border-blue-200',
}

export const PRIORITY_BADGE_STYLES = {
  Təcili: 'bg-rose-100 text-rose-700',
  Məxfi: 'bg-purple-100 text-purple-700',
  Adi: 'bg-slate-100 text-slate-600',
}

export const AUDIT_ACTION_STYLES = {
  Created: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Viewed: 'bg-slate-100 text-slate-700 border-slate-200',
  Updated: 'bg-sky-100 text-sky-800 border-sky-200',
  StatusChanged: 'bg-amber-100 text-amber-800 border-amber-200',
  WorkflowCreated: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  WorkflowApproved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  WorkflowReviewed: 'bg-sky-100 text-sky-800 border-sky-200',
  WorkflowSigned: 'bg-teal-100 text-teal-800 border-teal-200',
  WorkflowNotified: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  WorkflowRejected: 'bg-rose-100 text-rose-800 border-rose-200',
  WorkflowReturned: 'bg-amber-100 text-amber-800 border-amber-200',
  WorkflowForwarded: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  WorkflowStepAdded: 'bg-violet-100 text-violet-800 border-violet-200',
  WorkflowStepUpdated: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  TaskAssigned: 'bg-amber-100 text-amber-800 border-amber-200',
  TaskAccepted: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  TaskUpdated: 'bg-sky-100 text-sky-800 border-sky-200',
  TaskCompleted: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  AttachmentUploaded: 'bg-purple-100 text-purple-800 border-purple-200',
  AttachmentDeleted: 'bg-rose-100 text-rose-800 border-rose-200',
  DocumentArchived: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  DocumentRestored: 'bg-amber-100 text-amber-800 border-amber-200',
  ExternalIngested: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  PdfExported: 'bg-sky-100 text-sky-800 border-sky-200',
  QrPdfOpened: 'bg-teal-100 text-teal-800 border-teal-200',
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('az-AZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('az-AZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}
