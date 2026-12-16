import { CSSProperties, Ref } from 'react'
import { C, F } from '../../../shared/ds'
import { PACE_STRATEGIES } from '../../events/types'
import { PacePlan, Split, overallDelta, planSecondsBetween, splitDelta } from '../utils/splits'

const fmtSplitTime = (seconds: number): string => {
  const total = Math.round(seconds)
  const h   = Math.floor(total / 3600)
  const m   = Math.floor((total % 3600) / 60)
  const s   = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

// +3s, -12s, +1:05 - or null when it rounds to dead on
const fmtDelta = (seconds: number): string | null => {
  const total = Math.round(Math.abs(seconds))
  if (total === 0) return null
  const sign = seconds > 0 ? '+' : '-'
  return total < 60 ? `${sign}${total}s` : `${sign}${fmtSplitTime(total)}`
}

// Slower than the plan reads amber, faster reads volt
const deltaColor = (seconds: number): string =>
  Math.round(seconds) === 0 ? C.textSecondary : seconds > 0 ? C.amber : C.volt

const splitLabel = (split: Split, unitMeters: number, suffix: string): string => {
  if (split.state !== 'final') return `${split.index}${suffix}`
  // The short last leg is labelled with where the race actually ended, e.g. 13.1mi
  return `${(split.endDistance / unitMeters).toFixed(1)}${suffix}`
}

const eyebrow: CSSProperties = {
  fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0,
}

interface SplitsListProps {
  splits:      Split[]
  useMetric:   boolean
  unitMeters:  number
  plan?:       PacePlan | null   // with a target time or PR, splits are shown against it
  showTitle?:  boolean
  // For a list that scrolls inside a fixed-height panel: the pace summary stays put
  scroll?:     boolean
  listRef?:    Ref<HTMLDivElement>
}

export const SplitsList = ({ splits, useMetric, unitMeters, plan, showTitle = true, scroll = false, listRef }: SplitsListProps) => {
  const suffix = useMetric ? 'k' : 'mi'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: scroll ? '100%' : undefined, minHeight: 0 }}>
      {showTitle && !plan && <p style={{ ...eyebrow, marginBottom: 10 }}>Splits</p>}
      {plan && <PlanSummary plan={plan} splits={splits} />}

      {splits.length === 0 ? (
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textTertiary, margin: 0 }}>
          First split at 1 {useMetric ? 'km' : 'mile'}
        </p>
      ) : (
        <div ref={listRef} style={{ flex: '1 1 auto', minHeight: 0, overflowY: scroll ? 'auto' : undefined }}>
          {plan
            ? <PlanRows splits={splits} plan={plan} unitMeters={unitMeters} suffix={suffix} />
            : <PaceRows splits={splits} unitMeters={unitMeters} suffix={suffix} />}
        </div>
      )}
    </div>
  )
}

// ── No goal: bars scale with pace ──────────────────────────
// Slower splits run longer; the split being run right now is dimmed and fills up as it goes.
const PaceRows = ({ splits, unitMeters, suffix }: { splits: Split[]; unitMeters: number; suffix: string }) => {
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
  )
}

// ── Racing a goal: what they're aiming for, and how far off they are ──
const PlanSummary = ({ plan, splits }: { plan: PacePlan; splits: Split[] }) => {
  const overall  = overallDelta(plan, splits)
  const strategy = PACE_STRATEGIES.find((s) => s.value === plan.strategy)!
  const fmtd     = overall !== null ? fmtDelta(overall) : null

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingBottom: 12, marginBottom: 10, borderBottom: `1px solid ${C.hairline}`, flexShrink: 0 }}>
      <div style={{ minWidth: 0 }}>
        <p style={eyebrow}>
          {plan.goal === 'target' ? 'Target' : 'PR'}{' '}
          <span style={{ color: C.textPrimary, fontFamily: F.display, letterSpacing: '.02em' }}>{fmtSplitTime(plan.totalSeconds)}</span>
        </p>
        <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textSecondary, margin: '5px 0 0', lineHeight: 1.35 }}>
          {plan.goal === 'pr'
            ? 'Paced evenly to match their best'
            : <><span style={{ color: C.textPrimary, fontWeight: 600 }}>{strategy.label} split</span> · {strategy.hint.toLowerCase()}</>}
        </p>
      </div>
      {overall !== null && (
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: deltaColor(overall), lineHeight: 1.1 }}>
            {fmtd ?? 'On pace'}
          </div>
          {fmtd && (
            <p style={{ ...eyebrow, fontSize: 10, marginTop: 3 }}>{overall > 0 ? 'Behind' : 'Ahead'}</p>
          )}
        </div>
      )}
    </div>
  )
}

const PlanRows = ({ splits, plan, unitMeters, suffix }: { splits: Split[]; plan: PacePlan; unitMeters: number; suffix: string }) => {
  const deltas = splits.map((s) => splitDelta(plan, s))

  // Bars are measured against the biggest miss so far, but never less than
  // 3% of a split's target - a couple of seconds shouldn't fill the bar
  const typicalSplit = planSecondsBetween(plan, 0, Math.min(unitMeters, plan.totalDistance))
  const scale = Math.max(
    5,
    typicalSplit * 0.03,
    ...deltas.filter((d, i): d is number => d !== null && splits[i].state !== 'current').map(Math.abs),
  )

  const col = (width: number): CSSProperties => ({ width, flexShrink: 0, textAlign: 'right' })
  const head: CSSProperties = { ...eyebrow, fontSize: 9.5, letterSpacing: '.1em' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {/* Column heads */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ ...head, width: 40, flexShrink: 0 }}>Split</span>
        <span style={{ flex: 1 }} />
        <span style={{ ...head, ...col(40) }}>Plan</span>
        <span style={{ ...head, ...col(44) }}>Time</span>
        <span style={{ ...head, ...col(46) }}>+/-</span>
      </div>

      {splits.map((split, i) => {
        const isCurrent = split.state === 'current'
        const delta     = deltas[i]
        const fill      = delta === null ? 0 : Math.min(1, Math.abs(delta) / scale) * 50
        // The plan for the whole split, so it reads as a target even mid-split
        const planned   = planSecondsBetween(plan, split.startDistance, isCurrent ? split.endDistance : split.startDistance + split.distance)
        const fmtd      = delta !== null ? fmtDelta(delta) : null

        return (
          <div key={split.index} style={{ display: 'flex', alignItems: 'center', gap: 10, opacity: isCurrent ? 0.5 : 1 }}>
            <span style={{ width: 40, flexShrink: 0, fontFamily: F.mono, fontSize: 13, color: C.textSecondary }}>
              {splitLabel(split, unitMeters, suffix)}
            </span>

            {/* Centre is on plan: faster grows left in volt, slower grows right in amber */}
            <div style={{ flex: 1, position: 'relative', height: 7, borderRadius: 100, background: 'rgba(255,255,255,.08)' }}>
              {delta !== null && Math.round(delta) !== 0 && (
                <div style={{
                  position:     'absolute',
                  top:          0,
                  bottom:       0,
                  [delta > 0 ? 'left' : 'right']: '50%',
                  width:        `${fill}%`,
                  borderRadius: 100,
                  background:   delta > 0 ? C.amber : C.volt,
                  transition:   isCurrent ? 'width .5s ease' : undefined,
                }} />
              )}
              <div style={{ position: 'absolute', left: '50%', top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 1, background: 'rgba(255,255,255,.3)' }} />
            </div>

            <span style={{ ...col(40), fontFamily: F.display, fontSize: 12, fontVariantNumeric: 'tabular-nums', color: C.textTertiary }}>
              {fmtSplitTime(planned)}
            </span>
            <span style={{ ...col(44), fontFamily: F.display, fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: C.textPrimary }}>
              {fmtSplitTime(split.seconds)}
            </span>
            <span style={{ ...col(46), fontFamily: F.display, fontSize: fmtd || delta === null ? 13 : 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: delta === null ? C.textTertiary : deltaColor(delta), whiteSpace: 'nowrap' }}>
              {delta === null ? '--' : fmtd ?? 'On pace'}
            </span>
          </div>
        )
      })}
    </div>
  )
}
