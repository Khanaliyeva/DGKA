import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  Eye,
  FolderArchive,
  RotateCcw,
  Search,
} from 'lucide-react'
import {
  getArchiveFolders,
  getArchiveRegistry,
  restoreArchivedDocument,
} from '../api/admin'
import { useAuth } from '../context/useAuth'
import { DOCUMENT_TYPES, formatDate } from '../utils/documentBadges'

const INITIAL_FILTER = {
  folderCode: '',
  documentType: '',
  dateFrom: '',
  dateTo: '',
  search: '',
  page: 1,
  pageSize: 12,
}

export default function ArchivePage() {
  const { hasPermission } = useAuth()
  const canArchive = hasPermission('Archive')

  const [folders, setFolders] = useState([])
  const [filters, setFilters] = useState(INITIAL_FILTER)
  const [applied, setApplied] = useState(INITIAL_FILTER)
  const [registry, setRegistry] = useState({ items: [], totalCount: 0, page: 1, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [restoringId, setRestoringId] = useState(null)

  useEffect(() => {
    let active = true
    getArchiveFolders()
      .then((data) => {
        if (active) setFolders(data || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    getArchiveRegistry(applied)
      .then((data) => {
        if (active) {
          setRegistry(data)
          setError('')
        }
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Arxiv reyestri yüklənə bilmədi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applied])

  const selectFolder = (code) => {
    const next = { ...filters, folderCode: filters.folderCode === code ? '' : code, page: 1 }
    setLoading(true)
    setFilters(next)
    setApplied(next)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    setLoading(true)
    setApplied({ ...filters, page: 1 })
  }

  const handleReset = () => {
    setLoading(true)
    setFilters(INITIAL_FILTER)
    setApplied(INITIAL_FILTER)
  }

  const handleRestore = async (docId) => {
    if (!window.confirm('Bu sənədi arxivdən aktiv dövriyyəyə bərpa etmək istəyirsiniz?')) return
    setRestoringId(docId)
    try {
      await restoreArchivedDocument(docId)
      const [newFolders, newRegistry] = await Promise.all([
        getArchiveFolders(),
        getArchiveRegistry(applied),
      ])
      setFolders(newFolders || [])
      setRegistry(newRegistry)
    } catch (err) {
      setError(err.response?.data?.message || 'Bərpa zamanı xəta baş verdi.')
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-dgk-navy">
            <Archive className="h-5 w-5 text-dgk-gold" />
            Elektron Arxiv və Nomenklatura Reyestri
          </h1>
          <p className="text-sm text-slate-500">
            İcra olunmuş və ya qüvvədən düşmüş sənədlərin nomenklatura qovluqları üzrə saxlanması
            (Cəmi <strong>{registry.totalCount}</strong> arxiv sənədi)
          </p>
        </div>
      </div>

      {/* Nomenclature Archive Folders */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Nomenklatura Qovluqları
          </h2>
          {applied.folderCode && (
            <button
              type="button"
              onClick={() => selectFolder(applied.folderCode)}
              className="text-xs font-semibold text-dgk-accent hover:underline"
            >
              Bütün qovluqları göstər
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {folders.map((folder) => {
            const active = applied.folderCode === folder.code
            return (
              <button
                key={folder.code}
                type="button"
                onClick={() => selectFolder(folder.code)}
                className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                  active
                    ? 'border-dgk-navy bg-dgk-navy text-white shadow-sm'
                    : 'border-slate-200 bg-white hover:border-dgk-accent/50 hover:bg-slate-50'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    active ? 'bg-dgk-gold/20 text-dgk-gold' : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  <FolderArchive className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-bold ${
                        active ? 'text-dgk-gold-light' : 'text-dgk-navy'
                      }`}
                    >
                      {folder.code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {folder.documentCount}
                    </span>
                  </div>
                  <p
                    className={`mt-1 line-clamp-2 text-xs font-medium ${
                      active ? 'text-slate-200' : 'text-slate-600'
                    }`}
                  >
                    {folder.name}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <form
        noValidate
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-12"
      >
        <div className="md:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              placeholder="Qeydiyyat №, başlıq və ya arxivləmə səbəbi..."
              className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-dgk-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <select
            value={filters.documentType}
            onChange={(e) => setFilters((p) => ({ ...p, documentType: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
          >
            <option value="">Bütün növlər</option>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 md:col-span-2">
          <button
            type="submit"
            className="rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue"
          >
            Axtar
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
            title="Sıfırla"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="h-4.5 w-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Registry Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Arxiv reyestri yüklənir...</div>
        ) : registry.items.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Seçilmiş filtr üzrə arxivləşdirilmiş sənəd tapılmadı.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-3.5 pl-5 pr-3">Qeydiyyat № / Qovluq</th>
                    <th className="px-3 py-3.5">Sənəd başlığı və səbəb</th>
                    <th className="px-3 py-3.5">Növ / İstiqamət</th>
                    <th className="px-3 py-3.5">Saxlanma</th>
                    <th className="px-3 py-3.5">Arxivləndi</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Əməliyyatlar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registry.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 pl-5 pr-3 align-top">
                        <Link
                          to={`/documents/${item.id}`}
                          className="font-mono text-xs font-bold text-dgk-navy hover:text-dgk-accent hover:underline"
                        >
                          {item.RegistrationNumber || item.registrationNumber}
                        </Link>
                        <div className="mt-1">
                          <span className="inline-block rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-800">
                            Qovluq: {item.archiveFolderCode}
                          </span>
                        </div>
                      </td>

                      <td className="max-w-sm px-3 py-3.5 align-top">
                        <Link
                          to={`/documents/${item.id}`}
                          className="font-semibold text-slate-900 hover:text-dgk-accent"
                        >
                          {item.title}
                        </Link>
                        {item.archiveReason && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            Səbəb: {item.archiveReason}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-3.5 align-top text-xs">
                        <p className="font-bold text-slate-800">{item.documentType}</p>
                        <p className="text-slate-500">{item.direction}</p>
                      </td>

                      <td className="px-3 py-3.5 align-top font-mono text-xs font-semibold text-slate-700">
                        {item.retentionYears || 5} il
                      </td>

                      <td className="px-3 py-3.5 align-top text-xs text-slate-600">
                        <p className="font-semibold">{formatDate(item.archivedAt)}</p>
                        <p className="text-[11px] text-slate-500">{item.archivedByUserName}</p>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/documents/${item.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-dgk-navy hover:bg-sky-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Bax
                          </Link>
                          {canArchive && (
                            <button
                              type="button"
                              disabled={restoringId === item.id}
                              onClick={() => handleRestore(item.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <ArchiveRestore className="h-3.5 w-3.5" />
                              Bərpa et
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {registry.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                <span>
                  Səhifə <strong>{registry.page}</strong> / <strong>{registry.totalPages}</strong>
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={registry.page <= 1}
                    onClick={() => {
                      setLoading(true)
                      setApplied((p) => ({ ...p, page: p.page - 1 }))
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Əvvəlki
                  </button>
                  <button
                    type="button"
                    disabled={registry.page >= registry.totalPages}
                    onClick={() => {
                      setLoading(true)
                      setApplied((p) => ({ ...p, page: p.page + 1 }))
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-40"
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
