import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Plus,
  Power,
  Search,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  createAdminDepartment,
  createAdminUser,
  getAdminRoles,
  getAdminUsers,
  getDepartments,
  getDepartmentUsers,
  getRolesMatrix,
  removeAdminUser,
  toggleAdminDepartmentStatus,
  updateAdminDepartment,
} from '../api/admin'
import AllEmployeesTable from '../components/AllEmployeesTable'
import EditEmployeeModal from '../components/EditEmployeeModal'
import RbacMatrixSection from '../components/RbacMatrixSection'
import { useAuth } from '../context/useAuth'
import { evaluatePassword } from '../utils/passwordPolicy'

const CUSTOMS_EMAIL_DOMAIN = '@customs.gov.az'

function extractCustomsUsername(rawValue) {
  const cleaned = rawValue.replace(/\s+/g, '')
  const atIndex = cleaned.indexOf('@')
  return atIndex >= 0 ? cleaned.slice(0, atIndex) : cleaned
}

function getRoleBadgeStyle(roleName) {
  switch ((roleName || '').toLowerCase()) {
    case 'admin':
      return 'bg-dgk-navy text-white'
    case 'rəhbərlik':
      return 'bg-amber-100 text-amber-800 ring-1 ring-amber-200'
    case 'kargüzar':
      return 'bg-sky-100 text-sky-800 ring-1 ring-sky-200'
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
  }
}

export default function DepartmentsPage({ initialView = 'departments' }) {
  const { user: currentUser, isAdmin, hasPermission } = useAuth()
  const canManageUsers = isAdmin || hasPermission('ManageUsers')

  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const activeView =
    tabParam === 'users' && canManageUsers
      ? 'users'
      : tabParam === 'rbac'
        ? 'rbac'
        : tabParam === 'departments'
          ? 'departments'
          : initialView

  const setActiveView = useCallback(
    (nextView) => {
      if (nextView === 'departments') {
        setSearchParams({}, { replace: true })
      } else {
        setSearchParams({ tab: nextView }, { replace: true })
      }
    },
    [setSearchParams]
  )

  const [departments, setDepartments] = useState([])
  const [roles, setRoles] = useState([])
  const [allUsers, setAllUsers] = useState([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [pageFeedback, setPageFeedback] = useState({ type: '', text: '' })

  // Selected department members modal state
  const [selectedDept, setSelectedDept] = useState(null)
  const [members, setMembers] = useState([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [memberSearch, setMemberSearch] = useState('')
  const [modalFeedback, setModalFeedback] = useState({ type: '', text: '' })

  // Remove confirmation & full edit modal state
  const [confirmRemoveMember, setConfirmRemoveMember] = useState(null)
  const [removingMemberId, setRemovingMemberId] = useState(null)
  const [editingEmployee, setEditingEmployee] = useState(null)

  // Modal: Create / Edit Department & Deactivate state
  const [deptModalOpen, setDeptModalOpen] = useState(false)
  const [editingDept, setEditingDept] = useState(null)
  const [deptForm, setDeptForm] = useState({ code: '', name: '', description: '', isActive: true })
  const [deptTouched, setDeptTouched] = useState({ code: false, name: false })
  const [deptSubmitting, setDeptSubmitting] = useState(false)
  const [deptError, setDeptError] = useState('')
  const [togglingDeptId, setTogglingDeptId] = useState(null)

  // Modal: Create New Employee
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [userForm, setUserForm] = useState({
    fullName: '',
    emailUsername: '',
    position: '',
    departmentId: '',
    roleId: '',
    password: '',
  })
  const [userTouched, setUserTouched] = useState({
    fullName: false,
    emailUsername: false,
    departmentId: false,
    roleId: false,
    password: false,
  })
  const [showPassword, setShowPassword] = useState(false)
  const [userSubmitting, setUserSubmitting] = useState(false)
  const [userError, setUserError] = useState('')
  const [userErrorList, setUserErrorList] = useState([])

  const refreshDepartmentsAndRoles = useCallback(async () => {
    const requests = [getDepartments(canManageUsers), getRolesMatrix()]
    if (canManageUsers) requests.push(getAdminUsers())

    const [deptsRes, rolesRes, usersRes] = await Promise.allSettled(requests)
    const deptsData = deptsRes.status === 'fulfilled' ? deptsRes.value || [] : []
    let rolesData = rolesRes.status === 'fulfilled' ? rolesRes.value || [] : []
    const usersData = usersRes && usersRes.status === 'fulfilled' ? usersRes.value || [] : []

    if (rolesRes.status === 'rejected' && canManageUsers) {
      try {
        rolesData = (await getAdminRoles()) || []
      } catch {
        rolesData = []
      }
    }

    if (deptsRes.status === 'fulfilled') setDepartments(deptsData)
    if (rolesData.length > 0) setRoles(rolesData)
    if (canManageUsers && usersRes && usersRes.status === 'fulfilled') setAllUsers(usersData)
    return { deptsData, rolesData, usersData }
  }, [canManageUsers])

  useEffect(() => {
    let active = true
    const requests = [getDepartments(canManageUsers), getRolesMatrix()]
    if (canManageUsers) requests.push(getAdminUsers())

    Promise.allSettled(requests)
      .then(async ([deptsRes, rolesRes, usersRes]) => {
        if (!active) return

        if (deptsRes.status === 'fulfilled') {
          setDepartments(deptsRes.value || [])
        } else {
          setPageFeedback({
            type: 'error',
            text:
              deptsRes.reason?.response?.data?.message ||
              'Struktur bölmələri yüklənərkən xəta baş verdi.',
          })
        }

        if (rolesRes.status === 'fulfilled') {
          setRoles(rolesRes.value || [])
        } else if (canManageUsers) {
          try {
            const fallbackRoles = await getAdminRoles()
            if (active) setRoles(fallbackRoles || [])
          } catch {
            // Keep roles empty if backend not yet restarted
          }
        }

        if (canManageUsers && usersRes && usersRes.status === 'fulfilled') {
          setAllUsers(usersRes.value || [])
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [canManageUsers])

  const openDepartmentMembers = async (dept) => {
    setSelectedDept(dept)
    setMembers([])
    setMemberSearch('')
    setConfirmRemoveMember(null)
    setModalFeedback({ type: '', text: '' })
    setMembersLoading(true)
    try {
      const list = await getDepartmentUsers(dept.id)
      setMembers(list || [])
    } catch (err) {
      setModalFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Bölmənin əməkdaşları yüklənə bilmədi.',
      })
    } finally {
      setMembersLoading(false)
    }
  }

  const refreshSelectedDeptMembers = async (deptId) => {
    try {
      const list = await getDepartmentUsers(deptId)
      setMembers(list || [])
    } catch {
      // Keep current list if background refresh fails
    }
  }

  const closeDepartmentMembers = () => {
    setSelectedDept(null)
    setConfirmRemoveMember(null)
    setModalFeedback({ type: '', text: '' })
  }

  // ==================== REMOVE MEMBER ====================

  const handleConfirmRemoveMember = async (member) => {
    if (!selectedDept) return
    setModalFeedback({ type: '', text: '' })
    setRemovingMemberId(member.id)
    try {
      const res = await removeAdminUser(member.id)
      setConfirmRemoveMember(null)
      const { deptsData } = await refreshDepartmentsAndRoles()
      const updatedSelected = deptsData.find((d) => d.id === selectedDept.id)
      if (updatedSelected) setSelectedDept(updatedSelected)
      await refreshSelectedDeptMembers(selectedDept.id)

      setModalFeedback({
        type: 'success',
        text: res.message || `${member.fullName} bölmədən çıxarıldı.`,
      })
    } catch (err) {
      setModalFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Əməkdaş çıxarılarkən xəta baş verdi.',
      })
    } finally {
      setRemovingMemberId(null)
    }
  }

  // ==================== MODAL: CREATE / EDIT / DEACTIVATE DEPARTMENT ====================

  const openCreateDeptModal = () => {
    if (!canManageUsers) {
      setPageFeedback({
        type: 'error',
        text: `Yeni struktur bölməsi əlavə etmək üçün Admin (ManageUsers) səlahiyyəti tələb olunur. Cari rolunuz: ${currentUser?.roleDisplayName || currentUser?.role || 'Naməlum'}.`,
      })
      return
    }
    setEditingDept(null)
    setDeptForm({ code: '', name: '', description: '', isActive: true })
    setDeptTouched({ code: false, name: false })
    setDeptError('')
    setDeptModalOpen(true)
  }

  const openEditDeptModal = (dept) => {
    if (!canManageUsers) return
    setEditingDept(dept)
    setDeptForm({
      code: dept.code || '',
      name: dept.name || '',
      description: dept.description || '',
      isActive: dept.isActive !== false,
    })
    setDeptTouched({ code: false, name: false })
    setDeptError('')
    setDeptModalOpen(true)
  }

  const handleToggleDepartmentActive = async (dept) => {
    if (!canManageUsers) return
    const nextActive = dept.isActive === false
    const promptMsg = nextActive
      ? `"${dept.code} — ${dept.name}" struktur bölməsini yenidən aktivləşdirmək istəyirsiniz?`
      : `"${dept.code} — ${dept.name}" struktur bölməsini deaktiv etmək istəyirsiniz?`
    if (!window.confirm(promptMsg)) return

    setTogglingDeptId(dept.id)
    setPageFeedback({ type: '', text: '' })
    try {
      const res = await toggleAdminDepartmentStatus(dept.id, nextActive)
      await refreshDepartmentsAndRoles()
      setPageFeedback({
        type: 'success',
        text:
          res.message ||
          (nextActive
            ? `"${dept.code} — ${dept.name}" aktivləşdirildi.`
            : `"${dept.code} — ${dept.name}" deaktiv edildi.`),
      })
    } catch (err) {
      setPageFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Bölmə statusu yenilənərkən xəta baş verdi.',
      })
    } finally {
      setTogglingDeptId(null)
    }
  }

  const deptCodeErr =
    deptTouched.code && !deptForm.code.trim() ? 'Bölmə kodu daxil edilməlidir.' : ''
  const deptNameErr =
    deptTouched.name && !deptForm.name.trim() ? 'Bölmə adı daxil edilməlidir.' : ''

  const handleSaveDepartment = async (e) => {
    e.preventDefault()
    setDeptTouched({ code: true, name: true })
    setDeptError('')

    if (!deptForm.code.trim() || !deptForm.name.trim()) {
      setDeptError('Zəhmət olmasa bölmə kodu və bölmə adını doldurun.')
      return
    }

    setDeptSubmitting(true)
    try {
      const payload = {
        code: deptForm.code.trim().toUpperCase(),
        name: deptForm.name.trim(),
        description: deptForm.description.trim() || null,
        isActive: deptForm.isActive,
      }

      if (editingDept) {
        const updated = await updateAdminDepartment(editingDept.id, payload)
        await refreshDepartmentsAndRoles()
        setDeptModalOpen(false)
        setEditingDept(null)
        setPageFeedback({
          type: 'success',
          text: `"${updated.code} — ${updated.name}" struktur bölməsi uğurla yeniləndi.`,
        })
      } else {
        const created = await createAdminDepartment({ ...payload, isActive: true })
        await refreshDepartmentsAndRoles()
        setDeptModalOpen(false)
        setActiveView('departments')
        setPageFeedback({
          type: 'success',
          text: `"${created.code} — ${created.name}" yeni struktur bölməsi uğurla əlavə edildi.`,
        })
      }
    } catch (err) {
      setDeptError(
        err.response?.data?.message ||
          (editingDept
            ? 'Struktur bölməsi yenilənərkən xəta baş verdi.'
            : 'Struktur bölməsi yaradılarkən xəta baş verdi.')
      )
    } finally {
      setDeptSubmitting(false)
    }
  }

  // ==================== MODAL: CREATE NEW EMPLOYEE ====================

  const openCreateUserModal = (preselectedDepartmentId = null) => {
    if (!canManageUsers) {
      setPageFeedback({
        type: 'error',
        text: `Yeni əməkdaş əlavə etmək üçün Admin (ManageUsers) səlahiyyəti tələb olunur. Cari rolunuz: ${currentUser?.roleDisplayName || currentUser?.role || 'Naməlum'}.`,
      })
      return
    }
    const defaultRole =
      roles.find((r) => r.name.toLowerCase() === 'i̇craçı' || r.name === 'İcraçı') || roles[0]
    const defaultDeptId =
      preselectedDepartmentId ?? selectedDept?.id ?? (departments[0]?.id || '')

    setUserForm({
      fullName: '',
      emailUsername: '',
      position: '',
      departmentId: defaultDeptId ? String(defaultDeptId) : '',
      roleId: defaultRole ? String(defaultRole.id) : '',
      password: '',
    })
    setUserTouched({
      fullName: false,
      emailUsername: false,
      departmentId: false,
      roleId: false,
      password: false,
    })
    setShowPassword(false)
    setUserError('')
    setUserErrorList([])
    setUserModalOpen(true)
  }

  const pwdEval = evaluatePassword(userForm.password)
  const fullNameParts = userForm.fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  const userFieldErrors = {
    fullName:
      userTouched.fullName && fullNameParts.length < 2
        ? 'Ad və soyad tam şəkildə daxil edilməlidir (məs: Orxan Məmmədov).'
        : '',
    emailUsername:
      userTouched.emailUsername && !userForm.emailUsername.trim()
        ? 'Xidməti e-poçt istifadəçi adı daxil edilməlidir.'
        : userTouched.emailUsername && !/^[a-zA-Z0-9._-]+$/.test(userForm.emailUsername.trim())
          ? 'İstifadəçi adında yalnız latın hərfləri, rəqəm, nöqtə (.), alt xətt (_) və tire (-) ola bilər.'
          : '',
    departmentId:
      userTouched.departmentId && !userForm.departmentId ? 'Struktur bölməsi seçilməlidir.' : '',
    roleId: userTouched.roleId && !userForm.roleId ? 'Əməkdaşın rolu seçilməlidir.' : '',
    password:
      userTouched.password && !userForm.password
        ? 'İlkin şifrə daxil edilməlidir.'
        : userTouched.password && !pwdEval.isValid
          ? 'İlkin şifrə bütün təhlükəsizlik tələblərinə cavab verməlidir.'
          : '',
  }

  const handleCreateUser = async (e) => {
    e.preventDefault()
    setUserTouched({
      fullName: true,
      emailUsername: true,
      departmentId: true,
      roleId: true,
      password: true,
    })
    setUserError('')
    setUserErrorList([])

    const username = userForm.emailUsername.trim().toLowerCase()
    const hasClientError =
      fullNameParts.length < 2 ||
      !username ||
      !/^[a-zA-Z0-9._-]+$/.test(username) ||
      !userForm.departmentId ||
      !userForm.roleId ||
      !pwdEval.isValid

    if (hasClientError) {
      setUserError('Zəhmət olmasa bütün məcburi (*) sahələri düzgün qaydada doldurun.')
      return
    }

    setUserSubmitting(true)
    try {
      const targetDeptId = Number(userForm.departmentId)
      const created = await createAdminUser({
        fullName: userForm.fullName.trim(),
        email: `${username}${CUSTOMS_EMAIL_DOMAIN}`,
        position: userForm.position.trim() || null,
        departmentId: targetDeptId,
        roleId: Number(userForm.roleId),
        password: userForm.password,
        isActive: true,
      })

      const { deptsData } = await refreshDepartmentsAndRoles()
      if (selectedDept) {
        const updatedSelected = deptsData.find((d) => d.id === selectedDept.id)
        if (updatedSelected) setSelectedDept(updatedSelected)
        if (selectedDept.id === targetDeptId) {
          await refreshSelectedDeptMembers(selectedDept.id)
          setModalFeedback({
            type: 'success',
            text: `${created.fullName} (${created.email}) bu bölməyə uğurla əlavə edildi.`,
          })
        }
      }

      setUserModalOpen(false)
      setPageFeedback({
        type: 'success',
        text: `${created.fullName} (${created.email}) "${created.departmentCode} — ${created.departmentName}" bölməsinə əlavə edildi.`,
      })
    } catch (err) {
      const data = err.response?.data
      setUserError(data?.message || 'Yeni əməkdaş əlavə edilərkən xəta baş verdi.')
      if (Array.isArray(data?.errors)) {
        setUserErrorList(data.errors)
      }
    } finally {
      setUserSubmitting(false)
    }
  }

  // ==================== FILTERED LISTS ====================

  const filteredDepartments = departments.filter((d) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      d.name.toLowerCase().includes(q) ||
      d.code.toLowerCase().includes(q) ||
      (d.description || '').toLowerCase().includes(q)
    )
  })

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase()
    if (!q) return true
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.position || '').toLowerCase().includes(q) ||
      m.roleName.toLowerCase().includes(q)
    )
  })

  const totalUsersCount = departments.reduce((sum, d) => sum + (d.userCount || 0), 0)

  return (
    <div className="space-y-5">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-dgk-navy">DGK Struktur Bölmələri</h1>
              <span className="rounded-full bg-dgk-navy/10 px-2.5 py-0.5 text-xs font-semibold text-dgk-navy">
                {departments.length} bölmə • {totalUsersCount} əməkdaş
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              Struktur bölmələri, əməkdaş siyahısı və rol-imtiyaz (RBAC) səlahiyyətlərinin
              idarə edilməsi
            </p>
          </div>

          {canManageUsers && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openCreateDeptModal}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-dgk-blue"
              >
                <Plus className="h-4 w-4" />
                Yeni struktur bölməsi
              </button>

              <button
                type="button"
                onClick={() => openCreateUserModal(null)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <UserPlus className="h-4 w-4" />
                Yeni əməkdaş
              </button>
            </div>
          )}
        </div>

        {/* Sub-view Switcher: Struktur Bölmələri / Bütün əməkdaşlar / Rollar və İcazələr (RBAC) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveView('departments')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeView === 'departments'
                  ? 'bg-dgk-navy text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Struktur Bölmələri
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  activeView === 'departments' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                }`}
              >
                {departments.length}
              </span>
            </button>

            {canManageUsers && (
              <button
                type="button"
                onClick={() => setActiveView('users')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeView === 'users'
                    ? 'bg-dgk-navy text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Bütün əməkdaşlar
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    activeView === 'users' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                  }`}
                >
                  {allUsers.length || totalUsersCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveView('rbac')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                activeView === 'rbac'
                  ? 'bg-dgk-navy text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Rollar və İcazələr (RBAC)
            </button>
          </div>

          {activeView === 'departments' && (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Bölmə kodu, adı və ya təsviri..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-1.5 pr-4 pl-9 text-xs transition focus:border-dgk-accent focus:bg-white focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Global Page Feedback */}
      {pageFeedback.text && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-sm ${
            pageFeedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {pageFeedback.type === 'error' ? (
              <AlertCircle className="h-4.5 w-4.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
            )}
            <span>{pageFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageFeedback({ type: '', text: '' })}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
            aria-label="Bağla"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* VIEW SWITCH: RBAC MATRIX / ALL EMPLOYEES / DEPARTMENTS GRID */}
      {activeView === 'rbac' ? (
        <RbacMatrixSection
          roles={roles}
          setRoles={setRoles}
          canManageUsers={canManageUsers}
          loading={loading}
        />
      ) : activeView === 'users' && canManageUsers ? (
        <AllEmployeesTable
          users={allUsers}
          setUsers={setAllUsers}
          roles={roles}
          departments={departments}
          loading={loading}
          currentUserId={currentUser?.id}
          onOpenAddEmployee={() => openCreateUserModal(null)}
          onEditEmployee={(emp) => setEditingEmployee(emp)}
          onSaved={async (msg) => {
            await refreshDepartmentsAndRoles()
            setPageFeedback({ type: 'success', text: msg })
          }}
          onError={(msg) => setPageFeedback({ type: 'error', text: msg })}
        />
      ) : loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Struktur bölmələri yüklənir...
        </div>
      ) : filteredDepartments.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Axtarış meyarına uyğun struktur bölməsi tapılmadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredDepartments.map((dept) => {
            const isInactive = dept.isActive === false
            const isOwnDept = currentUser?.departmentId === dept.id

            return (
              <div
                key={dept.id}
                role="button"
                tabIndex={0}
                onClick={() => openDepartmentMembers(dept)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    openDepartmentMembers(dept)
                  }
                }}
                className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-5 shadow-xs transition hover:border-dgk-accent/60 hover:shadow-md focus:ring-2 focus:ring-dgk-accent/30 focus:outline-none ${
                  isInactive
                    ? 'border-slate-200 bg-slate-50/80 opacity-80'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                          isInactive
                            ? 'bg-slate-200 text-slate-500'
                            : 'bg-dgk-navy/10 text-dgk-navy group-hover:bg-dgk-navy group-hover:text-white'
                        }`}
                      >
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-md bg-dgk-gold/20 px-2 py-0.5 font-mono text-xs font-bold text-dgk-navy">
                            {dept.code}
                          </span>
                          {isInactive && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Deaktiv
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900 group-hover:text-dgk-navy">
                          {dept.name}
                        </h3>
                      </div>
                    </div>

                    <span
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition group-hover:bg-dgk-navy/10 group-hover:text-dgk-navy"
                      title="Bölmə əməkdaşlarını göstər"
                    >
                      <Users className="h-3.5 w-3.5" />
                      {dept.userCount} əməkdaş
                    </span>
                  </div>

                  {dept.description && (
                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                      {dept.description}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-400">
                    {isInactive
                      ? 'Deaktiv struktur bölməsi'
                      : typeof dept.activeUserCount === 'number'
                        ? `${dept.activeUserCount} aktiv əməkdaş`
                        : 'Aktiv struktur bölməsi'}
                  </span>

                  <div className="flex items-center gap-2">
                    {canManageUsers && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openEditDeptModal(dept)
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-dgk-accent hover:text-dgk-navy"
                          title="Struktur bölməsini redaktə et"
                        >
                          <Edit3 className="h-3 w-3" />
                          Redaktə
                        </button>
                        {!(isOwnDept && !isInactive) && (
                          <button
                            type="button"
                            disabled={togglingDeptId === dept.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleToggleDepartmentActive(dept)
                            }}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                              isInactive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                            title={isInactive ? 'Bölməni aktivləşdir' : 'Bölməni deaktiv et'}
                          >
                            <Power className="h-3 w-3" />
                            {togglingDeptId === dept.id
                              ? '...'
                              : isInactive
                                ? 'Aktivləşdir'
                                : 'Deaktiv et'}
                          </button>
                        )}
                      </>
                    )}
                    <span className="inline-flex items-center gap-1 font-semibold text-dgk-navy transition group-hover:translate-x-0.5">
                      Əməkdaşlar
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ==================== MODAL 1: DEPARTMENT MEMBERS ==================== */}
      {selectedDept && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={closeDepartmentMembers}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-dgk-navy text-white">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-dgk-gold/25 px-2 py-0.5 font-mono text-xs font-bold text-dgk-navy">
                      {selectedDept.code}
                    </span>
                    <h2 className="text-base font-bold text-slate-900">{selectedDept.name}</h2>
                    <span className="rounded-full bg-dgk-navy/10 px-2.5 py-0.5 text-xs font-semibold text-dgk-navy">
                      {members.length} əməkdaş
                    </span>
                  </div>
                  {selectedDept.description && (
                    <p className="mt-1 text-xs text-slate-500">{selectedDept.description}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canManageUsers && (
                  <button
                    type="button"
                    onClick={() => openCreateUserModal(selectedDept.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Əməkdaş əlavə et
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeDepartmentMembers}
                  className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  aria-label="Bağla"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Search & Feedback */}
            <div className="space-y-3 border-b border-slate-100 px-6 py-3">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Ad, e-poçt, vəzifə və ya rol üzrə filtr..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-xs focus:border-dgk-accent focus:outline-none"
                  />
                </div>
                {canManageUsers && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Shield className="h-3.5 w-3.5 text-dgk-navy" />
                    Rol, bölmə, vəzifə dəyişikliyi və çıxarma icazəniz aktivdir
                  </span>
                )}
              </div>

              {modalFeedback.text && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    modalFeedback.type === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {modalFeedback.type === 'error' ? (
                      <AlertCircle className="h-4 w-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    <span>{modalFeedback.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalFeedback({ type: '', text: '' })}
                    className="rounded p-0.5 opacity-70 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {confirmRemoveMember && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
                  <div>
                    <strong>{confirmRemoveMember.fullName}</strong> ({confirmRemoveMember.email})
                    əməkdaşını bu bölmədən çıxarmaq istədiyinizə əminsiniz?{' '}
                    <span className="text-rose-700">
                      (Sənəd və ya audit tarixçəsi varsa hesabı deaktiv ediləcək.)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={removingMemberId === confirmRemoveMember.id}
                      onClick={() => handleConfirmRemoveMember(confirmRemoveMember)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      {removingMemberId === confirmRemoveMember.id ? 'İcra edilir...' : 'Bəli, çıxar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveMember(null)}
                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Ləğv et
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Table Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {membersLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Bölmənin əməkdaşları yüklənir...
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center">
                  <Users className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    {members.length === 0
                      ? 'Bu struktur bölməsində hələ əməkdaş yoxdur.'
                      : 'Filtrə uyğun əməkdaş tapılmadı.'}
                  </p>
                  {canManageUsers && members.length === 0 && (
                    <button
                      type="button"
                      onClick={() => openCreateUserModal(selectedDept.id)}
                      className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-dgk-blue"
                    >
                      <UserPlus className="h-4 w-4" />
                      İlk əməkdaşı əlavə et
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                      <tr>
                        <th className="py-3 pl-4 pr-3">Ad Soyad</th>
                        <th className="px-3 py-3">E-poçt</th>
                        <th className="px-3 py-3">Vəzifə</th>
                        <th className="px-3 py-3">Rol</th>
                        <th className="px-3 py-3">Status</th>
                        {canManageUsers && (
                          <th className="py-3 pl-3 pr-4 text-right">Əməliyyatlar</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredMembers.map((member) => {
                        const isSelf = currentUser?.id === member.id

                        return (
                          <tr key={member.id} className="transition hover:bg-slate-50/70">
                            <td className="py-3 pl-4 pr-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${
                                    member.isActive ? 'bg-emerald-500' : 'bg-rose-400'
                                  }`}
                                />
                                <div>
                                  <p className="font-semibold text-slate-900">
                                    {member.fullName}
                                    {isSelf && (
                                      <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                                        Siz
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                                <Mail className="h-3 w-3 text-slate-400" />
                                {member.email}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-slate-700">
                              {member.position || <span className="text-slate-400">—</span>}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getRoleBadgeStyle(
                                  member.roleName
                                )}`}
                              >
                                {member.roleDisplayName || member.roleName}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  member.isActive
                                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                    : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                }`}
                              >
                                {member.isActive ? 'Aktiv' : 'Deaktiv'}
                              </span>
                            </td>
                            {canManageUsers && (
                              <td className="py-3 pl-3 pr-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingEmployee(member)}
                                    title="Əməkdaş məlumatlarını tam redaktə et"
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-dgk-navy transition hover:border-dgk-accent hover:bg-dgk-navy/5"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                    Redaktə et
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSelf}
                                    onClick={() => setConfirmRemoveMember(member)}
                                    title={
                                      isSelf
                                        ? 'Öz hesabınızı çıxara bilməzsiniz'
                                        : 'Əməkdaşı bölmədən çıxar'
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <UserMinus className="h-3 w-3" />
                                    Çıxar
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 2: CREATE NEW DEPARTMENT ==================== */}
      {deptModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => !deptSubmitting && setDeptModalOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-dgk-navy text-white">
                  <Building2 className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingDept ? 'Struktur bölməsini redaktə et' : 'Yeni struktur bölməsi'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {editingDept
                      ? `${editingDept.code} — məlumatları və statusu yenilə`
                      : 'DGK strukturuna yeni idarə və ya şöbə əlavə et'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !deptSubmitting && setDeptModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveDepartment} className="space-y-4 p-5">
              {deptError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{deptError}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Bölmə kodu <span className="font-bold text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={deptForm.code}
                  onChange={(e) => {
                    setDeptForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                    if (!deptTouched.code) setDeptTouched((t) => ({ ...t, code: true }))
                  }}
                  onBlur={() => setDeptTouched((t) => ({ ...t, code: true }))}
                  placeholder="Məs: DGK-Rİ"
                  className={`w-full rounded-xl border px-3.5 py-2 text-sm font-mono uppercase focus:outline-none ${
                    deptCodeErr
                      ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                      : 'border-slate-300 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20'
                  }`}
                />
                {deptCodeErr && <p className="mt-1 text-xs font-medium text-rose-600">{deptCodeErr}</p>}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Bölmə adı <span className="font-bold text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={deptForm.name}
                  onChange={(e) => {
                    setDeptForm((prev) => ({ ...prev, name: e.target.value }))
                    if (!deptTouched.name) setDeptTouched((t) => ({ ...t, name: true }))
                  }}
                  onBlur={() => setDeptTouched((t) => ({ ...t, name: true }))}
                  placeholder="Məs: Rəqəmsal İdarəetmə Şöbəsi"
                  className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${
                    deptNameErr
                      ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                      : 'border-slate-300 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20'
                  }`}
                />
                {deptNameErr && <p className="mt-1 text-xs font-medium text-rose-600">{deptNameErr}</p>}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Təsvir <span className="font-normal text-slate-400">(istəyə bağlı)</span>
                </label>
                <textarea
                  rows={3}
                  value={deptForm.description}
                  onChange={(e) => setDeptForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Bölmənin əsas fəaliyyət istiqamətləri..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>

              {editingDept && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-slate-700">Bölmə aktivdir</span>
                  <input
                    type="checkbox"
                    checked={deptForm.isActive}
                    disabled={currentUser?.departmentId === editingDept.id && deptForm.isActive}
                    onChange={(e) =>
                      setDeptForm((prev) => ({ ...prev, isActive: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-dgk-navy focus:ring-dgk-accent"
                  />
                </label>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={deptSubmitting}
                  onClick={() => setDeptModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Ləğv et
                </button>
                <button
                  type="submit"
                  disabled={deptSubmitting}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
                >
                  {editingDept ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {deptSubmitting
                    ? 'Saxlanılır...'
                    : editingDept
                      ? 'Yadda saxla'
                      : 'Əlavə et'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL 3: CREATE NEW EMPLOYEE ==================== */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => !userSubmitting && setUserModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <UserPlus className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Yeni əməkdaş əlavə et</h2>
                  <p className="text-xs text-slate-500">
                    Xidməti hesab yaradaraq struktur bölməsinə və rola təhkim et
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !userSubmitting && setUserModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form noValidate onSubmit={handleCreateUser} className="space-y-4 p-5">
              {userError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{userError}</span>
                  </div>
                  {userErrorList.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                      {userErrorList.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Ad Soyad <span className="font-bold text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={userForm.fullName}
                  onChange={(e) => {
                    setUserForm((prev) => ({ ...prev, fullName: e.target.value }))
                    if (!userTouched.fullName) setUserTouched((t) => ({ ...t, fullName: true }))
                  }}
                  onBlur={() => setUserTouched((t) => ({ ...t, fullName: true }))}
                  placeholder="Məs: Orxan Məmmədov"
                  className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${
                    userFieldErrors.fullName
                      ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                      : 'border-slate-300 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20'
                  }`}
                />
                {userFieldErrors.fullName && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {userFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Xidməti e-poçt <span className="font-bold text-rose-600">*</span>
                </label>
                <div
                  className={`flex overflow-hidden rounded-xl border transition focus-within:ring-2 ${
                    userFieldErrors.emailUsername
                      ? 'border-rose-400 bg-rose-50/40 focus-within:border-rose-500 focus-within:ring-rose-200'
                      : 'border-slate-300 focus-within:border-dgk-accent focus-within:ring-dgk-accent/20'
                  }`}
                >
                  <input
                    type="text"
                    value={userForm.emailUsername}
                    onChange={(e) => {
                      setUserForm((prev) => ({
                        ...prev,
                        emailUsername: extractCustomsUsername(e.target.value),
                      }))
                      if (!userTouched.emailUsername) {
                        setUserTouched((t) => ({ ...t, emailUsername: true }))
                      }
                    }}
                    onBlur={() => setUserTouched((t) => ({ ...t, emailUsername: true }))}
                    placeholder="orxan.memmedov"
                    className="w-full bg-transparent px-3.5 py-2 text-sm focus:outline-none"
                  />
                  <span className="flex shrink-0 items-center border-l border-slate-200 bg-slate-100 px-3 font-mono text-xs font-semibold text-slate-600">
                    {CUSTOMS_EMAIL_DOMAIN}
                  </span>
                </div>
                {userFieldErrors.emailUsername && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {userFieldErrors.emailUsername}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Struktur bölməsi <span className="font-bold text-rose-600">*</span>
                  </label>
                  <select
                    value={userForm.departmentId}
                    onChange={(e) => {
                      setUserForm((prev) => ({ ...prev, departmentId: e.target.value }))
                      setUserTouched((t) => ({ ...t, departmentId: true }))
                    }}
                    onBlur={() => setUserTouched((t) => ({ ...t, departmentId: true }))}
                    className={`w-full rounded-xl border bg-white px-3 py-2 text-sm focus:outline-none ${
                      userFieldErrors.departmentId
                        ? 'border-rose-400 bg-rose-50/40'
                        : 'border-slate-300 focus:border-dgk-accent'
                    }`}
                  >
                    <option value="">Bölmə seçin...</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  {userFieldErrors.departmentId && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {userFieldErrors.departmentId}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Rol <span className="font-bold text-rose-600">*</span>
                  </label>
                  <select
                    value={userForm.roleId}
                    onChange={(e) => {
                      setUserForm((prev) => ({ ...prev, roleId: e.target.value }))
                      setUserTouched((t) => ({ ...t, roleId: true }))
                    }}
                    onBlur={() => setUserTouched((t) => ({ ...t, roleId: true }))}
                    className={`w-full rounded-xl border bg-white px-3 py-2 text-sm focus:outline-none ${
                      userFieldErrors.roleId
                        ? 'border-rose-400 bg-rose-50/40'
                        : 'border-slate-300 focus:border-dgk-accent'
                    }`}
                  >
                    <option value="">Rol seçin...</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.displayName || r.name}
                      </option>
                    ))}
                  </select>
                  {userFieldErrors.roleId && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {userFieldErrors.roleId}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Vəzifə <span className="font-normal text-slate-400">(istəyə bağlı)</span>
                </label>
                <input
                  type="text"
                  value={userForm.position}
                  onChange={(e) => setUserForm((prev) => ({ ...prev, position: e.target.value }))}
                  placeholder="Məs: Baş Gömrük Müfəttişi"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  İlkin şifrə <span className="font-bold text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={userForm.password}
                    onChange={(e) => {
                      setUserForm((prev) => ({ ...prev, password: e.target.value }))
                      if (!userTouched.password) setUserTouched((t) => ({ ...t, password: true }))
                    }}
                    onBlur={() => setUserTouched((t) => ({ ...t, password: true }))}
                    placeholder="Məs: Customs@2026!"
                    className={`w-full rounded-xl border py-2 pr-10 pl-3.5 text-sm focus:outline-none ${
                      userFieldErrors.password
                        ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                        : 'border-slate-300 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Şifrəni gizlət' : 'Şifrəni göstər'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {userFieldErrors.password && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {userFieldErrors.password}
                  </p>
                )}

                {/* Live Password Strength Indicator */}
                <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">Şifrə təhlükəsizliyi</span>
                    <span className={`font-bold ${pwdEval.textColor}`}>
                      {pwdEval.strengthLabel}
                    </span>
                  </div>
                  <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full transition-all duration-300 ${pwdEval.strengthColor}`}
                      style={{ width: `${(pwdEval.passedCount / pwdEval.totalCount) * 100}%` }}
                    />
                  </div>
                  <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {pwdEval.results.map((rule) => (
                      <li
                        key={rule.id}
                        className={`flex items-center gap-1.5 text-[11px] ${
                          rule.passed ? 'font-medium text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        <Check
                          className={`h-3.5 w-3.5 shrink-0 ${
                            rule.passed ? 'text-emerald-600' : 'text-slate-300'
                          }`}
                        />
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={userSubmitting}
                  onClick={() => setUserModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Ləğv et
                </button>
                <button
                  type="submit"
                  disabled={userSubmitting}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  {userSubmitting ? 'Əlavə edilir...' : 'Əməkdaşı əlavə et'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL 4: EDIT EMPLOYEE ==================== */}
      {editingEmployee && (
        <EditEmployeeModal
          key={editingEmployee.id}
          employee={editingEmployee}
          departments={departments}
          roles={roles}
          onClose={() => setEditingEmployee(null)}
          onSaved={async (message) => {
            const { deptsData } = await refreshDepartmentsAndRoles()
            if (selectedDept) {
              const updatedSelected = deptsData.find((d) => d.id === selectedDept.id)
              if (updatedSelected) setSelectedDept(updatedSelected)
              await refreshSelectedDeptMembers(selectedDept.id)
              setModalFeedback({ type: 'success', text: message })
            }
            setPageFeedback({ type: 'success', text: message })
          }}
        />
      )}
    </div>
  )
}
