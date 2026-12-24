import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { getDocumentMetadata } from '../api/documents'
import {
  addWorkflowStep,
  decideWorkflowStep,
  getWorkflowSteps,
  setupWorkflow,
  updateWorkflowStep,
} from '../api/workflow'
import { useAuth } from '../context/useAuth'
import {
  WORKFLOW_ACTION_OPTIONS,
  formatDateTime,
  isCompletedWorkflowStatus,
} from '../utils/documentBadges'
import DigitalSignatureModal from './DigitalSignatureModal'

function isRejectedStatus(status) {
  return status === 'Geri qaytarıldı' || status === 'İmtina edildi'
}

function getStatusVisual(status, isMyTurn) {
  if (isCompletedWorkflowStatus(status)) {
    return {
      card: 'border-emerald-200 bg-emerald-50/40',
      circle: 'bg-emerald-600 text-white',
      badge: 'border-emerald-300 bg-emerald-100 text-emerald-800',
      label: status,
    }
  }
  if (status === 'Aktiv') {
    return {
      card: 'border-sky-400 bg-sky-50/60 ring-1 ring-sky-200',
      circle: 'bg-sky-600 text-white',
      badge: 'border-sky-300 bg-sky-100 text-sky-900',
      label: isMyTurn ? 'İndi sizin növbənizdir' : 'Cari / Gözlənilir',
    }
  }
  if (isRejectedStatus(status)) {
    return {
      card: 'border-rose-300 bg-rose-50/50',
      circle: 'bg-rose-600 text-white',
      badge: 'border-rose-300 bg-rose-100 text-rose-800',
      label: 'Geri qaytarıldı',
    }
  }
  if (status === 'Ləğv edildi') {
    return {
      card: 'border-slate-200 bg-slate-50/60 opacity-70',
      circle: 'bg-slate-300 text-slate-600',
      badge: 'border-slate-200 bg-slate-100 text-slate-500 line-through',
      label: 'Ləğv edildi',
    }
  }
  return {
    card: 'border-slate-200 bg-slate-50/60',
    circle: 'bg-slate-400 text-white',
    badge: 'border-slate-200 bg-slate-100 text-slate-600',
    label: 'Növbəsini gözləyir',
  }
}

export default function DocumentWorkflowTab({ document, onDocumentChanged, refreshKey = 0 }) {
  const { user } = useAuth()

  const [steps, setSteps] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Workflow Builder state
  const [showBuilder, setShowBuilder] = useState(false)
  const [routeMode, setRouteMode] = useState('Sequential') // 'Sequential' | 'Parallel'
  const [draftSteps, setDraftSteps] = useState([])
  const [newStep, setNewStep] = useState({
    stepTitle: '',
    actionType: 'Razılıq',
    approverUserId: '',
    stageNumber: 1,
  })
  const [stepEntryError, setStepEntryError] = useState('')
  const [savingRoute, setSavingRoute] = useState(false)

  // Active turn decision + inline mandatory signature state for "Razılıq"
  const [decisionComment, setDecisionComment] = useState('')
  const [sigProvider, setSigProvider] = useState('SİMA')
  const [sigIdentifier, setSigIdentifier] = useState('')
  const [sigCode, setSigCode] = useState('')
  const [returnTarget, setReturnTarget] = useState('Creator') // 'Creator' | 'PreviousStage'
  const [submittingDecision, setSubmittingDecision] = useState(false)
  const [signModalStep, setSignModalStep] = useState(null)

  // Inline edit state for existing non-completed steps
  const [editingStepId, setEditingStepId] = useState(null)
  const [editingStepForm, setEditingStepForm] = useState({
    stepTitle: '',
    actionType: 'Razılıq',
    approverUserId: '',
  })
  const [savingStepEdit, setSavingStepEdit] = useState(false)

  // Quick "Add Step" state (can add after or before final responsible person)
  const [showQuickAddStep, setShowQuickAddStep] = useState(false)
  const [quickStep, setQuickStep] = useState({
    stepTitle: '',
    actionType: 'Razılıq',
    approverUserId: '',
    position: 'End',
  })
  const [savingQuickStep, setSavingQuickStep] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([getWorkflowSteps(document.id), getDocumentMetadata()])
      .then(([stepsData, meta]) => {
        if (!active) return
        setSteps(stepsData || [])
        setUsers(meta?.users || [])
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Marşrut məlumatları yüklənə bilmədi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [document.id, refreshKey])

  const isCreator = Boolean(user?.id && document.createdByUserId === user.id)
  const isDirectAssignee = Boolean(user?.id && document.assignedToUserId === user.id)
  const canEditRoute = isCreator || (steps.length === 0 && isDirectAssignee)

  const activeHolders = useMemo(() => steps.filter((s) => s.status === 'Aktiv'), [steps])
  const completedCount = useMemo(
    () => steps.filter((s) => isCompletedWorkflowStatus(s.status)).length,
    [steps]
  )

  const stageGroups = useMemo(() => {
    const map = new Map()
    steps.forEach((s) => {
      const key = s.stageNumber || s.stepOrder
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(s)
    })
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
  }, [steps])

  const normalizeDraftOrder = (list, mode) => {
    if (list.length === 0) return list
    return mode === 'Sequential'
      ? list.map((s, i) => ({ ...s, stageNumber: i + 1 }))
      : list.map((s) => ({ ...s, stageNumber: Math.max(1, Number(s.stageNumber) || 1) }))
  }

  const handleConfirmAddDraftStep = () => {
    setStepEntryError('')
    if (!newStep.stepTitle.trim()) {
      setStepEntryError('Vəzifə daxil edilməlidir (məs: Şöbə müdiri).')
      return
    }
    if (!newStep.approverUserId) {
      setStepEntryError('Məsul əməkdaş seçilməlidir.')
      return
    }

    const nextStage =
      routeMode === 'Parallel'
        ? Math.max(1, Number(newStep.stageNumber) || 1)
        : draftSteps.length + 1

    setDraftSteps((prev) =>
      normalizeDraftOrder(
        [
          ...prev,
          {
            stepTitle: newStep.stepTitle.trim(),
            actionType: newStep.actionType,
            approverUserId: newStep.approverUserId,
            stageNumber: nextStage,
          },
        ],
        routeMode
      )
    )
    setNewStep({
      stepTitle: '',
      actionType: 'Razılıq',
      approverUserId: '',
      stageNumber: routeMode === 'Parallel' ? nextStage : draftSteps.length + 2,
    })
  }

  const handleRemoveDraftStep = (idx) => {
    setDraftSteps((prev) => normalizeDraftOrder(prev.filter((_, i) => i !== idx), routeMode))
  }

  const handleMoveStep = (idx, direction) => {
    const targetIdx = idx + direction
    if (targetIdx < 0 || targetIdx >= draftSteps.length) return
    setDraftSteps((prev) => {
      const clone = [...prev]
      const temp = clone[idx]
      clone[idx] = clone[targetIdx]
      clone[targetIdx] = temp
      return normalizeDraftOrder(clone, routeMode)
    })
  }

  const handleDraftChange = (idx, field, value) => {
    setDraftSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)))
  }

  const handleModeChange = (mode) => {
    setRouteMode(mode)
    setDraftSteps((prev) =>
      normalizeDraftOrder(
        prev.map((s, i) => ({
          ...s,
          stageNumber: mode === 'Parallel' ? 1 : i + 1,
        })),
        mode
      )
    )
  }

  const applyDgkPreset = () => {
    setStepEntryError('')
    setRouteMode('Sequential')
    setDraftSteps([
      {
        stepTitle: 'Hazırlayan / İcraçı',
        actionType: 'Rəy',
        approverUserId: '',
        stageNumber: 1,
      },
      {
        stepTitle: 'Şöbə müdiri',
        actionType: 'Razılıq',
        approverUserId: '',
        stageNumber: 2,
      },
      {
        stepTitle: 'Rəhbərlik (Yekun Razılıq)',
        actionType: 'Razılıq',
        approverUserId: '',
        stageNumber: 3,
      },
    ])
  }

  const handleSaveRoute = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    setStepEntryError('')

    if (newStep.stepTitle.trim() || newStep.approverUserId) {
      setStepEntryError(
        'Yeni mərhələ hələ təsdiqlənməyib. Zəhmət olmasa "Təsdiq et / Əlavə et" düyməsinə basın və ya sahələri təmizləyin.'
      )
      return
    }

    if (draftSteps.length === 0) {
      setError('Ən azı 1 razılaşdırma mərhələsi əlavə edib təsdiqləməlisiniz.')
      return
    }

    const invalidIdx = draftSteps.findIndex((s) => !s.stepTitle.trim() || !s.approverUserId)
    if (invalidIdx >= 0) {
      setError(
        `${invalidIdx + 1}-ci mərhələ üçün vəzifə və məsul əməkdaş mütləq seçilməlidir.`
      )
      return
    }

    const normalizedDrafts = normalizeDraftOrder(draftSteps, routeMode)

    setSavingRoute(true)
    try {
      const payload = normalizedDrafts.map((s, idx) => ({
        stepTitle: s.stepTitle.trim(),
        actionType:
          document.assignedToUserId && Number(s.approverUserId) === document.assignedToUserId
            ? 'Razılıq'
            : s.actionType,
        approverUserId: Number(s.approverUserId),
        stageNumber:
          routeMode === 'Parallel'
            ? Number(s.stageNumber) || 1
            : idx + 1,
      }))

      const updatedSteps = await setupWorkflow(document.id, payload, routeMode)
      setSteps(updatedSteps)
      setShowBuilder(false)
      setSuccessMsg(
        'Çoxmərhələli marşrut uğurla yaradıldı! 1-ci mərhələ aktivləşdirildi və bütün təyin edilmiş əməkdaşlara bildiriş göndərildi.'
      )
      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Marşrut təyin edilərkən xəta baş verdi.')
    } finally {
      setSavingRoute(false)
    }
  }

  const handleDecision = async (step, payload) => {
    setError('')
    setSuccessMsg('')

    if (payload.decision !== 'Notify' && !payload.comment?.trim()) {
      setError(
        payload.decision === 'Reject'
          ? 'Geri qaytarmaq üçün səbəb / qeyd mütləq daxil edilməlidir.'
          : 'Təsdiq etmək, rəy bildirmək və ya imzalamaq üçün rəy mətni mütləq daxil edilməlidir.'
      )
      return
    }

    setSubmittingDecision(true)
    try {
      const updated = await decideWorkflowStep(document.id, step.id, payload)
      setSteps(updated)
      setDecisionComment('')
      setSigIdentifier('')
      setSigCode('')
      setSignModalStep(null)

      if (payload.decision === 'Reject') {
        setSuccessMsg(
          payload.returnTarget === 'PreviousStage'
            ? `Sənəd əvvəlki mərhələyə geri qaytarıldı və müvafiq əməkdaşa bildiriş göndərildi.`
            : `Sənəd yaradana geri qaytarıldı və 'Qaralama' statusuna keçdi.`
        )
      } else if (payload.decision === 'Notify') {
        setSuccessMsg(
          `Mərhələ ${step.stageNumber} (${step.stepTitle}) üzrə məlumatlandırma təsdiqləndi (Tanış olundu).`
        )
      } else if (payload.useDigitalSignature) {
        setSuccessMsg(
          `Mərhələ ${step.stageNumber} (${step.stepTitle}) ${payload.signatureProvider} elektron imzası ilə uğurla təsdiqləndi və imzalandı.`
        )
      } else if (step.actionType === 'Rəy') {
        setSuccessMsg(`Mərhələ ${step.stageNumber} üzrə rəy təsdiqləndi.`)
      } else {
        setSuccessMsg(`Mərhələ ${step.stageNumber} üzrə razılıq uğurla verildi.`)
      }

      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Qərar göndərilərkən xəta baş verdi.')
    } finally {
      setSubmittingDecision(false)
    }
  }

  const startEditingExistingStep = (step) => {
    setError('')
    setSuccessMsg('')
    setEditingStepId(step.id)
    setEditingStepForm({
      stepTitle: step.stepTitle || '',
      actionType: step.actionType || 'Razılıq',
      approverUserId: step.approverUserId ? String(step.approverUserId) : '',
    })
  }

  const handleSaveExistingStepEdit = async (e, step) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (!editingStepForm.stepTitle.trim()) {
      setError('Vəzifə daxil edilməlidir.')
      return
    }
    if (!editingStepForm.approverUserId) {
      setError('Məsul əməkdaş seçilməlidir.')
      return
    }

    setSavingStepEdit(true)
    try {
      const isFinalEdit =
        Boolean(document.assignedToUserId) &&
        (step.approverUserId === document.assignedToUserId ||
          Number(editingStepForm.approverUserId) === document.assignedToUserId)
      const updated = await updateWorkflowStep(document.id, step.id, {
        stepTitle: editingStepForm.stepTitle.trim(),
        actionType: isFinalEdit ? 'Razılıq' : editingStepForm.actionType,
        approverUserId: Number(editingStepForm.approverUserId),
      })
      setSteps(updated)
      setEditingStepId(null)
      setSuccessMsg(`Mərhələ ${step.stageNumber} uğurla yeniləndi.`)
      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Mərhələ redaktə edilərkən xəta baş verdi.')
    } finally {
      setSavingStepEdit(false)
    }
  }

  const handleQuickAddIntermediateStep = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (!quickStep.stepTitle.trim()) {
      setError('Ara mərhələ üçün vəzifə daxil edilməlidir.')
      return
    }
    if (!quickStep.approverUserId) {
      setError('Məsul əməkdaş seçilməlidir.')
      return
    }

    setSavingQuickStep(true)
    try {
      const updated = await addWorkflowStep(document.id, {
        stepTitle: quickStep.stepTitle.trim(),
        actionType: quickStep.actionType,
        approverUserId: Number(quickStep.approverUserId),
        position: quickStep.position || 'End',
      })
      setSteps(updated)
      setQuickStep({ stepTitle: '', actionType: 'Razılıq', approverUserId: '', position: 'End' })
      setShowQuickAddStep(false)
      setSuccessMsg('Yeni mərhələ marşruta uğurla əlavə edildi.')
      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Mərhələ əlavə edilərkən xəta baş verdi.')
    } finally {
      setSavingQuickStep(false)
    }
  }

  const isFinalAssignedStep = (step) =>
    Boolean(document.assignedToUserId) && step.approverUserId === document.assignedToUserId
  const canAddIntermediateStep =
    steps.length > 0 &&
    (isCreator || isDirectAssignee || activeHolders.some((h) => h.approverUserId === user?.id))
  const intermediateCandidates = users.filter((u) => u.id !== document.assignedToUserId)

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Marşrut məlumatları yüklənir...
      </div>
    )
  }

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
            <GitBranch className="h-4.5 w-4.5 text-dgk-gold" />
            Razılıq Ardıcıllığı və İmza Toplama Marşrutu
          </h3>
          <p className="text-xs text-slate-500">
            Ardıcıl və ya paralel qrup mərhələləri • Razılıq, Rəy və SİMA / Asan İmza dəstəyi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAddIntermediateStep && (
            <button
              type="button"
              onClick={() => {
                setError('')
                setShowQuickAddStep((p) => !p)
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-bold text-violet-800 transition hover:bg-violet-100"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Mərhələ əlavə et
            </button>
          )}
          {canEditRoute && (
            <button
              type="button"
              onClick={() => {
                const nextOpen = !showBuilder
                if (nextOpen && steps.length > 0 && draftSteps.length === 0) {
                  setDraftSteps(
                    steps.map((s) => ({
                      stepTitle: s.stepTitle,
                      actionType: s.actionType,
                      approverUserId: String(s.approverUserId),
                      stageNumber: s.stageNumber || s.stepOrder,
                    }))
                  )
                }
                setShowBuilder(nextOpen)
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dgk-navy/20 bg-dgk-navy/5 px-3.5 py-2 text-xs font-bold text-dgk-navy transition hover:bg-dgk-navy hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {steps.length > 0 ? 'Marşrutu redaktə et / yenidən qur' : 'Marşrut başlat'}
            </button>
          )}
        </div>
      </div>

      {/* Quick Add Step Form (supports before or after final responsible person) */}
      {showQuickAddStep && canAddIntermediateStep && (
        <form
          noValidate
          onSubmit={handleQuickAddIntermediateStep}
          className="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/50 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-violet-950">
                Marşruta yeni mərhələ əlavə et
              </p>
              <p className="text-[11px] text-violet-800/80">
                Yeni mərhələni Yekun məsul şəxsdən sonraya (marşrutun sonuna), əvvələ və ya cari
                mərhələdən sonraya əlavə edə bilərsiniz.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAddStep(false)}
              className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <input
                type="text"
                aria-label="Vəzifə"
                value={quickStep.stepTitle}
                onChange={(e) => {
                  setError('')
                  setQuickStep((p) => ({ ...p, stepTitle: e.target.value }))
                }}
                placeholder="Məs: Şöbə müdiri"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <select
                value={quickStep.actionType}
                onChange={(e) => setQuickStep((p) => ({ ...p, actionType: e.target.value }))}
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
              <select
                value={quickStep.approverUserId}
                onChange={(e) => {
                  setError('')
                  setQuickStep((p) => ({ ...p, approverUserId: e.target.value }))
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                <option value="">— Seçin —</option>
                {intermediateCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.role} / {u.departmentCode})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <select
                aria-label="Mövqe"
                value={quickStep.position || 'End'}
                onChange={(e) => setQuickStep((p) => ({ ...p, position: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                <option value="End">Sona (məsul şəxsdən sonra)</option>
                <option value="BeforeFinal">Yekun məsul şəxsdən əvvələ</option>
                <option value="AfterActive">Cari mərhələdən sonraya</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingQuickStep}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {savingQuickStep ? 'Əlavə edilir...' : 'Əlavə et'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* No-Workflow Status Banner (shows final responsible person clearly if set without workflow) */}
      {steps.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-amber-700" />
            {document.assignedToUserName ? (
              <span>
                <strong>Marşrut yaradılmayıb</strong> — Yekun məsul şəxs təyin edilib (
                <strong>{document.assignedToUserName}</strong>).
              </span>
            ) : (
              <span>
                <strong>Marşrut yaradılmayıb</strong> — hələ heç bir razılıq/imza mərhələsi və ya
                yekun məsul şəxs təyin edilməyib.
              </span>
            )}
          </div>
          {canEditRoute && !showBuilder && (
            <button
              type="button"
              onClick={() => setShowBuilder(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-dgk-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-dgk-blue"
            >
              <Plus className="h-3.5 w-3.5" />
              Marşrut başlat
            </button>
          )}
        </div>
      )}

      {/* Current Holder Summary Banner */}
      {steps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-dgk-navy" />
            {activeHolders.length > 0 ? (
              <span>
                Hazırda növbədədir:{' '}
                <strong className="text-sky-800">
                  {activeHolders.map((h) => `${h.approverFullName} (${h.actionType})`).join(', ')}
                </strong>
              </span>
            ) : completedCount === steps.length ? (
              <span className="font-semibold text-emerald-700">
                Bütün mərhələlər tamamlandı — sənəd təsdiqləndi və imzalandı!
              </span>
            ) : (
              <span className="font-semibold text-rose-700">
                Marşrut geri qaytarılıb / dayandırılıb.
              </span>
            )}
          </div>
          <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-dgk-navy ring-1 ring-slate-200">
            {completedCount} / {steps.length} tamamlanıb
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Workflow Builder Form */}
      {canEditRoute && (showBuilder || steps.length === 0) && (
        <form
          noValidate
          onSubmit={handleSaveRoute}
          className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold text-dgk-navy uppercase">Marşrut Qurucu</p>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => handleModeChange('Sequential')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    routeMode === 'Sequential'
                      ? 'bg-dgk-navy text-white'
                      : 'text-slate-600 hover:text-dgk-navy'
                  }`}
                >
                  Ardıcıl (1 → 2 → 3)
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('Parallel')}
                  className={`rounded-md px-2.5 py-1 transition ${
                    routeMode === 'Parallel'
                      ? 'bg-dgk-navy text-white'
                      : 'text-slate-600 hover:text-dgk-navy'
                  }`}
                >
                  Paralel / Qarışıq Qrup
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={applyDgkPreset}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              DGK Standart Şablon (3 mərhələ)
            </button>
          </div>

          {routeMode === 'Parallel' && (
            <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
              <Layers className="mr-1 inline h-3.5 w-3.5" />
              Eyni <strong>Mərhələ №</strong> verilən əməkdaşlar eyni vaxtda (paralel qrup kimi)
              təsdiq/imza edirlər; hamısı bitdikdən sonra növbəti mərhələyə keçilir.
            </p>
          )}

          {/* Explicit New Step Entry Bar with Confirm / Add Button */}
          <div className="space-y-2 rounded-xl border border-dgk-navy/15 bg-white p-3">
            <p className="text-[11px] font-bold text-dgk-navy">Yeni mərhələ / iştirakçı əlavə et</p>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
              <div className="flex items-center gap-2 lg:col-span-4">
                {routeMode === 'Parallel' && (
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newStep.stageNumber}
                    onChange={(e) =>
                      setNewStep((p) => ({
                        ...p,
                        stageNumber: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    title="Mərhələ nömrəsi (eyni nömrə = paralel)"
                    className="h-8 w-12 shrink-0 rounded-lg border border-sky-300 bg-sky-50 text-center font-mono text-xs font-bold text-dgk-navy focus:border-dgk-accent focus:outline-none"
                  />
                )}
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

              <div className="lg:col-span-3">
                <select
                  value={newStep.actionType}
                  onChange={(e) => setNewStep((p) => ({ ...p, actionType: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium focus:border-dgk-accent focus:outline-none"
                >
                  {WORKFLOW_ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <select
                  value={newStep.approverUserId}
                  onChange={(e) => {
                    setStepEntryError('')
                    setNewStep((p) => ({ ...p, approverUserId: e.target.value }))
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
                >
                  <option value="">— Seçin —</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.role} / {u.departmentCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <button
                  type="button"
                  onClick={handleConfirmAddDraftStep}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  Təsdiq et / Əlavə et
                </button>
              </div>
            </div>

            {stepEntryError && (
              <p className="text-xs font-medium text-rose-600">{stepEntryError}</p>
            )}
          </div>

          <div className="space-y-2.5">
            {draftSteps.map((row, idx) => {
              const isAssignedDraftRow =
                Boolean(document.assignedToUserId) &&
                String(row.approverUserId) === String(document.assignedToUserId)
              return (
                <div
                  key={idx}
                  className={`grid grid-cols-1 gap-2 rounded-xl border p-3 lg:grid-cols-12 ${
                    isAssignedDraftRow
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {/* Order / Stage + Title */}
                  <div className="flex items-center gap-2 lg:col-span-4">
                    {routeMode === 'Parallel' ? (
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={row.stageNumber}
                        onChange={(e) =>
                          handleDraftChange(idx, 'stageNumber', Math.max(1, Number(e.target.value) || 1))
                        }
                        title="Mərhələ nömrəsi (eyni nömrə = paralel)"
                        className="h-7 w-12 shrink-0 rounded-lg border border-sky-300 bg-sky-50 text-center font-mono text-xs font-bold text-dgk-navy focus:border-dgk-accent focus:outline-none"
                      />
                    ) : (
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                          isAssignedDraftRow ? 'bg-amber-600' : 'bg-dgk-navy'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    )}
                    <input
                      type="text"
                      aria-label="Vəzifə"
                      value={row.stepTitle}
                      onChange={(e) => handleDraftChange(idx, 'stepTitle', e.target.value)}
                      placeholder="Məs: Şöbə müdiri"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                    />
                  </div>

                  {/* Action Type */}
                  <div className="lg:col-span-3">
                    {isAssignedDraftRow ? (
                      <div className="flex h-full min-h-[30px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950">
                        <Lock className="h-3 w-3 shrink-0 text-amber-700" />
                        <span className="truncate">Razılıq (Məcburi)</span>
                      </div>
                    ) : (
                      <select
                        value={row.actionType}
                        onChange={(e) => handleDraftChange(idx, 'actionType', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium focus:border-dgk-accent focus:outline-none"
                      >
                        {WORKFLOW_ACTION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Approver User */}
                  <div className="lg:col-span-3">
                    <select
                      value={row.approverUserId}
                      onChange={(e) => handleDraftChange(idx, 'approverUserId', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                    >
                      <option value="">— Seçin —</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.role} / {u.departmentCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Up / Down / Remove Controls */}
                  <div className="flex items-center justify-end gap-1 lg:col-span-2">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveStep(idx, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-dgk-navy disabled:opacity-30"
                      title="Yuxarı qaldır"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draftSteps.length - 1}
                      onClick={() => handleMoveStep(idx, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-dgk-navy disabled:opacity-30"
                      title="Aşağı endir"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveDraftStep(idx)}
                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                      title="Mərhələni sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-slate-500">
              Təsdiqlənmiş mərhələ sayı: <strong className="text-dgk-navy">{draftSteps.length}</strong>
            </span>

            <div className="flex items-center gap-2">
              {steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBuilder(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Bağla
                </button>
              )}
              <button
                type="submit"
                disabled={savingRoute}
                className="rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
              >
                {savingRoute ? 'Başladılır...' : 'Marşrutu Başlat'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Single Unified Vertical Stepper / Timeline (Kimdən → Kimə) */}
      {stageGroups.length > 0 && (
        <div className="space-y-3">
          <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
            Marşrut ardıcıllığı (Kimdən → Kimə)
          </p>

          <div className="flex flex-col gap-2.5">
            {stageGroups.map(([stageNum, groupSteps], stageIdx) => (
              <div key={stageNum} className="flex flex-col gap-2">
                {groupSteps.length > 1 && (
                  <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-sky-800 uppercase">
                    <Layers className="h-3.5 w-3.5" />
                    Mərhələ {stageNum} — Paralel Qrup ({groupSteps.length} iştirakçı)
                  </p>
                )}

                {groupSteps.map((step) => {
                  const isMyTurn = step.status === 'Aktiv' && step.approverUserId === user?.id
                  const canAct = isMyTurn
                  const visual = getStatusVisual(step.status, isMyTurn)
                  const hasPreviousStage = stageNum > 1
                  const isSign = step.actionType === 'İmza'
                  const isReview = step.actionType === 'Rəy'
                  const isNotify = step.actionType === 'Məlumatlandırma'
                  const isStepEditable =
                    !isCompletedWorkflowStatus(step.status) &&
                    step.status !== 'Ləğv edildi' &&
                    (isCreator || isDirectAssignee || isMyTurn)
                  const isEditingThisStep = editingStepId === step.id

                  return (
                    <div
                      key={step.id}
                      className={`rounded-2xl border p-4 transition ${visual.card}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${visual.circle}`}
                          >
                            {stageNum}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold text-dgk-navy">{step.stepTitle}</h4>
                              {isFinalAssignedStep(step) && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                  Yekun məsul şəxs
                                </span>
                              )}
                              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                                {step.actionType}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${visual.badge}`}
                              >
                                {visual.label}
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-slate-600">
                              Məsul əməkdaş: <strong>{step.approverFullName}</strong> ({step.approverRole}{' '}
                              • {step.approverDepartmentCode})
                            </p>

                            {step.comment && (
                              <p className="mt-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/80">
                                <strong>Şərh / Əsaslandırma:</strong> {step.comment}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isStepEditable && !isEditingThisStep && (
                            <button
                              type="button"
                              onClick={() => startEditingExistingStep(step)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-dgk-accent hover:text-dgk-navy"
                              title="Mərhələni redaktə et"
                            >
                              <Pencil className="h-3 w-3" />
                              Redaktə et
                            </button>
                          )}
                          {step.decisionAt && (
                            <span className="flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              {formatDateTime(step.decisionAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Inline Step Editor (for non-completed steps) */}
                      {isEditingThisStep && (
                        <form
                          noValidate
                          onSubmit={(e) => handleSaveExistingStepEdit(e, step)}
                          className="mt-3 space-y-2.5 rounded-xl border border-indigo-200 bg-white p-3"
                        >
                          <p className="text-[11px] font-bold text-dgk-navy">
                            Mərhələ {stageNum} redaktəsi
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                            <div className="sm:col-span-4">
                              <input
                                type="text"
                                aria-label="Vəzifə"
                                value={editingStepForm.stepTitle}
                                onChange={(e) =>
                                  setEditingStepForm((p) => ({ ...p, stepTitle: e.target.value }))
                                }
                                placeholder="Məs: Şöbə müdiri"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              {isFinalAssignedStep(step) ? (
                                <div className="flex h-full items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950">
                                  <Lock className="h-3 w-3 shrink-0 text-amber-700" />
                                  <span className="truncate">Razılıq (Məcburi)</span>
                                </div>
                              ) : (
                                <select
                                  value={editingStepForm.actionType}
                                  onChange={(e) =>
                                    setEditingStepForm((p) => ({ ...p, actionType: e.target.value }))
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
                              value={editingStepForm.approverUserId}
                              onChange={(e) =>
                                setEditingStepForm((p) => ({
                                  ...p,
                                  approverUserId: e.target.value,
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                            >
                              <option value="">— Seçin —</option>
                              {users.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.fullName} ({u.role} / {u.departmentCode})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingStepId(null)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Ləğv et
                          </button>
                          <button
                            type="submit"
                            disabled={savingStepEdit}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-dgk-navy px-3 py-1 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {savingStepEdit ? 'Saxlanılır...' : 'Yadda saxla'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Digital Signature Certificate Box */}
                    {step.isDigitallySigned && (
                      <div className="mt-3 rounded-xl border border-emerald-200 bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                            <ShieldCheck className="h-4 w-4 text-emerald-600" />
                            Elektron İmza Təsdiqləndi ({step.signatureProvider})
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-dgk-navy">
                            Sertifikat: {step.certificateSerial}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          İmzalayan: <strong>{step.signerIdentifier}</strong> • Tarix:{' '}
                          {formatDateTime(step.signedAt)}
                        </p>
                        <p className="mt-1 break-all rounded bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-600">
                          SHA-256: {step.signatureHash}
                        </p>
                      </div>
                    )}

                    {/* Active Turn Decision Controls (strictly matched to ActionType) */}
                    {canAct && !isEditingThisStep && (
                      <div className="mt-4 space-y-3 border-t border-sky-200 pt-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={decisionComment}
                            onChange={(e) => {
                              setError('')
                              setDecisionComment(e.target.value)
                            }}
                            placeholder={
                              isNotify
                                ? 'İxtiyari qeyd (məs: Sənədlə tanış oldum)...'
                                : 'Rəy / razılıq qeydi və ya geri qaytarma səbəbi (mütləq daxil edilməlidir *)...'
                            }
                            className={`w-full rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none ${
                              !isNotify && hasPreviousStage ? 'sm:col-span-8' : 'sm:col-span-12'
                            }`}
                          />
                          {!isNotify && hasPreviousStage && (
                            <select
                              value={returnTarget}
                              onChange={(e) => setReturnTarget(e.target.value)}
                              title="Geri qaytarma hədəfi"
                              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-dgk-accent focus:outline-none sm:col-span-4"
                            >
                              <option value="PreviousStage">Geri qaytar: Əvvəlki mərhələyə</option>
                              <option value="Creator">Geri qaytar: Sənədi yaradana</option>
                            </select>
                          )}
                        </div>

                        {!isNotify && !isSign && !isReview && (
                          <div className="space-y-2 rounded-xl border border-emerald-200 bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-900">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                                Elektron İmza (Razılıq üçün məcburi)
                              </p>
                              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                                {['SİMA', 'Asan İmza'].map((prov) => (
                                  <button
                                    key={prov}
                                    type="button"
                                    onClick={() => setSigProvider(prov)}
                                    className={`cursor-pointer rounded-md px-2 py-0.5 transition ${
                                      sigProvider === prov
                                        ? 'bg-emerald-700 text-white'
                                        : 'text-slate-600 hover:text-dgk-navy'
                                    }`}
                                  >
                                    {prov}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <input
                                type="text"
                                aria-label={sigProvider === 'SİMA' ? 'FİN kod' : 'Mobil nömrə / ID'}
                                value={sigIdentifier}
                                onChange={(e) => {
                                  setError('')
                                  setSigIdentifier(e.target.value)
                                }}
                                placeholder={
                                  sigProvider === 'SİMA'
                                    ? 'FİN kod * (məs: 5DGK7A1)'
                                    : 'Mobil nömrə / ID * (məs: +994 50 404 22 01)'
                                }
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                              />
                              <div className="relative">
                                <KeyRound className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="password"
                                  aria-label={`${sigProvider} PIN kodu`}
                                  value={sigCode}
                                  onChange={(e) => {
                                    setError('')
                                    setSigCode(e.target.value)
                                  }}
                                  placeholder={`${sigProvider} təsdiq PIN kodu * (min. 4 simvol)`}
                                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-2.5 pl-8 text-xs focus:border-emerald-600 focus:outline-none"
                                />
                              </div>
                            </div>
                            {!(
                              decisionComment.trim().length > 0 &&
                              sigIdentifier.trim().length >= 4 &&
                              sigCode.trim().length >= 4
                            ) && (
                              <p className="text-[11px] font-medium text-amber-800">
                                Razılıq vermək üçün rəy mətni və Elektron İmza ({sigProvider})
                                sahələri mütləq doldurulmalıdır.
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {isNotify ? (
                            <button
                              type="button"
                              disabled={submittingDecision}
                              onClick={() =>
                                handleDecision(step, {
                                  decision: 'Notify',
                                  comment:
                                    decisionComment.trim() || 'Tanış oldum / Məlumatı qəbul etdim',
                                  useDigitalSignature: false,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-cyan-800 disabled:opacity-60"
                            >
                              <BellRing className="h-4 w-4" />
                              Məlumatı qəbul etdim
                            </button>
                          ) : isSign ? (
                            <>
                              <button
                                type="button"
                                disabled={submittingDecision}
                                onClick={() => setSignModalStep(step)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
                              >
                                <FileSignature className="h-4 w-4" />
                                İmzala (SİMA / Asan İmza)
                              </button>
                              <button
                                type="button"
                                disabled={submittingDecision}
                                onClick={() =>
                                  handleDecision(step, {
                                    decision: 'Reject',
                                    comment: decisionComment.trim(),
                                    returnTarget: hasPreviousStage ? returnTarget : 'Creator',
                                    useDigitalSignature: false,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                              >
                                {hasPreviousStage && returnTarget === 'PreviousStage' ? (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                Rədd et / Geri qaytar
                              </button>
                            </>
                          ) : isReview ? (
                            <>
                              <button
                                type="button"
                                disabled={submittingDecision}
                                onClick={() =>
                                  handleDecision(step, {
                                    decision: 'Review',
                                    comment: decisionComment.trim(),
                                    useDigitalSignature: false,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Rəyi təsdiqlə
                              </button>
                              <button
                                type="button"
                                disabled={submittingDecision}
                                onClick={() =>
                                  handleDecision(step, {
                                    decision: 'Reject',
                                    comment: decisionComment.trim(),
                                    returnTarget: hasPreviousStage ? returnTarget : 'Creator',
                                    useDigitalSignature: false,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                              >
                                {hasPreviousStage && returnTarget === 'PreviousStage' ? (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                Geri qaytar
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={
                                  submittingDecision ||
                                  !(
                                    decisionComment.trim().length > 0 &&
                                    sigIdentifier.trim().length >= 4 &&
                                    sigCode.trim().length >= 4
                                  )
                                }
                                onClick={() =>
                                  handleDecision(step, {
                                    decision: 'Approve',
                                    comment: decisionComment.trim(),
                                    useDigitalSignature: true,
                                    signatureProvider: sigProvider,
                                    signerIdentifier: sigIdentifier.trim(),
                                    verificationCode: sigCode.trim(),
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <ShieldCheck className="h-4 w-4" />
                                Razılıq ver və İmzala ({sigProvider})
                              </button>
                              <button
                                type="button"
                                disabled={submittingDecision}
                                onClick={() =>
                                  handleDecision(step, {
                                    decision: 'Reject',
                                    comment: decisionComment.trim(),
                                    returnTarget: hasPreviousStage ? returnTarget : 'Creator',
                                    useDigitalSignature: false,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                              >
                                {hasPreviousStage && returnTarget === 'PreviousStage' ? (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5" />
                                )}
                                Rədd et / Geri qaytar
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
                {stageIdx < stageGroups.length - 1 && (
                  <div className="flex justify-center py-0.5">
                    <ArrowDown className="h-4 w-4 text-dgk-accent" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <DigitalSignatureModal
        key={signModalStep?.id || 'closed'}
        open={Boolean(signModalStep)}
        onClose={() => setSignModalStep(null)}
        step={signModalStep}
        documentNumber={document.registrationNumber}
        documentTitle={document.title}
        initialComment={decisionComment}
        submitting={submittingDecision}
        onConfirm={(payload) => handleDecision(signModalStep, payload)}
      />
    </div>
  )
}
