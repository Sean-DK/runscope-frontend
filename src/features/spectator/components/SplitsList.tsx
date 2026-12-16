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

// +3s, -12s, +1:05, or ±0s when it rounds to dead on
const fmtDelta = (seconds: number): string => {
  const total = Math.round(Math.abs(seconds))
  if (total === 0) return '±0s'
  const sign = seconds > 0 ? '+' : '-'
  return total < 60 ? `${sign}${total}s` : `${sign}${fmtSplitTime(total)}`
}

// Slower than the goal reads red, faster reads green, dead on stays white
const deltaColor = (seconds: number): string =>
  Math.round(seconds) === 0 ? C.textPrimary : seconds > 0 ? C.red : C.green

// Lighter versions of red and green for a total that the latest split pulled back
const PALE_RED   = '#FFA8A3'
const PALE_GREEN = '#A8FFA3'

// The running total, LiveSplit style. Behind is red and ahead is green: full
// when the latest split pushed it further that way, pale when it pulled back.
// Dead even takes the pale colour of whichever way the latest split went.
const totalColor = (total: number, latestDelta: number): string => {
  const t = Math.round(total)
  const d = Math.round(latestDelta)
  if (t > 0) return d < 0 ? PALE_RED : C.red
  if (t < 0) return d > 0 ? PALE_GREEN : C.green
  return d > 0 ? PALE_RED : d < 0 ? PALE_GREEN : C.textPrimary
}

// Each split's +/- and the running total through it. Null for a split only just begun.
const runningDeltas = (plan: PacePlan, splits: Split[]) => {
  let sum = 0
  return splits.map((split) => {
    const delta = splitDelta(plan, split)
    if (delta === null) return { delta: null, total: null }
    sum += delta
    return { delta, total: sum }
  })
}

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
  plan?:       PacePlan | null   // with a target time or PR, splits are shown against an even pace to it
  // Shown beside the goal: the estimated finish while racing, or the finish time once done
  finish?:     { label: string; seconds: number } | null
  showTitle?:  boolean
  // For a list that scrolls inside a fixed-height panel: the pace summary stays put
  scroll?:     boolean
  listRef?:    Ref<HTMLDivElement>
}

export const SplitsList = ({ splits, useMetric, unitMeters, plan, finish, showTitle = true, scroll = false, listRef }: SplitsListProps) => {
  const suffix = useMetric ? 'k' : 'mi'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: scroll ? '100%' : undefined, minHeight: 0 }}>
      {showTitle && !plan && <p style={{ ...eyebrow, marginBottom: 10 }}>Splits</p>}
      {plan && <PlanSummary plan={plan} splits={splits} finish={finish ?? null} />}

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

// ── Racing a goal: how far off an even pace to it they are ──
const PlanSummary = ({ plan, splits, finish }: { plan: PacePlan; splits: Split[]; finish: { label: string; seconds: number } | null }) => {
  const overall  = overallDelta(plan, splits)
  // The last split with anything to say decides whether the total is growing or shrinking
  const latest   = runningDeltas(plan, splits).reduce<number>((last, d) => d.delta ?? last, 0)
  const strategy = plan.strategy ? PACE_STRATEGIES.find((s) => s.value === plan.strategy) : null
  const onPace   = overall !== null && Math.round(overall) === 0
  const time     = { color: C.textPrimary, fontFamily: F.display, letterSpacing: '.02em' }

  return (
    <div style={{ display: 'flex', alignItems: strategy ? 'flex-start' : 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 12, marginBottom: 10, borderBottom: `1px solid ${C.hairline}`, flexShrink: 0 }}>
      <div style={{ minWidth: 0 }}>
        <p style={eyebrow}>
          {plan.goal === 'target' ? 'Target' : 'PR'} <span style={time}>{fmtSplitTime(plan.totalSeconds)}</span>
          {finish && (
            <span style={{ whiteSpace: 'nowrap' }}>
              <span style={{ margin: '0 8px', color: C.hairline }}>|</span>
              {finish.label} <span style={time}>{fmtSplitTime(finish.seconds)}</span>
            </span>
          )}
        </p>
        {/* The runner's plan, so a slow start on a negative split doesn't worry anyone */}
        {strategy && (
          <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textSecondary, margin: '5px 0 0', lineHeight: 1.35 }}>
            <span style={{ color: C.textPrimary, fontWeight: 600 }}>{strategy.label} split</span> · {strategy.hint.toLowerCase()}
          </p>
        )}
      </div>
      {overall !== null && (
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: totalColor(overall, latest), lineHeight: 1.1 }}>
            {fmtDelta(overall)}
          </div>
          <p style={{ ...eyebrow, fontSize: 10, marginTop: 3 }}>{onPace ? 'On pace' : overall > 0 ? 'Behind' : 'Ahead'}</p>
        </div>
      )}
    </div>
  )
}

// Split, the even-pace time it should take, the time it took, the difference,
// and how far ahead or behind they are by the end of it
const PlanRows = ({ splits, plan, unitMeters, suffix }: { splits: Split[]; plan: PacePlan; unitMeters: number; suffix: string }) => {
  const col  = (width: number): CSSProperties => ({ width, flexShrink: 0, textAlign: 'right' })
  const head: CSSProperties = { ...eyebrow, fontSize: 9.5, letterSpacing: '.1em' }
  const num:  CSSProperties = { fontFamily: F.display, fontSize: 13, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
  const rows = runningDeltas(plan, splits)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ ...head, flex: 1 }}>Split</span>
        <span style={{ ...head, ...col(52) }}>Goal</span>
        <span style={{ ...head, ...col(54) }}>Time</span>
        <span style={{ ...head, ...col(54) }}>+/-</span>
        <span style={{ ...head, ...col(60) }}>Total</span>
      </div>

      {splits.map((split, i) => {
        const isCurrent        = split.state === 'current'
        const { delta, total } = rows[i]
        // The goal for the whole split, so it reads as a target even mid-split
        const planned = planSecondsBetween(plan, split.startDistance, isCurrent ? split.endDistance : split.startDistance + split.distance)

        return (
          <div key={split.index} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: isCurrent ? 0.5 : 1 }}>
            <span style={{ flex: 1, minWidth: 0, fontFamily: F.mono, fontSize: 13, color: C.textSecondary }}>
              {splitLabel(split, unitMeters, suffix)}
            </span>
            <span style={{ ...col(52), ...num, color: C.textTertiary }}>
              {fmtSplitTime(planned)}
            </span>
            <span style={{ ...col(54), ...num, fontWeight: 600, color: C.textPrimary }}>
              {fmtSplitTime(split.seconds)}
            </span>
            <span style={{ ...col(54), ...num, fontWeight: 700, color: delta === null ? C.textTertiary : deltaColor(delta) }}>
              {delta === null ? '--' : fmtDelta(delta)}
            </span>
            <span style={{ ...col(60), ...num, fontWeight: 700, color: total === null || delta === null ? C.textTertiary : totalColor(total, delta) }}>
              {total === null ? '--' : fmtDelta(total)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
