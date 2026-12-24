import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileSignature,
  FileText,
  GitBranch,
  RotateCcw,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react'
import {
  acceptTask,
  decideWorkflowStep,
  getMyPendingWorkflowSteps,
  getTasks,
  updateTaskProgress,
} from '../api/workflow'
import DigitalSignatureModal from '../components/DigitalSignatureModal'
import { useAuth } from '../context/useAuth'
import { formatDate, formatDateTime } from '../utils/documentBadges'

const TASK_STATUSES = ['Yeni', 'Qəbul edilib', 'İcradadır', 'Tamamlandı']
const TASK_PRIORITIES = ['Adi', 'Yüksək', 'Təcili']

const STATUS_STYLE = {
  Yeni: 'bg-slate-100 text-slate-700',
  'Qəbul edilib': 'bg-indigo-100 text-indigo-800',
  İcradadır: 'bg-sky-100 text-sky-800',
  Tamamlandı: 'bg-emerald-100 text-emerald-800',
}

const PRIORITY_STYLE = {
  Təcili: 'bg-rose-100 text-rose-800 border-rose-200',
  Yüksək: 'bg-amber-100 text-amber-800 border-amber-200',
  Adi: 'bg-slate-100 text-slate-700 border-slate-200',
}

const INITIAL_FILTER = {
  mineOnly: false,
  status: '',
  priority: '',
  overdueOnly: false,
  dueSoonOnly: false,
  search: '',
}

function buildInitialTaskFilter(searchParams) {
  const filterParam = (searchParams.get('filter') || '').toLowerCase()
  const statusParam = searchParams.get('status') || ''
  return {
    ...INITIAL_FILTER,
    overdueOnly: filterParam === 'overdue',
    dueSoonOnly: filterParam === 'duesoon',
    status: statusParam,
  }
}

export default function TasksPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const hasTaskQuery =
    searchParams.get('tab') === 'tasks' ||
    Boolean(searchParams.get('filter')) ||
    Boolean(searchParams.get('status'))

  const [activeSection, setActiveSection] = useState(() => (hasTaskQuery ? 'tasks' : 'approvals')) // 'approvals' | 'tasks'

  // Pending Approvals / Signatures queue
  const [pendingSteps, setPendingSteps] = useState([])
  const [loadingPending, setLoadingPending] = useState(true)
  const [stepComments, setStepComments] = useState({})
  const [stepReturnTargets, setStepReturnTargets] = useState({})
  const [signModalItem, setSignModalItem] = useState(null)
  const [approvalBusyId, setApprovalBusyId] = useState(null)
  const [approvalSuccess, setApprovalSuccess] = useState('')

  // Tasks & Resolutions state
  const [filters, setFilters] = useState(() => buildInitialTaskFilter(searchParams))
  const [applied, setApplied] = useState(() => buildInitialTaskFilter(searchParams))
  const [data, setData] = useState({
    items: [],
    totalCount: 0,
    overdueCount: 0,
    dueSoonCount: 0,
    inProgressCount: 0,
    completedCount: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [progressDraft, setProgressDraft] = useState(0)
  const [reportDraft, setReportDraft] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let active = true
    getMyPendingWorkflowSteps(false)
      .then((list) => {
        if (active) setPendingSteps(list || [])
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPending(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    getTasks(applied)
      .then((res) => {
        if (active) {
          setData(res)
          setError('')
        }
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Tapşırıqlar yüklənərkən xəta baş verdi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applied])

  const handleWorkflowDecision = async (item, payload) => {
    setError('')
    setApprovalSuccess('')

    if (payload.decision !== 'Notify' && !payload.comment?.trim()) {
      setError(
        payload.decision === 'Reject'
          ? 'Geri qaytarmaq üçün səbəb / qeyd mütləq daxil edilməlidir.'
          : 'Təsdiq etmək, rəy bildirmək və ya imzalamaq üçün rəy mətni mütləq daxil edilməlidir.'
      )
      return
    }

    setApprovalBusyId(item.stepId)
    try {
      await decideWorkflowStep(item.documentId, item.stepId, payload)
      setPendingSteps((prev) => prev.filter((x) => x.stepId !== item.stepId))
      setSignModalItem(null)
      window.dispatchEvent(new Event('dgk:notifications-updated'))
      setApprovalSuccess(
        payload.decision === 'Reject'
          ? `${item.documentRegistrationNumber} nömrəli sənəd geri qaytarıldı.`
          : payload.decision === 'Notify'
            ? `${item.documentRegistrationNumber} üzrə məlumatlandırma təsdiqləndi (Tanış olundu).`
            : payload.useDigitalSignature
              ? `${item.documentRegistrationNumber} ${payload.signatureProvider} elektron imzası ilə imzalandı və növbəti mərhələyə ötürüldü.`
              : `${item.documentRegistrationNumber} üzrə qərar təsdiqləndi və növbəti mərhələyə ötürüldü.`
      )
    } catch (err) {
      setError(err.response?.data?.message || 'Qərar göndərilərkən xəta baş verdi.')
    } finally {
      setApprovalBusyId(null)
    }
  }

  const applyUpdate = (next) => {
    setLoading(true)
    setFilters(next)
    setApplied(next)
  }

  const handleSubmitFilters = (e) => {
    e.preventDefault()
    setLoading(true)
    setApplied({ ...filters })
  }

  const handleAccept = async (taskId) => {
    setBusyId(taskId)
    try {
      const updated = await acceptTask(taskId)
      setData((prev) => ({
        ...prev,
        items: prev.items.map((t) => (t.id === taskId ? updated : t)),
      }))
    } catch (err) {
      setError(err.response?.data?.message || 'Tapşırıq qəbul edilə bilmədi.')
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveProgress = async (taskId, markCompleted = false) => {
    setBusyId(taskId)
    try {
      const updated = await updateTaskProgress(taskId, {
        progressPercent: markCompleted ? 100 : Number(progressDraft),
        executionReport: reportDraft,
        markCompleted,
      })
      setData((prev) => ({
        ...prev,
        items: prev.items.map((t) => (t.id === taskId ? updated : t)),
      }))
      setEditingTaskId(null)
    } catch (err) {
      setError(err.response?.data?.message || 'İcra hesabatı yenilənə bilmədi.')
    } finally {
      setBusyId(null)
    }
  }

  const kpis = [
    { label: 'İmza / Razılıq növbəm', value: pendingSteps.length, color: 'text-sky-700 bg-sky-100', icon: GitBranch },
    { label: 'Vaxtı keçmiş tapşırıq', value: data.overdueCount, color: 'text-rose-700 bg-rose-100', icon: AlertTriangle },
    { label: 'Müddəti yaxınlaşan', value: data.dueSoonCount, color: 'text-amber-700 bg-amber-100', icon: Clock },
    { label: 'Tamamlanmış tapşırıq', value: data.completedCount, color: 'text-emerald-700 bg-emerald-100', icon: CheckCircle2 },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-dgk-navy">Təsdiq Növbəsi, Dərkənar və İcra Nəzarəti</h1>
          <p className="text-sm text-slate-500">
            Sizin razılıq/imza növbənizdə olan sənədlər və icra tapşırıqları
          </p>
        </div>

        {/* Section Switch */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('approvals')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeSection === 'approvals'
                ? 'bg-dgk-navy text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 text-dgk-gold" />
            Razılıq və İmza Növbəm
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                activeSection === 'approvals'
                  ? 'bg-sky-500 text-white'
                  : 'bg-sky-100 text-sky-800'
              }`}
            >
              {pendingSteps.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('tasks')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeSection === 'tasks'
                ? 'bg-dgk-navy text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-dgk-gold" />
            Dərkənar və İcra Tapşırıqları ({data.totalCount})
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon
          return (
            <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{k.label}</span>
                <div className={`rounded-xl p-2 ${k.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {loading || loadingPending ? '...' : k.value}
              </p>
            </div>
          )
        })}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="h-4.5 w-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {approvalSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
          <span>{approvalSuccess}</span>
        </div>
      )}

      {/* SECTION 1: MY PENDING APPROVALS & SIGNATURES */}
      {activeSection === 'approvals' && (
        <div className="space-y-3.5">
          {loadingPending ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Növbənizdə olan sənədlər yoxlanılır...
            </div>
          ) : pendingSteps.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-3 text-sm font-bold text-dgk-navy">
                Hazırda razılıq və ya imza növbənizdə gözləyən sənəd yoxdur.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Yeni sənəd sizin mərhələyə çatdıqda burada və üst bildiriş panelində dərhal
                görünəcək.
              </p>
            </div>
          ) : (
            pendingSteps.map((item) => {
              const commentValue = stepComments[item.stepId] || ''
              const returnTarget = stepReturnTargets[item.stepId] || (item.stageNumber > 1 ? 'PreviousStage' : 'Creator')
              const isSign = item.actionType === 'İmza'
              const isReview = item.actionType === 'Rəy'
              const isNotify = item.actionType === 'Məlumatlandırma'

              return (
                <div
                  key={item.stepId}
                  className="rounded-2xl border border-sky-300 bg-white p-5 shadow-xs ring-1 ring-sky-100"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/documents/${item.documentId}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-dgk-navy px-2.5 py-0.5 font-mono text-xs font-bold text-dgk-gold-light hover:bg-dgk-blue"
                        >
                          <FileText className="h-3 w-3" />
                          {item.documentRegistrationNumber}
                        </Link>
                        <span className="rounded-full border border-sky-300 bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-900">
                          İndi sizin növbənizdir
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          Mərhələ {item.stageNumber} / {item.totalStages} • {item.actionType}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            PRIORITY_STYLE[item.documentPriority] || 'border-slate-200 bg-slate-100'
                          }`}
                        >
                          {item.documentPriority}
                        </span>
                      </div>

                      <Link
                        to={`/documents/${item.documentId}`}
                        className="block text-sm font-bold text-dgk-navy hover:text-dgk-accent"
                      >
                        {item.documentTitle}
                      </Link>
                      <p className="text-xs text-slate-500">
                        Mərhələ: <strong>{item.stepTitle}</strong> • Sənədi yaradan:{' '}
                        <strong>{item.createdByUserName}</strong> • {formatDateTime(item.assignedAt)}
                      </p>
                    </div>

                    <Link
                      to={`/documents/${item.documentId}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-dgk-navy hover:bg-slate-100"
                    >
                      Sənədə bax →
                    </Link>
                  </div>

                  {/* Decision Actions (strictly matched to ActionType) */}
                  <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        value={commentValue}
                        onChange={(e) =>
                          setStepComments((p) => ({ ...p, [item.stepId]: e.target.value }))
                        }
                        placeholder={
                          isNotify
                            ? 'İxtiyari qeyd (məs: Sənədlə tanış oldum)...'
                            : 'Rəy / razılıq qeydi və ya geri qaytarma səbəbi (mütləq daxil edilməlidir *)...'
                        }
                        className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none ${
                          !isNotify && item.stageNumber > 1 ? 'sm:col-span-8' : 'sm:col-span-12'
                        }`}
                      />
                      {!isNotify && item.stageNumber > 1 && (
                        <select
                          value={returnTarget}
                          onChange={(e) =>
                            setStepReturnTargets((p) => ({ ...p, [item.stepId]: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-dgk-accent focus:outline-none sm:col-span-4"
                        >
                          <option value="PreviousStage">Geri qaytar: Əvvəlki mərhələyə</option>
                          <option value="Creator">Geri qaytar: Sənədi yaradana</option>
                        </select>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isNotify ? (
                        <button
                          type="button"
                          disabled={approvalBusyId === item.stepId}
                          onClick={() =>
                            handleWorkflowDecision(item, {
                              decision: 'Notify',
                              comment: commentValue.trim() || 'Tanış oldum / Məlumatı qəbul etdim',
                              useDigitalSignature: false,
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-60"
                        >
                          <BellRing className="h-4 w-4" />
                          Məlumatı qəbul etdim
                        </button>
                      ) : isSign ? (
                        <>
                          <button
                            type="button"
                            disabled={approvalBusyId === item.stepId}
                            onClick={() => setSignModalItem(item)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            <FileSignature className="h-4 w-4" />
                            İmzala (SİMA / Asan İmza)
                          </button>
                          <button
                            type="button"
                            disabled={approvalBusyId === item.stepId}
                            onClick={() =>
                              handleWorkflowDecision(item, {
                                decision: 'Reject',
                                comment: commentValue.trim(),
                                returnTarget: item.stageNumber > 1 ? returnTarget : 'Creator',
                                useDigitalSignature: false,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Rədd et / Geri qaytar
                          </button>
                        </>
                      ) : isReview ? (
                        <>
                          <button
                            type="button"
                            disabled={approvalBusyId === item.stepId}
                            onClick={() =>
                              handleWorkflowDecision(item, {
                                decision: 'Review',
                                comment: commentValue.trim(),
                                useDigitalSignature: false,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Rəyi təsdiqlə
                          </button>
                          <button
                            type="button"
                            disabled={approvalBusyId === item.stepId}
                            onClick={() =>
                              handleWorkflowDecision(item, {
                                decision: 'Reject',
                                comment: commentValue.trim(),
                                returnTarget: item.stageNumber > 1 ? returnTarget : 'Creator',
                                useDigitalSignature: false,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Geri qaytar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={approvalBusyId === item.stepId}
                            onClick={() =>
                              handleWorkflowDecision(item, {
                                decision: 'Approve',
                                comment: commentValue.trim(),
                                useDigitalSignature: false,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Razılıq ver
                          </button>
                          <button
                            type="button"
                            disabled={approvalBusyId === item.stepId}
                            onClick={() =>
                              handleWorkflowDecision(item, {
                                decision: 'Reject',
                                comment: commentValue.trim(),
                                returnTarget: item.stageNumber > 1 ? returnTarget : 'Creator',
                                useDigitalSignature: false,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Rədd et / Geri qaytar
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* SECTION 2: RESOLUTIONS & EXECUTION TASKS */}
      {activeSection === 'tasks' && (
        <>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => applyUpdate({ ...filters, mineOnly: false })}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                !applied.mineOnly
                  ? 'bg-dgk-navy text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Bütün tapşırıqlar
            </button>
            <button
              type="button"
              onClick={() => applyUpdate({ ...filters, mineOnly: true })}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                applied.mineOnly
                  ? 'bg-dgk-navy text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Mənim tapşırıqlarım
            </button>
          </div>

          <form
            noValidate
            onSubmit={handleSubmitFilters}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-12"
          >
            <div className="md:col-span-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder="Sənəd №, dərkənar mətni və ya icraçı..."
                  className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-dgk-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <select
                value={filters.status}
                onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              >
                <option value="">Bütün statuslar</option>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={filters.priority}
                onChange={(e) => setFilters((p) => ({ ...p, priority: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              >
                <option value="">Bütün prioritetlər</option>
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-rose-700">
                <input
                  type="checkbox"
                  checked={filters.overdueOnly}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      overdueOnly: e.target.checked,
                      dueSoonOnly: e.target.checked ? false : p.dueSoonOnly,
                    }))
                  }
                  className="rounded accent-rose-600"
                />
                Vaxtı keçən
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-amber-700">
                <input
                  type="checkbox"
                  checked={filters.dueSoonOnly}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      dueSoonOnly: e.target.checked,
                      overdueOnly: e.target.checked ? false : p.overdueOnly,
                    }))
                  }
                  className="rounded accent-amber-600"
                />
                Yaxınlaşan
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 md:col-span-2">
              <button
                type="submit"
                className="rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue"
              >
                Filtrlə
              </button>
              <button
                type="button"
                onClick={() => applyUpdate(INITIAL_FILTER)}
                className="rounded-xl border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
                title="Sıfırla"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </form>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Tapşırıqlar yüklənir...
            </div>
          ) : data.items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Uyğun tapşırıq tapılmadı. Yeni dərkənar təyin etmək üçün istənilən sənədin kartına
              daxil olun.
            </div>
          ) : (
            <div className="space-y-3.5">
              {data.items.map((task) => {
                const canExecute = task.assignedToUserId === user?.id || user?.role === 'Admin'
                const isEditing = editingTaskId === task.id

                return (
                  <div
                    key={task.id}
                    className={`rounded-2xl border bg-white p-5 shadow-xs ${
                      task.isOverdue
                        ? 'border-rose-300 ring-1 ring-rose-100'
                        : task.isDueSoon
                          ? 'border-amber-300 ring-1 ring-amber-100'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/documents/${task.documentId}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-dgk-navy px-2.5 py-0.5 font-mono text-xs font-bold text-dgk-gold-light hover:bg-dgk-blue"
                          >
                            <FileText className="h-3 w-3" />
                            {task.documentRegistrationNumber}
                          </Link>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_STYLE[task.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {task.status}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              PRIORITY_STYLE[task.priority] || 'border-slate-200 bg-slate-100'
                            }`}
                          >
                            {task.priority}
                          </span>
                          {task.isOverdue && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                              <AlertTriangle className="h-3 w-3" />
                              Vaxtı keçib ({Math.abs(task.daysRemaining)} gün)
                            </span>
                          )}
                          {task.isDueSoon && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                              <Clock className="h-3 w-3" />
                              Son {Math.max(1, task.daysRemaining)} gün
                            </span>
                          )}
                        </div>

                        <Link
                          to={`/documents/${task.documentId}`}
                          className="block text-xs font-semibold text-slate-500 hover:text-dgk-accent"
                        >
                          {task.documentTitle}
                        </Link>
                      </div>

                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                        <Calendar className="h-3.5 w-3.5 text-dgk-accent" />
                        Son icra: {formatDate(task.dueDate)}
                      </span>
                    </div>

                    <p className="mt-3 text-sm font-semibold text-slate-900">{task.resolutionText}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Məsul icraçı: <strong>{task.assignedToUserName}</strong> (
                      {task.assignedToDepartmentCode}) • Dərkənar:{' '}
                      <strong>{task.assignedByUserName}</strong>
                    </p>

                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-xs font-semibold">
                        <span className="text-slate-500">İcra gedişatı</span>
                        <span className="font-mono text-dgk-navy">{task.progressPercent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            task.progressPercent >= 100
                              ? 'bg-emerald-600'
                              : task.isOverdue
                                ? 'bg-rose-500'
                                : 'bg-dgk-accent'
                          }`}
                          style={{ width: `${task.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    {task.executionReport && (
                      <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        <strong className="text-dgk-navy">Hesabat:</strong> {task.executionReport}
                      </p>
                    )}

                    {canExecute && task.status !== 'Tamamlandı' && (
                      <div className="mt-3.5 border-t border-slate-100 pt-3">
                        {!isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {task.status === 'Yeni' && (
                              <button
                                type="button"
                                disabled={busyId === task.id}
                                onClick={() => handleAccept(task.id)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Qəbul et
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTaskId(task.id)
                                setProgressDraft(task.progressPercent)
                                setReportDraft(task.executionReport || '')
                              }}
                              className="rounded-xl bg-dgk-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-dgk-blue"
                            >
                              İcra hesabatını yenilə
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                            <div>
                              <div className="mb-1 flex justify-between text-xs font-semibold">
                                <span>İcra faizi</span>
                                <span className="font-mono">{progressDraft}%</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={progressDraft}
                                onChange={(e) => setProgressDraft(Number(e.target.value))}
                                className="w-full accent-dgk-navy"
                              />
                            </div>
                            <textarea
                              rows={2}
                              value={reportDraft}
                              onChange={(e) => setReportDraft(e.target.value)}
                              placeholder="Görülən işlər barədə icra hesabatı..."
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                              >
                                Ləğv et
                              </button>
                              <button
                                type="button"
                                disabled={busyId === task.id}
                                onClick={() => handleSaveProgress(task.id, false)}
                                className="rounded-lg bg-dgk-navy px-3.5 py-1.5 text-xs font-semibold text-white"
                              >
                                Yadda saxla
                              </button>
                              <button
                                type="button"
                                disabled={busyId === task.id}
                                onClick={() => handleSaveProgress(task.id, true)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Tamamla (100%)
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Digital Signature Modal for Pending Workflow Approvals */}
      <DigitalSignatureModal
        key={signModalItem?.stepId || 'closed'}
        open={Boolean(signModalItem)}
        onClose={() => setSignModalItem(null)}
        step={
          signModalItem
            ? {
                stepOrder: signModalItem.stepOrder,
                stageNumber: signModalItem.stageNumber,
                stepTitle: signModalItem.stepTitle,
                actionType: signModalItem.actionType,
              }
            : null
        }
        documentNumber={signModalItem?.documentRegistrationNumber || ''}
        documentTitle={signModalItem?.documentTitle || ''}
        initialComment={signModalItem ? stepComments[signModalItem.stepId] || '' : ''}
        submitting={Boolean(signModalItem && approvalBusyId === signModalItem.stepId)}
        onConfirm={(payload) => handleWorkflowDecision(signModalItem, payload)}
      />
    </div>
  )
}
