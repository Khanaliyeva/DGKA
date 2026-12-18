import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowDown, ArrowLeft, ArrowUp, GitBranch, Info, Plus, Save, Trash2 } from 'lucide-react'
import {
  createDocument,
  getDocumentById,
  getDocumentMetadata,
  updateDocument,
} from '../api/documents'
import { useAuth } from '../context/useAuth'
import {
  DOCUMENT_DIRECTIONS,
  DOCUMENT_PRIORITIES,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
} from '../utils/documentBadges'

const TODAY_ISO = new Date().toISOString().slice(0, 10)

export default function DocumentFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()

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
    externalSender: '',
    externalReceiver: '',
    assignedToUserId: '',
    dueDate: '',
    securityRestricted: false,
    changeNote: '',
  })

  const [existingRegNumber, setExistingRegNumber] = useState('')
  const [existingVersion, setExistingVersion] = useState(1)
  const [initialWorkflowSteps, setInitialWorkflowSteps] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function init() {
      try {
        const meta = await getDocumentMetadata()
        if (!active) return
        setMetadata(meta)

        if (isEdit) {
          const doc = await getDocumentById(id, false)
          if (!active) return
          setExistingRegNumber(doc.registrationNumber)
          setExistingVersion(doc.currentVersion)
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
            externalSender: doc.externalSender || '',
            externalReceiver: doc.externalReceiver || '',
            assignedToUserId: doc.assignedToUserId ? String(doc.assignedToUserId) : '',
            dueDate: doc.dueDate ? doc.dueDate.slice(0, 10) : '',
            securityRestricted: Boolean(doc.securityRestricted),
            changeNote: '',
          })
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
  }, [id, isEdit, user?.departmentId])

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

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!form.title.trim()) {
      setError('Sənədin başlığı daxil edilməlidir.')
      return
    }
    if (!form.content.trim()) {
      setError('Sənədin məzmunu / tam mətni daxil edilməlidir.')
      return
    }
    if (!form.senderDepartmentId || !form.receiverDepartmentId) {
      setError('Göndərən və alan struktur bölmələri seçilməlidir.')
      return
    }
    if (
      !isEdit &&
      initialWorkflowSteps.some((s) => !s.stepTitle.trim() || !s.approverUserId)
    ) {
      setError('Əlavə edilmiş bütün razılıq/imza mərhələləri üçün ad və əməkdaş seçilməlidir.')
      return
    }

    setSubmitting(true)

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
      senderDepartmentId: Number(form.senderDepartmentId),
      receiverDepartmentId: Number(form.receiverDepartmentId),
      externalSender: form.externalSender.trim() || null,
      externalReceiver: form.externalReceiver.trim() || null,
      assignedToUserId: form.assignedToUserId ? Number(form.assignedToUserId) : null,
      dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
      securityRestricted: Boolean(form.securityRestricted || form.priority === 'Məxfi'),
      ...(!isEdit && initialWorkflowSteps.length > 0
        ? {
            initialWorkflowSteps: initialWorkflowSteps.map((s, idx) => ({
              stepTitle: s.stepTitle.trim(),
              actionType: s.actionType,
              approverUserId: Number(s.approverUserId),
              stageNumber: idx + 1,
            })),
          }
        : {}),
      ...(isEdit ? { changeNote: form.changeNote.trim() || null } : {}),
    }

    try {
      const saved = isEdit ? await updateDocument(id, payload) : await createDocument(payload)
      navigate(`/documents/${saved.id}`, { replace: true })
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Sənəd yadda saxlanılarkən xəta baş verdi. Məlumatları yoxlayın.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Sənəd formu yüklənir...
      </div>
    )
  }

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
              {isEdit ? `Sənədin redaktəsi (${existingRegNumber})` : 'Yeni sənədin yaradılması və qeydiyyatı'}
            </h1>
            <p className="text-sm text-slate-500">
              {isEdit
                ? `Yadda saxladıqda yeni versiya (v${existingVersion + 1}) yaradılacaq və audit jurnalına yazılacaq.`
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
              required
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
              required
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
              required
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
              <option value="">Seçin (ixtiyari)</option>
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
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            />
          </div>
        </div>

        {/* Row 3: Sender & Receiver Departments */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Göndərən struktur bölməsi <span className="text-rose-500">*</span>
            </label>
            <select
              required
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
            <select
              required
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

        {/* External sender / receiver when Incoming or Outgoing */}
        {(form.direction === 'Daxil olan' || form.direction === 'Çıxan') && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {form.direction === 'Daxil olan' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Xarici göndərən qurum / şəxs
                </label>
                <input
                  type="text"
                  value={form.externalSender}
                  onChange={handleChange('externalSender')}
                  placeholder="Məs: Azərbaycan Respublikasının Maliyyə Nazirliyi"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>
            )}
            {form.direction === 'Çıxan' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Xarici alıcı qurum / şəxs
                </label>
                <input
                  type="text"
                  value={form.externalReceiver}
                  onChange={handleChange('externalReceiver')}
                  placeholder="Məs: Sahibkarlıq subyekti / Dövlət qurumu"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {/* Assignee + Optional Multi-Stage Workflow Builder on Create */}
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              İlkin məsul icraçı (ixtiyari — çoxmərhələli marşrut üçün aşağıdan iştirakçılar əlavə edin)
            </label>
            <select
              value={form.assignedToUserId}
              onChange={handleChange('assignedToUserId')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            >
              <option value="">Təyin edilməyib</option>
              {(metadata.users || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} — {u.role} ({u.departmentCode})
                </option>
              ))}
            </select>
          </div>

          {!isEdit && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-dgk-navy">
                    <GitBranch className="h-3.5 w-3.5 text-dgk-gold" />
                    Razılıq Ardıcıllığı və İmza Marşrutu (Çoxmərhələli — ixtiyari)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Sənədi 1 nəfərlə məhdudlaşdırmadan bir neçə mərhələli razılıq, rəy və imza
                    ardıcıllığı əlavə edə bilərsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setInitialWorkflowSteps((prev) => [
                      ...prev,
                      {
                        stepTitle: '',
                        actionType: prev.length === 0 ? 'Razılıq' : 'İmza',
                        approverUserId: metadata.users?.[0]?.id ? String(metadata.users[0].id) : '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-dgk-navy/20 bg-white px-3 py-1.5 text-xs font-semibold text-dgk-navy hover:bg-dgk-navy hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Mərhələ əlavə et
                </button>
              </div>

              {initialWorkflowSteps.length > 0 && (
                <div className="space-y-2">
                  {initialWorkflowSteps.map((step, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-12"
                    >
                      <div className="flex items-center gap-2 sm:col-span-4">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-dgk-navy text-[11px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={step.stepTitle}
                          onChange={(e) =>
                            setInitialWorkflowSteps((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, stepTitle: e.target.value } : s))
                            )
                          }
                          placeholder="Məs: Şöbə müdiri"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <select
                          value={step.actionType}
                          onChange={(e) =>
                            setInitialWorkflowSteps((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, actionType: e.target.value } : s))
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                        >
                          <option value="Razılıq">Razılıq (Approve)</option>
                          <option value="Rəy">Rəy / Məlumat (Review)</option>
                          <option value="İmza">İmza (Sign)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <select
                          value={step.approverUserId}
                          onChange={(e) =>
                            setInitialWorkflowSteps((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, approverUserId: e.target.value } : s
                              )
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                        >
                          <option value="">Əməkdaş seçin...</option>
                          {(metadata.users || []).map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName} ({u.role})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-end gap-1 sm:col-span-2">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setInitialWorkflowSteps((prev) => {
                              const next = [...prev]
                              ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
                              return next
                            })
                          }
                          className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          title="Yuxarı"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === initialWorkflowSteps.length - 1}
                          onClick={() =>
                            setInitialWorkflowSteps((prev) => {
                              const next = [...prev]
                              ;[next[idx + 1], next[idx]] = [next[idx], next[idx + 1]]
                              return next
                            })
                          }
                          className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          title="Aşağı"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setInitialWorkflowSteps((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg border border-rose-200 p-1 text-rose-500 hover:bg-rose-50"
                          title="Sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Title */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Sənədin başlığı <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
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
            required
            rows={8}
            value={form.content}
            onChange={handleChange('content')}
            placeholder="Sənədin rəsmi mətnini bura daxil edin..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
          />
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
            className="inline-flex items-center gap-2 rounded-xl bg-dgk-navy px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-dgk-blue disabled:opacity-60"
          >
            <Save className="h-4 w-4 text-dgk-gold" />
            {submitting
              ? 'Yadda saxlanılır...'
              : isEdit
                ? `Dəyişiklikləri yadda saxla (v${existingVersion + 1})`
                : 'Qeydiyyata al və yadda saxla'}
          </button>
        </div>
      </form>
    </div>
  )
}
