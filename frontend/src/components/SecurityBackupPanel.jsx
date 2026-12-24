import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Lock,
  Save,
  Shield,
  Webhook,
  X,
} from 'lucide-react'
import { downloadDatabaseBackup, getSecurityPolicy, updateSecurityPolicy } from '../api/admin'
import { useAuth } from '../context/useAuth'

export default function SecurityBackupPanel() {
  const { isAdmin, hasPermission, refreshSecurityPolicy } = useAuth()
  const canManageSystem = isAdmin || hasPermission('ManageSystem')

  const [policy, setPolicy] = useState({
    restrictPrintCopyExport: false,
    watermarkEnabled: true,
  })
  const [loading, setLoading] = useState(true)
  const [savingAction, setSavingAction] = useState('')
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  useEffect(() => {
    let active = true
    if (!canManageSystem) {
      return
    }

    getSecurityPolicy()
      .then((data) => {
        if (active && data) {
          setPolicy({
            restrictPrintCopyExport: Boolean(data.restrictPrintCopyExport),
            watermarkEnabled: Boolean(data.watermarkEnabled),
          })
        }
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            type: 'error',
            text:
              err.response?.data?.message ||
              'Təhlükəsizlik siyasəti məlumatları yüklənə bilmədi.',
          })
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [canManageSystem])

  if (!canManageSystem) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-base font-bold text-rose-900">Giriş məhdudlaşdırılıb</h2>
        <p className="mt-1 text-sm text-rose-700">
          Təhlükəsizlik siyasəti, xarici inteqrasiya və verilənlər bazası ehtiyat nüsxəsi bölməsi
          yalnız <strong>Admin</strong> (<code>ManageSystem</code> icazəsi olan) istifadəçilər üçün
          aktivdir.
        </p>
      </div>
    )
  }

  const handleSavePolicy = async (e) => {
    e.preventDefault()
    setFeedback({ type: '', text: '' })
    setSavingAction('policy')
    try {
      const updated = await updateSecurityPolicy(policy)
      setPolicy({
        restrictPrintCopyExport: Boolean(updated.restrictPrintCopyExport),
        watermarkEnabled: Boolean(updated.watermarkEnabled),
      })
      await refreshSecurityPolicy()
      setFeedback({
        type: 'success',
        text: 'Təhlükəsizlik siyasəti yeniləndi və bütün sistemdə aktivləşdirildi.',
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Təhlükəsizlik ayarları yenilənə bilmədi.',
      })
    } finally {
      setSavingAction('')
    }
  }

  const handleExportBackup = async (format) => {
    setFeedback({ type: '', text: '' })
    setSavingAction(`backup-${format}`)
    try {
      await downloadDatabaseBackup(format)
      setFeedback({
        type: 'success',
        text: `Verilənlər bazası (${format.toUpperCase()}) ehtiyat nüsxəsi uğurla yükləndi.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Backup ixracı zamanı xəta baş verdi.',
      })
    } finally {
      setSavingAction('')
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Təhlükəsizlik və backup ayarları yüklənir...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {feedback.text && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4.5 w-4.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', text: '' })}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
            aria-label="Bağla"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Print / Copy / Export Security Policy */}
        <form
          noValidate
          onSubmit={handleSavePolicy}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
            <Shield className="h-5 w-5 text-dgk-gold" />
            Sənəd Təhlükəsizlik Rejimi (Print / Copy / Export)
          </h3>
          <p className="text-xs leading-relaxed text-slate-500">
            Aktiv edildikdə sənəd baxış ekranında mətnin seçilməsi/kopyalanması, brauzerdən çap
            (Ctrl+P) və fayl ixracı məhdudlaşdırılır. Qeyd: <strong>Məxfi</strong> dərəcəli
            sənədlərdə bu rejim həmişə avtomatik aktivdir.
          </p>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 transition hover:border-dgk-accent/40">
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
                Bütün sənədlər üçün kopyalama, sağ klik menyusu, çap və əlavə yükləməsini bloklayır.
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 transition hover:border-dgk-accent/40">
            <input
              type="checkbox"
              checked={policy.watermarkEnabled}
              onChange={(e) => setPolicy((p) => ({ ...p, watermarkEnabled: e.target.checked }))}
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

          <button
            type="submit"
            disabled={savingAction === 'policy'}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
          >
            <Save className="h-4 w-4 text-dgk-gold" />
            {savingAction === 'policy'
              ? 'Tətbiq edilir...'
              : 'Təhlükəsizlik siyasətini tətbiq et'}
          </button>
        </form>

        {/* Database Backup Export & External Integrations Webhook */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="flex items-center gap-2 text-base font-bold text-dgk-navy">
            <Database className="h-5 w-5 text-dgk-gold" />
            Verilənlər Bazasının Ehtiyat Nüsxəsi (Backup)
          </h3>
          <p className="text-xs leading-relaxed text-slate-500">
            Admin səlahiyyəti ilə bütün cədvəllərin məntiqi ehtiyat nüsxəsini JSON və ya SQL
            formatında dərhal yükləyə bilərsiniz. Avtomatlaşdırılmış gündəlik ehtiyat nüsxə üçün{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">
              backend/scripts/backup-mysql.ps1
            </code>{' '}
            skripti mövcuddur.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              disabled={savingAction === 'backup-json'}
              onClick={() => handleExportBackup('json')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-dgk-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-dgk-gold" />
              {savingAction === 'backup-json' ? 'Hazırlanır...' : 'JSON Backup İxrac Et'}
            </button>
            <button
              type="button"
              disabled={savingAction === 'backup-sql'}
              onClick={() => handleExportBackup('sql')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dgk-navy bg-white px-4 py-2.5 text-sm font-semibold text-dgk-navy transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {savingAction === 'backup-sql' ? 'Hazırlanır...' : 'SQL Dump İxrac Et'}
            </button>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <h4 className="flex items-center gap-2 text-sm font-bold text-dgk-navy">
              <Webhook className="h-4 w-4 text-dgk-accent" />
              Xarici İnteqrasiya Webhook (ERP / HR / Dövlət Portalları)
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Endpoint:{' '}
              <code className="font-mono font-semibold text-dgk-navy">
                POST /api/integrations/external-documents
              </code>{' '}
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
    </div>
  )
}
