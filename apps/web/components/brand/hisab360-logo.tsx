/**
 * The HISAB360 mark as an inline SVG — the same geometry as
 * public/icons/hisab360-mark.svg (ledger columns under a 360° sweep
 * arc), inlined so the splash screen can animate the arc draw.
 * Keep the two in sync when the mark changes.
 */
export default function Hisab360Logo({
  className,
  arcClassName,
}: {
  className?: string
  /** Extra classes for the arc path (used by the splash animation). */
  arcClassName?: string
}) {
  return (
    <svg
      viewBox="0 0 512 512"
      role="img"
      aria-label="HISAB360"
      className={className}
    >
      <defs>
        <linearGradient id="h360-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d3f70" />
          <stop offset="0.55" stopColor="#14305a" />
          <stop offset="1" stopColor="#0b1321" />
        </linearGradient>
      </defs>
      <rect
        x="16"
        y="16"
        width="480"
        height="480"
        rx="112"
        fill="url(#h360-logo-bg)"
      />
      <path
        d="M 128 340 A 148 148 0 1 1 388 348"
        fill="none"
        stroke="#10b981"
        strokeWidth="30"
        strokeLinecap="round"
        className={arcClassName}
      />
      <circle cx="388" cy="348" r="24" fill="#34d399" />
      <rect
        x="178"
        y="288"
        width="42"
        height="70"
        rx="13"
        fill="#ffffff"
        opacity="0.85"
      />
      <rect x="235" y="248" width="42" height="110" rx="13" fill="#ffffff" />
      <rect x="292" y="198" width="42" height="160" rx="13" fill="#34d399" />
      <line
        x1="162"
        y1="382"
        x2="350"
        y2="382"
        stroke="#ffffff"
        strokeWidth="17"
        strokeLinecap="round"
      />
    </svg>
  )
}
