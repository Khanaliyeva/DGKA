import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  FileText,
  GitBranch,
  History,
  Lock,
  Paperclip,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  User,
} from 'lucide-react'
import { archiveDocument, deleteDocument, restoreArchivedDocument } from '../api/admin'
import { getDocumentById, openDocumentQrPdf, updateDocumentStatus } from '../api/documents'
import { getWorkflowSteps } from '../api/workflow'
import AssigneeActionPanel from '../components/AssigneeActionPanel'
import DocumentAttachmentsTab from '../components/DocumentAttachmentsTab'
import DocumentQrBarcodeCard from '../components/DocumentQrBarcodeCard'
import DocumentTasksTab from '../components/DocumentTasksTab'
import DocumentWorkflowTab from '../components/DocumentWorkflowTab'
import { useAuth } from '../context/useAuth'
import {
  AUDIT_ACTION_STYLES,
  DIRECTION_BADGE_STYLES,
  DOCUMENT_STATUSES,
  PRIORITY_BADGE_STYLES,
  STATUS_BADGE_STYLES,
  formatDate,
  formatDateTime,
} from '../utils/documentBadges'

export default function DocumentDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, hasPermission, securityPolicy } = useAuth()

  const canEdit = hasPermission('Edit')
  const canArchive = hasPermission('Archive')
  const canDelete = hasPermission('Delete')

  const [doc, setDoc] = useState(null)
  const [workflowSteps, setWorkflowSteps] = useState([])
  const [workflowRefreshKey, setWorkflowRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('content')
  const [selectedVersion, setSelectedVersion] = useState(null)

  const [nextStatus, setNextStatus] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [securityToast, setSecurityToast] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)

  // Archive modal form state
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [archiveReason, setArchiveReason] = useState('İcra olunmuş sənəd')
  const [archiveFolderCode, setArchiveFolderCode] = useState('')
  const [retentionYears, setRetentionYears] = useState(5)
  const [archiving, setArchiving] = useState(false)

  useEffect(() => {
    let active = true

    Promise.all([getDocumentById(id, true), getWorkflowSteps(id).catch(() => [])])
      .then(([data, stepsData]) => {
        if (!active) return
        setDoc(data)
        setWorkflowSteps(stepsData || [])
        setNextStatus(data.status)
        setArchiveFolderCode(data.nomenclatureCode || '01-01')
        setSelectedVersion(null)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(err.response?.data?.message || 'Sənəd məlumatları yüklənərkən xəta baş verdi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  const isConfidential = Boolean(
    doc &&
      (doc.securityRestricted ||
        doc.priority === 'Məxfi' ||
        doc.priority === 'Maxfi')
  )

  const isRestrictedMode = Boolean(
    doc && (securityPolicy?.restrictPrintCopyExport || isConfidential)
  )

  // Block Ctrl+P / Ctrl+C / Ctrl+S shortcuts when security restriction mode is active
  useEffect(() => {
    if (!isRestrictedMode) return

    const warn = (msg) => {
      setSecurityToast(msg)
      window.setTimeout(() => setSecurityToast(''), 3000)
    }

    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && ['p', 'c', 's', 'u'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        warn('Təhlükəsizlik siyasətinə əsasən bu sənədin çapı, kopyalanması və ixracı məhdudlaşdırılıb.')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isRestrictedMode])

  const refreshDocumentSilently = useCallback(async () => {
    try {
      const [data, stepsData] = await Promise.all([
        getDocumentById(id, false),
        getWorkflowSteps(id).catch(() => []),
      ])
      setDoc(data)
      setWorkflowSteps(stepsData || [])
      setWorkflowRefreshKey((k) => k + 1)
      setNextStatus(data.status)
      return data
    } catch {
      return null
    }
  }, [id])

  const handleStatusChange = async (e) => {
    e.preventDefault()
    if (!doc || !nextStatus || nextStatus === doc.status) return

    setUpdatingStatus(true)
    setStatusMessage('')
    setError('')

    try {
      const updated = await updateDocumentStatus(doc.id, nextStatus, statusNote)
      setDoc(updated)
      setNextStatus(updated.status)
      setStatusNote('')
      setStatusMessage(
        `Status uğurla "${updated.status}" olaraq yeniləndi (v${updated.currentVersion}).`
      )
    } catch (err) {
      setError(err.response?.data?.message || 'Status yenilənərkən xəta baş verdi.')
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleArchiveSubmit = async (e) => {
    e.preventDefault()
    if (!doc) return
    if (!archiveReason.trim()) {
      setError('Arxivləmə səbəbi daxil edilməlidir.')
      return
    }
    setArchiving(true)
    setError('')
    try {
      await archiveDocument(doc.id, {
        archiveReason: archiveReason.trim(),
        archiveFolderCode: archiveFolderCode.trim() || null,
        retentionYears: Number(retentionYears),
      })
      setShowArchiveModal(false)
      setStatusMessage('Sənəd elektron arxivə uğurla köçürüldü.')
      refreshDocumentSilently()
    } catch (err) {
      setError(err.response?.data?.message || 'Arxivləmə zamanı xəta baş verdi.')
    } finally {
      setArchiving(false)
    }
  }

  const handleRestore = async () => {
    if (!doc || !window.confirm('Sənədi elektron arxivdən aktiv dövriyyəyə bərpa etmək istəyirsiniz?')) return
    setArchiving(true)
    setError('')
    try {
      await restoreArchivedDocument(doc.id)
      setStatusMessage('Sənəd arxivdən aktiv dövriyyəyə bərpa edildi.')
      refreshDocumentSilently()
    } catch (err) {
      setError(err.response?.data?.message || 'Bərpa zamanı xəta baş verdi.')
    } finally {
      setArchiving(false)
    }
  }

  const handleDelete = async () => {
    if (!doc || !window.confirm(`"${doc.registrationNumber}" sənədini silmək istədiyinizə əminsiniz?`)) return
    try {
      await deleteDocument(doc.id)
      navigate('/documents', { replace: true })
    } catch (err) {
      setError(err.response?.data?.message || 'Sənəd silinərkən xəta baş verdi.')
    }
  }

  const handleOpenPdf = async (download = false) => {
    if (!doc) return
    setPdfBusy(true)
    setError('')
    try {
      await openDocumentQrPdf(doc.id, doc.registrationNumber, doc.currentVersion, { download })
      await refreshDocumentSilently()
    } catch (err) {
      setError(err.response?.data?.message || 'PDF çıxarışı hazırlanarkən xəta baş verdi.')
    } finally {
      setPdfBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Sənəd yüklənir...
      </div>
    )
  }

  if (error && !doc) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
        <Link
          to="/documents"
          className="inline-flex items-center gap-2 text-sm font-semibold text-dgk-accent hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Sənədlər reyestrinə qayıt
        </Link>
      </div>
    )
  }

  if (!doc) return null

  const isCreator = Boolean(user?.id && doc.createdByUserId === user.id)
  const canEditDocument = isCreator && canEdit
  const canArchiveDocument = isCreator && canArchive
  const canDeleteDocument = isCreator && canDelete
  const myActiveStep =
    workflowSteps.find((s) => s.status === 'Aktiv' && s.approverUserId === user?.id) || null
  const isDirectAssignee = Boolean(
    !isCreator && user?.id && doc.assignedToUserId === user.id && doc.workflowStepCount === 0
  )

  const tabs = [
    { id: 'content', label: 'Məzmun', icon: FileText },
    { id: 'workflow', label: 'Marşrut və İmza', icon: GitBranch },
    { id: 'tasks', label: 'Dərkənar və İcra', icon: ClipboardCheck },
    { id: 'attachments', label: 'Fayllar', icon: Paperclip },
    { id: 'versions', label: `Versiyalar (${doc.versions?.length || 0})`, icon: History },
    { id: 'audit', label: `Audit (${doc.auditLogs?.length || 0})`, icon: ShieldCheck },
  ]

  return (
    <div className="space-y-6">
      {/* Restricted Mode Banner */}
      {isRestrictedMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 print:hidden">
          <span className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0 text-amber-700" />
            Mühafizə rejimi aktivdir: bu sənəd üzrə çap, mətn kopyalama və fayl ixracı
            məhdudlaşdırılıb.
          </span>
          {securityToast && (
            <span className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white">
              {securityToast}
            </span>
          )}
        </div>
      )}

      {/* Print Blocked Fallback Message */}
      {isRestrictedMode && (
        <div className="hidden rounded-xl border-2 border-rose-400 p-8 text-center print:block">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-2 text-lg font-bold">Çap Məhdudlaşdırılıb — DGK ESD</h2>
          <p className="mt-1 text-sm">
            {doc.registrationNumber} nömrəli sənəd təhlükəsizlik siyasəti ilə qorunur.
          </p>
        </div>
      )}

      {/* Top Header */}
      <div className={`flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center ${isRestrictedMode ? 'print:hidden' : ''}`}>
        <div className="flex items-start gap-3.5">
          <Link
            to="/documents"
            className="mt-0.5 rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-dgk-navy"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-dgk-navy px-2.5 py-1 font-mono text-xs font-bold text-dgk-gold-light">
                {doc.registrationNumber}
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  STATUS_BADGE_STYLES[doc.status] || 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {doc.status}
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  DIRECTION_BADGE_STYLES[doc.direction] || 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {doc.direction}
              </span>
              {doc.dispatchActionType && (
                <span className="inline-flex rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
                  Göndəriş: {doc.dispatchActionType}
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {doc.documentType}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  PRIORITY_BADGE_STYLES[doc.priority] || 'bg-slate-100 text-slate-600'
                }`}
              >
                {doc.priority}
              </span>
            </div>
            <h1 className="mt-2 text-lg font-bold text-dgk-navy sm:text-xl">{doc.title}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Qeydiyyat tarixi: <strong>{formatDate(doc.registrationDate)}</strong> • Cari versiya:{' '}
              <strong className="font-mono">v{doc.currentVersion}</strong> • Son yenilənmə:{' '}
              {formatDateTime(doc.updatedAt)}
            </p>
          </div>
        </div>

        {/* Creator & permission-gated action buttons + PDF export (hidden for confidential documents) */}
        <div className="flex flex-wrap items-center gap-2">
          {!isConfidential && (
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => handleOpenPdf(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 transition hover:bg-sky-100 disabled:opacity-60"
              title="Sənədi və əlavələrini PDF kimi aç"
            >
              <FileText className="h-3.5 w-3.5 text-sky-700" />
              {pdfBusy ? 'PDF hazırlanır...' : 'PDF kimi bax'}
            </button>
          )}
          {!isConfidential && !(isRestrictedMode && user?.role !== 'Admin') && (
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => handleOpenPdf(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              title="Sənədi PDF olaraq yüklə"
            >
              <Download className="h-3.5 w-3.5 text-dgk-navy" />
              Yüklə
            </button>
          )}
          {canEditDocument && (
            <Link
              to={`/documents/${doc.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-dgk-blue"
            >
              <Edit3 className="h-3.5 w-3.5 text-dgk-gold" />
              Redaktə et
            </Link>
          )}
          {canArchiveDocument && !doc.isArchived && doc.status !== 'Arxiv' && (
            <button
              type="button"
              onClick={() => setShowArchiveModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Archive className="h-3.5 w-3.5" />
              Arxivə köçür
            </button>
          )}
          {canArchiveDocument && (doc.isArchived || doc.status === 'Arxiv') && (
            <button
              type="button"
              disabled={archiving}
              onClick={handleRestore}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              Arxivdən bərpa et
            </button>
          )}
          {canDeleteDocument && (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              title="Sənədi sil"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Sil
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="h-4.5 w-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main 2-column Grid */}
      <div className={`grid grid-cols-1 gap-6 xl:grid-cols-3 ${isRestrictedMode ? 'print:hidden' : ''}`}>
        <div className="space-y-5 xl:col-span-2">
          {/* Tab Strip */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-dgk-navy text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              )
            })}
          </div>

          {/* TAB 1: CONTENT (with optional Print/Copy/Watermark Protection) */}
          {activeTab === 'content' && (
            <div
              onCopy={(e) => {
                if (isRestrictedMode) {
                  e.preventDefault()
                  setSecurityToast('Kopyalama məhdudlaşdırılıb.')
                }
              }}
              onContextMenu={(e) => {
                if (isRestrictedMode) {
                  e.preventDefault()
                }
              }}
              className={`relative overflow-hidden space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs ${
                isRestrictedMode ? 'select-none' : ''
              }`}
            >
              {/* Watermark overlay when restricted */}
              {isRestrictedMode && securityPolicy?.watermarkEnabled !== false && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.07]">
                  <div className="-rotate-25 text-center font-mono text-2xl font-extrabold tracking-widest text-dgk-navy uppercase">
                    <p>{user?.email}</p>
                    <p className="mt-2">DGK ESD • {doc.registrationNumber}</p>
                  </div>
                </div>
              )}

              <div className="relative z-0 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    <Building2 className="h-3.5 w-3.5 text-dgk-accent" />
                    {doc.direction === 'Daxil olan' && doc.externalSender
                      ? 'Göndərən (Xarici mənbə)'
                      : 'Göndərən'}
                  </p>
                  {doc.direction === 'Daxil olan' && doc.externalSender ? (
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {doc.externalSender}
                    </p>
                  ) : (
                    <>
                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {doc.senderDepartmentCode} — {doc.senderDepartmentName}
                      </p>
                      {doc.externalSender && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          Xarici göndərən: <strong>{doc.externalSender}</strong>
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    <Building2 className="h-3.5 w-3.5 text-dgk-accent" />
                    Alan
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {doc.customReceiverDepartment ||
                      `${doc.receiverDepartmentCode} — ${doc.receiverDepartmentName}`}
                  </p>
                  {doc.externalReceiver && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      Xarici alıcı: <strong>{doc.externalReceiver}</strong>
                    </p>
                  )}
                  {doc.dispatchActionType && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      Göndəriş əməliyyat növü:{' '}
                      <strong className="text-orange-800">{doc.dispatchActionType}</strong>
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    <User className="h-3.5 w-3.5 text-dgk-accent" />
                    Müəllif və İcraçı
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {doc.createdByUserName} ({doc.createdByUserRole})
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Yekun məsul şəxs:{' '}
                    <strong className="text-slate-700">
                      {doc.assignedToUserName || 'Təyin edilməyib'}
                    </strong>
                  </p>
                  {doc.workflowStepCount === 0 ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-900">
                      <span>
                        {doc.assignedToUserName
                          ? `Marşrut yaradılmayıb — Yekun məsul şəxs təyin edilib (${doc.assignedToUserName})`
                          : 'Marşrut yaradılmayıb'}
                      </span>
                      {(isCreator || isDirectAssignee) && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('workflow')}
                          className="cursor-pointer font-bold text-dgk-navy underline hover:text-dgk-accent"
                        >
                          Marşrut başlat →
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-sky-900">
                      <span>
                        Çoxmərhələli marşrut aktivdir (<strong>{doc.workflowStepCount}</strong> mərhələ)
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('workflow')}
                        className="cursor-pointer font-bold text-dgk-navy underline hover:text-dgk-accent"
                      >
                        Marşruta bax →
                      </button>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase">
                    <Tag className="h-3.5 w-3.5 text-dgk-accent" />
                    Kateqoriya / Nomenklatura / Müddət
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {doc.nomenclatureCode ? `${doc.nomenclatureCode} — ` : ''}
                    {doc.category || 'Göstərilməyib'}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                    <Calendar className="h-3 w-3" />
                    Son icra tarixi: {doc.dueDate ? formatDate(doc.dueDate) : 'Müəyyən edilməyib'}
                  </p>
                </div>
              </div>

              {(doc.isArchived || doc.status === 'Arxiv') && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-900">
                  <p className="font-bold">Elektron Arxiv Qeydi</p>
                  <p className="mt-1">
                    Qovluq: <strong className="font-mono">{doc.archiveFolderCode || doc.nomenclatureCode || 'ARX-00'}</strong> •
                    Saxlanma müddəti: <strong>{doc.retentionYears || 5} il</strong> •
                    Arxiv tarixi: <strong>{formatDate(doc.archivedAt)}</strong>
                  </p>
                  {doc.archiveReason && <p className="mt-0.5">Səbəb: {doc.archiveReason}</p>}
                </div>
              )}

              {doc.description && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Qısa xülasə</p>
                  <p className="mt-1 text-sm text-slate-700">{doc.description}</p>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Sənədin rəsmi mətni
                </h3>
                <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm leading-7 whitespace-pre-wrap text-slate-800">
                  {doc.content}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: WORKFLOW */}
          {activeTab === 'workflow' && (
            <DocumentWorkflowTab
              document={doc}
              refreshKey={workflowRefreshKey}
              onDocumentChanged={refreshDocumentSilently}
            />
          )}

          {/* TAB 3: TASKS */}
          {activeTab === 'tasks' && (
            <DocumentTasksTab document={doc} onDocumentChanged={refreshDocumentSilently} />
          )}

          {/* TAB 4: ATTACHMENTS */}
          {activeTab === 'attachments' && (
            <DocumentAttachmentsTab
              documentId={doc.id}
              exportRestricted={isRestrictedMode && user?.role !== 'Admin'}
              onChanged={refreshDocumentSilently}
            />
          )}

          {/* TAB 5: VERSION HISTORY */}
          {activeTab === 'versions' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <h3 className="text-base font-bold text-dgk-navy">Versiya Nəzarəti</h3>
                <p className="text-xs text-slate-500">
                  Hər redaktə və status dəyişikliyi zamanı tam sənəd nüsxəsi saxlanılır
                </p>
              </div>

              <div className="space-y-3">
                {(doc.versions || []).map((ver) => {
                  const isPreviewed = selectedVersion?.id === ver.id
                  return (
                    <div
                      key={ver.id}
                      className={`rounded-xl border p-4 transition ${
                        isPreviewed
                          ? 'border-dgk-accent bg-sky-50/40'
                          : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-dgk-navy px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                            v{ver.versionNumber}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                              STATUS_BADGE_STYLES[ver.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {ver.status}
                          </span>
                          <span className="text-xs font-semibold text-slate-800">
                            {ver.createdByUserName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500">
                            {formatDateTime(ver.createdAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedVersion(isPreviewed ? null : ver)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-dgk-navy hover:bg-slate-50"
                          >
                            {isPreviewed ? 'Gizlət' : 'Məzmununa bax'}
                          </button>
                        </div>
                      </div>

                      {ver.changeNote && (
                        <p className="mt-2 text-xs text-slate-600">
                          <strong>Dəyişiklik qeydi:</strong> {ver.changeNote}
                        </p>
                      )}

                      {isPreviewed && (
                        <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-sm font-bold text-dgk-navy">{ver.title}</p>
                          <p className="text-xs text-slate-500">
                            {ver.documentType} • {ver.direction} • Kod: {ver.nomenclatureCode || '—'}
                          </p>
                          <div className="border-t border-slate-100 pt-2 text-sm leading-6 whitespace-pre-wrap text-slate-700">
                            {ver.content}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* TAB 6: AUDIT LOGS */}
          {activeTab === 'audit' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <h3 className="text-base font-bold text-dgk-navy">Sənəd Audit Jurnalı</h3>
                <p className="text-xs text-slate-500">
                  Yaradılma, baxış, redaktə, imza, dərkənar, arxiv və fayl əməliyyatlarının tarixçəsi
                </p>
              </div>

              <div className="space-y-2.5">
                {(doc.auditLogs || []).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            AUDIT_ACTION_STYLES[log.action] || 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.actionDisplayName}
                        </span>
                        {log.versionNumber && (
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-dgk-navy ring-1 ring-slate-200">
                            v{log.versionNumber}
                          </span>
                        )}
                        <span className="text-xs font-bold text-slate-800">{log.userFullName}</span>
                        <span className="text-[11px] text-slate-500">({log.userRole})</span>
                      </div>
                      {log.details && <p className="text-xs text-slate-600">{log.details}</p>}
                    </div>

                    <div className="shrink-0 text-right text-[11px] text-slate-500">
                      <p className="flex items-center gap-1 font-medium text-slate-700 sm:justify-end">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(log.createdAt)}
                      </p>
                      {log.ipAddress && <p className="font-mono text-[10px]">IP: {log.ipAddress}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <div className="space-y-5">
          {(myActiveStep || isDirectAssignee) && (
            <AssigneeActionPanel
              document={doc}
              activeStep={myActiveStep}
              isDirectAssignee={isDirectAssignee}
              onActionCompleted={refreshDocumentSilently}
            />
          )}

          {canEditDocument && (
            <form
              noValidate
              onSubmit={handleStatusChange}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="mb-3 flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-dgk-navy" />
                <h3 className="text-sm font-bold text-dgk-navy">Statusu dəyişdir</h3>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Yeni status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
                  >
                    {DOCUMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Qeyd / Əsaslandırma (ixtiyari)
                  </label>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Məs: Rəhbərlik tərəfindən təsdiqləndi"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={updatingStatus || nextStatus === doc.status}
                  className="w-full rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dgk-blue disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {updatingStatus ? 'Yenilənir...' : 'Statusu tətbiq et'}
                </button>
              </div>
            </form>
          )}

          {isConfidential ? (
            <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-5 shadow-xs">
              <div className="flex items-center gap-2 text-purple-900">
                <Lock className="h-4.5 w-4.5 shrink-0 text-purple-700" />
                <h3 className="text-sm font-bold">Məxfi Sənəd — Mühafizə Rejimi</h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-purple-900/85">
                Təhlükəsizlik siyasətinə əsasən məxfi sənədlər üçün QR kod, barkod və PDF çıxarışı
                gizlədilib və xarici çıxışa bağlıdır.
              </p>
            </div>
          ) : (
            <DocumentQrBarcodeCard
              documentId={doc.id}
              registrationNumber={doc.registrationNumber}
              barcodeValue={doc.barcodeValue}
              qrCodeValue={doc.qrCodeValue}
              qrPdfToken={doc.qrPdfToken}
              qrPdfBaseUrl={doc.qrPdfBaseUrl}
              currentVersion={doc.currentVersion}
              onOpenPdf={() => handleOpenPdf(false)}
              onDownloadPdf={() => handleOpenPdf(true)}
              pdfBusy={pdfBusy}
              exportRestricted={isRestrictedMode && user?.role !== 'Admin'}
            />
          )}
        </div>
      </div>

      {/* Archive Modal */}
      {showArchiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            noValidate
            onSubmit={handleArchiveSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
              <Archive className="h-5 w-5 text-dgk-gold" />
              Elektron Arxivə Köçür
            </h3>
            <p className="text-xs text-slate-500">
              <strong>{doc.registrationNumber}</strong> nömrəli sənəd seçilmiş nomenklatura qovluğuna
              köçürüləcək.
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nomenklatura qovluq kodu
              </label>
              <input
                type="text"
                value={archiveFolderCode}
                onChange={(e) => setArchiveFolderCode(e.target.value)}
                placeholder="Məs: 01-01"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-dgk-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Saxlanma müddəti (il)
              </label>
              <select
                value={retentionYears}
                onChange={(e) => setRetentionYears(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              >
                <option value={3}>3 il</option>
                <option value={5}>5 il</option>
                <option value={10}>10 il</option>
                <option value={25}>25 il</option>
                <option value={75}>75 il (Daimi arxiv)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Arxivləmə səbəbi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                placeholder="Məs: İcra olunmuş sənəd / Qüvvədən düşmüş"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowArchiveModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Ləğv et
              </button>
              <button
                type="submit"
                disabled={archiving}
                className="rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
              >
                {archiving ? 'Köçürülür...' : 'Arxivə köçür'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
