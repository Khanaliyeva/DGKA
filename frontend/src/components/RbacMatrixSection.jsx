import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  Save,
  Shield,
  Users,
  X,
} from 'lucide-react'
import { updateRolePermissions } from '../api/admin'

const RBAC_PERMISSIONS = [
  {
    key: 'Read',
    shortLabel: 'Oxuma / Audit',
    description: 'Sənədlərə, reyestrə və audit jurnalına baxış',
  },
  {
    key: 'Create',
    shortLabel: 'Yaratmaq',
    description: 'Yeni sənəd yaratmaq və qeydiyyata almaq',
  },
  {
    key: 'Edit',
    shortLabel: 'Redaktə',
    description: 'Sənəd məlumatlarını və əlavələri redaktə etmək',
  },
  {
    key: 'Approve',
    shortLabel: 'Razılıq / İmza',
    description: 'Razılaşdırma, dərkənar və elektron imza təsdiqi',
  },
  {
    key: 'Archive',
    shortLabel: 'Arxiv',
    description: 'Sənədləri elektron arxivə köçürmək və bərpa etmək',
  },
  {
    key: 'Delete',
    shortLabel: 'Silmək',
    description: 'Sənədləri sistemdən silmək',
  },
  {
    key: 'ManageUsers',
    shortLabel: 'İstifadəçi / Bölmə',
    description: 'Əməkdaş, rol və struktur bölmələrinin idarə edilməsi',
  },
  {
    key: 'ManageSystem',
    shortLabel: 'Sistem / Backup',
    description: 'Təhlükəsizlik siyasəti və verilənlər bazası ehtiyat nüsxəsi',
  },
]

export default function RbacMatrixSection({ roles, setRoles, canManageUsers, loading }) {
  const [dirtyRoleIds, setDirtyRoleIds] = useState([])
  const [savingRoleId, setSavingRoleId] = useState(null)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  const handleTogglePermission = (role, permKey) => {
    if (!canManageUsers) return
    const isAdminRole = role.name?.toLowerCase() === 'admin'
    if (isAdminRole) return

    setFeedback({ type: '', text: '' })
    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== role.id) return r
        const exists = r.permissions.includes(permKey)
        return {
          ...r,
          permissions: exists
            ? r.permissions.filter((p) => p !== permKey)
            : [...r.permissions, permKey],
        }
      })
    )
    setDirtyRoleIds((prev) => (prev.includes(role.id) ? prev : [...prev, role.id]))
  }

  const handleSaveRole = async (role) => {
    setFeedback({ type: '', text: '' })
    setSavingRoleId(role.id)
    try {
      const res = await updateRolePermissions(role.id, role.permissions)
      setRoles((prev) =>
        prev.map((r) => (r.id === role.id ? { ...r, permissions: res.permissions } : r))
      )
      setDirtyRoleIds((prev) => prev.filter((id) => id !== role.id))
      setFeedback({
        type: 'success',
        text: res.message || `"${role.displayName || role.name}" rolu üzrə imtiyazlar yadda saxlanıldı.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'İmtiyazlar yenilənərkən xəta baş verdi.',
      })
    } finally {
      setSavingRoleId(null)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Rol və imtiyazlar matrisi yüklənir...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-dgk-navy/10 text-dgk-navy">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-dgk-navy">
              Rollar və İmtiyazlar Matrisi (RBAC)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {canManageUsers
                ? 'Hər rolun sistem daxilindəki icazələrini matris üzərindən idarə edə və yadda saxlaya bilərsiniz.'
                : 'Sistemdəki bütün rolların sənəd dövriyyəsi və idarəetmə üzrə səlahiyyət cədvəli (baxış rejimi).'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <Check className="h-3.5 w-3.5" /> İcazəli
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
            <X className="h-3.5 w-3.5" /> Məhdud
          </span>
          {canManageUsers && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-dgk-navy transition hover:bg-slate-50"
            >
              <Shield className="h-3.5 w-3.5" />
              Tam Admin Paneli
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>

      {feedback.text && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4.5 w-4.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', text: '' })}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
            aria-label="Bağla"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="py-3.5 pl-5 pr-4 text-xs font-bold tracking-wide text-slate-600 uppercase">
                  Rol / Səviyyə
                </th>
                {RBAC_PERMISSIONS.map((perm) => (
                  <th
                    key={perm.key}
                    title={perm.description}
                    className="px-2.5 py-3.5 text-center text-[11px] font-bold tracking-wide text-slate-600 uppercase"
                  >
                    <div className="leading-tight">{perm.shortLabel}</div>
                    <div className="mt-0.5 font-mono text-[10px] font-normal text-slate-400 normal-case">
                      {perm.key}
                    </div>
                  </th>
                ))}
                {canManageUsers && (
                  <th className="py-3.5 pl-3 pr-5 text-right text-xs font-bold tracking-wide text-slate-600 uppercase">
                    Əməliyyat
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {roles.map((role) => {
                const isAdminRole = role.name?.toLowerCase() === 'admin'
                const isDirty = dirtyRoleIds.includes(role.id)
                const isSaving = savingRoleId === role.id

                return (
                  <tr key={role.id} className="transition hover:bg-slate-50/70">
                    <td className="py-4 pl-5 pr-4 align-middle">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {role.displayName || role.name}
                        </span>
                        <span className="rounded-md bg-dgk-navy/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-dgk-navy">
                          {role.name}
                        </span>
                      </div>
                      {role.description && (
                        <p className="mt-1 max-w-xs text-xs text-slate-500">{role.description}</p>
                      )}
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                        <Users className="h-3 w-3" />
                        {role.userCount} əməkdaş
                      </span>
                    </td>

                    {RBAC_PERMISSIONS.map((perm) => {
                      const granted = role.permissions.includes(perm.key)
                      const interactive = canManageUsers && !isAdminRole

                      return (
                        <td key={perm.key} className="px-2.5 py-4 text-center align-middle">
                          {interactive ? (
                            <button
                              type="button"
                              onClick={() => handleTogglePermission(role, perm.key)}
                              title={`${role.displayName || role.name} — ${perm.description}`}
                              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition ${
                                granted
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-600'
                              }`}
                            >
                              {granted ? (
                                <Check className="h-4 w-4 stroke-[2.5]" />
                              ) : (
                                <X className="h-4 w-4" />
                              )}
                            </button>
                          ) : (
                            <span
                              title={
                                isAdminRole
                                  ? 'Sistem Administratoru bütün icazələrə malikdir'
                                  : perm.description
                              }
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                                granted
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-slate-50 text-slate-300'
                              }`}
                            >
                              {granted ? (
                                <Check className="h-4 w-4 stroke-[2.5]" />
                              ) : (
                                <X className="h-4 w-4" />
                              )}
                            </span>
                          )}
                        </td>
                      )
                    })}

                    {canManageUsers && (
                      <td className="py-4 pl-3 pr-5 text-right align-middle">
                        {isAdminRole ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-500">
                            <Lock className="h-3.5 w-3.5" />
                            Sabit
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!isDirty || isSaving}
                            onClick={() => handleSaveRole(role)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              isDirty
                                ? 'bg-dgk-navy text-white hover:bg-dgk-blue'
                                : 'bg-slate-100 text-slate-400'
                            } disabled:cursor-not-allowed disabled:opacity-60`}
                          >
                            <Save className="h-3.5 w-3.5" />
                            {isSaving ? 'Saxlanır...' : 'Saxla'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Permission legend */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {RBAC_PERMISSIONS.map((perm) => (
          <div
            key={perm.key}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-dgk-navy">{perm.shortLabel}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {perm.key}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{perm.description}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
