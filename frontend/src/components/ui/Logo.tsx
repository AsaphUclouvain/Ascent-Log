/**
 * Ascent Log mark: three rising bars, the hint ladder from T4 up to a clean
 * solve. Only the last bar carries the accent colour.
 */
export function LogoMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#1F2328" />
      <rect x="7" y="19" width="4" height="6" rx="1" fill="#fff" opacity=".55" />
      <rect x="14" y="14" width="4" height="11" rx="1" fill="#fff" opacity=".8" />
      <rect x="21" y="8" width="4" height="17" rx="1" fill="#E8590C" />
    </svg>
  );
}

export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} />
      <span className="font-bold text-[16px] tracking-tight text-ink">Ascent Log</span>
    </span>
  );
}
