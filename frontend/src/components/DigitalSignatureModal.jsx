import { useState } from 'react'
import { CheckCircle2, Fingerprint, KeyRound, ShieldCheck, Smartphone, X } from 'lucide-react'

const PROVIDERS = [
  {
    id: 'SİMA',
    name: 'SİMA İmza',
    subtitle: 'Bulud əsaslı biometrik elektron imza (AzInTelecom)',
    identifierLabel: 'FİN kod (7 simvol)',
    identifierPlaceholder: 'Məs: 5DGK7A1',
    codeLabel: 'SİMA təsdiq PIN kodu (4–6 rəqəm)',
    codePlaceholder: 'Məs: 1234',
    icon: Fingerprint,
  },
  {
    id: 'Asan İmza',
    name: 'Asan İmza',
    subtitle: 'Mobil SIM əsaslı gücləndirilmiş elektron imza',
    identifierLabel: 'Mobil nömrə / İstifadəçi ID',
    identifierPlaceholder: 'Məs: +994 50 404 22 01',
    codeLabel: 'Asan İmza PIN2 təsdiq kodu (4–6 rəqəm)',
    codePlaceholder: 'Məs: 2026',
    icon: Smartphone,
  },
]

export default function DigitalSignatureModal({
  open,
  onClose,
  step,
  documentNumber,
  documentTitle,
  initialComment = '',
  onConfirm,
  submitting,
}) {
  const [provider, setProvider] = useState('SİMA')
  const [signerIdentifier, setSignerIdentifier] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [comment, setComment] = useState(initialComment)
  const [localError, setLocalError] = useState('')

  if (!open || !step) return null

  const activeProvider = PROVIDERS.find((p) => p.id === provider) || PROVIDERS[0]
  const stageLabel = step.stageNumber ? `Mərhələ ${step.stageNumber}` : `Addım ${step.stepOrder}`

  const handleClose = () => {
    setLocalError('')
    setVerificationCode('')
    onClose?.()
  }

  const isLegacySignStep = step.actionType === 'İmza'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLocalError('')

    if (signerIdentifier.trim().length < 4) {
      setLocalError(`Zəhmət olmasa ${activeProvider.identifierLabel} sahəsini düzgün doldurun.`)
      return
    }
    if (verificationCode.trim().length < 4) {
      setLocalError('Təsdiq kodu ən azı 4 simvoldan ibarət olmalıdır.')
      return
    }
    if (!comment.trim()) {
      setLocalError('İmzalamaq üçün rəy / imza qeydi mütləq daxil edilməlidir.')
      return
    }

    await onConfirm({
      decision: isLegacySignStep ? 'Sign' : 'Approve',
      comment: comment.trim(),
      useDigitalSignature: true,
      signatureProvider: provider,
      signerIdentifier: signerIdentifier.trim(),
      verificationCode: verificationCode.trim(),
    })

    setVerificationCode('')
    setComment('')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-dgk-navy px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-dgk-gold/20 text-dgk-gold">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {isLegacySignStep
                  ? 'Elektron İmza (SİMA / Asan İmza)'
                  : 'Razılıq və Elektron İmza (SİMA / Asan İmza)'}
              </h3>
              <p className="text-xs text-slate-300">
                {documentNumber} • {stageLabel}: {step.stepTitle} ({step.actionType})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Bağla"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <p className="font-semibold text-dgk-navy">{documentTitle}</p>
            <p className="mt-1">
              İmza təsdiqləndikdə bu mərhələyə <strong>SHA-256</strong> imza hash-i və sertifikat
              seriyası bağlanacaq, audit jurnalına yazılacaq və növbəti iştirakçıya avtomatik
              bildiriş göndəriləcək.
            </p>
          </div>

          {/* Provider selector */}
          <div className="grid grid-cols-2 gap-3">
            {PROVIDERS.map((p) => {
              const Icon = p.icon
              const selected = provider === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProvider(p.id)
                    setLocalError('')
                  }}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-dgk-navy bg-sky-50/70 ring-2 ring-dgk-navy/15'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <Icon className={`h-5 w-5 ${selected ? 'text-dgk-navy' : 'text-slate-400'}`} />
                    {selected && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  </div>
                  <p className="mt-2 text-sm font-bold text-dgk-navy">{p.name}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{p.subtitle}</p>
                </button>
              )
            })}
          </div>

          {localError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {localError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {activeProvider.identifierLabel} <span className="font-bold text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={signerIdentifier}
                onChange={(e) => setSignerIdentifier(e.target.value)}
                placeholder={activeProvider.identifierPlaceholder}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {activeProvider.codeLabel} <span className="font-bold text-rose-500">*</span>
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder={activeProvider.codePlaceholder}
                  className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Rəy / İmza qeydi <span className="font-bold text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={comment}
              onChange={(e) => {
                setLocalError('')
                setComment(e.target.value)
              }}
              placeholder="Məs: Sənəd rəsmi qaydada yoxlanıldı və imzalandı"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-dgk-accent focus:ring-2 focus:ring-dgk-accent/20 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting
                ? 'İmzalanır...'
                : isLegacySignStep
                  ? `${provider} ilə İmzala`
                  : `${provider} ilə Razılıq ver və İmzala`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
