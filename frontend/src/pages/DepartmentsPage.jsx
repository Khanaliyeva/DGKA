import { useEffect, useState } from 'react'
import { Building2, Search, Users } from 'lucide-react'
import api from '../api/axios'

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .get('/departments')
      .then(({ data }) => {
        if (active) setDepartments(data)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const filtered = departments.filter(
    (d) =>
      d.name.toLowerCase().includes(query.toLowerCase()) ||
      d.code.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-dgk-navy">DGK Struktur Bölmələri</h1>
          <p className="text-sm text-slate-500">
            Elektron sənəd dövrüyyəsinə qoşulmuş aktiv idarə və baş idarələr
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Kod və ya ad üzrə axtar..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-4 pl-10 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Struktur bölmələri yüklənir...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((dept) => (
            <div
              key={dept.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-dgk-accent/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-dgk-navy/10 text-dgk-navy">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="inline-block rounded-md bg-dgk-gold/20 px-2 py-0.5 font-mono text-xs font-bold text-dgk-navy">
                      {dept.code}
                    </span>
                    <h3 className="mt-1 text-sm font-bold text-slate-900">{dept.name}</h3>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  <Users className="h-3.5 w-3.5" />
                  {dept.userCount}
                </span>
              </div>
              {dept.description && (
                <p className="mt-3 text-xs leading-relaxed text-slate-500">{dept.description}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
