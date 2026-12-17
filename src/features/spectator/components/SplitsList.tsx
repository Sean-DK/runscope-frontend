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

// Gold rows drop the red/green for one dark ink - gold already says it was quick
export const GOLD_INK = '#2A1D02'

// A gold row bleeds a little past the column edges so the shine has room
const goldRow: CSSProperties = { margin: '0 -8px', padding: '5px 8px', borderRadius: 8 }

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
  // Split indexes that beat every split before them in this type of event
  golds?:      Set<number>
  // Split indexes through a stretch marked as bad data (GPS drift and the like)
  flagged?:    Set<number>
  // The runner's own finished runs: tap a split to mark it as bad data, or not
  onSplitTap?: (split: Split) => void
  // Spectators: tap a gold split to hear what it means
  onGoldTap?:  (split: Split) => void
  // Spectators: the best time still possible, shown in the header (null until
  // there's a gold to work it out from). Left out, the header shows the pace
  // strategy instead, and runs without a goal have no header.
  bestPossible?: number | null
}

export const SplitsList = ({ splits, useMetric, unitMeters, plan, finish, showTitle = true, scroll = false, listRef, golds, flagged, onSplitTap, onGoldTap, bestPossible }: SplitsListProps) => {
  const suffix = useMetric ? 'k' : 'mi'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: scroll ? '100%' : undefined, minHeight: 0 }}>
      {showTitle && !plan && <p style={{ ...eyebrow, marginBottom: 10 }}>Splits</p>}
      {plan
        ? <PlanSummary plan={plan} splits={splits} finish={finish ?? null} bestPossible={bestPossible} />
        : bestPossible !== undefined && <TimesSummary finish={finish ?? null} bestPossible={bestPossible} />}

      {splits.length === 0 ? (
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textTertiary, margin: 0 }}>
          First split at 1 {useMetric ? 'km' : 'mile'}
        </p>
      ) : (
        // Padded out to the side so a gold row's bleed isn't clipped when the list scrolls
        <div ref={listRef} style={{ flex: '1 1 auto', minHeight: 0, overflowY: scroll ? 'auto' : undefined, margin: '0 -8px', padding: '0 8px' }}>
          {plan
            ? <PlanRows splits={splits} plan={plan} unitMeters={unitMeters} suffix={suffix} golds={golds} flagged={flagged} onSplitTap={onSplitTap} onGoldTap={onGoldTap} />
            : <PaceRows splits={splits} unitMeters={unitMeters} suffix={suffix} golds={golds} flagged={flagged} onSplitTap={onSplitTap} onGoldTap={onGoldTap} />}
        </div>
      )}

      {/* Spectators may not know what gold means: point them at the explanation */}
      {onGoldTap && !!golds?.size && (
        <p style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 7, fontFamily: F.ui, fontSize: 11.5, color: C.textTertiary, margin: '12px 0 0' }}>
          <span className="rs-gold" style={{ width: 10, height: 10, borderRadius: 3, flexShrink: 0 }} />
          Tap a gold split to see what it means
        </p>
      )}
    </div>
  )
}

// ── No goal: bars scale with pace ──────────────────────────
// Slower splits run longer; the split being run right now is dimmed and fills up as it goes.
interface RowsProps {
  splits:      Split[]
  unitMeters:  number
  suffix:      string
  golds?:      Set<number>
  flagged?:    Set<number>
  onSplitTap?: (split: Split) => void
  onGoldTap?:  (split: Split) => void
}

// Amber warning mark beside a split marked as bad data
const FlagMark = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={C.amber} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} aria-label="Marked as erroneous">
    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
)

// What a row needs to be tappable, for splits that are done. Gold rows can
// be tapped on their own, for spectators.
const tapProps = (split: Split, gold: boolean, onSplitTap?: (split: Split) => void, onGoldTap?: (split: Split) => void) => {
  const onTap = onSplitTap ?? (gold ? onGoldTap : undefined)
  return onTap && split.state !== 'current'
    ? { onClick: () => onTap(split), role: 'button' as const, style: { cursor: 'pointer' } }
    : { style: {} }
}

const PaceRows = ({ splits, unitMeters, suffix, golds, flagged, onSplitTap, onGoldTap }: RowsProps) => {
  // Room for the warning mark beside the label when any split has one
  const labelWidth = flagged?.size ? 60 : 44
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
        const gold      = golds?.has(split.index) ?? false
        const bad       = flagged?.has(split.index) ?? false
        const tap       = tapProps(split, gold, onSplitTap, onGoldTap)
        return (
          <div
            key={split.index}
            {...tap}
            className={gold ? 'rs-gold' : undefined}
            style={{ display: 'flex', alignItems: 'center', gap: 12, opacity: isCurrent ? 0.5 : 1, ...tap.style, ...(gold ? goldRow : null) }}
          >
            <span style={{ width: labelWidth, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5, fontFamily: F.mono, fontSize: 13, color: gold ? GOLD_INK : C.textSecondary, fontWeight: gold ? 700 : undefined }}>
              {splitLabel(split, unitMeters, suffix)}
              {bad && <FlagMark />}
            </span>
            <div style={{ flex: 1, height: 7, borderRadius: 100, background: gold ? 'rgba(42,29,2,.18)' : 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
              <div style={{
                width:        `${barWidth(split) * 100}%`,
                height:       '100%',
                borderRadius: 100,
                background:   gold ? GOLD_INK : bad ? 'rgba(255,182,39,.45)' : C.volt,
                transition:   isCurrent ? 'width .5s ease' : undefined,
              }} />
            </div>
            <span style={{ width: 54, flexShrink: 0, textAlign: 'right', fontFamily: F.display, fontSize: 13, fontWeight: gold ? 800 : 600, fontVariantNumeric: 'tabular-nums', color: gold ? GOLD_INK : bad ? C.amber : C.textPrimary }}>
              {fmtSplitTime(split.seconds)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ── Racing a goal: how far off an even pace to it they are ──
const headerTime: CSSProperties = { color: C.textPrimary, fontFamily: F.display, letterSpacing: '.02em' }

// Like LiveSplit's: the time so far with every split left run at gold pace
const BestPossibleLine = ({ seconds }: { seconds: number | null }) => (
  <p style={{ ...eyebrow, marginTop: 6 }}>
    Best possible time <span style={headerTime}>{seconds !== null ? fmtSplitTime(seconds) : '--'}</span>
  </p>
)

// No goal: just where they're headed and the best they could still do
const TimesSummary = ({ finish, bestPossible }: { finish: { label: string; seconds: number } | null; bestPossible: number | null }) => (
  <div style={{ paddingBottom: 12, marginBottom: 10, borderBottom: `1px solid ${C.hairline}`, flexShrink: 0 }}>
    {finish && <p style={eyebrow}>{finish.label} <span style={headerTime}>{fmtSplitTime(finish.seconds)}</span></p>}
    <BestPossibleLine seconds={bestPossible} />
  </div>
)

const PlanSummary = ({ plan, splits, finish, bestPossible }: { plan: PacePlan; splits: Split[]; finish: { label: string; seconds: number } | null; bestPossible?: number | null }) => {
  const overall  = overallDelta(plan, splits)
  // The last split with anything to say decides whether the total is growing or shrinking
  const latest   = runningDeltas(plan, splits).reduce<number>((last, d) => d.delta ?? last, 0)
  // Spectators see the best possible time here; the strategy is still saved, just not shown to them for now
  const strategy = bestPossible === undefined && plan.strategy ? PACE_STRATEGIES.find((s) => s.value === plan.strategy) : null
  const twoLines = !!strategy || bestPossible !== undefined
  const onPace   = overall !== null && Math.round(overall) === 0
  const time     = headerTime

  return (
    <div style={{ display: 'flex', alignItems: twoLines ? 'flex-start' : 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 12, marginBottom: 10, borderBottom: `1px solid ${C.hairline}`, flexShrink: 0 }}>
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
        {bestPossible !== undefined && <BestPossibleLine seconds={bestPossible} />}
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
const PlanRows = ({ splits, plan, unitMeters, suffix, golds, flagged, onSplitTap, onGoldTap }: RowsProps & { plan: PacePlan }) => {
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
        const gold    = golds?.has(split.index) ?? false
        const bad     = flagged?.has(split.index) ?? false
        const ink     = (color: string) => gold ? GOLD_INK : color
        const tap     = tapProps(split, gold, onSplitTap, onGoldTap)

        return (
          <div
            key={split.index}
            {...tap}
            className={gold ? 'rs-gold' : undefined}
            style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: isCurrent ? 0.5 : 1, ...tap.style, ...(gold ? goldRow : null) }}
          >
            <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 5, fontFamily: F.mono, fontSize: 13, color: ink(C.textSecondary), fontWeight: gold ? 700 : undefined }}>
              {splitLabel(split, unitMeters, suffix)}
              {bad && <FlagMark />}
            </span>
            <span style={{ ...col(52), ...num, color: ink(C.textTertiary), fontWeight: gold ? 600 : undefined, opacity: gold ? 0.8 : undefined }}>
              {fmtSplitTime(planned)}
            </span>
            <span style={{ ...col(54), ...num, fontWeight: gold ? 800 : 600, color: bad ? C.amber : ink(C.textPrimary) }}>
              {fmtSplitTime(split.seconds)}
            </span>
            <span style={{ ...col(54), ...num, fontWeight: gold ? 800 : 700, color: ink(delta === null ? C.textTertiary : deltaColor(delta)) }}>
              {delta === null ? '--' : fmtDelta(delta)}
            </span>
            <span style={{ ...col(60), ...num, fontWeight: gold ? 800 : 700, color: ink(total === null || delta === null ? C.textTertiary : totalColor(total, delta)) }}>
              {total === null ? '--' : fmtDelta(total)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
