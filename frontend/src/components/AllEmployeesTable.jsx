import { useState } from 'react'
import { Edit3, Save, Search, UserPlus, Users } from 'lucide-react'
import { updateAdminUser } from '../api/admin'

export default function AllEmployeesTable({
  users,
  setUsers,
  roles,
  departments,
  loading,
  currentUserId,
  onSaved,
  onError,
  onOpenAddEmployee,
  onEditEmployee,
}) {
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [savingId, setSavingId] = useState(null)

  const handleFieldChange = (userId, field, value) => {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, [field]: value } : u)))
  }

  const handleSave = async (u) => {
    setSavingId(u.id)
    try {
      await updateAdminUser(u.id, {
        roleId: Number(u.roleId),
        departmentId: Number(u.departmentId),
        position: u.position?.trim() || null,
        isActive: Boolean(u.isActive),
      })
      if (onSaved) {
        await onSaved(`${u.fullName} üçün rol, bölmə, vəzifə və status məlumatları yeniləndi.`)
      }
    } catch (err) {
      if (onError) {
        onError(err.response?.data?.message || 'Əməkdaş məlumatları yenilənərkən xəta baş verdi.')
      }
    } finally {
      setSavingId(null)
    }
  }

  const filteredUsers = users.filter((u) => {
    if (departmentFilter && String(u.departmentId) !== departmentFilter) return false
    if (roleFilter && String(u.roleId) !== roleFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.position || '').toLowerCase().includes(q) ||
      (u.departmentCode || '').toLowerCase().includes(q) ||
      (u.departmentName || '').toLowerCase().includes(q)
    )
  })

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Bütün əməkdaşların siyahısı yüklənir...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Filter & Quick Add Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ad, e-poçt, vəzifə və ya bölmə..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pr-3 pl-9 text-xs focus:border-dgk-accent focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-dgk-accent focus:outline-none"
          >
            <option value="">Bütün bölmələr</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-dgk-accent focus:outline-none"
          >
            <option value="">Bütün rollar</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.displayName || r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-3 lg:justify-end">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Users className="h-4 w-4 text-dgk-navy" />
            {filteredUsers.length} / {users.length} əməkdaş
          </span>
          {onOpenAddEmployee && (
            <button
              type="button"
              onClick={onOpenAddEmployee}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Yeni əməkdaş
            </button>
          )}
        </div>
      </div>

      {/* Inline Editable Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Axtarış meyarına uyğun əməkdaş tapılmadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="py-3 pl-5 pr-3">Əməkdaş</th>
                  <th className="px-3 py-3">Rol</th>
                  <th className="px-3 py-3">Struktur bölməsi</th>
                  <th className="px-3 py-3">Vəzifə</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="py-3 pl-3 pr-5 text-right">Əməliyyatlar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const isPrimaryAdmin =
                    String(u.email || '').toLowerCase() === 'admin@customs.gov.az'
                  const isSelf = currentUserId === u.id

                  return (
                    <tr key={u.id} className="transition hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-slate-900">{u.fullName}</p>
                          {isSelf && (
                            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                              Siz
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-xs text-slate-500">{u.email}</p>
                      </td>

                      <td className="px-3 py-3">
                        <select
                          value={u.roleId}
                          disabled={isPrimaryAdmin}
                          title={
                            isPrimaryAdmin
                              ? 'Əsas sistem administratorunun rolu dəyişdirilə bilməz'
                              : 'Rol seçin'
                          }
                          onChange={(e) =>
                            handleFieldChange(u.id, 'roleId', Number(e.target.value))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-dgk-accent focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-3 py-3">
                        <select
                          value={u.departmentId}
                          onChange={(e) =>
                            handleFieldChange(u.id, 'departmentId', Number(e.target.value))
                          }
                          className="max-w-[220px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                        >
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-3 py-3">
                        <input
                          type="text"
                          value={u.position || ''}
                          onChange={(e) => handleFieldChange(u.id, 'position', e.target.value)}
                          placeholder="Vəzifə..."
                          className="w-44 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                        />
                      </td>

                      <td className="px-3 py-3">
                        <label
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            isPrimaryAdmin ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={isPrimaryAdmin}
                            checked={Boolean(u.isActive)}
                            onChange={(e) => handleFieldChange(u.id, 'isActive', e.target.checked)}
                            className="rounded accent-emerald-600"
                          />
                          <span className={u.isActive ? 'text-emerald-700' : 'text-rose-600'}>
                            {u.isActive ? 'Aktiv' : 'Deaktiv'}
                          </span>
                        </label>
                      </td>

                      <td className="py-3 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {onEditEmployee && (
                            <button
                              type="button"
                              onClick={() => onEditEmployee(u)}
                              title="Tam redaktə (ad, e-poçt, şifrə, telefon və s.)"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-dgk-navy transition hover:border-dgk-accent hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Redaktə
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={savingId === u.id}
                            onClick={() => handleSave(u)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-dgk-navy px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {savingId === u.id ? 'Saxlanır...' : 'Saxla'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
