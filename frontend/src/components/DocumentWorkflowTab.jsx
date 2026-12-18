import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  GitBranch,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react'
import { getDocumentMetadata } from '../api/documents'
import { decideWorkflowStep, getWorkflowSteps, setupWorkflow } from '../api/workflow'
import { useAuth } from '../context/useAuth'
import { formatDateTime } from '../utils/documentBadges'
import DigitalSignatureModal from './DigitalSignatureModal'

const ACTION_OPTIONS = [
  { value: 'Razılıq', label: 'Razılıq (Approve)' },
  { value: 'Rəy', label: 'Rəy / Məlumat (Review)' },
  { value: 'İmza', label: 'İmza (Sign)' },
]

function isCompletedStatus(status) {
  return status === 'Təsdiqləndi' || status === 'İmzalandı' || status === 'Rəy verildi'
}

function isRejectedStatus(status) {
  return status === 'Geri qaytarıldı' || status === 'İmtina edildi'
}

function getStatusVisual(status, isMyTurn) {
  if (isCompletedStatus(status)) {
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

export default function DocumentWorkflowTab({ document, onDocumentChanged }) {
  const { user, hasPermission } = useAuth()
  const canEditRoute = hasPermission('Edit')

  const [steps, setSteps] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Workflow Builder state
  const [showBuilder, setShowBuilder] = useState(false)
  const [routeMode, setRouteMode] = useState('Sequential') // 'Sequential' | 'Parallel'
  const [draftSteps, setDraftSteps] = useState([
    { stepTitle: 'Hazırlayan / İcraçı', actionType: 'Rəy', approverUserId: '', stageNumber: 1 },
    { stepTitle: 'Şöbə müdiri', actionType: 'Razılıq', approverUserId: '', stageNumber: 2 },
    { stepTitle: 'Rəhbərlik (Yekun İmza)', actionType: 'İmza', approverUserId: '', stageNumber: 3 },
  ])
  const [savingRoute, setSavingRoute] = useState(false)

  // Active turn decision state
  const [decisionComment, setDecisionComment] = useState('')
  const [returnTarget, setReturnTarget] = useState('Creator') // 'Creator' | 'PreviousStage'
  const [submittingDecision, setSubmittingDecision] = useState(false)
  const [signModalStep, setSignModalStep] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([getWorkflowSteps(document.id), getDocumentMetadata()])
      .then(([stepsData, meta]) => {
        if (!active) return
        setSteps(stepsData || [])
        const userList = meta?.users || []
        setUsers(userList)
        if (userList.length > 0) {
          const icraci = userList.find((u) => u.role === 'İcraçı') || userList[0]
          const rehber = userList.find((u) => u.role === 'Rəhbərlik') || userList[0]
          const admin = userList.find((u) => u.role === 'Admin') || userList[0]
          setDraftSteps([
            {
              stepTitle: 'Hazırlayan / İcraçı',
              actionType: 'Rəy',
              approverUserId: String(icraci.id),
              stageNumber: 1,
            },
            {
              stepTitle: 'Şöbə müdiri',
              actionType: 'Razılıq',
              approverUserId: String(rehber.id),
              stageNumber: 2,
            },
            {
              stepTitle: 'Rəhbərlik (Yekun İmza)',
              actionType: 'İmza',
              approverUserId: String(admin.id),
              stageNumber: 3,
            },
          ])
        }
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
  }, [document.id])

  const activeHolders = useMemo(() => steps.filter((s) => s.status === 'Aktiv'), [steps])
  const completedCount = useMemo(() => steps.filter((s) => isCompletedStatus(s.status)).length, [steps])

  const stageGroups = useMemo(() => {
    const map = new Map()
    steps.forEach((s) => {
      const key = s.stageNumber || s.stepOrder
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(s)
    })
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
  }, [steps])

  const handleAddDraftStep = () => {
    const defaultUser = users[0]?.id ? String(users[0].id) : ''
    const nextStage =
      routeMode === 'Parallel'
        ? 1
        : Math.max(0, ...draftSteps.map((s) => Number(s.stageNumber) || 1)) + 1

    setDraftSteps((prev) => [
      ...prev,
      { stepTitle: '', actionType: 'Razılıq', approverUserId: defaultUser, stageNumber: nextStage },
    ])
  }

  const handleRemoveDraftStep = (idx) => {
    setDraftSteps((prev) => {
      const next = prev.filter((_, i) => i !== idx)
      if (routeMode === 'Sequential') {
        return next.map((s, i) => ({ ...s, stageNumber: i + 1 }))
      }
      return next
    })
  }

  const handleMoveStep = (idx, direction) => {
    const targetIdx = idx + direction
    if (targetIdx < 0 || targetIdx >= draftSteps.length) return
    setDraftSteps((prev) => {
      const clone = [...prev]
      const temp = clone[idx]
      clone[idx] = clone[targetIdx]
      clone[targetIdx] = temp
      if (routeMode === 'Sequential') {
        return clone.map((s, i) => ({ ...s, stageNumber: i + 1 }))
      }
      return clone
    })
  }

  const handleDraftChange = (idx, field, value) => {
    setDraftSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)))
  }

  const handleModeChange = (mode) => {
    setRouteMode(mode)
    setDraftSteps((prev) =>
      prev.map((s, i) => ({
        ...s,
        stageNumber: mode === 'Parallel' ? 1 : i + 1,
      }))
    )
  }

  const applyDgkPreset = () => {
    if (users.length === 0) return
    const icraci = users.find((u) => u.role === 'İcraçı') || users[0]
    const rehber = users.find((u) => u.role === 'Rəhbərlik') || users[0]
    const admin = users.find((u) => u.role === 'Admin') || users[0]
    setRouteMode('Sequential')
    setDraftSteps([
      {
        stepTitle: 'Hazırlayan / İcraçı',
        actionType: 'Rəy',
        approverUserId: String(icraci.id),
        stageNumber: 1,
      },
      {
        stepTitle: 'Şöbə müdiri',
        actionType: 'Razılıq',
        approverUserId: String(rehber.id),
        stageNumber: 2,
      },
      {
        stepTitle: 'Rəhbərlik (Yekun İmza)',
        actionType: 'İmza',
        approverUserId: String(admin.id),
        stageNumber: 3,
      },
    ])
  }

  const handleSaveRoute = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (draftSteps.length === 0) {
      setError('Ən azı 1 razılaşdırma mərhələsi əlavə edilməlidir.')
      return
    }

    const invalidIdx = draftSteps.findIndex((s) => !s.stepTitle.trim() || !s.approverUserId)
    if (invalidIdx >= 0) {
      setError(
        `${invalidIdx + 1}-ci mərhələ üçün mərhələ adı və məsul əməkdaş mütləq seçilməlidir.`
      )
      return
    }

    setSavingRoute(true)
    try {
      const payload = draftSteps.map((s, idx) => ({
        stepTitle: s.stepTitle.trim(),
        actionType: s.actionType,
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
        'Çoxmərhələli marşrut uğurla yaradıldı! Yalnız 1-ci mərhələ aktivləşdirildi və məsul əməkdaş(lar)a bildiriş göndərildi.'
      )
      onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Marşrut təyin edilərkən xəta baş verdi.')
    } finally {
      setSavingRoute(false)
    }
  }

  const handleDecision = async (step, payload) => {
    setError('')
    setSuccessMsg('')

    if (payload.decision === 'Reject' && !payload.comment?.trim()) {
      setError('Geri qaytarmaq üçün səbəb / qeyd mütləq daxil edilməlidir.')
      return
    }

    setSubmittingDecision(true)
    try {
      const updated = await decideWorkflowStep(document.id, step.id, payload)
      setSteps(updated)
      setDecisionComment('')
      setSignModalStep(null)

      if (payload.decision === 'Reject') {
        setSuccessMsg(
          payload.returnTarget === 'PreviousStage'
            ? `Sənəd əvvəlki mərhələyə geri qaytarıldı və müvafiq əməkdaşa bildiriş göndərildi.`
            : `Sənəd yaradana geri qaytarıldı və 'Qaralama' statusuna keçdi.`
        )
      } else if (payload.useDigitalSignature) {
        setSuccessMsg(
          `Mərhələ ${step.stageNumber} (${step.stepTitle}) ${payload.signatureProvider} elektron imzası ilə uğurla imzalandı.`
        )
      } else if (step.actionType === 'Rəy') {
        setSuccessMsg(`Mərhələ ${step.stageNumber} üzrə rəy təsdiqləndi.`)
      } else {
        setSuccessMsg(`Mərhələ ${step.stageNumber} üzrə razılıq uğurla verildi.`)
      }

      onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Qərar göndərilərkən xəta baş verdi.')
    } finally {
      setSubmittingDecision(false)
    }
  }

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

        {canEditRoute && (
          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-dgk-navy/20 bg-dgk-navy/5 px-3.5 py-2 text-xs font-bold text-dgk-navy transition hover:bg-dgk-navy hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            {steps.length > 0 ? 'Yeni marşrut qur' : 'Marşrut yarat'}
          </button>
        )}
      </div>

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

          <div className="space-y-2.5">
            {draftSteps.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 lg:grid-cols-12"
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
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-dgk-navy text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                  )}
                  <input
                    type="text"
                    value={row.stepTitle}
                    onChange={(e) => handleDraftChange(idx, 'stepTitle', e.target.value)}
                    placeholder="Mərhələ adı (məs: Şöbə müdiri)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                  />
                </div>

                {/* Action Type */}
                <div className="lg:col-span-3">
                  <select
                    value={row.actionType}
                    onChange={(e) => handleDraftChange(idx, 'actionType', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium focus:border-dgk-accent focus:outline-none"
                  >
                    {ACTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Approver User */}
                <div className="lg:col-span-3">
                  <select
                    value={row.approverUserId}
                    onChange={(e) => handleDraftChange(idx, 'approverUserId', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                  >
                    <option value="">Əməkdaş seçin...</option>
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
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-dgk-navy disabled:opacity-30"
                    title="Yuxarı qaldır"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draftSteps.length - 1}
                    onClick={() => handleMoveStep(idx, 1)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-dgk-navy disabled:opacity-30"
                    title="Aşağı endir"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={draftSteps.length <= 1}
                    onClick={() => handleRemoveDraftStep(idx)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30"
                    title="Mərhələni sil"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleAddDraftStep}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-dgk-navy hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Mərhələ əlavə et
            </button>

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

      {/* Visual Stepper / Timeline Grouped by Stage */}
      {stageGroups.length > 0 && (
        <div className="space-y-4">
          {/* Compact Top Stepper Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
            {stageGroups.map(([stageNum, groupSteps], idx) => {
              const allDone = groupSteps.every((s) => isCompletedStatus(s.status))
              const anyActive = groupSteps.some((s) => s.status === 'Aktiv')
              const anyRejected = groupSteps.some((s) => isRejectedStatus(s.status))

              const pillClass = allDone
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : anyRejected
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : anyActive
                    ? 'border-sky-400 bg-sky-100 text-sky-900 ring-1 ring-sky-200'
                    : 'border-slate-200 bg-slate-50 text-slate-500'

              return (
                <div key={stageNum} className="flex items-center gap-2">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${pillClass}`}
                  >
                    <span className="font-mono font-bold">{stageNum}.</span>
                    <span>
                      {groupSteps.length > 1
                        ? `Paralel qrup (${groupSteps.length})`
                        : groupSteps[0].stepTitle}
                    </span>
                  </div>
                  {idx < stageGroups.length - 1 && (
                    <span className="text-xs font-bold text-slate-300">→</span>
                  )}
                </div>
              )
            })}
          </div>

          {/* Detailed Step Cards */}
          {stageGroups.map(([stageNum, groupSteps]) => (
            <div key={stageNum} className="space-y-2.5">
              {groupSteps.length > 1 && (
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-sky-800 uppercase">
                  <Layers className="h-3.5 w-3.5" />
                  Mərhələ {stageNum} — Paralel Qrup ({groupSteps.length} iştirakçı)
                </p>
              )}

              {groupSteps.map((step) => {
                const isMyTurn = step.status === 'Aktiv' && step.approverUserId === user?.id
                const isAdminOverride =
                  step.status === 'Aktiv' && !isMyTurn && user?.role === 'Admin'
                const canAct = isMyTurn || isAdminOverride
                const visual = getStatusVisual(step.status, isMyTurn)
                const hasPreviousStage = stageNum > 1
                const isSignOnly = step.actionType === 'İmza'
                const isReview = step.actionType === 'Rəy'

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

                      {step.decisionAt && (
                        <span className="flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(step.decisionAt)}
                        </span>
                      )}
                    </div>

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

                    {/* Active Turn Decision Controls */}
                    {canAct && (
                      <div className="mt-4 space-y-3 border-t border-sky-200 pt-3">
                        {isAdminOverride && (
                          <p className="text-[11px] font-semibold text-amber-800">
                            Admin səlahiyyəti ilə ({step.approverFullName} əvəzinə) qərar rejimi
                          </p>
                        )}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={decisionComment}
                            onChange={(e) => setDecisionComment(e.target.value)}
                            placeholder="Razılıq/rəy qeydi və ya geri qaytarma səbəbi (geri qaytarma üçün məcburidir)..."
                            className="w-full rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none sm:col-span-8"
                          />
                          {hasPreviousStage && (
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

                        <div className="flex flex-wrap items-center gap-2">
                          {!isSignOnly && (
                            <button
                              type="button"
                              disabled={submittingDecision}
                              onClick={() =>
                                handleDecision(step, {
                                  decision: isReview ? 'Review' : 'Approve',
                                  comment: decisionComment.trim() || null,
                                  useDigitalSignature: false,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
                            >
                              {isReview ? (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  Rəyi təsdiqlə
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Razılıq ver
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={submittingDecision}
                            onClick={() => setSignModalStep(step)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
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
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                          >
                            {hasPreviousStage && returnTarget === 'PreviousStage' ? (
                              <RotateCcw className="h-3.5 w-3.5" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            Geri qaytar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}

      <DigitalSignatureModal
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
