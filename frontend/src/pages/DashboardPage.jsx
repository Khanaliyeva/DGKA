import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Building2,
  CheckCircle2,
  FilePlus2,
  FileText,
  Gauge,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { getDashboardAnalytics } from '../api/admin'
import { useAuth } from '../context/useAuth'
import { PRIORITY_BADGE_STYLES, STATUS_BADGE_STYLES } from '../utils/documentBadges'

const STATUS_BAR_COLORS = {
  Qaralama: 'bg-slate-400',
  Razılaşdırmada: 'bg-amber-500',
  İcrada: 'bg-sky-500',
  Təsdiqlənmiş: 'bg-emerald-600',
  'Təsdiqləndi / İmzalandı': 'bg-emerald-700',
  Arxiv: 'bg-indigo-500',
}

export default function DashboardPage() {
  const { user, hasPermission } = useAuth()
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getDashboardAnalytics()
      .then((data) => {
        if (active) setAnalytics(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.message ||
              'Analitika və idarə paneli məlumatları yüklənərkən xəta baş verdi.'
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const kpiCards = [
    {
      label: 'Ümumi sənədlər',
      value: analytics?.totalDocuments ?? '—',
      sub: `${analytics?.inProgressDocuments ?? 0} icrada • ${analytics?.pendingApprovalDocuments ?? 0} razılaşdırmada`,
      icon: FileText,
      color: 'bg-dgk-navy/10 text-dgk-navy',
    },
    {
      label: 'Gecikən tapşırıqlar',
      value: analytics?.overdueTasks ?? '—',
      sub: `${analytics?.dueSoonTasks ?? 0} müddəti yaxınlaşan • Cəmi ${analytics?.totalTasks ?? 0}`,
      icon: AlertTriangle,
      color:
        (analytics?.overdueTasks ?? 0) > 0
          ? 'bg-rose-100 text-rose-700'
          : 'bg-emerald-100 text-emerald-700',
      highlightDanger: (analytics?.overdueTasks ?? 0) > 0,
    },
    {
      label: 'Orta dövriyyə sürəti',
      value: analytics ? `${analytics.averageTurnaroundDays} gün` : '—',
      sub: `Vaxtında icra: ${analytics?.onTimeCompletionRate ?? 100}%`,
      icon: Gauge,
      color: 'bg-sky-100 text-sky-700',
    },
    {
      label: 'Elektron Arxiv',
      value: analytics?.archivedDocuments ?? '—',
      sub: `${analytics?.approvedDocuments ?? 0} təsdiqlənmiş • ${analytics?.totalDepartments ?? 0} bölmə`,
      icon: Archive,
      color: 'bg-indigo-100 text-indigo-700',
    },
  ]

  const maxDeptLoad = Math.max(
    1,
    ...(analytics?.departmentWorkloads || []).map(
      (d) => d.sentDocuments + d.receivedDocuments + d.activeTasks
    )
  )

  const maxMonthlyCount = Math.max(
    1,
    ...(analytics?.monthlyVelocity || []).map((m) => m.registeredCount)
  )

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-dgk-navy p-5 text-white shadow-sm sm:p-6">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_right,rgba(200,162,74,0.22),transparent_45%)]" />
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-semibold tracking-wider text-dgk-gold-light uppercase">
              Azərbaycan Respublikası Dövlət Gömrük Komitəsi • {user?.departmentCode}
            </p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">{user?.fullName}</h1>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              {user?.departmentName} • {user?.position || user?.roleDisplayName}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {hasPermission('Create') && (
              <Link
                to="/documents/new"
                className="inline-flex items-center gap-2 rounded-xl bg-dgk-gold px-4 py-2.5 text-sm font-bold text-dgk-navy shadow-xs transition hover:bg-dgk-gold-light"
              >
                <FilePlus2 className="h-4.5 w-4.5" />
                Yeni sənəd yarat
              </Link>
            )}
            <div className="inline-flex items-center gap-2 rounded-xl border border-dgk-gold/40 bg-white/10 px-4 py-2.5 text-sm font-medium text-white">
              <ShieldCheck className="h-4.5 w-4.5 text-dgk-gold" />
              <span>Aktiv rol: {user?.role}</span>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((stat) => {
          const Icon = stat.icon
          return (
            <div
              key={stat.label}
              className={`rounded-2xl border bg-white p-5 shadow-xs ${
                stat.highlightDanger ? 'border-rose-300 ring-1 ring-rose-100' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">{stat.label}</p>
                <div className={`rounded-xl p-2.5 ${stat.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-slate-900">
                {loading ? '...' : stat.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{stat.sub}</p>
            </div>
          )
        })}
      </div>

      {/* Analytics Row: Status Distribution + Document Types & Velocity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Status Distribution */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
                <BarChart3 className="h-4.5 w-4.5 text-dgk-gold" />
                Sənəd Statusları üzrə Bölgü
              </h3>
              <p className="text-xs text-slate-500">Bütün qeydiyyatlı sənədlərin cari mərhələsi</p>
            </div>
            <Link to="/documents" className="text-xs font-semibold text-dgk-accent hover:underline">
              Reyestr →
            </Link>
          </div>

          {/* Stacked progress strip */}
          <div className="mb-4 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
            {(analytics?.statusBreakdown || []).map((item) =>
              item.count > 0 ? (
                <div
                  key={item.label}
                  className={STATUS_BAR_COLORS[item.label] || 'bg-slate-400'}
                  style={{ width: `${item.percentage}%` }}
                  title={`${item.label}: ${item.count} (${item.percentage}%)`}
                />
              ) : null
            )}
          </div>

          <div className="space-y-2.5">
            {(analytics?.statusBreakdown || []).map((item) => (
              <div key={item.label} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${STATUS_BAR_COLORS[item.label] || 'bg-slate-400'}`}
                  />
                  <span className="font-semibold text-slate-700">{item.label}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:block">
                    <div
                      className={`h-full rounded-full ${STATUS_BAR_COLORS[item.label] || 'bg-slate-400'}`}
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono font-bold text-dgk-navy">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly Velocity & Types */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
                <TrendingUp className="h-4.5 w-4.5 text-dgk-gold" />
                Sənəd Dövriyyəsi Dinamikası (Son 6 ay)
              </h3>
              <p className="text-xs text-slate-500">
                Qeydiyyat sayı və təsdiqlənmiş/arxivləşmiş sənədlər
              </p>
            </div>
          </div>

          <div className="grid grid-cols-6 items-end gap-2 pt-3" style={{ minHeight: '140px' }}>
            {(analytics?.monthlyVelocity || []).map((m) => {
              const totalH = Math.max(8, Math.round((m.registeredCount / maxMonthlyCount) * 100))
              const doneH =
                m.registeredCount > 0
                  ? Math.round((m.approvedOrArchivedCount / m.registeredCount) * totalH)
                  : 0
              return (
                <div key={m.monthLabel} className="flex flex-col items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-dgk-navy">
                    {m.registeredCount}
                  </span>
                  <div className="relative flex h-24 w-full max-w-[38px] items-end overflow-hidden rounded-t-lg bg-slate-100">
                    <div
                      className="w-full rounded-t-lg bg-dgk-accent/35 transition-all"
                      style={{ height: `${totalH}%` }}
                    />
                    <div
                      className="absolute bottom-0 left-0 w-full rounded-t-lg bg-dgk-navy transition-all"
                      style={{ height: `${doneH}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-500">
                    {m.monthLabel.split(' ')[0]}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Document Types compact chips */}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {(analytics?.typeBreakdown || []).map((t) => (
              <span
                key={t.label}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
              >
                {t.label}: <strong className="text-dgk-navy">{t.count}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Department Workload Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
              <Building2 className="h-4.5 w-4.5 text-dgk-gold" />
              Şöbələr üzrə Sənəd və Tapşırıq Yükü
            </h3>
            <p className="text-xs text-slate-500">
              DGK struktur bölmələrinin göndərdiyi, qəbul etdiyi sənədlər və icra yükü
            </p>
          </div>
          <Link to="/tasks" className="text-xs font-semibold text-dgk-accent hover:underline">
            Tapşırıqlar →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 uppercase">
              <tr>
                <th className="py-2.5 pl-3 pr-2">Struktur bölməsi</th>
                <th className="px-2 py-2.5 text-center">Göndərilən</th>
                <th className="px-2 py-2.5 text-center">Qəbul edilən</th>
                <th className="px-2 py-2.5 text-center">Aktiv tapşırıq</th>
                <th className="px-2 py-2.5 text-center">Gecikən</th>
                <th className="px-2 py-2.5 text-center">Tamamlanan</th>
                <th className="py-2.5 pl-2 pr-3">Ümumi yük</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(analytics?.departmentWorkloads || []).map((dept) => {
                const totalLoad = dept.sentDocuments + dept.receivedDocuments + dept.activeTasks
                const barWidth = Math.round((totalLoad / maxDeptLoad) * 100)
                return (
                  <tr key={dept.departmentId} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pl-3 pr-2">
                      <span className="mr-2 rounded bg-dgk-navy/10 px-1.5 py-0.5 font-mono font-bold text-dgk-navy">
                        {dept.departmentCode}
                      </span>
                      <span className="font-semibold text-slate-800">{dept.departmentName}</span>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-semibold text-slate-700">
                      {dept.sentDocuments}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-semibold text-slate-700">
                      {dept.receivedDocuments}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-semibold text-sky-700">
                      {dept.activeTasks}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {dept.overdueTasks > 0 ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 font-mono font-bold text-rose-700">
                          {dept.overdueTasks}
                        </span>
                      ) : (
                        <span className="font-mono text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-semibold text-emerald-700">
                      {dept.completedTasks}
                    </td>
                    <td className="w-36 py-2.5 pl-2 pr-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-dgk-navy"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Recent Documents + Role Permissions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-dgk-navy">Son qeydiyyata alınan sənədlər</h3>
              <p className="text-xs text-slate-500">
                Sənəd kartını, marşrutunu, QR kodunu və versiyalarını açmaq üçün klikləyin
              </p>
            </div>
            <Link to="/documents" className="text-xs font-semibold text-dgk-accent hover:underline">
              Hamısına bax →
            </Link>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">Məlumatlar yüklənir...</div>
          ) : analytics?.recentDocuments?.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-2.5 pr-3">Qeyd №</th>
                    <th className="px-3 py-2.5">Mövzu</th>
                    <th className="px-3 py-2.5">Vaciblik</th>
                    <th className="py-2.5 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.recentDocuments.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-dgk-navy">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="hover:text-dgk-accent hover:underline"
                        >
                          {doc.registrationNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="font-medium text-slate-800 hover:text-dgk-accent"
                        >
                          {doc.title}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {doc.senderDepartment} → {doc.receiverDepartment}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            PRIORITY_BADGE_STYLES[doc.priority] || 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {doc.priority}
                        </span>
                      </td>
                      <td className="py-3 pl-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            STATUS_BADGE_STYLES[doc.status] ||
                            'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {doc.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 py-10 text-center text-sm text-slate-500">
              Hazırda qeydiyyata alınmış sənəd yoxdur.
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-bold text-dgk-navy">Rol səlahiyyətləri</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            <strong>{user?.role}</strong> ({user?.roleDisplayName}) üçün aktiv hüquqlar
          </p>

          <ul className="mt-4 space-y-2.5">
            {(analytics?.rolePermissions || []).map((perm, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{perm}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
            {(user?.permissions || []).map((p) => (
              <span
                key={p}
                className="rounded-md bg-dgk-navy/10 px-2 py-0.5 font-mono text-[10px] font-bold text-dgk-navy"
              >
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
