import { Briefcase, Building2, Calendar, Mail, Phone, ShieldCheck, User } from 'lucide-react'
import { useAuth } from '../context/useAuth'

export default function ProfilePage() {
  const { user } = useAuth()

  const rows = [
    { icon: User, label: 'Tam ad', value: user?.fullName },
    { icon: Mail, label: 'Xidməti e-poçt', value: user?.email },
    { icon: ShieldCheck, label: 'Sistem rolu', value: `${user?.role} (${user?.roleDisplayName})` },
    { icon: Building2, label: 'Struktur bölməsi', value: `${user?.departmentCode} — ${user?.departmentName}` },
    { icon: Briefcase, label: 'Vəzifə', value: user?.position || 'Qeyd edilməyib' },
    { icon: Phone, label: 'Telefon', value: user?.phoneNumber || 'Qeyd edilməyib' },
    {
      icon: Calendar,
      label: 'Son giriş tarixi',
      value: user?.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString('az-AZ') : 'Hazırkı sessiya',
    },
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-dgk-navy text-lg font-bold text-dgk-gold">
            {user?.firstName?.[0]}
            {user?.lastName?.[0]}
          </div>
          <div>
            <h1 className="text-xl font-bold text-dgk-navy">{user?.fullName}</h1>
            <p className="text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {rows.map((item) => {
            const Icon = item.icon
            return (
              <div key={item.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
                  <Icon className="h-3.5 w-3.5 text-dgk-accent" />
                  {item.label}
                </dt>
                <dd className="mt-1.5 text-sm font-semibold text-slate-800">{item.value}</dd>
              </div>
            )
          })}
        </dl>
      </div>
    </div>
  )
}
