import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Eye,
  FileSignature,
  Forward,
  GitBranch,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react'
import { getDocumentMetadata } from '../api/documents'
import { addWorkflowStep, decideWorkflowStep, forwardDocument } from '../api/workflow'
import { useAuth } from '../context/useAuth'
import { WORKFLOW_ACTION_OPTIONS } from '../utils/documentBadges'
import DigitalSignatureModal from './DigitalSignatureModal'

export default function AssigneeActionPanel({
  document,
  activeStep,
  isDirectAssignee,
  onActionCompleted,
}) {
  const { user } = useAuth()

  const [users, setUsers] = useState([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Direct decision + mandatory inline electronic signature state for "Razılıq"
  const [decisionComment, setDecisionComment] = useState('')
  const [sigProvider, setSigProvider] = useState('SİMA')
  const [sigIdentifier, setSigIdentifier] = useState('')
  const [sigCode, setSigCode] = useState('')
  const [returnTarget, setReturnTarget] = useState('PreviousStage')
  const [submittingDecision, setSubmittingDecision] = useState(false)
  const [signModalStep, setSignModalStep] = useState(null)

  // Secondary panel toggle: null | 'forward' | 'addStep'
  const [openTool, setOpenTool] = useState(null)

  // Forward form state (no default user selected!)
  const [forwardUserId, setForwardUserId] = useState('')
  const [forwardNote, setForwardNote] = useState('')
  const [submittingForward, setSubmittingForward] = useState(false)

  // Add workflow step form state (no default user selected; supports before or after final person)
  const [stepTitle, setStepTitle] = useState('')
  const [stepActionType, setStepActionType] = useState('Razılıq')
  const [stepApproverId, setStepApproverId] = useState('')
  const [stepPosition, setStepPosition] = useState('End')
  const [stepNote, setStepNote] = useState('')
  const [submittingAddStep, setSubmittingAddStep] = useState(false)

  useEffect(() => {
    let active = true
    getDocumentMetadata()
      .then((meta) => {
        if (active) setUsers(meta?.users || [])
      })
      .catch(() => {
        // non-blocking
      })
    return () => {
      active = false
    }
  }, [])

  const forwardCandidates = useMemo(
    () => users.filter((u) => u.id !== user?.id),
    [users, user?.id]
  )

  const finalAssignedUserId = document?.assignedToUserId
  const addStepCandidates = useMemo(
    () =>
      !finalAssignedUserId ? users : users.filter((u) => u.id !== finalAssignedUserId),
    [users, finalAssignedUserId]
  )

  if (!activeStep && !isDirectAssignee) return null

  const hasPreviousStage = Boolean(activeStep && (activeStep.stageNumber || activeStep.stepOrder) > 1)
  const isSign = activeStep?.actionType === 'İmza'
  const isReview = activeStep?.actionType === 'Rəy'
  const isNotify = activeStep?.actionType === 'Məlumatlandırma'
  const isApproveStep = Boolean(activeStep && !isSign && !isReview && !isNotify)
  const isApproveSignatureReady =
    decisionComment.trim().length > 0 &&
    sigIdentifier.trim().length >= 4 &&
    sigCode.trim().length >= 4

  const handleDecision = async (payload) => {
    if (!activeStep) return
    setError('')
    setSuccess('')

    if (payload.decision !== 'Notify' && !payload.comment?.trim()) {
      setError(
        payload.decision === 'Reject'
          ? 'Rədd etmək / geri qaytarmaq üçün səbəb və ya rəy mütləq daxil edilməlidir.'
          : 'Təsdiq etmək, rəy bildirmək və ya imzalamaq üçün rəy mətni mütləq daxil edilməlidir.'
      )
      return
    }

    setSubmittingDecision(true)
    try {
      await decideWorkflowStep(document.id, activeStep.id, payload)
      setDecisionComment('')
      setSigIdentifier('')
      setSigCode('')
      setSignModalStep(null)

      if (payload.decision === 'Reject') {
        setSuccess(
          payload.returnTarget === 'PreviousStage'
            ? 'Sənəd əvvəlki mərhələyə geri qaytarıldı və müvafiq əməkdaşa bildiriş göndərildi.'
            : 'Sənəd müəllifə geri qaytarıldı və bildiriş göndərildi.'
        )
      } else if (payload.decision === 'Notify') {
        setSuccess(
          `Mərhələ ${activeStep.stageNumber} üzrə məlumatlandırma təsdiqləndi (Tanış olundu).`
        )
      } else if (payload.useDigitalSignature) {
        setSuccess(
          `Mərhələ ${activeStep.stageNumber} (${activeStep.stepTitle}) ${payload.signatureProvider} elektron imzası ilə təsdiqləndi və imzalandı.`
        )
      } else if (isReview) {
        setSuccess(`Mərhələ ${activeStep.stageNumber} üzrə rəy uğurla təsdiqləndi.`)
      } else {
        setSuccess(`Mərhələ ${activeStep.stageNumber} üzrə razılıq uğurla verildi.`)
      }

      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onActionCompleted?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Qərar göndərilərkən xəta baş verdi.')
    } finally {
      setSubmittingDecision(false)
    }
  }

  const handleForwardSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!forwardUserId) {
      setError('Yönləndiriləcək əməkdaş mütləq seçilməlidir.')
      return
    }
    if (!forwardNote.trim()) {
      setError('Yönləndirmə qeydi / səbəbi mütləq daxil edilməlidir.')
      return
    }

    setSubmittingForward(true)
    try {
      await forwardDocument(document.id, {
        targetUserId: Number(forwardUserId),
        note: forwardNote.trim(),
      })
      const targetUser = users.find((u) => String(u.id) === String(forwardUserId))
      setForwardUserId('')
      setForwardNote('')
      setOpenTool(null)
      setSuccess(
        `Sənəd uğurla ${targetUser ? targetUser.fullName : 'seçilmiş əməkdaş'} adına yönləndirildi və bildiriş göndərildi.`
      )
      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onActionCompleted?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Yönləndirmə zamanı xəta baş verdi.')
    } finally {
      setSubmittingForward(false)
    }
  }

  const handleAddStepSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!stepTitle.trim()) {
      setError('Vəzifə daxil edilməlidir (məs: Şöbə müdiri).')
      return
    }
    if (!stepApproverId) {
      setError('Məsul əməkdaş mütləq seçilməlidir.')
      return
    }

    setSubmittingAddStep(true)
    try {
      await addWorkflowStep(document.id, {
        stepTitle: stepTitle.trim(),
        actionType: stepActionType,
        approverUserId: Number(stepApproverId),
        position: stepPosition,
        insertAfterActive: stepPosition === 'AfterActive',
        note: stepNote.trim() || null,
      })
      const targetUser = users.find((u) => String(u.id) === String(stepApproverId))
      setStepTitle('')
      setStepActionType('Razılıq')
      setStepApproverId('')
      setStepPosition('End')
      setStepNote('')
      setOpenTool(null)
      setSuccess(
        `Marşruta yeni mərhələ əlavə edildi (${targetUser ? targetUser.fullName : 'seçilmiş əməkdaş'}) və bildiriş göndərildi.`
      )
      window.dispatchEvent(new Event('dgk:notifications-updated'))
      await onActionCompleted?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Marşruta mərhələ əlavə edilərkən xəta baş verdi.')
    } finally {
      setSubmittingAddStep(false)
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-sky-200 bg-white p-5 shadow-xs ring-1 ring-sky-100">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-dgk-navy">
            <GitBranch className="h-4 w-4 text-dgk-gold" />
            {activeStep ? 'İcraçı Qərar Paneli' : 'Təyin Edilmiş İcraçı Paneli'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {activeStep
              ? `Mərhələ ${activeStep.stageNumber}: ${activeStep.stepTitle}`
              : 'Bu sənəd sizə icra üçün təyin edilib'}
          </p>
        </div>
        {activeStep && (
          <span className="rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
            {activeStep.actionType}
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Primary Decision Block (when user holds the active workflow turn) */}
      {activeStep ? (
        <div className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {isNotify ? (
                'Qeyd (ixtiyari)'
              ) : (
                <>
                  Rəy / Əsaslandırma <span className="font-bold text-rose-500">*</span>
                </>
              )}
            </label>
            <textarea
              rows={isNotify ? 2 : 3}
              value={decisionComment}
              onChange={(e) => {
                setError('')
                setDecisionComment(e.target.value)
              }}
              placeholder={
                isNotify
                  ? 'İxtiyari qeyd (məs: Sənədlə tanış oldum)...'
                  : 'Razılıq, rəy, imza qeydi və ya geri qaytarma səbəbini yazın...'
              }
              className="w-full rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            />
          </div>

          {isApproveStep && (
            <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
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
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {sigProvider === 'SİMA' ? 'FİN kod' : 'Mobil nömrə / ID'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={sigIdentifier}
                    onChange={(e) => {
                      setError('')
                      setSigIdentifier(e.target.value)
                    }}
                    placeholder={sigProvider === 'SİMA' ? 'Məs: 5DGK7A1' : 'Məs: +994 50 404 22 01'}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {sigProvider} PIN kodu <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      value={sigCode}
                      onChange={(e) => {
                        setError('')
                        setSigCode(e.target.value)
                      }}
                      placeholder="Min. 4 simvol"
                      className="w-full rounded-lg border border-slate-300 py-1.5 pr-2.5 pl-8 text-xs focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
              {!isApproveSignatureReady && (
                <p className="text-[11px] font-medium text-amber-800">
                  Razılıq vermək üçün rəy mətni və Elektron İmza ({sigProvider}) sahələri mütləq
                  doldurulmalıdır.
                </p>
              )}
            </div>
          )}

          {!isNotify && hasPreviousStage && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Geri qaytarma hədəfi
              </label>
              <select
                value={returnTarget}
                onChange={(e) => setReturnTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-dgk-accent focus:outline-none"
              >
                <option value="PreviousStage">Əvvəlki mərhələyə</option>
                <option value="Creator">Sənədi yaradana</option>
              </select>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {isNotify ? (
              <button
                type="button"
                disabled={submittingDecision}
                onClick={() =>
                  handleDecision({
                    decision: 'Notify',
                    comment: decisionComment.trim() || 'Tanış oldum / Məlumatı qəbul etdim',
                    useDigitalSignature: false,
                  })
                }
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-cyan-800 disabled:opacity-60"
              >
                <BellRing className="h-4 w-4" />
                Məlumatı qəbul etdim
              </button>
            ) : isSign ? (
              <>
                <button
                  type="button"
                  disabled={submittingDecision}
                  onClick={() => setSignModalStep(activeStep)}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  <FileSignature className="h-4 w-4" />
                  İmzala (SİMA / Asan İmza)
                </button>
                <button
                  type="button"
                  disabled={submittingDecision}
                  onClick={() =>
                    handleDecision({
                      decision: 'Reject',
                      comment: decisionComment.trim(),
                      returnTarget: hasPreviousStage ? returnTarget : 'Creator',
                      useDigitalSignature: false,
                    })
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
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
                    handleDecision({
                      decision: 'Review',
                      comment: decisionComment.trim(),
                      useDigitalSignature: false,
                    })
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-dgk-blue disabled:opacity-60"
                >
                  <Eye className="h-4 w-4" />
                  Rəyi təsdiqlə
                </button>
                <button
                  type="button"
                  disabled={submittingDecision}
                  onClick={() =>
                    handleDecision({
                      decision: 'Reject',
                      comment: decisionComment.trim(),
                      returnTarget: hasPreviousStage ? returnTarget : 'Creator',
                      useDigitalSignature: false,
                    })
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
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
                  disabled={submittingDecision || !isApproveSignatureReady}
                  onClick={() =>
                    handleDecision({
                      decision: 'Approve',
                      comment: decisionComment.trim(),
                      useDigitalSignature: true,
                      signatureProvider: sigProvider,
                      signerIdentifier: sigIdentifier.trim(),
                      verificationCode: sigCode.trim(),
                    })
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Razılıq ver və İmzala ({sigProvider})
                </button>
                <button
                  type="button"
                  disabled={submittingDecision}
                  onClick={() =>
                    handleDecision({
                      decision: 'Reject',
                      comment: decisionComment.trim(),
                      returnTarget: hasPreviousStage ? returnTarget : 'Creator',
                      useDigitalSignature: false,
                    })
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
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
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
          Bu sənəddə sizin adınıza aktiv razılıq/imza mərhələsi yoxdur. Aşağıdan sənədi başqa
          əməkdaşa yönləndirə və ya marşruta yeni mərhələ əlavə edə bilərsiniz.
        </div>
      )}

      {/* Action Toggles: Forward & Add Step */}
      <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setError('')
            setSuccess('')
            setOpenTool((prev) => (prev === 'forward' ? null : 'forward'))
          }}
          className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            openTool === 'forward'
              ? 'border-cyan-600 bg-cyan-50 text-cyan-900'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-300 hover:bg-cyan-50/60'
          }`}
        >
          <Forward className="h-3.5 w-3.5 text-cyan-700" />
          Başqa əməkdaşa yönləndir
        </button>

        <button
          type="button"
          onClick={() => {
            setError('')
            setSuccess('')
            setOpenTool((prev) => (prev === 'addStep' ? null : 'addStep'))
          }}
          className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            openTool === 'addStep'
              ? 'border-violet-600 bg-violet-50 text-violet-900'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-300 hover:bg-violet-50/60'
          }`}
        >
          <UserPlus className="h-3.5 w-3.5 text-violet-700" />
          Marşruta mərhələ əlavə et
        </button>
      </div>

      {/* Forward / Delegate Form */}
      {openTool === 'forward' && (
        <form
          noValidate
          onSubmit={handleForwardSubmit}
          className="space-y-3 rounded-xl border border-cyan-200 bg-cyan-50/40 p-3.5"
        >
          <p className="text-xs font-bold text-cyan-950">Başqa əməkdaşa yönləndir</p>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Hədəf əməkdaş <span className="font-bold text-rose-500">*</span>
            </label>
            <select
              value={forwardUserId}
              onChange={(e) => {
                setError('')
                setForwardUserId(e.target.value)
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
            >
              <option value="">— Seçin —</option>
              {forwardCandidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.role} / {u.departmentCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Yönləndirmə qeydi / səbəbi <span className="font-bold text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={forwardNote}
              onChange={(e) => {
                setError('')
                setForwardNote(e.target.value)
              }}
              placeholder="Məs: Hüquqi rəy üçün müvafiq şöbə əməkdaşına yönləndirilir"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenTool(null)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={submittingForward}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-60"
            >
              <Forward className="h-3.5 w-3.5" />
              {submittingForward ? 'Yönləndirilir...' : 'Yönləndir'}
            </button>
          </div>
        </form>
      )}

      {/* Add Workflow Step Form */}
      {openTool === 'addStep' && (
        <form
          noValidate
          onSubmit={handleAddStepSubmit}
          className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-3.5"
        >
          <p className="text-xs font-bold text-violet-950">Marşruta yeni mərhələ əlavə et</p>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Vəzifə <span className="font-bold text-rose-500">*</span>
            </label>
            <input
              type="text"
              aria-label="Vəzifə"
              value={stepTitle}
              onChange={(e) => {
                setError('')
                setStepTitle(e.target.value)
              }}
              placeholder="Məs: Şöbə müdiri"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Əməliyyat növü <span className="font-bold text-rose-500">*</span>
              </label>
              <select
                value={stepActionType}
                onChange={(e) => setStepActionType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                {WORKFLOW_ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Məsul əməkdaş <span className="font-bold text-rose-500">*</span>
              </label>
              <select
                value={stepApproverId}
                onChange={(e) => {
                  setError('')
                  setStepApproverId(e.target.value)
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                <option value="">— Seçin —</option>
                {addStepCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.role} / {u.departmentCode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {document.workflowStepCount > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Marşrutda mövqeyi
              </label>
              <select
                value={stepPosition}
                onChange={(e) => setStepPosition(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                <option value="End">Marşrutun sonuna (Məsul şəxsdən sonra)</option>
                <option value="BeforeFinal">Yekun məsul şəxsdən əvvəl</option>
                <option value="AfterActive">Cari mərhələdən dərhal sonra</option>
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Əlavə qeyd (ixtiyari)
            </label>
            <input
              type="text"
              value={stepNote}
              onChange={(e) => setStepNote(e.target.value)}
              placeholder="Məs: Əlavə razılaşdırma tələb olunur"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenTool(null)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={submittingAddStep}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-violet-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {submittingAddStep ? 'Əlavə edilir...' : 'Mərhələ əlavə et'}
            </button>
          </div>
        </form>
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
        onConfirm={(payload) => handleDecision(payload)}
      />
    </div>
  )
}
