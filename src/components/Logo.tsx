export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="128" height="128" rx="28" fill="#14181F" />
      <rect x="24" y="54" width="16" height="46" rx="5" fill="#4ADE80" fillOpacity="0.92" />
      <rect x="46" y="34" width="16" height="66" rx="5" fill="#F8FAFC" />
      <rect x="68" y="44" width="16" height="56" rx="5" fill="#F8FAFC" fillOpacity="0.88" />
      <rect x="90" y="62" width="14" height="38" rx="5" fill="#FB7185" fillOpacity="0.92" />
      <line x1="16" y1="50" x2="112" y2="50" stroke="#FBBF24" strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="112" cy="50" r="4.5" fill="#FBBF24" />
    </svg>
  );
}
