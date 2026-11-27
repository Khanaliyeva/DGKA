import { Link } from 'react-router-dom'

/**
 * Azərbaycan Respublikası Dövlət Gömrük Komitəsinin (DGK) rəsmi emblemi:
 * yaşıl haşiyəli 8-guşəli sarı ulduz, şaquli qılınc, mavi-gümüşü dairəvi qalxan,
 * dəfnə yarpaqları və qızılı açar.
 */
function DgkEmblemSvg({ className = 'h-11 w-11' }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Azərbaycan Respublikası Dövlət Gömrük Komitəsinin emblemi"
    >
      {/* 8-Pointed Yellow Star with Green Border */}
      <polygon
        points="50,4 59.5,24.5 82.5,17.5 75.5,40.5 96,50 75.5,59.5 82.5,82.5 59.5,75.5 50,96 40.5,75.5 17.5,82.5 24.5,59.5 4,50 24.5,40.5 17.5,17.5 40.5,24.5"
        fill="#FAF44B"
        stroke="#3F8E4D"
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />

      {/* Vertical Sword — Hilt & Pommel (Top) */}
      <rect x="47.8" y="18.5" width="4.4" height="11.5" rx="1.6" fill="#E1B243" stroke="#7A5A1A" strokeWidth="0.9" />
      <line x1="48" y1="21.5" x2="52" y2="21.5" stroke="#8C6820" strokeWidth="0.7" />
      <line x1="48" y1="24" x2="52" y2="24" stroke="#8C6820" strokeWidth="0.7" />
      <line x1="48" y1="26.5" x2="52" y2="26.5" stroke="#8C6820" strokeWidth="0.7" />
      <circle cx="50" cy="17.8" r="2.2" fill="#E8BF52" stroke="#7A5A1A" strokeWidth="0.9" />
      {/* Curved Crossguard */}
      <path
        d="M42.2 31.8 C44.5 29.2 47.2 29.5 50 30.8 C52.8 29.5 55.5 29.2 57.8 31.8 C55.5 33 52.8 32.8 50 32 C47.2 32.8 44.5 33 42.2 31.8 Z"
        fill="#E1A83B"
        stroke="#7A5A1A"
        strokeWidth="0.8"
      />

      {/* Vertical Sword — Blade (Bottom Tip) */}
      <polygon points="48.2,65 50,65 50,76.5 48.2,72.5" fill="#1F2937" />
      <polygon points="50,65 51.8,65 51.8,72.5 50,76.5" fill="#E5E7EB" />
      <path d="M48.2 65 V72.5 L50 76.5 L51.8 72.5 V65" stroke="#4B5563" strokeWidth="0.6" />

      {/* Outer Curved Ribbon Band */}
      <path
        d="M28 50 A22 22 0 1 1 72 50"
        stroke="#FFFFFF"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M28 50 A22 22 0 1 1 72 50"
        stroke="#D99B52"
        strokeWidth="0.9"
        strokeLinecap="round"
        fill="none"
      />

      {/* Green Laurel Wreath Left & Right */}
      <path
        d="M49 77 C35 76 26 65 25.5 50"
        stroke="#4B9A53"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="3.2 2.2"
      />
      <path
        d="M51 77 C65 76 74 65 74.5 50"
        stroke="#4B9A53"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="3.2 2.2"
      />

      {/* Round Shield — Outer Blue Ring */}
      <circle cx="50" cy="49" r="17.5" fill="#2A86D9" stroke="#1E60A3" strokeWidth="0.9" />

      {/* Round Shield — Silver Segmented Metallic Ring */}
      <circle cx="50" cy="49" r="15.8" fill="#CFD6DF" stroke="#64748B" strokeWidth="0.8" />

      {/* 8 Metallic Segment Dividers & Gold Studs */}
      <g stroke="#64748B" strokeWidth="0.7">
        <line x1="50" y1="33.2" x2="50" y2="64.8" />
        <line x1="34.2" y1="49" x2="65.8" y2="49" />
        <line x1="38.8" y1="37.8" x2="61.2" y2="60.2" />
        <line x1="61.2" y1="37.8" x2="38.8" y2="60.2" />
      </g>
      <g fill="#D8A63C" stroke="#7A5A1A" strokeWidth="0.4">
        <circle cx="50" cy="35.3" r="1.15" />
        <circle cx="59.7" cy="39.3" r="1.15" />
        <circle cx="63.7" cy="49" r="1.15" />
        <circle cx="59.7" cy="58.7" r="1.15" />
        <circle cx="50" cy="62.7" r="1.15" />
        <circle cx="40.3" cy="58.7" r="1.15" />
        <circle cx="36.3" cy="49" r="1.15" />
        <circle cx="40.3" cy="39.3" r="1.15" />
      </g>

      {/* Round Shield — Inner Blue Faceted Circle */}
      <circle cx="50" cy="49" r="11.5" fill="#3B9EEF" stroke="#1D66AD" strokeWidth="0.9" />
      <g stroke="#1E6DB8" strokeWidth="0.7" opacity="0.8">
        <line x1="50" y1="37.5" x2="50" y2="60.5" />
        <line x1="38.5" y1="49" x2="61.5" y2="49" />
        <line x1="41.9" y1="40.9" x2="58.1" y2="57.1" />
        <line x1="58.1" y1="40.9" x2="41.9" y2="57.1" />
      </g>

      {/* Center White Circle */}
      <circle cx="50" cy="49" r="3.4" fill="#FFFFFF" stroke="#1D66AD" strokeWidth="0.8" />

      {/* Horizontal Golden Key (Bottom) */}
      <g>
        <line x1="42" y1="71.2" x2="55.5" y2="71.2" stroke="#E5B94E" strokeWidth="2.1" strokeLinecap="round" />
        <line x1="42" y1="71.2" x2="55.5" y2="71.2" stroke="#8C6820" strokeWidth="0.6" strokeLinecap="round" />
        <rect x="42.5" y="71.5" width="1.6" height="2.6" fill="#E5B94E" stroke="#8C6820" strokeWidth="0.45" />
        <rect x="45.1" y="71.5" width="1.4" height="2" fill="#E5B94E" stroke="#8C6820" strokeWidth="0.45" />
        <circle cx="57.4" cy="71.2" r="2.5" fill="#FAF44B" stroke="#C89328" strokeWidth="1.2" />
      </g>
    </svg>
  )
}

export default function DgkBrandHeader({ compact = false, dark = false, to = null, onClick }) {
  const content = (
    <div className="flex items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center transition-transform group-hover:scale-[1.04] ${
          compact ? 'h-11 w-11' : 'h-13 w-13'
        }`}
      >
        <DgkEmblemSvg className={compact ? 'h-11 w-11' : 'h-13 w-13'} />
      </div>
      <div className="min-w-0">
        <p
          className={`text-[11px] font-semibold tracking-wider uppercase ${
            dark ? 'text-dgk-gold-light' : 'text-dgk-gold'
          }`}
        >
          Azərbaycan Respublikası DGK
        </p>
        <h1
          className={`truncate font-bold leading-tight ${
            compact ? 'text-sm' : 'text-lg'
          } ${dark ? 'text-white' : 'text-dgk-navy'}`}
        >
          Elektron Sənəd Dövriyyəsi
        </h1>
      </div>
    </div>
  )

  if (to) {
    return (
      <Link
        to={to}
        onClick={onClick}
        className="group block min-w-0 cursor-pointer rounded-xl transition hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-dgk-gold/60"
        title="Ana ekrana qayıt"
      >
        {content}
      </Link>
    )
  }

  return content
}
