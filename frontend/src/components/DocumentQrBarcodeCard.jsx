import { useMemo, useState } from 'react'
import { Check, Copy, QrCode, ScanBarcode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'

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

export default function DocumentQrBarcodeCard({
  registrationNumber,
  barcodeValue,
  qrCodeValue,
  currentVersion,
}) {
  const [copiedField, setCopiedField] = useState('')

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
          <h3 className="text-sm font-bold text-dgk-navy">QR Kod və Barkod</h3>
        </div>
        <span className="rounded-full bg-dgk-navy/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-dgk-navy">
          v{currentVersion}
        </span>
      </div>

      {/* QR Code Box */}
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/80 p-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <QRCodeSVG
            value={qrCodeValue || registrationNumber || 'DGK-ESD'}
            size={152}
            level="M"
            fgColor="#0b1f3a"
            bgColor="#ffffff"
          />
        </div>
        <p className="mt-2.5 text-center font-mono text-xs font-bold text-dgk-navy">
          {registrationNumber}
        </p>
        <button
          type="button"
          onClick={() => copyValue(qrCodeValue, 'qr')}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-dgk-accent hover:text-dgk-navy"
        >
          {copiedField === 'qr' ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              QR mətni kopyalandı
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              QR yoxlama dəyərini kopyala
            </>
          )}
        </button>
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
            className="text-[11px] font-medium text-dgk-accent hover:underline"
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
      <div className="mt-3 rounded-lg bg-slate-50 p-2.5">
        <p className="text-[10px] font-semibold text-slate-400 uppercase">Yoxlama imzası (QR)</p>
        <p className="mt-0.5 break-all font-mono text-[10px] leading-relaxed text-slate-600">
          {qrCodeValue}
        </p>
      </div>
    </div>
  )
}
