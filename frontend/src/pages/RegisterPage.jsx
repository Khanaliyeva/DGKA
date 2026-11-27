import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react'
import api from '../api/axios'
import DgkBrandHeader from '../components/DgkBrandHeader'
import PasswordStrengthIndicator from '../components/PasswordStrengthIndicator'
import { useAuth } from '../context/useAuth'
import { evaluatePassword } from '../utils/passwordPolicy'

const CUSTOMS_DOMAIN = '@customs.gov.az'
const LOCAL_PART_REGEX = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/i

const FALLBACK_DEPARTMENTS = [
  { id: 1, code: 'DGK-RH', name: 'Rəhbərlik və Katiblik' },
  { id: 2, code: 'DGK-KG', name: 'Ümumi işlər və Kargüzarlıq İdarəsi' },
  { id: 3, code: 'DGK-GM', name: 'Gömrük Nəzarətinin Təşkili Baş İdarəsi' },
  { id: 4, code: 'DGK-TF', name: 'Tarif və Gömrük Dəyəri Baş İdarəsi' },
  { id: 5, code: 'DGK-HT', name: 'Hüquq və Təhqiqat Baş İdarəsi' },
  { id: 6, code: 'DGK-IT', name: 'İnformasiya Texnologiyaları və Rəqəmsallaşma Baş İdarəsi' },
  { id: 7, code: 'DGK-BG', name: 'Bakı Baş Gömrük İdarəsi' },
  { id: 8, code: 'DGK-HG', name: 'Hava Nəqliyyatında Baş Gömrük İdarəsi' },
]

function normalizeEmailUsername(raw) {
  const trimmed = raw.replace(/\s+/g, '')
  const atIndex = trimmed.indexOf('@')
  return atIndex >= 0 ? trimmed.slice(0, atIndex) : trimmed
}

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [departments, setDepartments] = useState(FALLBACK_DEPARTMENTS)
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    fatherName: '',
    emailLocal: '',
    position: '',
    phoneNumber: '',
    departmentId: '3',
    password: '',
    confirmPassword: '',
  })

  const [touched, setTouched] = useState({
    firstName: false,
    lastName: false,
    emailLocal: false,
    departmentId: false,
    password: false,
    confirmPassword: false,
  })

  const [domainHint, setDomainHint] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [errorList, setErrorList] = useState([])
  const [isEmailConflict, setIsEmailConflict] = useState(false)

  useEffect(() => {
    let active = true
    api
      .get('/departments')
      .then(({ data }) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setDepartments(data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const passwordEvaluation = useMemo(() => evaluatePassword(form.password), [form.password])

  const fieldErrors = useMemo(() => {
    const errs = {}
    const first = form.firstName.trim()
    const last = form.lastName.trim()
    const local = form.emailLocal.trim()

    if (!first) {
      errs.firstName = 'Ad daxil edilməlidir.'
    } else if (first.length < 2) {
      errs.firstName = 'Ad ən azı 2 simvol olmalıdır.'
    }

    if (!last) {
      errs.lastName = 'Soyad daxil edilməlidir.'
    } else if (last.length < 2) {
      errs.lastName = 'Soyad ən azı 2 simvol olmalıdır.'
    }

    if (!local) {
      errs.emailLocal = 'Xidməti e-poçt istifadəçi adı daxil edilməlidir.'
    } else if (local.length < 2) {
      errs.emailLocal = 'İstifadəçi adı ən azı 2 simvol olmalıdır.'
    } else if (local.includes('..') || !LOCAL_PART_REGEX.test(local)) {
      errs.emailLocal =
        'Yalnız latın hərfləri, rəqəmlər, nöqtə (.), alt xətt (_) və tire (-) istifadə oluna bilər.'
    }

    if (!form.departmentId || Number(form.departmentId) <= 0) {
      errs.departmentId = 'DGK struktur bölməsi seçilməlidir.'
    }

    if (!form.password) {
      errs.password = 'Şifrə daxil edilməlidir.'
    } else if (!passwordEvaluation.isValid) {
      errs.password = 'Şifrə aşağıdakı bütün təhlükəsizlik tələblərinə cavab verməlidir.'
    }

    if (!form.confirmPassword) {
      errs.confirmPassword = 'Şifrənin təkrarı daxil edilməlidir.'
    } else if (form.password !== form.confirmPassword) {
      errs.confirmPassword = 'Daxil edilən şifrələr uyğun gəlmir.'
    }

    return errs
  }, [form, passwordEvaluation.isValid])

  const fullEmail = form.emailLocal.trim()
    ? `${form.emailLocal.trim().toLowerCase()}${CUSTOMS_DOMAIN}`
    : ''

  const passwordsMatch =
    form.confirmPassword.length > 0 && form.password === form.confirmPassword

  const hasAnyError = Object.keys(fieldErrors).length > 0

  const markTouched = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }))
  }

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }))
    setTouched((prev) => ({ ...prev, [field]: true }))
  }

  const handleEmailLocalChange = (e) => {
    const raw = e.target.value
    const hadAt = raw.includes('@')
    const normalized = normalizeEmailUsername(raw)
    setForm((prev) => ({ ...prev, emailLocal: normalized }))
    setTouched((prev) => ({ ...prev, emailLocal: true }))
    setIsEmailConflict(false)
    if (hadAt) {
      setDomainHint(`Domen avtomatik "${CUSTOMS_DOMAIN}" olaraq əlavə edilir.`)
    } else {
      setDomainHint('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched({
      firstName: true,
      lastName: true,
      emailLocal: true,
      departmentId: true,
      password: true,
      confirmPassword: true,
    })
    setError('')
    setErrorList([])
    setIsEmailConflict(false)

    if (hasAnyError) {
      setError('Zəhmət olmasa işarələnmiş məcburi sahələri düzgün doldurun.')
      return
    }

    setSubmitting(true)
    try {
      await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        fatherName: form.fatherName.trim() || null,
        email: fullEmail,
        position: form.position.trim() || null,
        phoneNumber: form.phoneNumber.trim() || null,
        departmentId: Number(form.departmentId),
        password: form.password,
        confirmPassword: form.confirmPassword,
      })

      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: fullEmail,
          registrationSuccess: `Qeydiyyat uğurla tamamlandı! Hesabınız (${fullEmail}) yaradıldı. İndi şifrənizlə sistemə daxil ola bilərsiniz.`,
        },
      })
    } catch (err) {
      const status = err.response?.status
      const data = err.response?.data

      if (status === 409) {
        setIsEmailConflict(true)
        setError(
          data?.message ||
            'Bu e-poçt ünvanı artıq qeydiyyatdan keçib. Zəhmət olmasa fərqli istifadəçi adı seçin.'
        )
      } else if (data?.message) {
        setError(data.message)
        if (Array.isArray(data.errors) && data.errors.length > 0) {
          setErrorList(data.errors)
        }
      } else if (!err.response) {
        setError('API serverinə qoşulmaq mümkün olmadı. Backend servisinin işlədiyini yoxlayın.')
      } else {
        setError('Qeydiyyat zamanı gözlənilməz xəta baş verdi.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const showError = (field) => Boolean(touched[field] && fieldErrors[field])

  const renderRequiredStar = (field) => (
    <span
      className={`ml-0.5 inline-block font-bold transition-transform ${
        showError(field) ? 'scale-125 text-rose-600' : 'text-rose-500'
      }`}
      aria-hidden="true"
    >
      *
    </span>
  )

  return (
    <div className="min-h-screen bg-[#f4f7fa] px-4 py-8 sm:px-6 lg:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <DgkBrandHeader />
          <Link
            to="/login"
            className="text-sm font-semibold text-dgk-accent hover:text-dgk-navy hover:underline"
          >
            Artıq hesabınız var? Daxil olun →
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex h-1 w-full">
            <div className="flex-1 bg-[#0092bc]" />
            <div className="flex-1 bg-[#e4002b]" />
            <div className="flex-1 bg-[#00af66]" />
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-dgk-navy">Yeni əməkdaş qeydiyyatı</h2>
              <p className="mt-1 text-sm text-slate-500">
                Yeni qeydiyyatdan keçən əməkdaşlara ilkin olaraq <strong>İcraçı</strong> rolu
                təyin edilir. Qeydiyyatdan sonra giriş səhifəsinə yönləndiriləcəksiniz.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
                  <div className="flex-1">
                    <p className="font-semibold">{error}</p>
                    {isEmailConflict && (
                      <p className="mt-1 text-xs text-rose-700">
                        Bu hesab sizə məxsusdursa,{' '}
                        <Link to="/login" className="font-semibold underline">
                          giriş səhifəsinə keçid edin
                        </Link>
                        .
                      </p>
                    )}
                    {errorList.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
                        {errorList.map((msg, idx) => (
                          <li key={idx}>{msg}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="space-y-5">
              {/* Name row */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="firstName"
                    className={`mb-1.5 block text-sm font-medium ${
                      showError('firstName') ? 'text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    Ad{renderRequiredStar('firstName')}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="firstName"
                      type="text"
                      value={form.firstName}
                      onBlur={() => markTouched('firstName')}
                      onChange={handleChange('firstName')}
                      placeholder="Məs: Orxan"
                      className={`w-full rounded-xl border py-2.5 pr-3 pl-9 text-sm focus:ring-2 focus:outline-none ${
                        showError('firstName')
                          ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
                          : 'border-slate-300 focus:border-dgk-accent focus:ring-dgk-accent/20'
                      }`}
                    />
                  </div>
                  {showError('firstName') && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.firstName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="lastName"
                    className={`mb-1.5 block text-sm font-medium ${
                      showError('lastName') ? 'text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    Soyad{renderRequiredStar('lastName')}
                  </label>
                  <input
                    id="lastName"
                    type="text"
                    value={form.lastName}
                    onBlur={() => markTouched('lastName')}
                    onChange={handleChange('lastName')}
                    placeholder="Məs: Rəhimov"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:ring-2 focus:outline-none ${
                      showError('lastName')
                        ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-dgk-accent focus:ring-dgk-accent/20'
                    }`}
                  />
                  {showError('lastName') && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.lastName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="fatherName" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Ata adı
                  </label>
                  <input
                    id="fatherName"
                    type="text"
                    value={form.fatherName}
                    onChange={handleChange('fatherName')}
                    placeholder="Məs: Elşən"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                  />
                </div>
              </div>

              {/* Email with fixed @customs.gov.az domain & Department */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-email-local"
                    className={`mb-1.5 block text-sm font-medium ${
                      showError('emailLocal') || isEmailConflict ? 'text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    Xidməti e-poçt ünvanı{renderRequiredStar('emailLocal')}
                  </label>
                  <div
                    className={`flex overflow-hidden rounded-xl border bg-white focus-within:ring-2 ${
                      showError('emailLocal') || isEmailConflict
                        ? 'border-rose-400 bg-rose-50/30 focus-within:border-rose-500 focus-within:ring-rose-200'
                        : 'border-slate-300 focus-within:border-dgk-accent focus-within:ring-dgk-accent/20'
                    }`}
                  >
                    <div className="relative flex-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-email-local"
                        type="text"
                        autoComplete="username"
                        value={form.emailLocal}
                        onBlur={() => markTouched('emailLocal')}
                        onChange={handleEmailLocalChange}
                        placeholder="aynur.hesenova"
                        className="w-full bg-transparent py-2.5 pr-2 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    <span className="flex shrink-0 items-center border-l border-slate-200 bg-slate-100 px-2.5 font-mono text-xs font-semibold text-dgk-navy select-none">
                      {CUSTOMS_DOMAIN}
                    </span>
                  </div>

                  {showError('emailLocal') ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {fieldErrors.emailLocal}
                    </p>
                  ) : fullEmail ? (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tam ünvan: <strong className="font-mono text-dgk-navy">{fullEmail}</strong>
                      {domainHint ? ` • ${domainHint}` : ''}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Yalnız istifadəçi adını yazın (domen avtomatik əlavə olunur).
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="departmentId"
                    className={`mb-1.5 block text-sm font-medium ${
                      showError('departmentId') ? 'text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    DGK Struktur bölməsi{renderRequiredStar('departmentId')}
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <select
                      id="departmentId"
                      value={form.departmentId}
                      onBlur={() => markTouched('departmentId')}
                      onChange={handleChange('departmentId')}
                      className={`w-full appearance-none rounded-xl border bg-white py-2.5 pr-8 pl-10 text-sm text-slate-900 focus:ring-2 focus:outline-none ${
                        showError('departmentId')
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                          : 'border-slate-300 focus:border-dgk-accent focus:ring-dgk-accent/20'
                      }`}
                    >
                      <option value="">Struktur bölməsi seçin...</option>
                      {departments.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.code} — {dept.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {showError('departmentId') && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {fieldErrors.departmentId}
                    </p>
                  )}
                </div>
              </div>

              {/* Position & Phone */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="position" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Vəzifə
                  </label>
                  <div className="relative">
                    <Briefcase className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="position"
                      type="text"
                      value={form.position}
                      onChange={handleChange('position')}
                      placeholder="Məs: Gömrük müfəttişi"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-10 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="phoneNumber" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Əlaqə telefonu
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="phoneNumber"
                      type="tel"
                      value={form.phoneNumber}
                      onChange={handleChange('phoneNumber')}
                      placeholder="+994 12 404 XX XX"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-10 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Password + Live Policy Checklist */}
              <div>
                <label
                  htmlFor="reg-password"
                  className={`mb-1.5 block text-sm font-medium ${
                    showError('password') ? 'text-rose-700' : 'text-slate-700'
                  }`}
                >
                  Şifrə{renderRequiredStar('password')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.password}
                    onBlur={() => markTouched('password')}
                    onChange={handleChange('password')}
                    placeholder="Güclü şifrə təyin edin"
                    className={`w-full rounded-xl border py-2.5 pr-11 pl-10 text-sm focus:ring-2 focus:outline-none ${
                      showError('password')
                        ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-dgk-accent focus:ring-dgk-accent/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Şifrəni gizlət' : 'Şifrəni göstər'}
                  >
                    {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                </div>

                {showError('password') && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.password}</p>
                )}

                <PasswordStrengthIndicator password={form.password} />
              </div>

              {/* Confirm password */}
              <div>
                <label
                  htmlFor="confirmPassword"
                  className={`mb-1.5 block text-sm font-medium ${
                    showError('confirmPassword') ? 'text-rose-700' : 'text-slate-700'
                  }`}
                >
                  Şifrənin təkrarı{renderRequiredStar('confirmPassword')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onBlur={() => markTouched('confirmPassword')}
                    onChange={handleChange('confirmPassword')}
                    placeholder="Şifrəni yenidən daxil edin"
                    className={`w-full rounded-xl border py-2.5 pr-11 pl-10 text-sm focus:ring-2 focus:outline-none ${
                      showError('confirmPassword')
                        ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
                        : passwordsMatch
                          ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-200'
                          : 'border-slate-300 focus:border-dgk-accent focus:ring-dgk-accent/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showConfirmPassword ? 'Şifrəni gizlət' : 'Şifrəni göstər'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4.5 w-4.5" />
                    ) : (
                      <Eye className="h-4.5 w-4.5" />
                    )}
                  </button>
                </div>

                {showError('confirmPassword') && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                    <XCircle className="h-3.5 w-3.5" />
                    {fieldErrors.confirmPassword}
                  </p>
                )}
                {passwordsMatch && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Şifrələr uyğundur.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-dgk-navy px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-dgk-blue focus:ring-2 focus:ring-dgk-navy/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UserPlus className="h-4.5 w-4.5" />
                {submitting ? 'Qeydiyyat aparılır...' : 'Qeydiyyatdan keç'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
