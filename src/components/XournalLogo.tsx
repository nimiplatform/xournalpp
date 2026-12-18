export function XournalLogo({ size = 26 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="xpp-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id="xpp-logo-sheet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#eff6ff" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="116" height="116" rx="26" fill="url(#xpp-logo-bg)" />
      <rect x="22" y="20" width="76" height="88" rx="10" fill="url(#xpp-logo-sheet)" />
      <line x1="36" y1="20" x2="36" y2="108" stroke="#f87171" strokeWidth="2.5" opacity="0.7" />
      <line x1="26" y1="42" x2="94" y2="42" stroke="#bfdbfe" strokeWidth="2.2" />
      <line x1="26" y1="58" x2="94" y2="58" stroke="#bfdbfe" strokeWidth="2.2" />
      <line x1="26" y1="74" x2="94" y2="74" stroke="#bfdbfe" strokeWidth="2.2" />
      <line x1="26" y1="90" x2="94" y2="90" stroke="#bfdbfe" strokeWidth="2.2" />
      <path
        d="M42 46 C49 46 53 60 59 73 C64 85 69 90 77 90 M75 46 C66 46 61 59 54 72 C48 83 43 90 36 90"
        fill="none"
        stroke="#1e293b"
        strokeWidth="6.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(86 64) rotate(32)">
        <rect
          x="-7"
          y="-36"
          width="14"
          height="54"
          rx="4"
          fill="#1d4ed8"
          stroke="#ffffff"
          strokeWidth="2.5"
        />
        <polygon
          points="-6,18 6,18 0,34"
          fill="#fbbf24"
          stroke="#1e293b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="31" r="2.2" fill="#0f172a" />
      </g>
    </svg>
  );
}
