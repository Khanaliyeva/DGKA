import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  Save,
  Shield,
  Trash2,
  Users,
  Webhook,
  X,
} from 'lucide-react'
import {
  createAdminDepartment,
  deleteAdminDepartment,
  downloadDatabaseBackup,
  getAdminRoles,
  getAdminUsers,
  getSecurityPolicy,
  updateAdminDepartment,
  updateAdminUser,
  updateRolePermissions,
  updateSecurityPolicy,
} from '../api/admin'
import api from '../api/axios'
import { useAuth } from '../context/useAuth'

const ALL_PERMISSIONS = [
  { key: 'Read', label: 'Oxuma (Read)' },
  { key: 'Create', label: 'Yaratma (Create)' },
  { key: 'Edit', label: 'Redaktə (Edit)' },
  { key: 'Approve', label: 'Təsdiq / Dərkənar (Approve)' },
  { key: 'Archive', label: 'Arxiv (Archive)' },
  { key: 'Delete', label: 'Silmə (Delete)' },
  { key: 'ManageUsers', label: 'İstifadəçi İdarəsi' },
  { key: 'ManageSystem', label: 'Sistem / Backup' },
]

export default function AdminPage() {
  const { hasPermission, refreshSecurityPolicy } = useAuth()
  const canManageUsers = hasPermission('ManageUsers')
  const canManageSystem = hasPermission('ManageSystem')

  const [activeTab, setActiveTab] = useState('users')
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [departments, setDepartments] = useState([])
  const [policy, setPolicy] = useState({ restrictPrintCopyExport: false, watermarkEnabled: true })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [savingId, setSavingId] = useState(null)

  // Left form stays dedicated strictly to creating a new department
  const [newDept, setNewDept] = useState({ code: '', name: '', description: '' })
  const [newDeptTouched, setNewDeptTouched] = useState({ code: false, name: false })

  // Separate lightweight modal state for editing an existing department
  const [editModalDept, setEditModalDept] = useState(null)
  const [editDeptForm, setEditDeptForm] = useState({ code: '', name: '', description: '' })
  const [editDeptError, setEditDeptError] = useState('')

  useEffect(() => {
    let active = true
    if (!canManageUsers) {
      return
    }

    Promise.all([
      getAdminUsers(),
      getAdminRoles(),
      api.get('/departments').then((r) => r.data),
      getSecurityPolicy(),
    ])
      .then(([uList, rList, dList, secPolicy]) => {
        if (!active) return
        setUsers(uList || [])
        setRoles(rList || [])
        setDepartments(dList || [])
        if (secPolicy) setPolicy(secPolicy)
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'İdarəetmə məlumatları yüklənə bilmədi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [canManageUsers])

  if (!canManageUsers) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">Giriş məhdudlaşdırılıb</h2>
        <p className="mt-1 text-sm text-rose-700">
          Bu bölməyə yalnız <strong>Admin</strong> (ManageUsers / ManageSystem icazəsi olan)
          istifadəçilər daxil ola bilər.
        </p>
      </div>
    )
  }

  const handleUserFieldChange = (userId, field, value) => {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, [field]: value } : u)))
  }

  const handleSaveUser = async (u) => {
    setError('')
    setSuccessMsg('')
    setSavingId(`user-${u.id}`)
    try {
      await updateAdminUser(u.id, {
        roleId: Number(u.roleId),
        departmentId: Number(u.departmentId),
        position: u.position || null,
        isActive: Boolean(u.isActive),
      })
      setSuccessMsg(`${u.fullName} üçün rol və bölmə məlumatları yeniləndi.`)
    } catch (err) {
      setError(err.response?.data?.message || 'İstifadəçi yenilənərkən xəta baş verdi.')
    } finally {
      setSavingId(null)
    }
  }

  const toggleRolePermission = (roleId, permKey) => {
    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== roleId) return r
        const exists = r.permissions.includes(permKey)
        return {
          ...r,
          permissions: exists
            ? r.permissions.filter((p) => p !== permKey)
            : [...r.permissions, permKey],
        }
      })
    )
  }

  const handleSaveRolePermissions = async (role) => {
    setError('')
    setSuccessMsg('')
    setSavingId(`role-${role.id}`)
    try {
      const res = await updateRolePermissions(role.id, role.permissions)
      setRoles((prev) =>
        prev.map((r) => (r.id === role.id ? { ...r, permissions: res.permissions } : r))
      )
      setSuccessMsg(`"${role.name}" rolu üzrə icazələr uğurla yadda saxlanıldı.`)
    } catch (err) {
      setError(err.response?.data?.message || 'Rol icazələri yenilənərkən xəta baş verdi.')
    } finally {
      setSavingId(null)
    }
  }

  const newDeptErrors = {
    code: !newDept.code.trim() ? 'Bölmə kodu daxil edilməlidir.' : '',
    name: !newDept.name.trim() ? 'Bölmə adı daxil edilməlidir.' : '',
  }

  const handleCreateDepartment = async (e) => {
    e.preventDefault()
    setNewDeptTouched({ code: true, name: true })
    if (newDeptErrors.code || newDeptErrors.name) {
      return
    }

    setError('')
    setSuccessMsg('')
    setSavingId('new-dept')

    try {
      const created = await createAdminDepartment({
        code: newDept.code.trim().toUpperCase(),
        name: newDept.name.trim(),
        description: newDept.description.trim() || null,
        isActive: true,
      })
      setDepartments((prev) => [...prev, created])
      setNewDept({ code: '', name: '', description: '' })
      setNewDeptTouched({ code: false, name: false })
      setSuccessMsg(`"${created.code} — ${created.name}" bölməsi uğurla əlavə edildi.`)
    } catch (err) {
      setError(err.response?.data?.message || 'Struktur bölməsi yaradıla bilmədi.')
    } finally {
      setSavingId(null)
    }
  }

  const openEditDepartmentModal = (dept) => {
    setEditDeptError('')
    setEditModalDept(dept)
    setEditDeptForm({
      code: dept.code || '',
      name: dept.name || '',
      description: dept.description || '',
    })
  }

  const closeEditDepartmentModal = () => {
    setEditModalDept(null)
    setEditDeptError('')
  }

  const handleUpdateDepartment = async (e) => {
    e.preventDefault()
    if (!editModalDept) return

    const trimmedCode = editDeptForm.code.trim().toUpperCase()
    const trimmedName = editDeptForm.name.trim()
    if (!trimmedCode || !trimmedName) {
      setEditDeptError('Bölmə kodu və bölmə adı mütləq doldurulmalıdır.')
      return
    }

    setEditDeptError('')
    setError('')
    setSuccessMsg('')
    setSavingId(`dept-${editModalDept.id}`)

    const payload = {
      code: trimmedCode,
      name: trimmedName,
      description: editDeptForm.description.trim() || null,
      isActive: true,
    }

    try {
      const updated = await updateAdminDepartment(editModalDept.id, payload)
      setDepartments((prev) =>
        prev.map((d) =>
          d.id === editModalDept.id
            ? {
                ...d,
                code: updated?.code || payload.code,
                name: updated?.name || payload.name,
                description: updated?.description ?? payload.description,
                userCount: updated?.userCount ?? d.userCount,
              }
            : d
        )
      )
      setSuccessMsg(`"${payload.code} — ${payload.name}" struktur bölməsi uğurla yeniləndi.`)
      closeEditDepartmentModal()
    } catch (err) {
      setEditDeptError(
        err.response?.data?.message || 'Struktur bölməsi yenilənərkən xəta baş verdi.'
      )
    } finally {
      setSavingId(null)
    }
  }

  const handleDeleteDepartment = async (dept) => {
    const confirmed = window.confirm(
      `"${dept.code} — ${dept.name}" struktur bölməsini silmək istədiyinizə əminsiniz?`
    )
    if (!confirmed) return

    setError('')
    setSuccessMsg('')
    setSavingId(`del-dept-${dept.id}`)
    try {
      const res = await deleteAdminDepartment(dept.id)
      setDepartments((prev) => prev.filter((d) => d.id !== dept.id))
      setSuccessMsg(res?.message || `"${dept.code} — ${dept.name}" bölməsi silindi.`)
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Struktur bölməsi silinə bilmədi. Bölməyə bağlı əməkdaş və ya sənədləri yoxlayın.'
      )
    } finally {
      setSavingId(null)
    }
  }

  const handleSaveSecurityPolicy = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    setSavingId('policy')
    try {
      const updated = await updateSecurityPolicy(policy)
      setPolicy(updated)
      await refreshSecurityPolicy()
      setSuccessMsg('Təhlükəsizlik siyasəti yeniləndi və sistemdə aktivləşdirildi.')
    } catch (err) {
      setError(err.response?.data?.message || 'Təhlükəsizlik ayarları yenilənə bilmədi.')
    } finally {
      setSavingId(null)
    }
  }

  const handleExportBackup = async (format) => {
    setError('')
    setSavingId(`backup-${format}`)
    try {
      await downloadDatabaseBackup(format)
      setSuccessMsg(`Verilənlər bazası (${format.toUpperCase()}) ehtiyat nüsxəsi yükləndi.`)
    } catch (err) {
      setError(err.response?.data?.message || 'Backup ixracı zamanı xəta baş verdi.')
    } finally {
      setSavingId(null)
    }
  }

  const tabs = [
    { id: 'users', label: 'İstifadəçilər və Vəzifələr', icon: Users },
    { id: 'roles', label: 'Rollar və İcazələr (RBAC)', icon: KeyRound },
    { id: 'departments', label: 'Struktur Bölmələri', icon: Building2 },
    { id: 'security', label: 'Təhlükəsizlik, İnteqrasiya və Backup', icon: Shield },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-dgk-navy">Sistem İdarəetməsi, RBAC və Təhlükəsizlik</h1>
        <p className="text-sm text-slate-500">
          İstifadəçilər, rol-icazə matrisi, struktur bölmələri, çap/kopya məhdudiyyəti, xarici
          inteqrasiyalar və ehtiyat nüsxə
        </p>
      </div>

      {/* Tab strip */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                active ? 'bg-dgk-navy text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertCircle className="h-4.5 w-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          İdarəetmə paneli yüklənir...
        </div>
      ) : (
        <>
          {/* TAB 1: USERS */}
          {activeTab === 'users' && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 pl-5 pr-3">Əməkdaş</th>
                      <th className="px-3 py-3">Rol</th>
                      <th className="px-3 py-3">Struktur bölməsi</th>
                      <th className="px-3 py-3">Vəzifə</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="py-3 pl-3 pr-5 text-right">Yadda saxla</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-5 pr-3">
                          <p className="font-semibold text-slate-900">{u.fullName}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-3 py-3">
                          <select
                            value={u.roleId}
                            onChange={(e) => handleUserFieldChange(u.id, 'roleId', Number(e.target.value))}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-dgk-accent focus:outline-none"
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
                              handleUserFieldChange(u.id, 'departmentId', Number(e.target.value))
                            }
                            className="max-w-[210px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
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
                            onChange={(e) => handleUserFieldChange(u.id, 'position', e.target.value)}
                            placeholder="Vəzifə..."
                            className="w-44 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-dgk-accent focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
                            <input
                              type="checkbox"
                              checked={u.isActive}
                              onChange={(e) =>
                                handleUserFieldChange(u.id, 'isActive', e.target.checked)
                              }
                              className="rounded accent-emerald-600"
                            />
                            <span className={u.isActive ? 'text-emerald-700' : 'text-rose-600'}>
                              {u.isActive ? 'Aktiv' : 'Deaktiv'}
                            </span>
                          </label>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right">
                          <button
                            type="button"
                            disabled={savingId === `user-${u.id}`}
                            onClick={() => handleSaveUser(u)}
                            className="inline-flex items-center gap-1 rounded-lg bg-dgk-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Saxla
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: ROLES & PERMISSIONS MATRIX */}
          {activeTab === 'roles' && (
            <div className="space-y-4">
              {roles.map((role) => (
                <div
                  key={role.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-dgk-navy">{role.name}</h3>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          {role.userCount} istifadəçi
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {role.displayName} — {role.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingId === `role-${role.id}`}
                      onClick={() => handleSaveRolePermissions(role)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5 text-dgk-gold" />
                      İcazələri yadda saxla
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {ALL_PERMISSIONS.map((perm) => {
                      const checked = role.permissions.includes(perm.key)
                      const lockedAdmin = role.name === 'Admin'
                      return (
                        <label
                          key={perm.key}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                            checked
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                              : 'border-slate-200 bg-slate-50/60 text-slate-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={lockedAdmin}
                            checked={checked}
                            onChange={() => toggleRolePermission(role.id, perm.key)}
                            className="rounded accent-emerald-600"
                          />
                          <span>{perm.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: DEPARTMENTS */}
          {activeTab === 'departments' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Left Form: Always Dedicated to Adding a New Department */}
              <form
                noValidate
                onSubmit={handleCreateDepartment}
                className="space-y-4 self-start rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold text-dgk-navy">
                  <Plus className="h-4 w-4 text-dgk-gold" />
                  Yeni struktur bölməsi əlavə et
                </h3>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bölmə kodu <span className="font-bold text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newDept.code}
                    onBlur={() => setNewDeptTouched((p) => ({ ...p, code: true }))}
                    onChange={(e) => {
                      setNewDept((p) => ({ ...p, code: e.target.value }))
                      setNewDeptTouched((p) => ({ ...p, code: true }))
                    }}
                    placeholder="Məs: DGK-SM"
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-sm uppercase focus:outline-none ${
                      newDeptTouched.code && newDeptErrors.code
                        ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                        : 'border-slate-300 focus:border-dgk-accent'
                    }`}
                  />
                  {newDeptTouched.code && newDeptErrors.code && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{newDeptErrors.code}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bölmə adı <span className="font-bold text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newDept.name}
                    onBlur={() => setNewDeptTouched((p) => ({ ...p, name: true }))}
                    onChange={(e) => {
                      setNewDept((p) => ({ ...p, name: e.target.value }))
                      setNewDeptTouched((p) => ({ ...p, name: true }))
                    }}
                    placeholder="Məs: Sumqayıt Baş Gömrük İdarəsi"
                    className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                      newDeptTouched.name && newDeptErrors.name
                        ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                        : 'border-slate-300 focus:border-dgk-accent'
                    }`}
                  />
                  {newDeptTouched.name && newDeptErrors.name && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{newDeptErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Təsvir</label>
                  <textarea
                    rows={3}
                    value={newDept.description}
                    onChange={(e) => setNewDept((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Bölmənin əsas fəaliyyət istiqamətləri..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingId === 'new-dept'}
                  className="w-full rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
                >
                  {savingId === 'new-dept' ? 'Əlavə edilir...' : 'Əlavə et'}
                </button>
              </form>

              {/* Right Cards List: Clean & Simple */}
              <div className="space-y-3 lg:col-span-2">
                {departments.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <span className="rounded bg-dgk-gold/20 px-2 py-0.5 font-mono text-xs font-bold text-dgk-navy">
                        {d.code}
                      </span>
                      <p className="mt-1 text-sm font-bold text-slate-900">{d.name}</p>
                      {d.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{d.description}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        {d.userCount} əməkdaş
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditDepartmentModal(d)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-dgk-accent hover:bg-sky-50 hover:text-dgk-navy"
                        title="Redaktə et"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Redaktə
                      </button>
                      <button
                        type="button"
                        disabled={savingId === `del-dept-${d.id}`}
                        onClick={() => handleDeleteDepartment(d)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                        title="Sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Sil
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: SECURITY, INTEGRATIONS & BACKUP */}
          {activeTab === 'security' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Print / Copy / Export Security Policy */}
              <form
                noValidate
                onSubmit={handleSaveSecurityPolicy}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
                  <Shield className="h-5 w-5 text-dgk-gold" />
                  Sənəd Təhlükəsizlik Rejimi (Print / Copy / Export)
                </h3>
                <p className="text-xs text-slate-500">
                  Aktiv edildikdə sənəd baxış ekranında mətnin seçilməsi/kopyalanması, brauzerdən
                  çap (Ctrl+P) və fayl ixracı məhdudlaşdırılır. Qeyd: <strong>Məxfi</strong>{' '}
                  dərəcəli sənədlərdə bu rejim həmişə avtomatik aktivdir.
                </p>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <input
                    type="checkbox"
                    checked={policy.restrictPrintCopyExport}
                    onChange={(e) =>
                      setPolicy((p) => ({ ...p, restrictPrintCopyExport: e.target.checked }))
                    }
                    className="mt-0.5 rounded accent-dgk-navy"
                  />
                  <div>
                    <p className="text-sm font-bold text-dgk-navy">
                      Qlobal Çap / Kopyalama / İxrac Məhdudiyyəti
                    </p>
                    <p className="text-xs text-slate-500">
                      Bütün sənədlər üçün kopyalama, sağ klik menyusu, çap və əlavə yükləməsini
                      bloklayır.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <input
                    type="checkbox"
                    checked={policy.watermarkEnabled}
                    onChange={(e) =>
                      setPolicy((p) => ({ ...p, watermarkEnabled: e.target.checked }))
                    }
                    className="mt-0.5 rounded accent-dgk-navy"
                  />
                  <div>
                    <p className="text-sm font-bold text-dgk-navy">
                      Dinamik İstifadəçi Su Nişanı (Watermark)
                    </p>
                    <p className="text-xs text-slate-500">
                      Məhdudiyyətli sənədlərin üzərində istifadəçi e-poçtu və qeydiyyat nömrəsini
                      diaqonal göstərir.
                    </p>
                  </div>
                </label>

                {canManageSystem && (
                  <button
                    type="submit"
                    disabled={savingId === 'policy'}
                    className="inline-flex items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-dgk-blue"
                  >
                    <Save className="h-4 w-4 text-dgk-gold" />
                    Təhlükəsizlik siyasətini tətbiq et
                  </button>
                )}
              </form>

              {/* Database Backup Export */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
                  <Database className="h-5 w-5 text-dgk-gold" />
                  Verilənlər Bazasının Ehtiyat Nüsxəsi (Backup)
                </h3>
                <p className="text-xs text-slate-500">
                  Admin səlahiyyəti ilə bütün cədvəllərin məntiqi ehtiyat nüsxəsini JSON və ya SQL
                  formatında dərhal yükləyə bilərsiniz. Avtomatlaşdırılmış gündəlik ehtiyat nüsxə
                  üçün <code className="rounded bg-slate-100 px-1 py-0.5">backend/scripts/backup-mysql.ps1</code>{' '}
                  skripti mövcuddur.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    disabled={!canManageSystem || savingId === 'backup-json'}
                    onClick={() => handleExportBackup('json')}
                    className="inline-flex items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-dgk-blue disabled:opacity-50"
                  >
                    <Download className="h-4 w-4 text-dgk-gold" />
                    JSON Backup İxrac Et
                  </button>
                  <button
                    type="button"
                    disabled={!canManageSystem || savingId === 'backup-sql'}
                    onClick={() => handleExportBackup('sql')}
                    className="inline-flex items-center gap-2 rounded-xl border border-dgk-navy bg-white px-4 py-2.5 text-sm font-semibold text-dgk-navy hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    SQL Dump İxrac Et
                  </button>
                </div>

                {/* External Integrations Webhook Reference */}
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-dgk-navy">
                    <Webhook className="h-4 w-4 text-dgk-accent" />
                    Xarici İnteqrasiya Webhook (ERP / HR / Dövlət Portalları)
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Endpoint: <code className="font-mono font-semibold text-dgk-navy">POST /api/integrations/external-documents</code>{' '}
                    • Başlıq: <code className="font-mono font-semibold text-dgk-navy">X-API-Key</code>
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
{`curl -X POST http://localhost:5000/api/integrations/external-documents \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: DGK-ERP-APIKEY-2026-9F4A2C1D8E7B" \\
  -d '{
    "externalReferenceNumber": "ERP-2026-8841",
    "externalSender": "Maliyyə ERP Modulu",
    "title": "Rüblük büdcə daxilolmaları hesabatı",
    "content": "Avtomatik generasiya olunmuş hesabat mətni...",
    "documentType": "Məktub",
    "targetDepartmentCode": "DGK-TF",
    "priority": "Təcili"
  }'`}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Lightweight Department Edit Modal (keeps left form untouched) */}
      {editModalDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            noValidate
            onSubmit={handleUpdateDepartment}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
                <Edit3 className="h-4.5 w-4.5 text-dgk-gold" />
                Struktur bölməsini redaktə et
              </h3>
              <button
                type="button"
                onClick={closeEditDepartmentModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Bağla"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {editDeptError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{editDeptError}</span>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bölmə kodu <span className="font-bold text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={editDeptForm.code}
                onChange={(e) => setEditDeptForm((p) => ({ ...p, code: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-dgk-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bölmə adı <span className="font-bold text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={editDeptForm.name}
                onChange={(e) => setEditDeptForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Təsvir</label>
              <textarea
                rows={3}
                value={editDeptForm.description}
                onChange={(e) => setEditDeptForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeEditDepartmentModal}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Ləğv et
              </button>
              <button
                type="submit"
                disabled={savingId === `dept-${editModalDept.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5 text-dgk-gold" />
                {savingId === `dept-${editModalDept.id}` ? 'Saxlanılır...' : 'Yadda saxla'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
