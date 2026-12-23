import type { AttendanceTier } from '../domain/types';

export function ThresholdBar({
  percent,
  targetPercent,
  tier,
  height = 8,
  showLabel = false,
}: {
  percent: number | null;
  targetPercent: number;
  tier: AttendanceTier;
  height?: number;
  showLabel?: boolean;
}) {
  const fillColor =
    tier === 'safe'
      ? 'var(--safe)'
      : tier === 'caution'
        ? 'var(--caution)'
        : tier === 'below'
          ? 'var(--below)'
          : 'var(--border-strong)';
  const widthPct = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const markerPct = Math.min(100, Math.max(0, targetPercent));

  return (
    <div className="space-y-1">
      <div
        className="relative w-full rounded-full bg-[var(--bg-subtle)] overflow-visible"
        style={{ height }}
        role="progressbar"
        aria-valuenow={percent === null ? 0 : Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Attendance ${percent === null ? 'none' : `${Math.round(percent)}%`}, target ${targetPercent}%`}
      >
        <div
          className="h-full rounded-full transition-all duration-300 ease-out"
          style={{ width: `${widthPct}%`, backgroundColor: fillColor }}
        />
        {/* The Bunkline threshold tick */}
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[2px] rounded-full bg-[var(--text)]/70"
          style={{ left: `calc(${markerPct}% - 1px)` }}
          title={`Target ${targetPercent}%`}
        />
      </div>
      {showLabel && (
        <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
          <span>0%</span>
          <span>Target {targetPercent}%</span>
          <span>100%</span>
        </div>
      )}
    </div>
  );
}

export function AttendanceRing({
  percent,
  targetPercent,
  tier,
  size = 84,
  strokeWidth = 7,
}: {
  percent: number | null;
  targetPercent: number;
  tier: AttendanceTier;
  size?: number;
  strokeWidth?: number;
}) {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const frac = percent === null ? 0 : Math.min(1, Math.max(0, percent / 100));
  const dashOffset = c * (1 - frac);
  const stroke =
    tier === 'safe'
      ? 'var(--safe)'
      : tier === 'caution'
        ? 'var(--caution)'
        : tier === 'below'
          ? 'var(--below)'
          : 'var(--border-strong)';

  // Threshold tick angle (starting at 12 o'clock = -90 deg)
  const angleRad = ((targetPercent / 100) * 360 - 90) * (Math.PI / 180);
  const cx = size / 2;
  const cy = size / 2;
  const tx1 = cx + (r - strokeWidth * 0.72) * Math.cos(angleRad);
  const ty1 = cy + (r - strokeWidth * 0.72) * Math.sin(angleRad);
  const tx2 = cx + (r + strokeWidth * 0.72) * Math.cos(angleRad);
  const ty2 = cy + (r + strokeWidth * 0.72) * Math.sin(angleRad);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ transition: 'stroke-dashoffset 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <line
          x1={tx1}
          y1={ty1}
          x2={tx2}
          y2={ty2}
          stroke="var(--text)"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-lg font-bold tracking-tight text-[var(--text)] tabular-nums">
          {percent === null ? '—' : `${Math.round(percent)}%`}
        </span>
      </div>
    </div>
  );
}
