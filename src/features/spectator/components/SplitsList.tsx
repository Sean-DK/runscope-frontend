import { C, F } from '../../../shared/ds'
import { Split } from '../utils/splits'

const fmtSplitTime = (seconds: number): string => {
  const total = Math.round(seconds)
  const h   = Math.floor(total / 3600)
  const m   = Math.floor((total % 3600) / 60)
  const s   = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

const splitLabel = (split: Split, unitMeters: number, suffix: string): string => {
  if (split.state !== 'final') return `${split.index}${suffix}`
  // The short last leg is labelled with where the race actually ended, e.g. 13.1mi
  return `${(split.endDistance / unitMeters).toFixed(1)}${suffix}`
}

interface SplitsListProps {
  splits:     Split[]
  useMetric:  boolean
  unitMeters: number
  showTitle?: boolean
}

// Per-mile / per-km splits. Bars scale with pace, so slower splits run longer;
// the split being run right now is dimmed and fills up as it goes.
export const SplitsList = ({ splits, useMetric, unitMeters, showTitle = true }: SplitsListProps) => {
  const suffix = useMetric ? 'k' : 'mi'

  const paces = splits
    .filter((s) => s.state !== 'current' && s.paceSecondsPerUnit !== null)
    .map((s) => s.paceSecondsPerUnit!)
  const fastest = paces.length ? Math.min(...paces) : 0
  const slowest = paces.length ? Math.max(...paces) : 0

  // Spread is measured against at least 15% of the pace, so a few seconds'
  // difference between otherwise even splits doesn't look dramatic
  const spread = Math.max(slowest - fastest, slowest * 0.15)

  const barWidth = (split: Split): number => {
    if (split.state === 'current') return Math.min(1, split.distance / unitMeters)
    const pace = split.paceSecondsPerUnit
    if (pace === null || spread <= 0) return 0.55
    return 0.55 + 0.4 * ((pace - fastest) / spread)
  }

  return (
    <div>
      {showTitle && (
        <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 10px' }}>
          Splits
        </p>
      )}

      {splits.length === 0 ? (
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textTertiary, margin: 0 }}>
          First split at 1 {useMetric ? 'km' : 'mile'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {splits.map((split) => {
            const isCurrent = split.state === 'current'
            return (
              <div key={split.index} style={{ display: 'flex', alignItems: 'center', gap: 12, opacity: isCurrent ? 0.5 : 1 }}>
                <span style={{ width: 44, flexShrink: 0, fontFamily: F.mono, fontSize: 13, color: C.textSecondary }}>
                  {splitLabel(split, unitMeters, suffix)}
                </span>
                <div style={{ flex: 1, height: 7, borderRadius: 100, background: 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
                  <div style={{
                    width:        `${barWidth(split) * 100}%`,
                    height:       '100%',
                    borderRadius: 100,
                    background:   C.volt,
                    transition:   isCurrent ? 'width .5s ease' : undefined,
                  }} />
                </div>
                <span style={{ width: 54, flexShrink: 0, textAlign: 'right', fontFamily: F.display, fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: C.textPrimary }}>
                  {fmtSplitTime(split.seconds)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
