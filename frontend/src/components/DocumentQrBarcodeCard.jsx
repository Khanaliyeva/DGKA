import { useMemo, useState } from 'react'
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  QrCode,
  RotateCcw,
  ScanBarcode,
  Wifi,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {
  QR_PUBLIC_BASE_URL_STORAGE_KEY,
  buildQrPdfUrl,
  isLocalhostUrl,
} from '../api/documents'

/**
 * Generates deterministic high-contrast barcode bars (Code-style binary pattern) from any alphanumeric string.
 */
function buildBarcodePattern(value) {
  const input = (value || 'DGK00000').toUpperCase()
  const bars = [2, 1, 1, 2, 1, 1] // start guard
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i)
    for (let bit = 0; bit < 6; bit += 1) {
      bars.push(((code >> bit) & 1) === 1 ? 2 : 1)
    }
    bars.push(1)
  }
  bars.push(2, 1, 1, 1, 2) // stop guard
  return bars
}

function readStoredPublicBaseUrl() {
  try {
    return localStorage.getItem(QR_PUBLIC_BASE_URL_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export default function DocumentQrBarcodeCard({
  documentId,
  registrationNumber,
  barcodeValue,
  qrCodeValue,
  qrPdfToken,
  qrPdfBaseUrl,
  currentVersion,
  onOpenPdf,
  onDownloadPdf,
  pdfBusy = false,
  exportRestricted = false,
}) {
  const [copiedField, setCopiedField] = useState('')
  const [customBaseUrl, setCustomBaseUrl] = useState(() => readStoredPublicBaseUrl())

  const effectiveBaseUrl = customBaseUrl.trim() || qrPdfBaseUrl || ''

  const qrPdfUrl = useMemo(() => {
    if (documentId && qrPdfToken) {
      return buildQrPdfUrl(documentId, qrPdfToken, effectiveBaseUrl)
    }
    return qrCodeValue || registrationNumber || 'DGK-ESD'
  }, [documentId, qrPdfToken, effectiveBaseUrl, qrCodeValue, registrationNumber])

  const pointsToLocalhost = useMemo(() => isLocalhostUrl(qrPdfUrl), [qrPdfUrl])

  const bars = useMemo(() => buildBarcodePattern(barcodeValue), [barcodeValue])

  const svgLayout = useMemo(() => {
    const rects = []
    let x = 8
    bars.forEach((width, index) => {
      const scaled = width * 1.5
      if (index % 2 === 0) {
        rects.push({ x, width: scaled })
      }
      x += scaled
    })
    return { rects, totalWidth: x + 8 }
  }, [bars])

  const handleBaseUrlChange = (e) => {
    const nextVal = e.target.value
    setCustomBaseUrl(nextVal)
    try {
      if (nextVal.trim()) {
        localStorage.setItem(QR_PUBLIC_BASE_URL_STORAGE_KEY, nextVal.trim())
      } else {
        localStorage.removeItem(QR_PUBLIC_BASE_URL_STORAGE_KEY)
      }
    } catch {
      // ignore storage restrictions
    }
  }

  const handleResetBaseUrl = () => {
    setCustomBaseUrl('')
    try {
      localStorage.removeItem(QR_PUBLIC_BASE_URL_STORAGE_KEY)
    } catch {
      // ignore storage restrictions
    }
  }

  const copyValue = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(label)
      setTimeout(() => setCopiedField(''), 1800)
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <QrCode className="h-4.5 w-4.5 text-dgk-navy" />
          <h3 className="text-sm font-bold text-dgk-navy">QR Kod (PDF) və Barkod</h3>
        </div>
        <span className="rounded-full bg-dgk-navy/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-dgk-navy">
          v{currentVersion}
        </span>
      </div>

      {/* QR Code Box (Encodes direct signed /api/documents/{id}/qr-pdf URL) */}
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/80 p-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <QRCodeSVG
            value={qrPdfUrl}
            size={160}
            level="M"
            fgColor="#0b1f3a"
            bgColor="#ffffff"
          />
        </div>
        <p className="mt-2.5 text-center font-mono text-xs font-bold text-dgk-navy">
          {registrationNumber}
        </p>
        <p className="mt-1 text-center text-[11px] leading-snug text-slate-500">
          QR kodu skan etdikdə sənəd kartı, başlıq, məzmun və əlavə sənədlər birləşdirilmiş PDF
          olaraq açılır.
        </p>

        {/* Live LAN IP / Public Base URL control for mobile QR scanning */}
        {documentId && qrPdfToken && (
          <div className="mt-3 w-full space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                <Wifi className="h-3 w-3 text-dgk-accent" />
                Mobil skan ünvanı (LAN IP / Base URL)
              </label>
              {customBaseUrl && (
                <button
                  type="button"
                  onClick={handleResetBaseUrl}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-[10px] font-semibold text-slate-500 hover:text-dgk-navy"
                  title="Avtomatik server ünvanına qayıt"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Sıfırla
                </button>
              )}
            </div>
            <input
              type="text"
              value={customBaseUrl}
              onChange={handleBaseUrlChange}
              placeholder={qrPdfBaseUrl || 'http://192.168.1.15:5000'}
              className="w-full rounded-lg border border-slate-300 bg-slate-50/60 px-2.5 py-1.5 font-mono text-[11px] text-slate-800 focus:border-dgk-accent focus:bg-white focus:outline-none"
            />
            {pointsToLocalhost ? (
              <p className="text-[10px] leading-snug text-amber-700">
                Hazırda <strong>localhost</strong> istifadə olunur. Telefonla skan etmək üçün
                kompüterin LAN IP ünvanını yazın (məs: <code>http://192.168.1.15:5000</code>).
              </p>
            ) : (
              <p className="truncate font-mono text-[10px] text-emerald-700" title={qrPdfUrl}>
                Aktiv QR ünvanı: {effectiveBaseUrl || qrPdfUrl}
              </p>
            )}
          </div>
        )}

        {/* Direct PDF Preview / Download actions */}
        <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2">
          {onOpenPdf && (
            <button
              type="button"
              disabled={pdfBusy}
              onClick={onOpenPdf}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-dgk-navy px-3 py-2 text-xs font-semibold text-white transition hover:bg-dgk-blue disabled:opacity-60"
            >
              <FileText className="h-3.5 w-3.5 text-dgk-gold" />
              {pdfBusy ? 'Hazırlanır...' : 'PDF kimi bax'}
            </button>
          )}
          {onDownloadPdf && !exportRestricted && (
            <button
              type="button"
              disabled={pdfBusy}
              onClick={onDownloadPdf}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-dgk-navy transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 text-dgk-accent" />
              PDF yüklə
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => copyValue(qrPdfUrl, 'qr')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-dgk-accent hover:text-dgk-navy"
          >
            {copiedField === 'qr' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                QR PDF linki kopyalandı
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                QR PDF linkini kopyala
              </>
            )}
          </button>

          {documentId && qrPdfToken && (
            <a
              href={qrPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-dgk-accent transition hover:border-dgk-accent hover:text-dgk-navy"
            >
              <ExternalLink className="h-3 w-3" />
              QR linkini aç
            </a>
          )}
        </div>
      </div>

      {/* Linear SVG Barcode */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase">
            <ScanBarcode className="h-3.5 w-3.5 text-dgk-accent" />
            Sənəd Barkodu
          </span>
          <button
            type="button"
            onClick={() => copyValue(barcodeValue, 'barcode')}
            className="cursor-pointer text-[11px] font-medium text-dgk-accent hover:underline"
          >
            {copiedField === 'barcode' ? 'Kopyalandı' : 'Kopyala'}
          </button>
        </div>

        <svg
          viewBox={`0 0 ${svgLayout.totalWidth} 48`}
          className="h-12 w-full"
          role="img"
          aria-label={`Barkod ${barcodeValue}`}
        >
          <rect x="0" y="0" width={svgLayout.totalWidth} height="48" fill="#ffffff" />
          {svgLayout.rects.map((r, idx) => (
            <rect key={idx} x={r.x} y="4" width={r.width} height="40" fill="#0b1f3a" />
          ))}
        </svg>
        <p className="mt-1 text-center font-mono text-xs font-semibold tracking-[0.22em] text-slate-700">
          {barcodeValue}
        </p>
      </div>

      {/* Raw QR verification string */}
      {qrCodeValue && (
        <div className="mt-3 rounded-lg bg-slate-50 p-2.5">
          <p className="text-[10px] font-semibold text-slate-400 uppercase">Yoxlama imzası</p>
          <p className="mt-0.5 break-all font-mono text-[10px] leading-relaxed text-slate-600">
            {qrCodeValue}
          </p>
        </div>
      )}
    </div>
  )
}
