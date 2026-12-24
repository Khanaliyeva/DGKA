import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  History,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
} from 'lucide-react'
import { getAuditLogs } from '../api/documents'
import SecurityBackupPanel from '../components/SecurityBackupPanel'
import { useAuth } from '../context/useAuth'
import { AUDIT_ACTION_STYLES, formatDateTime } from '../utils/documentBadges'

const ACTION_OPTIONS = [
  { value: '', label: 'Bütün əməliyyatlar' },
  { value: 'Created', label: 'Yaradıldı' },
  { value: 'Viewed', label: 'Baxıldı' },
  { value: 'Updated', label: 'Redaktə edildi' },
  { value: 'StatusChanged', label: 'Status dəyişdirildi' },
  { value: 'WorkflowCreated', label: 'Marşrut təyin edildi' },
  { value: 'WorkflowApproved', label: 'Razılıq / Təsdiq edildi' },
  { value: 'WorkflowReviewed', label: 'Rəy / Məlumat təsdiqləndi' },
  { value: 'WorkflowSigned', label: 'Elektron imza ilə təsdiqləndi' },
  { value: 'WorkflowNotified', label: 'Məlumatla tanış olundu' },
  { value: 'WorkflowRejected', label: 'Təsdiqdən imtina edildi' },
  { value: 'WorkflowReturned', label: 'Geri qaytarıldı' },
  { value: 'WorkflowForwarded', label: 'Başqa əməkdaşa yönləndirildi' },
  { value: 'WorkflowStepAdded', label: 'Marşruta yeni mərhələ əlavə edildi' },
  { value: 'WorkflowStepUpdated', label: 'Marşrut mərhələsi redaktə edildi' },
  { value: 'TaskAssigned', label: 'Dərkənar / Tapşırıq təyin edildi' },
  { value: 'TaskCompleted', label: 'Tapşırıq tamamlandı' },
  { value: 'AttachmentUploaded', label: 'Fayl əlavə edildi' },
  { value: 'AttachmentDeleted', label: 'Fayl silindi' },
  { value: 'PdfExported', label: 'PDF çıxarışı yaradıldı / baxıldı' },
  { value: 'QrPdfOpened', label: 'QR kod ilə PDF açıldı' },
]

export default function AuditLogsPage() {
  const { isAdmin, hasPermission } = useAuth()
  const canManageSystem = isAdmin || hasPermission('ManageSystem')

  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab =
    searchParams.get('tab') === 'security' && canManageSystem ? 'security' : 'logs'

  const setActiveTab = (tab) => {
    if (tab === 'security') {
      setSearchParams({ tab: 'security' }, { replace: true })
    } else {
      setSearchParams({}, { replace: true })
    }
  }

  const [filters, setFilters] = useState({ action: '', search: '', page: 1, pageSize: 20 })
  const [applied, setApplied] = useState({ action: '', search: '', page: 1, pageSize: 20 })
  const [result, setResult] = useState({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 20,
    totalPages: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getAuditLogs(applied)
      .then((data) => {
        if (active) {
          setResult(data)
          setError('')
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || 'Audit jurnalı yüklənərkən xəta baş verdi.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applied])

  const handleSearch = (e) => {
    e.preventDefault()
    setLoading(true)
    setApplied({ ...filters, page: 1 })
  }

  const handleReset = () => {
    const clean = { action: '', search: '', page: 1, pageSize: 20 }
    setLoading(true)
    setFilters(clean)
    setApplied(clean)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-dgk-navy">
            <ShieldCheck className="h-5 w-5 text-dgk-gold" />
            {activeTab === 'security'
              ? 'Təhlükəsizlik, İnteqrasiya və Backup'
              : 'Sistem Audit Jurnalı'}
          </h1>
          <p className="text-sm text-slate-500">
            {activeTab === 'security' ? (
              'Çap/kopyalama məhdudiyyəti, su nişanı, xarici inteqrasiya webhook və verilənlər bazası ehtiyat nüsxəsi'
            ) : (
              <>
                Bütün sənədlər üzrə yaradılma, baxış, redaktə və status dəyişikliyi qeydləri (cəmi{' '}
                <strong>{result.totalCount}</strong> qeyd)
              </>
            )}
          </p>
        </div>

        {/* Sub-tabs (Security/Backup visible only for Admin / ManageSystem) */}
        {canManageSystem && (
          <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'logs'
                  ? 'bg-dgk-navy text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Audit Jurnalı
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'security'
                  ? 'bg-dgk-navy text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Təhlükəsizlik, İnteqrasiya və Backup
            </button>
          </div>
        )}
      </div>

      {activeTab === 'security' && canManageSystem ? (
        <SecurityBackupPanel />
      ) : (
        <>
          {/* Filter Form */}
          <form
            noValidate
            onSubmit={handleSearch}
            className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Axtarış (qeydiyyat №, sənəd, istifadəçi, təfərrüat)
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder="Məs: DGK-2026-00001 və ya istifadəçi adı..."
                  className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="w-full sm:w-52">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Əməliyyat növü
              </label>
              <select
                value={filters.action}
                onChange={(e) => setFilters((p) => ({ ...p, action: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              >
                {ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-4 py-2 text-sm font-semibold text-white hover:bg-dgk-blue"
              >
                <Search className="h-4 w-4" />
                Filtrlə
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </form>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <AlertCircle className="h-4.5 w-4.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {loading ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Audit qeydləri yüklənir...
              </div>
            ) : result.items.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">Audit qeydi tapılmadı.</div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-500 uppercase">
                      <tr>
                        <th className="py-3 pl-5 pr-3">Tarix / Saat</th>
                        <th className="px-3 py-3">Əməliyyat</th>
                        <th className="px-3 py-3">Sənəd</th>
                        <th className="px-3 py-3">İstifadəçi</th>
                        <th className="px-3 py-3">Versiya</th>
                        <th className="py-3 pl-3 pr-5">Təfərrüat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.items.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-600">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                AUDIT_ACTION_STYLES[log.action] ||
                                'border-slate-200 bg-slate-100 text-slate-700'
                              }`}
                            >
                              {log.actionDisplayName}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            {log.documentId ? (
                              <Link
                                to={`/documents/${log.documentId}`}
                                className="font-mono text-xs font-bold text-dgk-navy hover:text-dgk-accent hover:underline"
                              >
                                {log.documentRegistrationNumber}
                              </Link>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <p className="text-xs font-semibold text-slate-800">
                              {log.userFullName}
                            </p>
                            <p className="text-[11px] text-slate-500">{log.userRole}</p>
                          </td>
                          <td className="px-3 py-3 font-mono text-xs text-slate-600">
                            {log.versionNumber ? `v${log.versionNumber}` : '—'}
                          </td>
                          <td className="max-w-md py-3 pl-3 pr-5 text-xs text-slate-600">
                            {log.details || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {result.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
                    <span>
                      Səhifə <strong>{result.page}</strong> / <strong>{result.totalPages}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={result.page <= 1}
                        onClick={() => setApplied((p) => ({ ...p, page: p.page - 1 }))}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Əvvəlki
                      </button>
                      <button
                        type="button"
                        disabled={result.page >= result.totalPages}
                        onClick={() => setApplied((p) => ({ ...p, page: p.page + 1 }))}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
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
        </>
      )}
    </div>
  )
}
