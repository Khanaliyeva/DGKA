import { useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  Send,
  UserCheck,
} from 'lucide-react'
import { getDocumentMetadata } from '../api/documents'
import {
  acceptTask,
  createDocumentTask,
  getDocumentTasks,
  updateTaskProgress,
} from '../api/workflow'
import { useAuth } from '../context/useAuth'
import { formatDate } from '../utils/documentBadges'

const TASK_PRIORITIES = ['Adi', 'Yüksək', 'Təcili']

const TASK_PRIORITY_BADGE = {
  Təcili: 'bg-rose-100 text-rose-800 border-rose-200',
  Yüksək: 'bg-amber-100 text-amber-800 border-amber-200',
  Adi: 'bg-slate-100 text-slate-700 border-slate-200',
}

const TASK_STATUS_BADGE = {
  Yeni: 'bg-slate-100 text-slate-700',
  'Qəbul edilib': 'bg-indigo-100 text-indigo-800',
  İcradadır: 'bg-sky-100 text-sky-800',
  Tamamlandı: 'bg-emerald-100 text-emerald-800',
}

const DEFAULT_DUE_DATE = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

export default function DocumentTasksTab({ document, onDocumentChanged }) {
  const { user, hasPermission } = useAuth()
  const canAssignResolution = hasPermission('Approve')
  const [tasks, setTasks] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // New resolution/task form
  const [showCreate, setShowCreate] = useState(false)
  const [resolutionText, setResolutionText] = useState('')
  const [assignedToUserId, setAssignedToUserId] = useState('')
  const [dueDate, setDueDate] = useState(DEFAULT_DUE_DATE)
  const [priority, setPriority] = useState('Adi')
  const [creating, setCreating] = useState(false)

  // Inline progress editor keyed by task id
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [progressDraft, setProgressDraft] = useState(0)
  const [reportDraft, setReportDraft] = useState('')
  const [savingTaskId, setSavingTaskId] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([getDocumentTasks(document.id), getDocumentMetadata()])
      .then(([taskRes, meta]) => {
        if (!active) return
        setTasks(taskRes.items || [])
        const userList = meta?.users || []
        setUsers(userList)
        const icraci = userList.find((u) => u.role === 'İcraçı') || userList[0]
        if (icraci) setAssignedToUserId(String(icraci.id))
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Tapşırıqlar yüklənə bilmədi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [document.id])

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (!resolutionText.trim()) {
      setError('Dərkənar mətni daxil edilməlidir.')
      return
    }
    if (!assignedToUserId) {
      setError('Məsul icraçı seçilməlidir.')
      return
    }
    if (!dueDate) {
      setError('Son icra tarixi seçilməlidir.')
      return
    }

    setCreating(true)
    try {
      const created = await createDocumentTask(document.id, {
        resolutionText: resolutionText.trim(),
        assignedToUserId: Number(assignedToUserId),
        dueDate: new Date(dueDate).toISOString(),
        priority,
      })
      setTasks((prev) => [created, ...prev])
      setResolutionText('')
      setShowCreate(false)
      setSuccessMsg('Dərkənar və icra tapşırığı təyin edildi, icraçıya bildiriş göndərildi.')
      onDocumentChanged?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Dərkənar təyin edilərkən xəta baş verdi.')
    } finally {
      setCreating(false)
    }
  }

  const handleAccept = async (taskId) => {
    setError('')
    setSavingTaskId(taskId)
    try {
      const updated = await acceptTask(taskId)
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
      setSuccessMsg('Tapşırıq icra üçün qəbul edildi.')
    } catch (err) {
      setError(err.response?.data?.message || 'Tapşırıq qəbul edilə bilmədi.')
    } finally {
      setSavingTaskId(null)
    }
  }

  const openProgressEditor = (task) => {
    setEditingTaskId(task.id)
    setProgressDraft(task.progressPercent)
    setReportDraft(task.executionReport || '')
  }

  const handleSaveProgress = async (taskId, markCompleted = false) => {
    setError('')
    setSavingTaskId(taskId)
    try {
      const updated = await updateTaskProgress(taskId, {
        progressPercent: markCompleted ? 100 : Number(progressDraft),
        executionReport: reportDraft,
        markCompleted,
      })
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
      setEditingTaskId(null)
      setSuccessMsg(
        markCompleted ? 'Tapşırıq 100% tamamlandı!' : 'İcra faizi və hesabat yeniləndi.'
      )
    } catch (err) {
      setError(err.response?.data?.message || 'İcra hesabatı yenilənə bilmədi.')
    } finally {
      setSavingTaskId(null)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Dərkənar və tapşırıqlar yüklənir...
      </div>
    )
  }

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
            <ClipboardCheck className="h-4.5 w-4.5 text-dgk-gold" />
            Dərkənar və İcra Nəzarəti
          </h3>
          <p className="text-xs text-slate-500">
            Məsul icraçı, son icra tarixi, prioritet, icra faizi və vaxt nəzarəti
          </p>
        </div>

        {canAssignResolution && (
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-bold text-white transition hover:bg-dgk-blue"
          >
            <Plus className="h-3.5 w-3.5 text-dgk-gold" />
            Yeni dərkənar qoy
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

      {/* Create Resolution Form */}
      {showCreate && (
        <form
          noValidate
          onSubmit={handleCreate}
          className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/90 p-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Dərkənar mətni <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
              placeholder="Məs: Məsələ araşdırılsın, müvafiq rəy hazırlanıb 3 iş günü ərzində təqdim edilsin..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Məsul icraçı <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={assignedToUserId}
                onChange={(e) => setAssignedToUserId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.role} / {u.departmentCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Son icra tarixi <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Prioritet</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-dgk-accent focus:outline-none"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {creating ? 'Göndərilir...' : 'Dərkənarı Təyin Et'}
            </button>
          </div>
        </form>
      )}

      {/* Tasks List */}
      {tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
          Bu sənəd üzrə hələ dərkənar və ya icra tapşırığı təyin edilməyib.
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const canExecute = task.assignedToUserId === user?.id || user?.role === 'Admin'
            const isEditing = editingTaskId === task.id

            return (
              <div
                key={task.id}
                className={`rounded-2xl border p-4 ${
                  task.isOverdue
                    ? 'border-rose-300 bg-rose-50/40'
                    : task.isDueSoon
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        TASK_STATUS_BADGE[task.status] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {task.status}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        TASK_PRIORITY_BADGE[task.priority] || 'border-slate-200 bg-slate-100'
                      }`}
                    >
                      {task.priority}
                    </span>
                    {task.isOverdue && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <AlertTriangle className="h-3 w-3" />
                        Vaxtı keçib!
                      </span>
                    )}
                    {task.isDueSoon && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <Clock className="h-3 w-3" />
                        Müddət yaxınlaşır
                      </span>
                    )}
                  </div>

                  <span className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                    <Calendar className="h-3.5 w-3.5 text-dgk-accent" />
                    Son tarix: {formatDate(task.dueDate)}
                  </span>
                </div>

                <p className="mt-2.5 text-sm font-medium text-slate-900">{task.resolutionText}</p>
                <p className="mt-1 text-xs text-slate-500">
                  İcraçı: <strong>{task.assignedToUserName}</strong> ({task.assignedToDepartmentCode}) •
                  Dərkənar müəllifi: <strong>{task.assignedByUserName}</strong>
                </p>

                {/* Progress Bar */}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-600">İcra göstəricisi</span>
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
                  <div className="mt-2.5 rounded-xl bg-white p-3 text-xs text-slate-700 ring-1 ring-slate-200">
                    <strong className="text-dgk-navy">İcra hesabatı:</strong> {task.executionReport}
                  </div>
                )}

                {/* Execution Actions */}
                {canExecute && task.status !== 'Tamamlandı' && (
                  <div className="mt-3 border-t border-slate-200/80 pt-3">
                    {!isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {task.status === 'Yeni' && (
                          <button
                            type="button"
                            disabled={savingTaskId === task.id}
                            onClick={() => handleAccept(task.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Tapşırığı qəbul et
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openProgressEditor(task)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-dgk-blue"
                        >
                          İcra faizini / hesabatı yenilə
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3 rounded-xl bg-white p-3.5 ring-1 ring-slate-200">
                        <div>
                          <div className="mb-1 flex justify-between text-xs font-semibold">
                            <span>İcra faizi</span>
                            <span className="font-mono text-dgk-navy">{progressDraft}%</span>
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
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            İcra hesabatı / görülən işlər
                          </label>
                          <textarea
                            rows={2}
                            value={reportDraft}
                            onChange={(e) => setReportDraft(e.target.value)}
                            placeholder="İcra gedişatı barədə qısa hesabat..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(null)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600"
                          >
                            Ləğv et
                          </button>
                          <button
                            type="button"
                            disabled={savingTaskId === task.id}
                            onClick={() => handleSaveProgress(task.id, false)}
                            className="rounded-lg bg-dgk-navy px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-dgk-blue"
                          >
                            Yadda saxla
                          </button>
                          <button
                            type="button"
                            disabled={savingTaskId === task.id}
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
    </div>
  )
}
