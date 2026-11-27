import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSignature,
  GitBranch,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'
import { getDocumentMetadata } from '../api/documents'
import { decideWorkflowStep, getWorkflowSteps, setupWorkflow } from '../api/workflow'
import { useAuth } from '../context/useAuth'
import { formatDateTime } from '../utils/documentBadges'
import DigitalSignatureModal from './DigitalSignatureModal'

const STEP_STATUS_STYLES = {
  Gözləyir: 'border-slate-200 bg-slate-100 text-slate-600',
  Aktiv: 'border-amber-300 bg-amber-100 text-amber-900',
  Təsdiqləndi: 'border-emerald-300 bg-emerald-100 text-emerald-800',
  'İmtina edildi': 'border-rose-300 bg-rose-100 text-rose-800',
  'Ləğv edildi': 'border-slate-200 bg-slate-100 text-slate-400 line-through',
}

const ACTION_TYPES = ['Viza', 'Razılaşdırma', 'Təsdiq']

export default function DocumentWorkflowTab({ document, onDocumentChanged }) {
  const { user, hasPermission } = useAuth()
  const canEditRoute = hasPermission('Edit')
  const canApprove = hasPermission('Approve')
  const [steps, setSteps] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Route builder state
  const [showBuilder, setShowBuilder] = useState(false)
  const [draftSteps, setDraftSteps] = useState([
    { stepTitle: 'Şöbə müdiri', actionType: 'Viza', approverUserId: '' },
    { stepTitle: 'Hüquq / İdarə rəisi', actionType: 'Razılaşdırma', approverUserId: '' },
    { stepTitle: 'Sədr müavini', actionType: 'Təsdiq', approverUserId: '' },
  ])
  const [savingRoute, setSavingRoute] = useState(false)

  // Decision / Sign state
  const [decisionComment, setDecisionComment] = useState('')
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
            { stepTitle: 'Şöbə müdiri', actionType: 'Viza', approverUserId: String(icraci.id) },
            {
              stepTitle: 'Hüquq / İdarə rəisi',
              actionType: 'Razılaşdırma',
              approverUserId: String(rehber.id),
            },
            { stepTitle: 'Sədr müavini', actionType: 'Təsdiq', approverUserId: String(admin.id) },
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

  const handleAddDraftStep = () => {
    const defaultUser = users[0]?.id ? String(users[0].id) : ''
    setDraftSteps((prev) => [
      ...prev,
      { stepTitle: '', actionType: 'Razılaşdırma', approverUserId: defaultUser },
    ])
  }

  const handleRemoveDraftStep = (idx) => {
    setDraftSteps((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleDraftChange = (idx, field, value) => {
    setDraftSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)))
  }

  const applyDgkPreset = () => {
    if (users.length === 0) return
    const icraci = users.find((u) => u.role === 'İcraçı') || users[0]
    const rehber = users.find((u) => u.role === 'Rəhbərlik') || users[0]
    const admin = users.find((u) => u.role === 'Admin') || users[0]
    setDraftSteps([
      { stepTitle: 'Şöbə müdiri', actionType: 'Viza', approverUserId: String(icraci.id) },
      { stepTitle: 'Hüquq / İdarə rəisi', actionType: 'Razılaşdırma', approverUserId: String(rehber.id) },
      { stepTitle: 'Sədr müavini', actionType: 'Təsdiq', approverUserId: String(admin.id) },
    ])
  }

  const handleSaveRoute = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    const invalidStep = draftSteps.find((s) => !s.stepTitle.trim() || !s.approverUserId)
    if (invalidStep) {
      setError('Bütün marşrut addımları üçün mərhələ adı və məsul əməkdaş seçilməlidir.')
      return
    }

    setSavingRoute(true)
    try {
      const payload = draftSteps.map((s) => ({
        stepTitle: s.stepTitle.trim(),
        actionType: s.actionType,
        approverUserId: Number(s.approverUserId),
      }))
      const updatedSteps = await setupWorkflow(document.id, payload)
      setSteps(updatedSteps)
      setShowBuilder(false)
      setSuccessMsg('Ardıcıl razılaşdırma marşrutu təyin edildi və 1-ci mərhələ aktivləşdirildi.')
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
    setSubmittingDecision(true)
    try {
      const updated = await decideWorkflowStep(document.id, step.id, payload)
      setSteps(updated)
      setDecisionComment('')
      setSignModalStep(null)
      setSuccessMsg(
        payload.decision === 'Reject'
          ? `Addım ${step.stepOrder} imtina edildi və sənəd müəllifə qaytarıldı.`
          : payload.useDigitalSignature
            ? `Addım ${step.stepOrder} ${payload.signatureProvider} elektron imzası ilə təsdiqləndi.`
            : `Addım ${step.stepOrder} uğurla təsdiqləndi.`
      )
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
            <GitBranch className="h-4.5 w-4.5 text-dgk-gold" />
            Razılaşdırma, Viza və Elektron İmza Marşrutu
          </h3>
          <p className="text-xs text-slate-500">
            Ardıcıl təsdiq addımları və SİMA / Asan İmza (SHA-256 sertifikat) dəstəyi
          </p>
        </div>

        {canEditRoute && (
          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-dgk-navy/20 bg-dgk-navy/5 px-3.5 py-2 text-xs font-bold text-dgk-navy transition hover:bg-dgk-navy hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            {steps.length > 0 ? 'Yeni marşrut təyin et' : 'Marşrut yarat'}
          </button>
        )}
      </div>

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
            <p className="text-xs font-bold text-dgk-navy uppercase">
              Ardıcıl Marşrut Addımlarının Konfiqurasiyası
            </p>
            <button
              type="button"
              onClick={applyDgkPreset}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              DGK Standart Şablon (3 addım)
            </button>
          </div>

          <div className="space-y-2.5">
            {draftSteps.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12"
              >
                <div className="flex items-center gap-2 sm:col-span-4">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-dgk-navy text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    required
                    value={row.stepTitle}
                    onChange={(e) => handleDraftChange(idx, 'stepTitle', e.target.value)}
                    placeholder="Mərhələ adı (məs: Şöbə müdiri)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={row.actionType}
                    onChange={(e) => handleDraftChange(idx, 'actionType', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                  >
                    {ACTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <select
                    required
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

                <div className="flex items-center justify-end sm:col-span-1">
                  <button
                    type="button"
                    disabled={draftSteps.length <= 1}
                    onClick={() => handleRemoveDraftStep(idx)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    title="Addımı sil"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleAddDraftStep}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Addım əlavə et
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

      {/* Existing Sequential Steps Timeline */}
      {steps.length > 0 && (
        <div className="space-y-3">
          {steps.map((step) => {
            const canAct =
              canApprove &&
              step.status === 'Aktiv' &&
              (step.approverUserId === user?.id || user?.role === 'Admin')

            return (
              <div
                key={step.id}
                className={`rounded-2xl border p-4 transition ${
                  step.status === 'Aktiv'
                    ? 'border-amber-300 bg-amber-50/40 ring-1 ring-amber-200'
                    : step.status === 'Təsdiqləndi'
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : step.status === 'İmtina edildi'
                        ? 'border-rose-200 bg-rose-50/30'
                        : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        step.status === 'Təsdiqləndi'
                          ? 'bg-emerald-600 text-white'
                          : step.status === 'İmtina edildi'
                            ? 'bg-rose-600 text-white'
                            : step.status === 'Aktiv'
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-300 text-slate-700'
                      }`}
                    >
                      {step.stepOrder}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-dgk-navy">{step.stepTitle}</h4>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          {step.actionType}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            STEP_STATUS_STYLES[step.status] || 'border-slate-200 bg-slate-100'
                          }`}
                        >
                          {step.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Məsul şəxs: <strong>{step.approverFullName}</strong> ({step.approverRole} •{' '}
                        {step.approverDepartmentCode})
                      </p>
                      {step.comment && (
                        <p className="mt-1.5 rounded-lg bg-white/80 px-3 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/80">
                          <strong>Qeyd:</strong> {step.comment}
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
                      İmzalayan ID: <strong>{step.signerIdentifier}</strong> • Tarix:{' '}
                      {formatDateTime(step.signedAt)}
                    </p>
                    <p className="mt-1 break-all rounded bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-600">
                      SHA-256: {step.signatureHash}
                    </p>
                  </div>
                )}

                {/* Active Approver Controls */}
                {canAct && (
                  <div className="mt-4 space-y-3 border-t border-amber-200/80 pt-3">
                    <input
                      type="text"
                      value={decisionComment}
                      onChange={(e) => setDecisionComment(e.target.value)}
                      placeholder="Viza/təsdiq qeydi və ya imtina əsaslandırması..."
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingDecision}
                        onClick={() => setSignModalStep(step)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <FileSignature className="h-4 w-4" />
                        Elektron İmza (SİMA / Asan İmza) ilə Təsdiqlə
                      </button>

                      <button
                        type="button"
                        disabled={submittingDecision}
                        onClick={() =>
                          handleDecision(step, {
                            decision: 'Approve',
                            comment: decisionComment.trim() || null,
                            useDigitalSignature: false,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Sadə {step.actionType}
                      </button>

                      <button
                        type="button"
                        disabled={submittingDecision}
                        onClick={() =>
                          handleDecision(step, {
                            decision: 'Reject',
                            comment: decisionComment.trim(),
                            useDigitalSignature: false,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        İmtina et
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <DigitalSignatureModal
        open={Boolean(signModalStep)}
        onClose={() => setSignModalStep(null)}
        step={signModalStep}
        documentNumber={document.registrationNumber}
        documentTitle={document.title}
        submitting={submittingDecision}
        onConfirm={(payload) => handleDecision(signModalStep, payload)}
      />
    </div>
  )
}
