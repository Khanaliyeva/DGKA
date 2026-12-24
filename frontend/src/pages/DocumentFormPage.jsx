import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  FileText,
  GitBranch,
  Info,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import {
  createDocument,
  getDocumentById,
  getDocumentMetadata,
  updateDocument,
} from '../api/documents'
import { getWorkflowSteps, uploadDocumentAttachment } from '../api/workflow'
import { useAuth } from '../context/useAuth'
import {
  DOCUMENT_DIRECTIONS,
  DOCUMENT_PRIORITIES,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  WORKFLOW_ACTION_OPTIONS,
  isCompletedWorkflowStatus,
} from '../utils/documentBadges'

const TODAY_ISO = new Date().toISOString().slice(0, 10)
const MAX_FILE_BYTES = 20 * 1024 * 1024
const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
]

function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function DocumentFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const fileInputRef = useRef(null)

  const defaultDirection = DOCUMENT_DIRECTIONS.includes(searchParams.get('direction'))
    ? searchParams.get('direction')
    : 'Daxili'

  const [metadata, setMetadata] = useState({
    documentTypes: DOCUMENT_TYPES,
    directions: DOCUMENT_DIRECTIONS,
    statuses: DOCUMENT_STATUSES,
    priorities: DOCUMENT_PRIORITIES,
    nomenclatureCodes: [],
    departments: [],
    users: [],
  })

  const [form, setForm] = useState({
    title: '',
    description: '',
    content: '',
    documentType: 'Məktub',
    direction: defaultDirection,
    category: '',
    nomenclatureCode: '',
    status: 'Qaralama',
    priority: 'Adi',
    registrationDate: TODAY_ISO,
    senderDepartmentId: String(user?.departmentId || 2),
    receiverDepartmentId: '1',
    customReceiverDepartment: '',
    externalSender: '',
    externalReceiver: '',
    assignedToUserId: '',
    assignedActionType: 'Razılıq',
    dueDate: '',
    securityRestricted: false,
    changeNote: '',
  })

  const [existingRegNumber, setExistingRegNumber] = useState('')
  const [existingVersion, setExistingVersion] = useState(1)

  // Confirmed multi-stage workflow steps + new-step entry bar + inline edit state
  const [workflowSteps, setWorkflowSteps] = useState([])
  const [workflowDirty, setWorkflowDirty] = useState(false)
  const [newStep, setNewStep] = useState({
    stepTitle: '',
    actionType: 'Razılıq',
    approverUserId: '',
  })
  const [editingStepIdx, setEditingStepIdx] = useState(null)
  const [editingStepDraft, setEditingStepDraft] = useState({
    stepTitle: '',
    actionType: 'Razılıq',
    approverUserId: '',
  })
  const [stepEntryError, setStepEntryError] = useState('')

  // File attachments queued for upload on create/edit
  const [queuedFiles, setQueuedFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const [fileError, setFileError] = useState('')
  const [uploadStatus, setUploadStatus] = useState('')

  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function init() {
      setQueuedFiles([])
      setFileError('')
      setUploadStatus('')
      try {
        const meta = await getDocumentMetadata()
        if (!active) return
        setMetadata(meta)

        if (isEdit) {
          const [doc, existingSteps] = await Promise.all([
            getDocumentById(id, false),
            getWorkflowSteps(id).catch(() => []),
          ])
          if (!active) return
          if (user?.id && doc.createdByUserId !== user.id) {
            setAccessDenied(true)
            return
          }
          setAccessDenied(false)
          setExistingRegNumber(doc.registrationNumber)
          setExistingVersion(doc.currentVersion)

          const orderedSteps = existingSteps || []
          const matchedFinalStep =
            orderedSteps.find(
              (s) =>
                (doc.assignedToUserId && s.approverUserId === doc.assignedToUserId) ||
                s.stepTitle === 'Yekun məsul şəxs'
            ) || null
          const resolvedFinalUserId = matchedFinalStep
            ? String(matchedFinalStep.approverUserId)
            : doc.assignedToUserId
              ? String(doc.assignedToUserId)
              : ''
          const resolvedFinalAction = 'Razılıq'

          setForm({
            title: doc.title || '',
            description: doc.description || '',
            content: doc.content || '',
            documentType: doc.documentType || 'Məktub',
            direction: doc.direction || 'Daxili',
            category: doc.category || '',
            nomenclatureCode: doc.nomenclatureCode || '',
            status: doc.status || 'Qaralama',
            priority: doc.priority || 'Adi',
            registrationDate: doc.registrationDate
              ? doc.registrationDate.slice(0, 10)
              : TODAY_ISO,
            senderDepartmentId: String(doc.senderDepartmentId || ''),
            receiverDepartmentId: String(doc.receiverDepartmentId || ''),
            customReceiverDepartment:
              doc.customReceiverDepartment ||
              (doc.direction === 'Çıxan' && doc.receiverDepartmentName
                ? `${doc.receiverDepartmentCode} — ${doc.receiverDepartmentName}`
                : ''),
            externalSender: doc.externalSender || '',
            externalReceiver: doc.externalReceiver || '',
            assignedToUserId: resolvedFinalUserId,
            assignedActionType: resolvedFinalAction,
            dueDate: doc.dueDate ? doc.dueDate.slice(0, 10) : '',
            securityRestricted: Boolean(doc.securityRestricted),
            changeNote: '',
          })
          setWorkflowSteps(
            orderedSteps.map((s) => {
              const isFinal = Boolean(matchedFinalStep && s.id === matchedFinalStep.id)
              return {
                stepTitle: s.stepTitle || '',
                actionType: isFinal ? 'Razılıq' : s.actionType || 'Razılıq',
                approverUserId: s.approverUserId ? String(s.approverUserId) : '',
                status: s.status || '',
                isFinalAssignee: isFinal,
              }
            })
          )
          setWorkflowDirty(false)
        } else if (meta.departments?.length > 0) {
          setForm((prev) => ({
            ...prev,
            senderDepartmentId: String(user?.departmentId || meta.departments[0].id),
            receiverDepartmentId: String(
              meta.departments.find((d) => d.id !== user?.departmentId)?.id || meta.departments[0].id
            ),
          }))
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Form məlumatları yüklənərkən xəta baş verdi.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    init()
    return () => {
      active = false
    }
  }, [id, isEdit, user?.departmentId, user?.id])

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }))
  }

  const handleNomenclatureSelect = (e) => {
    const code = e.target.value
    const found = metadata.nomenclatureCodes?.find((n) => n.code === code)
    setForm((prev) => ({
      ...prev,
      nomenclatureCode: code,
      category: found ? found.name : prev.category,
    }))
  }

  // ==================== WORKFLOW BUILDER HANDLERS ====================

  const handleConfirmAddStep = () => {
    setStepEntryError('')
    if (!newStep.stepTitle.trim()) {
      setStepEntryError('Vəzifə daxil edilməlidir (məs: Şöbə müdiri).')
      return
    }
    if (!newStep.approverUserId) {
      setStepEntryError('Məsul əməkdaş seçilməlidir.')
      return
    }
    if (form.assignedToUserId && String(newStep.approverUserId) === String(form.assignedToUserId)) {
      setStepEntryError(
        'Yekun məsul şəxs artıq marşrutda mövcuddur; təkrar seçilə bilməz.'
      )
      return
    }

    setWorkflowSteps((prev) => [
      ...prev,
      {
        stepTitle: newStep.stepTitle.trim(),
        actionType: newStep.actionType,
        approverUserId: newStep.approverUserId,
        status: '',
        isFinalAssignee: false,
      },
    ])
    setWorkflowDirty(true)
    setNewStep({
      stepTitle: '',
      actionType: 'Razılıq',
      approverUserId: '',
    })
  }

  const handleMoveWorkflowStep = (idx, direction) => {
    const target = idx + direction
    if (target < 0 || target >= workflowSteps.length) return
    setEditingStepIdx(null)
    setWorkflowSteps((prev) => {
      const next = [...prev]
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })
    setWorkflowDirty(true)
  }

  const handleRemoveWorkflowStep = (idx) => {
    const removed = workflowSteps[idx]
    setEditingStepIdx(null)
    setWorkflowSteps((prev) => prev.filter((_, i) => i !== idx))
    if (removed?.isFinalAssignee) {
      setForm((prev) => ({ ...prev, assignedToUserId: '' }))
    }
    setWorkflowDirty(true)
  }

  const handleStartEditStep = (idx) => {
    const target = workflowSteps[idx]
    if (!target || isCompletedWorkflowStatus(target.status)) return
    setStepEntryError('')
    setEditingStepIdx(idx)
    setEditingStepDraft({
      stepTitle: target.stepTitle || '',
      actionType: target.actionType || 'Razılıq',
      approverUserId: target.approverUserId ? String(target.approverUserId) : '',
    })
  }

  const handleSaveEditStep = () => {
    setStepEntryError('')
    if (!editingStepDraft.stepTitle.trim()) {
      setStepEntryError('Redaktə edilən mərhələ üçün vəzifə daxil edilməlidir.')
      return
    }
    if (!editingStepDraft.approverUserId) {
      setStepEntryError('Redaktə edilən mərhələ üçün məsul əməkdaş seçilməlidir.')
      return
    }
    const editingTarget = workflowSteps[editingStepIdx]
    if (
      !editingTarget?.isFinalAssignee &&
      form.assignedToUserId &&
      String(editingStepDraft.approverUserId) === String(form.assignedToUserId)
    ) {
      setStepEntryError(
        'Yekun məsul şəxs artıq marşrutda mövcuddur; təkrar seçilə bilməz.'
      )
      return
    }
    if (
      editingTarget?.isFinalAssignee &&
      workflowSteps.some(
        (s, i) => i !== editingStepIdx && String(s.approverUserId) === String(editingStepDraft.approverUserId)
      )
    ) {
      setStepEntryError('Seçdiyiniz əməkdaş artıq başqa mərhələdə mövcuddur.')
      return
    }
    setWorkflowSteps((prev) =>
      prev.map((step, i) =>
        i === editingStepIdx
          ? {
              ...step,
              stepTitle: editingStepDraft.stepTitle.trim(),
              actionType: step.isFinalAssignee ? 'Razılıq' : editingStepDraft.actionType,
              approverUserId: editingStepDraft.approverUserId,
            }
          : step
      )
    )
    if (editingTarget?.isFinalAssignee) {
      setForm((prev) => ({
        ...prev,
        assignedToUserId: editingStepDraft.approverUserId,
        assignedActionType: 'Razılıq',
      }))
    }
    setWorkflowDirty(true)
    setEditingStepIdx(null)
  }

  // ==================== FILE ATTACHMENT HANDLERS ====================

  const addFilesToQueue = (fileList) => {
    setFileError('')
    const incoming = Array.from(fileList || [])
    if (incoming.length === 0) return

    const rejected = []
    const accepted = []

    for (const file of incoming) {
      const ext = file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : ''
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        rejected.push(`"${file.name}" — icazə verilməyən fayl formatı`)
        continue
      }
      if (file.size > MAX_FILE_BYTES) {
        rejected.push(`"${file.name}" — 20 MB limitini aşır`)
        continue
      }
      accepted.push(file)
    }

    if (rejected.length > 0) {
      setFileError(`Bəzi fayllar əlavə edilmədi: ${rejected.join('; ')}.`)
    }

    if (accepted.length > 0) {
      setQueuedFiles((prev) => {
        const existingKeys = new Set(prev.map((f) => `${f.name}-${f.size}-${f.lastModified}`))
        const fresh = accepted.filter(
          (f) => !existingKeys.has(`${f.name}-${f.size}-${f.lastModified}`)
        )
        return [...prev, ...fresh]
      })
    }
  }

  const handleRemoveQueuedFile = (idx) => {
    setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))
  }

  // ==================== SUBMIT ====================

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setStepEntryError('')

    if (!form.title.trim()) {
      setError('Sənədin başlığı daxil edilməlidir.')
      return
    }
    if (!form.content.trim()) {
      setError('Sənədin məzmunu / tam mətni daxil edilməlidir.')
      return
    }
    if (form.direction === 'Daxil olan') {
      if (!form.externalSender.trim()) {
        setError('Daxil olan sənəd üçün xarici göndərən qurum / şəxs daxil edilməlidir.')
        return
      }
      if (!form.receiverDepartmentId) {
        setError('Alan struktur bölməsi seçilməlidir.')
        return
      }
    } else if (form.direction === 'Çıxan') {
      if (!form.senderDepartmentId) {
        setError('Göndərən struktur bölməsi seçilməlidir.')
        return
      }
      if (!form.customReceiverDepartment.trim()) {
        setError('Çıxan sənəd üçün alan struktur bölməsi daxil edilməlidir.')
        return
      }
      if (!form.externalReceiver.trim()) {
        setError('Çıxan sənəd üçün xarici alıcı qurum / şəxs daxil edilməlidir.')
        return
      }
    } else if (!form.senderDepartmentId || !form.receiverDepartmentId) {
      setError('Göndərən və alan struktur bölmələri seçilməlidir.')
      return
    }
    if (editingStepIdx !== null) {
      setStepEntryError('Redaktə etdiyiniz mərhələni yadda saxlayın və ya ləğv edin.')
      setError('Marşrut bölməsində tamamlanmamış mərhələ redaktəsi qalıb.')
      return
    }
    if (newStep.stepTitle.trim() || newStep.approverUserId) {
      setStepEntryError(
        'Əlavə etmək istədiyiniz mərhələ hələ təsdiqlənməyib. Zəhmət olmasa "Təsdiq et / Əlavə et" düyməsinə basın və ya sahələri təmizləyin.'
      )
      setError('Marşrut bölməsində təsdiqlənməmiş mərhələ qalıb.')
      return
    }
    if (workflowSteps.some((s) => !s.stepTitle.trim() || !s.approverUserId)) {
      setError('Bütün razılıq/imza mərhələləri üçün vəzifə və əməkdaş seçilməlidir.')
      return
    }
    if (
      form.assignedToUserId &&
      workflowSteps.filter((s) => String(s.approverUserId) === String(form.assignedToUserId))
        .length > 1
    ) {
      setError(
        'Yekun məsul şəxs marşrutda birdən çox mərhələdə təkrar seçilə bilməz.'
      )
      return
    }

    setSubmitting(true)
    setUploadStatus('')

    const mappedWorkflowSteps = workflowSteps.map((s, idx) => ({
      stepTitle: s.stepTitle.trim(),
      actionType: s.actionType,
      approverUserId: Number(s.approverUserId),
      stageNumber: idx + 1,
    }))

    const matchedOutgoingDept =
      form.direction === 'Çıxan' && form.customReceiverDepartment.trim()
        ? (metadata.departments || []).find((d) => {
            const val = form.customReceiverDepartment.trim().toLowerCase()
            return (
              d.code.toLowerCase() === val ||
              d.name.toLowerCase() === val ||
              `${d.code} — ${d.name}`.toLowerCase() === val ||
              `${d.code} - ${d.name}`.toLowerCase() === val
            )
          })
        : null

    const resolvedReceiverDeptId =
      form.direction === 'Çıxan'
        ? matchedOutgoingDept?.id ||
          Number(form.receiverDepartmentId) ||
          Number(form.senderDepartmentId)
        : Number(form.receiverDepartmentId)

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      content: form.content.trim(),
      documentType: form.documentType,
      direction: form.direction,
      category: form.category.trim() || null,
      nomenclatureCode: form.nomenclatureCode.trim() || null,
      status: form.status,
      priority: form.priority,
      registrationDate: form.registrationDate ? new Date(form.registrationDate).toISOString() : null,
      senderDepartmentId:
        form.direction === 'Daxil olan'
          ? Number(form.receiverDepartmentId)
          : Number(form.senderDepartmentId),
      receiverDepartmentId: resolvedReceiverDeptId,
      customReceiverDepartment:
        form.direction === 'Çıxan' ? form.customReceiverDepartment.trim() || null : null,
      externalSender: form.direction === 'Daxil olan' ? form.externalSender.trim() || null : null,
      externalReceiver: form.direction === 'Çıxan' ? form.externalReceiver.trim() || null : null,
      assignedToUserId: form.assignedToUserId ? Number(form.assignedToUserId) : null,
      assignedActionType: form.assignedToUserId ? 'Razılıq' : null,
      dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
      securityRestricted: Boolean(form.securityRestricted || form.priority === 'Məxfi'),
      ...(!isEdit && mappedWorkflowSteps.length > 0
        ? {
            workflowExecutionMode: 'Sequential',
            initialWorkflowSteps: mappedWorkflowSteps,
          }
        : {}),
      ...(isEdit
        ? {
            changeNote: form.changeNote.trim() || null,
            updateWorkflowSteps: workflowDirty,
            ...(workflowDirty
              ? {
                  workflowExecutionMode: 'Sequential',
                  workflowSteps: mappedWorkflowSteps,
                }
              : {}),
          }
        : {}),
    }

    try {
      const saved = isEdit ? await updateDocument(id, payload) : await createDocument(payload)

      if (queuedFiles.length > 0) {
        for (let i = 0; i < queuedFiles.length; i++) {
          setUploadStatus(`Fayllar yüklənir (${i + 1}/${queuedFiles.length})...`)
          await uploadDocumentAttachment(saved.id, queuedFiles[i])
        }
        setQueuedFiles([])
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }

      window.dispatchEvent(new Event('dgk:notifications-updated'))
      navigate(`/documents/${saved.id}`, { replace: true })
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Sənəd yadda saxlanılarkən xəta baş verdi. Məlumatları yoxlayın.'
      )
    } finally {
      setSubmitting(false)
      setUploadStatus('')
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Sənəd formu yüklənir...
      </div>
    )
  }

  if (accessDenied) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-dgk-navy">Redaktə icazəsi yoxdur (403)</h2>
        <p className="text-sm text-slate-600">
          Yalnız sənədi yaradan müəllif bu sənədi redaktə edə bilər. Siz sənədin məzmununa baxa,
          razılıq/imza qərarı verə, başqa əməkdaşa yönləndirə və ya marşruta yeni mərhələ əlavə edə
          bilərsiniz.
        </p>
        <div className="pt-2">
          <Link
            to={`/documents/${id}`}
            className="inline-flex items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2 text-sm font-semibold text-white hover:bg-dgk-blue"
          >
            <ArrowLeft className="h-4 w-4" />
            Sənəd kartına qayıt
          </Link>
        </div>
      </div>
    )
  }

  const usersById = new Map((metadata.users || []).map((u) => [String(u.id), u]))
  const intermediateUserOptions = (metadata.users || []).filter(
    (u) => !form.assignedToUserId || String(u.id) !== String(form.assignedToUserId)
  )
  const finalAssigneeUser = form.assignedToUserId
    ? usersById.get(String(form.assignedToUserId))
    : null
  const hasFinalStepInList = workflowSteps.some((s) => s.isFinalAssignee)
  const totalRouteStepCount =
    workflowSteps.length + (form.assignedToUserId && !hasFinalStepInList ? 1 : 0)

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to={isEdit ? `/documents/${id}` : '/documents'}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-dgk-navy"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-dgk-navy">
              {isEdit
                ? `Sənədin redaktəsi (${existingRegNumber})`
                : 'Yeni sənədin yaradılması və qeydiyyatı'}
            </h1>
            <p className="text-sm text-slate-500">
              {isEdit
                ? `Yadda saxladıqda yeni versiya (v${existingVersion + 1}) yaradılacaq. Marşruta toxunmasanız mövcud razılıq/imza mərhələləri qorunur.`
                : 'Avtomatik unikal qeydiyyat nömrəsi (DGK-2026-XXXXX) və QR/barkod generasiya olunacaq.'}
            </p>
          </div>
        </div>
      </div>

      {!isEdit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs text-sky-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <span>
            Qeydiyyat nömrəsi, sənəd barkodu, QR doğrulama kodu, <strong>v1</strong> versiya qeydi
            və <strong>Yaradıldı</strong> audit qeydi sistem tərəfindən avtomatik yaradılır.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <form
        noValidate
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7"
      >
        {/* Row 1: Type, Direction, Status, Priority */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Sənəd növü <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.documentType}
              onChange={handleChange('documentType')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            >
              {(metadata.documentTypes || DOCUMENT_TYPES).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              İstiqamət <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.direction}
              onChange={handleChange('direction')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            >
              {(metadata.directions || DOCUMENT_DIRECTIONS).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Status <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.status}
              onChange={handleChange('status')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            >
              {(metadata.statuses || DOCUMENT_STATUSES).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Vaciblik dərəcəsi
            </label>
            <select
              value={form.priority}
              onChange={handleChange('priority')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            >
              {(metadata.priorities || DOCUMENT_PRIORITIES).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Dates & Nomenclature */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Qeydiyyat tarixi
            </label>
            <input
              type="date"
              value={form.registrationDate}
              onChange={handleChange('registrationDate')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              İcra müddəti (son tarix)
            </label>
            <input
              type="date"
              value={form.dueDate}
              onChange={handleChange('dueDate')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Nomenklatura kodu
            </label>
            <select
              value={form.nomenclatureCode}
              onChange={handleNomenclatureSelect}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            >
              <option value="">— Seçin —</option>
              {(metadata.nomenclatureCodes || []).map((n) => (
                <option key={n.code} value={n.code}>
                  {n.code} — {n.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Kateqoriya adı
            </label>
            <input
              type="text"
              value={form.category}
              onChange={handleChange('category')}
              placeholder="Məs: Gömrük nəzarəti"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            />
          </div>
        </div>

        {/* Row 3: Direction-aware Sender & Receiver Departments */}
        {form.direction === 'Daxil olan' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Xarici göndərən qurum / şəxs <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.externalSender}
                onChange={handleChange('externalSender')}
                placeholder="Məs: Azərbaycan Respublikasının Maliyyə Nazirliyi"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Daxil olan sənəddə əsas göndərən mənbə xarici qurum və ya fiziki şəxsdir.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Alan struktur bölməsi <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.receiverDepartmentId}
                onChange={handleChange('receiverDepartmentId')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              >
                {(metadata.departments || []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Göndərən struktur bölməsi <span className="text-rose-500">*</span>
                </label>
                <select
                  value={form.senderDepartmentId}
                  onChange={handleChange('senderDepartmentId')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                >
                  {(metadata.departments || []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Alan struktur bölməsi <span className="text-rose-500">*</span>
                </label>
                {form.direction === 'Çıxan' ? (
                  <>
                    <input
                      type="text"
                      list="dgk-receiver-departments-list"
                      maxLength={250}
                      value={form.customReceiverDepartment}
                      onChange={handleChange('customReceiverDepartment')}
                      placeholder="Alan struktur bölməsinin adını yazın və ya siyahıdan seçin"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                    />
                    <datalist id="dgk-receiver-departments-list">
                      {(metadata.departments || []).map((d) => (
                        <option key={d.id} value={`${d.code} — ${d.name}`} />
                      ))}
                    </datalist>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Çıxan sənəd üçün alan struktur bölməsini sərbəst yaza və ya mövcud bölmələrdən
                      seçə bilərsiniz.
                    </p>
                  </>
                ) : (
                  <select
                    value={form.receiverDepartmentId}
                    onChange={handleChange('receiverDepartmentId')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                  >
                    {(metadata.departments || []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {form.direction === 'Çıxan' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Xarici alıcı qurum / şəxs / əlaqələndirici{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.externalReceiver}
                  onChange={handleChange('externalReceiver')}
                  placeholder="Məs: İqtisadiyyat Nazirliyi / Sahibkarlıq subyekti / Əlaqələndirici şəxs"
                  className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>
            )}
          </>
        )}

        {/* Final Responsible Person + Auto-filled Role/Position + Action Type + Multi-Stage Workflow Builder */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="mb-1.5 block truncate text-xs font-semibold text-slate-700">
                  Yekun məsul şəxs
                </label>
                <select
                  aria-label="Yekun məsul şəxs"
                  value={form.assignedToUserId}
                  onChange={(e) => {
                    const nextUserId = e.target.value
                    setStepEntryError('')
                    if (
                      nextUserId &&
                      workflowSteps.some(
                        (s) => !s.isFinalAssignee && String(s.approverUserId) === String(nextUserId)
                      )
                    ) {
                      setStepEntryError(
                        'Seçdiyiniz əməkdaş artıq marşrutun başqa mərhələsində mövcuddur. Yekun məsul şəxs seçmək üçün əvvəlcə onu digər mərhələdən çıxarın.'
                      )
                      return
                    }
                    if (
                      nextUserId &&
                      String(newStep.approverUserId) === String(nextUserId)
                    ) {
                      setNewStep((p) => ({ ...p, approverUserId: '' }))
                    }
                    const nextAction = 'Razılıq'
                    setForm((prev) => ({
                      ...prev,
                      assignedToUserId: nextUserId,
                      assignedActionType: nextAction,
                    }))
                    setWorkflowSteps((prev) => {
                      const existingFinalIdx = prev.findIndex((s) => s.isFinalAssignee)
                      if (!nextUserId) {
                        return existingFinalIdx >= 0
                          ? prev.filter((_, i) => i !== existingFinalIdx)
                          : prev
                      }
                      if (existingFinalIdx >= 0) {
                        return prev.map((s, i) =>
                          i === existingFinalIdx
                            ? { ...s, approverUserId: nextUserId, actionType: nextAction }
                            : s
                        )
                      }
                      return [
                        ...prev,
                        {
                          stepTitle: 'Yekun məsul şəxs',
                          actionType: nextAction,
                          approverUserId: nextUserId,
                          status: '',
                          isFinalAssignee: true,
                        },
                      ]
                    })
                    setWorkflowDirty(true)
                  }}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                >
                  <option value="">— Seçin —</option>
                  {(metadata.users || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} — {u.role} ({u.departmentCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1.5 block truncate text-xs font-semibold text-slate-700">
                  Vəzifə
                </label>
                <div
                  aria-label="Yekun məsul şəxsin vəzifəsi"
                  className="flex h-11 w-full items-center truncate rounded-xl border border-slate-200 bg-white/80 px-3 text-xs font-semibold text-slate-700"
                  title={
                    finalAssigneeUser
                      ? `${finalAssigneeUser.role} • ${finalAssigneeUser.departmentCode}`
                      : ''
                  }
                >
                  <span className="truncate">
                    {finalAssigneeUser
                      ? `${finalAssigneeUser.role} • ${finalAssigneeUser.departmentCode}`
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1.5 block truncate text-xs font-semibold text-slate-700">
                  Əməliyyat növü
                </label>
                <div
                  aria-label="Yekun məsul şəxs üçün əməliyyat növü"
                  className="flex h-11 w-full items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/80 px-3 text-xs font-bold text-amber-950"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span className="truncate">Razılıq (Məcburi • E-İmza)</span>
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Yekun məsul şəxs üçün əməliyyat növü mütləq &ldquo;Razılıq&rdquo;dır (təsdiq zamanı
              Elektron İmza tələb olunur). Ondan əvvəl və ya sonra əlavə mərhələlər əlavə edib
              sırasını dəyişə bilərsiniz.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-dgk-navy">
                  <GitBranch className="h-3.5 w-3.5 text-dgk-gold" />
                  Razılıq Ardıcıllığı və İmza Marşrutu (Çoxmərhələli)
                  {totalRouteStepCount > 0 && (
                    <span className="rounded-full bg-dgk-navy/10 px-2 py-0.5 text-[10px] font-bold text-dgk-navy">
                      {totalRouteStepCount} mərhələ
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isEdit
                    ? workflowDirty
                      ? 'Marşrut dəyişdirildi — sənəd yadda saxlandıqda yeni ardıcıllıq bazaya yazılacaq.'
                      : 'Mərhələlər göstərilən ardıcıllıqla icra olunur. İstənilən mərhələnin sırasını dəyişə və ya yeni mərhələ əlavə edə bilərsiniz.'
                    : 'Əlavə etdiyiniz mərhələlər ardıcıllıqla siyahıya düşür; yuxarı/aşağı düymələri ilə Yekun məsul şəxsdən əvvəl və ya sonraya yerləşdirə bilərsiniz.'}
                </p>
              </div>
            </div>

            {/* Step Entry Bar with explicit Confirm / Add button */}
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Vəzifə
                </label>
                <input
                  type="text"
                  aria-label="Vəzifə"
                  value={newStep.stepTitle}
                  onChange={(e) => {
                    setStepEntryError('')
                    setNewStep((p) => ({ ...p, stepTitle: e.target.value }))
                  }}
                  placeholder="Məs: Şöbə müdiri"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Əməliyyat növü
                </label>
                <select
                  aria-label="Əməliyyat növü"
                  value={newStep.actionType}
                  onChange={(e) => setNewStep((p) => ({ ...p, actionType: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
                >
                  {WORKFLOW_ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Məsul əməkdaş
                </label>
                <select
                  aria-label="Məsul əməkdaş"
                  value={newStep.approverUserId}
                  onChange={(e) => {
                    setStepEntryError('')
                    setNewStep((p) => ({ ...p, approverUserId: e.target.value }))
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
                >
                  <option value="">— Seçin —</option>
                  {intermediateUserOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end sm:col-span-2">
                <button
                  type="button"
                  onClick={handleConfirmAddStep}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  Təsdiq et / Əlavə et
                </button>
              </div>
            </div>

            {stepEntryError && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{stepEntryError}</span>
              </div>
            )}

            {/* Confirmed Route Steps (Yekun məsul şəxs can be positioned anywhere in the order) */}
            {totalRouteStepCount > 0 && (
              <div className="space-y-2">
                {workflowSteps.map((step, idx) => {
                  const chosenUser = usersById.get(String(step.approverUserId))
                  const stepCompleted = isCompletedWorkflowStatus(step.status)
                  const isEditingThis = editingStepIdx === idx
                  const editUserPool = step.isFinalAssignee
                    ? metadata.users || []
                    : intermediateUserOptions

                  if (isEditingThis) {
                    return (
                      <div
                        key={`edit-${idx}`}
                        className="space-y-2.5 rounded-xl border border-indigo-300 bg-indigo-50/40 p-3"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              aria-label="Vəzifə"
                              value={editingStepDraft.stepTitle}
                              onChange={(e) => {
                                setStepEntryError('')
                                setEditingStepDraft((p) => ({ ...p, stepTitle: e.target.value }))
                              }}
                              placeholder="Məs: Şöbə müdiri"
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            {step.isFinalAssignee ? (
                              <div className="flex h-full items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950">
                                <Lock className="h-3 w-3 shrink-0 text-amber-700" />
                                <span className="truncate">Razılıq (Məcburi)</span>
                              </div>
                            ) : (
                              <select
                                value={editingStepDraft.actionType}
                                onChange={(e) =>
                                  setEditingStepDraft((p) => ({ ...p, actionType: e.target.value }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                              >
                                {WORKFLOW_ACTION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                          <div className="sm:col-span-5">
                            <select
                              value={editingStepDraft.approverUserId}
                              onChange={(e) => {
                                setStepEntryError('')
                                setEditingStepDraft((p) => ({
                                  ...p,
                                  approverUserId: e.target.value,
                                }))
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                            >
                              <option value="">— Seçin —</option>
                              {editUserPool.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.fullName} ({u.role})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingStepIdx(null)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Ləğv et
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEditStep}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-dgk-navy px-2.5 py-1 text-xs font-semibold text-white hover:bg-dgk-blue"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Yadda saxla
                          </button>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div
                      key={`${step.approverUserId}-${idx}`}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                        step.isFinalAssignee
                          ? 'border-amber-300 bg-amber-50/60'
                          : 'border-emerald-200/80 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                            step.isFinalAssignee ? 'bg-amber-600' : 'bg-dgk-navy'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-dgk-navy">
                              {step.stepTitle}
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                              {step.actionType}
                            </span>
                            {step.isFinalAssignee && (
                              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                Yekun məsul şəxs
                              </span>
                            )}
                            {step.status && !workflowDirty && (
                              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-sky-200">
                                {step.status}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Məsul əməkdaş:{' '}
                            <strong className="text-slate-700">
                              {chosenUser
                                ? `${chosenUser.fullName}`
                                : `İstifadəçi #${step.approverUserId}`}
                            </strong>
                            {chosenUser && (
                              <>
                                {' • '}Vəzifə:{' '}
                                <strong className="text-slate-700">
                                  {chosenUser.role} • {chosenUser.departmentCode}
                                </strong>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {!stepCompleted && (
                          <button
                            type="button"
                            onClick={() => handleStartEditStep(idx)}
                            className="cursor-pointer rounded-lg border border-indigo-200 bg-white p-1 text-indigo-600 hover:bg-indigo-50"
                            title="Mərhələni redaktə et"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={idx === 0 || stepCompleted}
                          onClick={() => handleMoveWorkflowStep(idx, -1)}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          title="Yuxarı qaldır"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === workflowSteps.length - 1 || stepCompleted}
                          onClick={() => handleMoveWorkflowStep(idx, 1)}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          title="Aşağı endir"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {!stepCompleted && (
                          <button
                            type="button"
                            onClick={() => handleRemoveWorkflowStep(idx)}
                            className="cursor-pointer rounded-lg border border-rose-200 bg-white p-1 text-rose-500 hover:bg-rose-50"
                            title="Mərhələni sil"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}

                {/* Outgoing External Recipient Destination Indicator */}
                {form.direction === 'Çıxan' && form.externalReceiver.trim() && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50/70 px-3 py-2 text-xs text-orange-950">
                    <span>
                      <strong>Xarici göndəriş ünvanı:</strong> {form.externalReceiver.trim()}
                      {form.customReceiverDepartment.trim()
                        ? ` (${form.customReceiverDepartment.trim()})`
                        : ''}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-orange-800 ring-1 ring-orange-200">
                      Çıxan sənəd hədəfi
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Title */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Sənədin başlığı <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            maxLength={300}
            value={form.title}
            onChange={handleChange('title')}
            placeholder="Sənədin qısa və dəqiq başlığını daxil edin"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
          />
        </div>

        {/* Short description */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Qısa xülasə / annotasiya
          </label>
          <input
            type="text"
            maxLength={2000}
            value={form.description}
            onChange={handleChange('description')}
            placeholder="Sənədin məqsədi barədə qısa qeyd (ixtiyari)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
          />
        </div>

        {/* Full Content */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Sənədin məzmunu / tam mətni <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={8}
            value={form.content}
            onChange={handleChange('content')}
            placeholder="Sənədin rəsmi mətnini bura daxil edin..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
          />
        </div>

        {/* File Attachments Upload (Drag & Drop / File Picker) */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold text-dgk-navy">
                <Paperclip className="h-3.5 w-3.5 text-dgk-gold" />
                Fayl əlavələri (ixtiyari)
              </p>
              <p className="text-[11px] text-slate-500">
                PDF, DOC/DOCX, XLS/XLSX, PNG/JPG/WEBP və TXT faylları (maks. 20 MB). Sənəd yadda
                saxlandıqda avtomatik yüklənəcək.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dgk-navy/20 bg-white px-3 py-1.5 text-xs font-semibold text-dgk-navy hover:bg-dgk-navy hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Fayl seç
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragActive(false)
              addFilesToQueue(e.dataTransfer.files)
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                fileInputRef.current?.click()
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
              dragActive
                ? 'border-dgk-accent bg-sky-50'
                : 'border-slate-300 bg-white hover:border-dgk-accent/60 hover:bg-slate-50/60'
            }`}
          >
            <UploadCloud className="h-7 w-7 text-dgk-navy/60" />
            <p className="mt-2 text-xs font-semibold text-slate-700">
              Faylları buraya sürükləyib buraxın və ya seçmək üçün klikləyin
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Bir neçə fayl eyni anda əlavə edilə bilər
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ALLOWED_EXTENSIONS.join(',')}
              onChange={(e) => {
                addFilesToQueue(e.target.files)
                e.target.value = ''
              }}
              className="hidden"
            />
          </div>

          {fileError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{fileError}</span>
            </div>
          )}

          {queuedFiles.length > 0 && (
            <ul className="space-y-1.5">
              {queuedFiles.map((file, idx) => (
                <li
                  key={`${file.name}-${file.size}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-dgk-accent" />
                    <span className="truncate font-semibold text-slate-800">{file.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
                      {formatFileSize(file.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveQueuedFile(idx)}
                    className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Siyahıdan sil"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Security restriction toggle */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <input
            type="checkbox"
            checked={form.securityRestricted || form.priority === 'Məxfi'}
            disabled={form.priority === 'Məxfi'}
            onChange={(e) => setForm((prev) => ({ ...prev, securityRestricted: e.target.checked }))}
            className="mt-0.5 rounded accent-dgk-navy"
          />
          <div>
            <p className="text-xs font-bold text-dgk-navy">
              Mühafizə rejimi (Çap / Kopyalama / İxrac məhdudiyyəti)
            </p>
            <p className="text-[11px] text-slate-500">
              Aktiv olduqda sənəd baxış ekranında kopyalama, çap və əlavə yükləməsi bloklanır
              (&ldquo;Məxfi&rdquo; dərəcəli sənədlərdə avtomatik aktivdir).
            </p>
          </div>
        </label>

        {/* Change Note on Edit */}
        {isEdit && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <label className="mb-1.5 block text-xs font-semibold text-amber-900">
              Versiya dəyişikliyi qeydi (v{existingVersion + 1} üçün)
            </label>
            <input
              type="text"
              maxLength={500}
              value={form.changeNote}
              onChange={handleChange('changeNote')}
              placeholder="Məs: 3-cü bənddə icra müddəti dəqiqləşdirildi və status yeniləndi"
              className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-200 focus:outline-none"
            />
          </div>
        )}

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Link
            to={isEdit ? `/documents/${id}` : '/documents'}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Ləğv et
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-dgk-navy px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-dgk-blue disabled:opacity-60"
          >
            <Save className="h-4 w-4 text-dgk-gold" />
            {submitting
              ? uploadStatus || 'Yadda saxlanılır...'
              : isEdit
                ? `Dəyişiklikləri yadda saxla (v${existingVersion + 1})`
                : 'Qeydiyyata al və yadda saxla'}
          </button>
        </div>
      </form>
    </div>
  )
}
