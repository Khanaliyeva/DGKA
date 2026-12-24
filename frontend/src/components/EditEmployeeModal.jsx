import { useState } from 'react'
import { AlertCircle, Check, Edit3, Eye, EyeOff, Save, X } from 'lucide-react'
import { updateAdminUser } from '../api/admin'
import { evaluatePassword } from '../utils/passwordPolicy'

const CUSTOMS_EMAIL_DOMAIN = '@customs.gov.az'

function extractCustomsUsername(rawValue = '') {
  const cleaned = String(rawValue).replace(/\s+/g, '')
  const atIndex = cleaned.indexOf('@')
  return atIndex >= 0 ? cleaned.slice(0, atIndex) : cleaned
}

export default function EditEmployeeModal({
  employee,
  departments,
  roles,
  onClose,
  onSaved,
}) {
  const isPrimaryAdmin =
    String(employee?.email || '').toLowerCase() === 'admin@customs.gov.az'

  const [form, setForm] = useState(() => ({
    firstName: employee?.firstName || '',
    lastName: employee?.lastName || '',
    fatherName: employee?.fatherName || '',
    emailUsername: extractCustomsUsername(employee?.email || ''),
    password: '',
    departmentId: employee?.departmentId ? String(employee.departmentId) : '',
    roleId: employee?.roleId ? String(employee.roleId) : '',
    position: employee?.position || '',
    phoneNumber: employee?.phoneNumber || '',
    isActive: employee?.isActive ?? true,
  }))
  const [touched, setTouched] = useState({
    firstName: false,
    lastName: false,
    emailUsername: false,
    departmentId: false,
    roleId: false,
    password: false,
  })
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [errorList, setErrorList] = useState([])

  if (!employee) return null

  const hasNewPassword = form.password.length > 0
  const pwdEval = evaluatePassword(form.password)

  const fieldErrors = {
    firstName: touched.firstName && !form.firstName.trim() ? 'Ad daxil edilməlidir.' : '',
    lastName: touched.lastName && !form.lastName.trim() ? 'Soyad daxil edilməlidir.' : '',
    emailUsername:
      touched.emailUsername && !form.emailUsername.trim()
        ? 'Xidməti e-poçt istifadəçi adı daxil edilməlidir.'
        : touched.emailUsername && !/^[a-zA-Z0-9._-]+$/.test(form.emailUsername.trim())
          ? 'İstifadəçi adında yalnız latın hərfləri, rəqəm, nöqtə (.), alt xətt (_) və tire (-) ola bilər.'
          : '',
    departmentId:
      touched.departmentId && !form.departmentId ? 'Struktur bölməsi seçilməlidir.' : '',
    roleId: touched.roleId && !form.roleId ? 'Rol seçilməlidir.' : '',
    password:
      touched.password && hasNewPassword && !pwdEval.isValid
        ? 'Yeni şifrə bütün təhlükəsizlik tələblərinə cavab verməlidir.'
        : '',
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched({
      firstName: true,
      lastName: true,
      emailUsername: true,
      departmentId: true,
      roleId: true,
      password: true,
    })
    setError('')
    setErrorList([])

    const username = form.emailUsername.trim().toLowerCase()
    const invalid =
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !username ||
      !/^[a-zA-Z0-9._-]+$/.test(username) ||
      !form.departmentId ||
      !form.roleId ||
      (hasNewPassword && !pwdEval.isValid)

    if (invalid) {
      setError('Zəhmət olmasa bütün məcburi (*) sahələri düzgün qaydada doldurun.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        fatherName: form.fatherName.trim(),
        email: `${username}${CUSTOMS_EMAIL_DOMAIN}`,
        password: hasNewPassword ? form.password : null,
        departmentId: Number(form.departmentId),
        roleId: Number(form.roleId),
        position: form.position.trim() || null,
        phoneNumber: form.phoneNumber.trim(),
        isActive: Boolean(form.isActive),
      }

      const res = await updateAdminUser(employee.id, payload)
      await onSaved?.(
        res?.message || `${form.firstName.trim()} ${form.lastName.trim()} məlumatları yeniləndi.`,
        res?.user
      )
      onClose?.()
    } catch (err) {
      const data = err.response?.data
      setError(data?.message || 'Əməkdaş məlumatları yenilənərkən xəta baş verdi.')
      if (Array.isArray(data?.errors)) {
        setErrorList(data.errors)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      onClick={() => !submitting && onClose?.()}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-dgk-navy text-white">
              <Edit3 className="h-4.5 w-4.5 text-dgk-gold" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Əməkdaş məlumatlarını redaktə et</h2>
              <p className="text-xs text-slate-500">
                {employee.fullName} ({employee.email})
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Bağla"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              {errorList.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                  {errorList.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* First / Last / Father Name */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Ad <span className="font-bold text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.firstName}
                onChange={(e) => {
                  setForm((p) => ({ ...p, firstName: e.target.value }))
                  if (!touched.firstName) setTouched((t) => ({ ...t, firstName: true }))
                }}
                onBlur={() => setTouched((t) => ({ ...t, firstName: true }))}
                className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                  fieldErrors.firstName
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20'
                }`}
              />
              {fieldErrors.firstName && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.firstName}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Soyad <span className="font-bold text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.lastName}
                onChange={(e) => {
                  setForm((p) => ({ ...p, lastName: e.target.value }))
                  if (!touched.lastName) setTouched((t) => ({ ...t, lastName: true }))
                }}
                onBlur={() => setTouched((t) => ({ ...t, lastName: true }))}
                className={`w-full rounded-xl border px-3 py-2 text-sm focus:outline-none ${
                  fieldErrors.lastName
                    ? 'border-rose-400 bg-rose-50/40'
                    : 'border-slate-300 focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20'
                }`}
              />
              {fieldErrors.lastName && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.lastName}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Ata adı <span className="font-normal text-slate-400">(ixtiyari)</span>
              </label>
              <input
                type="text"
                value={form.fatherName}
                onChange={(e) => setForm((p) => ({ ...p, fatherName: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Xidməti e-poçt <span className="font-bold text-rose-600">*</span>
            </label>
            <div
              className={`flex overflow-hidden rounded-xl border transition focus-within:ring-2 ${
                isPrimaryAdmin
                  ? 'border-slate-200 bg-slate-100'
                  : fieldErrors.emailUsername
                    ? 'border-rose-400 bg-rose-50/40 focus-within:border-rose-500 focus-within:ring-rose-200'
                    : 'border-slate-300 focus-within:border-dgk-accent focus-within:ring-dgk-accent/20'
              }`}
            >
              <input
                type="text"
                disabled={isPrimaryAdmin}
                value={form.emailUsername}
                onChange={(e) => {
                  setForm((p) => ({ ...p, emailUsername: extractCustomsUsername(e.target.value) }))
                  if (!touched.emailUsername) setTouched((t) => ({ ...t, emailUsername: true }))
                }}
                onBlur={() => setTouched((t) => ({ ...t, emailUsername: true }))}
                className="w-full bg-transparent px-3.5 py-2 text-sm focus:outline-none disabled:text-slate-500"
              />
              <span className="flex shrink-0 items-center border-l border-slate-200 bg-slate-100 px-3 font-mono text-xs font-semibold text-slate-600">
                {CUSTOMS_EMAIL_DOMAIN}
              </span>
            </div>
            {fieldErrors.emailUsername && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.emailUsername}</p>
            )}
          </div>

          {/* Department & Role */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Struktur bölməsi <span className="font-bold text-rose-600">*</span>
              </label>
              <select
                value={form.departmentId}
                onChange={(e) => {
                  setForm((p) => ({ ...p, departmentId: e.target.value }))
                  setTouched((t) => ({ ...t, departmentId: true }))
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none"
              >
                <option value="">— Seçin —</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              {fieldErrors.departmentId && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.departmentId}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Rol <span className="font-bold text-rose-600">*</span>
              </label>
              <select
                disabled={isPrimaryAdmin}
                value={form.roleId}
                onChange={(e) => {
                  setForm((p) => ({ ...p, roleId: e.target.value }))
                  setTouched((t) => ({ ...t, roleId: true }))
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dgk-accent focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">— Seçin —</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.displayName || r.name}
                  </option>
                ))}
              </select>
              {fieldErrors.roleId && (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.roleId}</p>
              )}
            </div>
          </div>

          {/* Position & Phone */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Vəzifə</label>
              <input
                type="text"
                value={form.position}
                onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))}
                placeholder="Məs: Baş Gömrük Müfəttişi"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Telefon nömrəsi
              </label>
              <input
                type="text"
                value={form.phoneNumber}
                onChange={(e) => setForm((p) => ({ ...p, phoneNumber: e.target.value }))}
                placeholder="+994 12 404 22 00"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Optional New Password */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Yeni şifrə{' '}
              <span className="font-normal text-slate-400">
                (boş buraxılsa mövcud şifrə dəyişməz)
              </span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => {
                  setForm((p) => ({ ...p, password: e.target.value }))
                  if (!touched.password) setTouched((t) => ({ ...t, password: true }))
                }}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                placeholder="Dəyişmək istəyirsinizsə yeni şifrə daxil edin..."
                className={`w-full rounded-xl border py-2 pr-10 pl-3.5 text-sm focus:outline-none ${
                  fieldErrors.password
                    ? 'border-rose-400 bg-rose-50/40'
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
            {fieldErrors.password && (
              <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.password}</p>
            )}

            {hasNewPassword && (
              <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-600">Şifrə təhlükəsizliyi</span>
                  <span className={`font-bold ${pwdEval.textColor}`}>{pwdEval.strengthLabel}</span>
                </div>
                <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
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
            )}
          </div>

          {/* Account Status */}
          <label
            className={`flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs font-semibold ${
              isPrimaryAdmin ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
            }`}
          >
            <div>
              <p className="text-slate-800">Hesab statusu</p>
              <p className="font-normal text-slate-500">
                Deaktiv edilmiş əməkdaş sistemə daxil ola bilməz
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={isPrimaryAdmin}
                checked={Boolean(form.isActive)}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="rounded accent-emerald-600"
              />
              <span className={form.isActive ? 'text-emerald-700' : 'text-rose-600'}>
                {form.isActive ? 'Aktiv' : 'Deaktiv'}
              </span>
            </div>
          </label>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-dgk-navy px-4 py-2 text-xs font-semibold text-white hover:bg-dgk-blue disabled:opacity-60"
            >
              <Save className="h-4 w-4 text-dgk-gold" />
              {submitting ? 'Yadda saxlanır...' : 'Yadda saxla'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
