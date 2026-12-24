import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Archive,
  Building2,
  ClipboardCheck,
  FileInput,
  FileOutput,
  FilePlus2,
  FileStack,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react'
import DgkBrandHeader from '../components/DgkBrandHeader'
import NotificationBell from '../components/NotificationBell'
import { useAuth } from '../context/useAuth'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'İdarə Paneli', icon: LayoutDashboard, end: true, permission: null },
  { to: '/documents', label: 'Bütün sənədlər', icon: FileStack, end: true, permission: 'Read' },
  { to: '/documents/new', label: 'Yeni sənəd yarat', icon: FilePlus2, end: true, permission: 'Create' },
  { to: '/documents/incoming', label: 'Daxil olan sənədlər', icon: FileInput, end: true, permission: 'Read' },
  { to: '/documents/outgoing', label: 'Çıxan sənədlər', icon: FileOutput, end: true, permission: 'Read' },
  { to: '/documents/internal', label: 'Daxili sənədlər', icon: FileText, end: true, permission: 'Read' },
  { to: '/tasks', label: 'Tapşırıqlar və İcra', icon: ClipboardCheck, end: true, permission: 'Read' },
  { to: '/archive', label: 'Elektron Arxiv', icon: Archive, end: true, permission: 'Read' },
  { to: '/audit-logs', label: 'Audit və Təhlükəsizlik', icon: History, end: true, permission: 'Read' },
  { to: '/departments', label: 'Struktur və Əməkdaşlar', icon: Building2, end: true, permission: 'Read' },
  { to: '/profile', label: 'İstifadəçi Profili', icon: UserCircle2, end: true, permission: null },
]

const ROLE_BADGE_STYLES = {
  Admin: 'bg-rose-100 text-rose-800 border-rose-200',
  Rəhbərlik: 'bg-amber-100 text-amber-800 border-amber-200',
  Kargüzar: 'bg-sky-100 text-sky-800 border-sky-200',
  İcraçı: 'bg-emerald-100 text-emerald-800 border-emerald-200',
}

export default function ProtectedLayout() {
  const { user, logout, isAdmin, hasPermission } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.permission || isAdmin || hasPermission(item.permission)
  )

  const activeNav =
    NAV_ITEMS.find((item) => location.pathname === item.to) ||
    (location.pathname.startsWith('/documents/') ? { label: 'Sənəd Kartı' } : null)

  const roleBadgeClass = isAdmin
    ? ROLE_BADGE_STYLES.Admin
    : ROLE_BADGE_STYLES[user?.role] || 'bg-slate-100 text-slate-700 border-slate-200'

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#f4f7fa]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (Fixed viewport height; User + Logout pinned with shrink-0 on every screen/tab) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-72 shrink-0 flex-col bg-dgk-navy text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-1 w-full shrink-0">
          <div className="flex-1 bg-[#0092bc]" />
          <div className="flex-1 bg-[#e4002b]" />
          <div className="flex-1 bg-[#00af66]" />
        </div>

        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-4">
          <DgkBrandHeader
            compact
            dark
            to="/dashboard"
            onClick={() => setSidebarOpen(false)}
          />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Menyunu bağla"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            ESD Modulları
          </p>
          {visibleNavItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-white/12 text-white shadow-xs ring-1 ring-dgk-gold/40'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0 text-dgk-gold-light" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-4">
          <div className="mb-3 rounded-xl bg-white/6 p-3">
            <div className="flex items-center gap-2 text-xs text-dgk-gold-light">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="font-semibold">JWT Qorunan Sessiya</span>
            </div>
            <p className="mt-1.5 truncate text-sm font-semibold text-white">{user?.fullName}</p>
            <p className="truncate text-xs text-slate-300">{user?.departmentName}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-100 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Sistemdən çıxış
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Menyunu aç"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-base font-bold text-dgk-navy sm:text-lg">
                {activeNav?.label || 'ESD Portalı'}
              </h2>
              <p className="hidden text-xs text-slate-500 sm:block">
                Dövlət Gömrük Komitəsi • Elektron Sənəd Dövrüyyəsi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="hidden text-right md:block">
              <p className="text-sm font-semibold text-slate-800">{user?.fullName}</p>
              <p className="text-xs text-slate-500">
                {user?.departmentCode} — {user?.position || user?.roleDisplayName}
              </p>
            </div>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${roleBadgeClass}`}
            >
              {user?.role}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              title="Sistemdən çıxış"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
