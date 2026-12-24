import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  Filter,
  RotateCcw,
  Search,
} from 'lucide-react'
import { getDocumentMetadata, getDocuments } from '../api/documents'
import { useAuth } from '../context/useAuth'
import {
  DIRECTION_BADGE_STYLES,
  DOCUMENT_DIRECTIONS,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  PRIORITY_BADGE_STYLES,
  STATUS_BADGE_STYLES,
  formatDate,
} from '../utils/documentBadges'

function buildInitialFilters(lockedDirection, searchParams) {
  return {
    search: searchParams?.get('search') || '',
    registrationNumber: searchParams?.get('registrationNumber') || '',
    dateFrom: '',
    dateTo: '',
    documentType: searchParams?.get('documentType') || '',
    direction: lockedDirection || searchParams?.get('direction') || '',
    status: searchParams?.get('status') || '',
    authorId: '',
    authorSearch: '',
    nomenclatureCode: '',
    page: 1,
    pageSize: 10,
  }
}

export default function DocumentsListPage({ lockedDirection = '' }) {
  const { user, hasPermission } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const canCreate = hasPermission('Create')
  const canEdit = hasPermission('Edit')
  const [filters, setFilters] = useState(() => buildInitialFilters(lockedDirection, searchParams))
  const [appliedFilters, setAppliedFilters] = useState(() =>
    buildInitialFilters(lockedDirection, searchParams)
  )
  const [metadata, setMetadata] = useState({
    documentTypes: DOCUMENT_TYPES,
    directions: DOCUMENT_DIRECTIONS,
    statuses: DOCUMENT_STATUSES,
    nomenclatureCodes: [],
    users: [],
  })
  const [result, setResult] = useState({ items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(true)

  useEffect(() => {
    let active = true
    getDocumentMetadata()
      .then((data) => {
        if (active && data) {
          setMetadata(data)
        }
      })
      .catch(() => {
        // fallback constants already initialized
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    getDocuments(appliedFilters)
      .then((data) => {
        if (active) {
          setResult(data)
          setError('')
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.message ||
              'Sənədlər yüklənərkən xəta baş verdi. Backend servisinin işlədiyini yoxlayın.'
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [appliedFilters])

  const handleFilterChange = (field) => (e) => {
    setFilters((prev) => ({ ...prev, [field]: e.target.value }))
  }

  const handleApplyFilters = (e) => {
    e.preventDefault()
    setLoading(true)
    setAppliedFilters({ ...filters, page: 1 })
  }

  const handleResetFilters = () => {
    const reset = buildInitialFilters(lockedDirection, null)
    setSearchParams({}, { replace: true })
    setLoading(true)
    setFilters(reset)
    setAppliedFilters(reset)
  }

  const handleQuickDirection = (dir) => {
    const updated = { ...filters, direction: dir, page: 1 }
    setLoading(true)
    setFilters(updated)
    setAppliedFilters(updated)
  }

  const handlePageChange = (newPage) => {
    setLoading(true)
    setAppliedFilters((prev) => ({ ...prev, page: newPage }))
  }

  const activeFilterCount = [
    appliedFilters.search,
    appliedFilters.registrationNumber,
    appliedFilters.dateFrom,
    appliedFilters.dateTo,
    appliedFilters.documentType,
    !lockedDirection ? appliedFilters.direction : '',
    appliedFilters.status,
    appliedFilters.authorId,
    appliedFilters.authorSearch,
    appliedFilters.nomenclatureCode,
  ].filter(Boolean).length

  const pageTitle = lockedDirection
    ? `${lockedDirection} sənədlər`
    : 'Sənədlər Reyestri'

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-dgk-navy">{pageTitle}</h1>
          <p className="text-sm text-slate-500">
            Cəmi <strong>{result.totalCount}</strong> qeydiyyatlı sənəd • Axtarış, versiya nəzarəti və
            QR/barkod yoxlaması
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Filter className="h-4 w-4 text-dgk-accent" />
            Filtrlər
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-dgk-navy px-2 py-0.5 text-xs font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {canCreate && (
            <Link
              to={lockedDirection ? `/documents/new?direction=${encodeURIComponent(lockedDirection)}` : '/documents/new'}
              className="inline-flex items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-dgk-blue"
            >
              <FilePlus2 className="h-4.5 w-4.5 text-dgk-gold" />
              Yeni sənəd yarat
            </Link>
          )}
        </div>
      </div>

      {/* Direction Quick Tabs (when not locked to a specific direction route) */}
      {!lockedDirection && (
        <div className="flex flex-wrap gap-2">
          {['', ...DOCUMENT_DIRECTIONS].map((dir) => {
            const isSelected = appliedFilters.direction === dir
            return (
              <button
                key={dir || 'all'}
                type="button"
                onClick={() => handleQuickDirection(dir)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  isSelected
                    ? 'bg-dgk-navy text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {dir || 'Bütün istiqamətlər'}
              </button>
            )
          })}
        </div>
      )}

      {/* Search & Filter Panel */}
      {showAdvanced && (
        <form
          noValidate
          onSubmit={handleApplyFilters}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {/* Keyword / Full-text Search */}
            <div className="xl:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Açar söz / mətn üzrə axtarış
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={handleFilterChange('search')}
                  placeholder="Başlıq, məzmun, kateqoriya və ya qarşı tərəf..."
                  className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>
            </div>

            {/* Registration Number */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Qeydiyyat nömrəsi
              </label>
              <input
                type="text"
                value={filters.registrationNumber}
                onChange={handleFilterChange('registrationNumber')}
                placeholder="Məs: DGK-2026-00001"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>

            {/* Document Type */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Sənəd növü</label>
              <select
                value={filters.documentType}
                onChange={handleFilterChange('documentType')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              >
                <option value="">Bütün növlər</option>
                {(metadata.documentTypes || DOCUMENT_TYPES).map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
              <select
                value={filters.status}
                onChange={handleFilterChange('status')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              >
                <option value="">Bütün statuslar</option>
                {(metadata.statuses || DOCUMENT_STATUSES).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* Date From */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Tarixdən (başlanğıc)
              </label>
              <input
                type="date"
                value={filters.dateFrom}
                onChange={handleFilterChange('dateFrom')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>

            {/* Date To */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Tarixədək (son)
              </label>
              <input
                type="date"
                value={filters.dateTo}
                onChange={handleFilterChange('dateTo')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>

            {/* Author Select */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Müəllif</label>
              <select
                value={filters.authorId}
                onChange={handleFilterChange('authorId')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              >
                <option value="">Bütün müəlliflər</option>
                {(metadata.users || []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.departmentCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Author text search + Nomenclature */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Müəllif adı / e-poçt
              </label>
              <input
                type="text"
                value={filters.authorSearch}
                onChange={handleFilterChange('authorSearch')}
                placeholder="Ad, soyad və ya e-poçt..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nomenklatura kodu
              </label>
              <select
                value={filters.nomenclatureCode}
                onChange={handleFilterChange('nomenclatureCode')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              >
                <option value="">Bütün kodlar</option>
                {(metadata.nomenclatureCodes || []).map((nom) => (
                  <option key={nom.code} value={nom.code}>
                    {nom.code} — {nom.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-2 md:col-span-2">
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-dgk-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-dgk-blue sm:flex-none"
              >
                <Search className="h-4 w-4" />
                Axtar
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
                Sıfırla
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Error alert */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Documents Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Sənədlər yüklənir...</div>
        ) : result.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">Uyğun sənəd tapılmadı</h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Axtarış kriteriyalarını dəyişdirin və ya yeni sənəd qeydiyyata alın.
            </p>
            <Link
              to="/documents/new"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2 text-sm font-semibold text-white hover:bg-dgk-blue"
            >
              <FilePlus2 className="h-4 w-4" />
              Yeni sənəd yarat
            </Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-3.5 pl-5 pr-3">Qeydiyyat № / Tarix</th>
                    <th className="px-3 py-3.5">Sənədin başlığı</th>
                    <th className="px-3 py-3.5">Növ / İstiqamət</th>
                    <th className="px-3 py-3.5">Göndərən → Alan</th>
                    <th className="px-3 py-3.5">Müəllif</th>
                    <th className="px-3 py-3.5">Status / Versiya</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Əməliyyatlar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.items.map((doc) => (
                    <tr key={doc.id} className="transition hover:bg-slate-50/80">
                      <td className="py-3.5 pl-5 pr-3 align-top">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="font-mono text-xs font-bold text-dgk-navy hover:text-dgk-accent hover:underline"
                        >
                          {doc.registrationNumber}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDate(doc.registrationDate)}
                        </p>
                        {doc.nomenclatureCode && (
                          <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                            Kod: {doc.nomenclatureCode}
                          </span>
                        )}
                      </td>

                      <td className="max-w-xs px-3 py-3.5 align-top">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="line-clamp-2 font-semibold text-slate-900 hover:text-dgk-accent"
                        >
                          {doc.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {doc.category && (
                            <span className="text-xs text-slate-500">{doc.category}</span>
                          )}
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              PRIORITY_BADGE_STYLES[doc.priority] || 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {doc.priority}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <span className="block text-xs font-bold text-slate-800">
                          {doc.documentType}
                        </span>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            DIRECTION_BADGE_STYLES[doc.direction] ||
                            'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {doc.direction}
                        </span>
                        {doc.dispatchActionType && (
                          <span className="mt-1 block w-fit rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-900">
                            {doc.dispatchActionType}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top text-xs text-slate-600">
                        <p className="font-medium text-slate-800">
                          {doc.externalSender || doc.senderDepartmentCode}
                        </p>
                        <p className="text-slate-400">↓</p>
                        <p className="font-medium text-slate-800">
                          {doc.customReceiverDepartment ||
                            doc.externalReceiver ||
                            doc.receiverDepartmentCode}
                        </p>
                        {doc.customReceiverDepartment && doc.externalReceiver && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {doc.externalReceiver}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <p className="text-xs font-semibold text-slate-800">
                          {doc.createdByUserName}
                        </p>
                        {doc.assignedToUserName && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            İcraçı: {doc.assignedToUserName}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            STATUS_BADGE_STYLES[doc.status] ||
                            'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {doc.status}
                        </span>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          Versiya: v{doc.currentVersion}
                        </p>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/documents/${doc.id}`}
                            title="Sənədə bax"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-dgk-navy transition hover:border-dgk-accent hover:bg-sky-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Bax
                          </Link>
                          {canEdit && doc.createdByUserId === user?.id && (
                            <Link
                              to={`/documents/${doc.id}/edit`}
                              title="Redaktə et"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Redaktə
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {result.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                <span>
                  Səhifə <strong>{result.page}</strong> / <strong>{result.totalPages}</strong> (Cəmi{' '}
                  {result.totalCount} sənəd)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={result.page <= 1}
                    onClick={() => handlePageChange(result.page - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Əvvəlki
                  </button>
                  <button
                    type="button"
                    disabled={result.page >= result.totalPages}
                    onClick={() => handlePageChange(result.page + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Növbəti
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
