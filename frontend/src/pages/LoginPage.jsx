import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import DgkBrandHeader from '../components/DgkBrandHeader'
import { useAuth } from '../context/useAuth'

const CURRENT_YEAR = new Date().getFullYear()
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@customs.gov.az', password: 'Admin@2026!', dept: 'DGK-IT' },
  { role: 'Rəhbərlik', email: 'rehber@customs.gov.az', password: 'Rehber@2026!', dept: 'DGK-RH' },
  { role: 'Kargüzar', email: 'karguzar@customs.gov.az', password: 'Karguzar@2026!', dept: 'DGK-KG' },
  { role: 'İcraçı', email: 'icraci@customs.gov.az', password: 'Icraci@2026!', dept: 'DGK-GM' },
]

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/dashboard'
  const registrationSuccess = location.state?.registrationSuccess || ''
  const initialEmail = location.state?.registeredEmail || ''

  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState({ email: false, password: false })
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const fieldErrors = useMemo(() => {
    const errs = {}
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      errs.email = 'E-poçt ünvanı daxil edilməlidir.'
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errs.email = 'Düzgün e-poçt ünvanı daxil edin (məs: ad.soyad@customs.gov.az).'
    }

    if (!password) {
      errs.password = 'Şifrə daxil edilməlidir.'
    }
    return errs
  }, [email, password])

  const showError = (field) => Boolean(touched[field] && fieldErrors[field])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched({ email: true, password: true })
    setError('')

    if (fieldErrors.email || fieldErrors.password) {
      return
    }

    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const apiMessage = err.response?.data?.message
      if (apiMessage) {
        setError(apiMessage)
      } else if (!err.response) {
        setError('API serverinə qoşulmaq mümkün olmadı. Backend servisinin işlədiyini yoxlayın.')
      } else {
        setError('Giriş zamanı gözlənilməz xəta baş verdi.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemoAccount = (account) => {
    setEmail(account.email)
    setPassword(account.password)
    setTouched({ email: false, password: false })
    setError('')
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Institutional Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-dgk-navy p-10 text-white lg:col-span-5 lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(200,162,74,0.18),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(29,78,137,0.35),transparent_55%)]" />

        <div className="relative z-10">
          <div className="mb-8 flex h-1 w-24 overflow-hidden rounded-full">
            <div className="flex-1 bg-[#0092bc]" />
            <div className="flex-1 bg-[#e4002b]" />
            <div className="flex-1 bg-[#00af66]" />
          </div>
          <DgkBrandHeader dark />
        </div>

        <div className="relative z-10 my-auto space-y-6">
          <h2 className="text-3xl font-bold leading-snug tracking-tight">
            Rəsmi sənədlərin vahid, təhlükəsiz və çevik elektron dövriyyəsi
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Azərbaycan Respublikası Dövlət Gömrük Komitəsinin struktur bölmələri arasında sənəd
            qeydiyyatı, dərkənar, icra nəzarəti və arxivləşdirmə proseslərini mərkəzləşdirilmiş
            şəkildə idarə edin.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-dgk-gold" />
              <div>
                <p className="text-sm font-semibold text-white">Rol əsaslı giriş nəzarəti</p>
                <p className="text-xs text-slate-300">
                  Admin, Rəhbərlik, Kargüzar və İcraçı rolları üzrə səlahiyyət bölgüsü.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-dgk-gold" />
              <div>
                <p className="text-sm font-semibold text-white">JWT və BCrypt təhlükəsizliyi</p>
                <p className="text-xs text-slate-300">
                  Güclü şifrə siyasəti, kriptoqrafik hash-ləmə və qorunan API sessiyaları.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          © {CURRENT_YEAR} Azərbaycan Respublikası Dövlət Gömrük Komitəsi • ESD MVP
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <DgkBrandHeader />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-dgk-navy">Sistemə giriş</h2>
              <p className="mt-1 text-sm text-slate-500">
                Xidməti e-poçt ünvanınız və şifrənizlə ESD portalına daxil olun.
              </p>
            </div>

            {registrationSuccess && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
                <span>{registrationSuccess}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className={`mb-1.5 block text-sm font-medium ${
                    showError('email') ? 'text-rose-700' : 'text-slate-700'
                  }`}
                >
                  E-poçt ünvanı
                  <span
                    className={`ml-0.5 inline-block font-bold transition-transform ${
                      showError('email') ? 'scale-125 text-rose-600' : 'text-rose-500'
                    }`}
                  >
                    *
                  </span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onBlur={() => setTouched((p) => ({ ...p, email: true }))}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      setTouched((p) => ({ ...p, email: true }))
                    }}
                    placeholder="ad.soyad@customs.gov.az"
                    className={`w-full rounded-xl border bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none ${
                      showError('email')
                        ? 'border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-dgk-accent focus:ring-dgk-accent/20'
                    }`}
                  />
                </div>
                {showError('email') && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className={`mb-1.5 block text-sm font-medium ${
                    showError('password') ? 'text-rose-700' : 'text-slate-700'
                  }`}
                >
                  Şifrə
                  <span
                    className={`ml-0.5 inline-block font-bold transition-transform ${
                      showError('password') ? 'scale-125 text-rose-600' : 'text-rose-500'
                    }`}
                  >
                    *
                  </span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onBlur={() => setTouched((p) => ({ ...p, password: true }))}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setTouched((p) => ({ ...p, password: true }))
                    }}
                    placeholder="Şifrənizi daxil edin"
                    className={`w-full rounded-xl border bg-white py-2.5 pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none ${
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
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-dgk-blue focus:ring-2 focus:ring-dgk-navy/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogIn className="h-4.5 w-4.5" />
                {submitting ? 'Yoxlanılır...' : 'Daxil ol'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              Hesabınız yoxdur?{' '}
              <Link
                to="/register"
                className="font-semibold text-dgk-accent hover:text-dgk-navy hover:underline"
              >
                Yeni qeydiyyat
              </Link>
            </p>
          </div>

          {/* Demo Test Accounts Quick-Fill */}
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Test istifadəçiləri (sürətli doldurma)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemoAccount(acc)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-dgk-accent/50 hover:bg-sky-50/60"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-dgk-navy">{acc.role}</span>
                    <span className="text-[10px] font-medium text-slate-500">{acc.dept}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{acc.email}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
