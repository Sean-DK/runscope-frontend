import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useEventHost } from '../features/events/hooks/useEventHost'
import { useUnits } from '../shared/hooks/useUnits'
import { routesApi } from '../features/routes/api'
import { Route } from '../features/routes/types'
import { eventsApi } from '../features/events/api'
import { PACE_STRATEGIES, PaceStrategy, TrackingSource } from '../features/events/types'
import { trackersApi } from '../features/trackers/api'
import { Tracker } from '../features/trackers/types'
import { splitUnitMeters } from '../features/spectator/utils/splits'
import { groupsApi } from '../features/groups/api'
import { GroupIcon } from '../features/events/components/GroupRaceCard'
import { fetchClient } from '../shared/utils/fetchClient'
import { C, F, screenPad } from '../shared/ds'
import { hapticHeavy, hapticLight, hapticMedium } from '../shared/utils/haptics'
import { RadioDot } from '../shared/components/RadioDot'
import { seriesApi } from '../features/series/api'
import { SeriesChoice, SeriesSummary } from '../features/series/types'
import { SeriesPicker } from '../features/series/components/SeriesPicker'
import { choiceIsValid, choiceName, cleanChoice, eventTypeLabel, fmtDuration, sameName } from '../features/series/format'

const formatDistance = (meters: number, useMetric: boolean): string =>
  useMetric
    ? `${(meters / 1000).toFixed(2)} km`
    : `${(meters / 1609.344).toFixed(2)} mi`

const fmtTime = (seconds: number): string => {
  const h   = Math.floor(seconds / 3600)
  const m   = Math.floor((seconds % 3600) / 60)
  const s   = seconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

interface PersonalRecord {
  distance:    string
  timeSeconds: number
}

const PR_LABELS: Record<string, string> = {
  OneMile:      '1 Mile',
  FiveK:        '5K',
  FiveMile:     '5 Mile',
  TenK:         '10K',
  HalfMarathon: 'Half Marathon',
  Marathon:     'Marathon',
}

// ── Shared step wrapper ────────────────────────────────────
const StepShell = ({
  title,
  subtitle,
  onBack,
  children,
}: {
  title:     string
  subtitle?: string
  onBack:    () => void
  children:  React.ReactNode
}) => (
  <div style={{
    flex:          1,
    display:       'flex',
    flexDirection: 'column',
    padding:       `24px ${screenPad}px 32px`,
    gap:           20,
    overflowY:     'auto',
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <button onClick={() => {
          hapticLight()
          onBack()
        }}
        style={{ background: 'none', border: 'none', color: C.textSecondary, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <div>
        <h1 style={{ fontFamily: F.display, fontSize: 22, fontWeight: 700, letterSpacing: '-.02em', color: C.textPrimary, margin: 0 }}>
          {title}
        </h1>
        {subtitle && (
          <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '2px 0 0' }}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {children}
  </div>
)

// ── Keypad ─────────────────────────────────────────────────
const TimeKeypad = ({
  onPush,
  onBack,
}: {
  digits:  number[]
  onPush:  (d: number) => void
  onBack:  () => void
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
    {[[1,2,3],[4,5,6],[7,8,9],['del',0,'']].map((row, ri) => (
      <div key={ri} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        {row.map((k, ki) => (
          <button
            key={ki}
            onClick={() => {
              hapticLight()
              if (k === 'del') onBack()
              else if (k !== '') onPush(Number(k))
            }}
            disabled={k === ''}
            style={{
              height:         56,
              borderRadius:   12,
              border:         k === '' ? 'none' : `1px solid ${C.hairline}`,
              background:     k === '' ? 'transparent' : C.elevated,
              color:          C.textPrimary,
              fontFamily:     k === 'del' ? F.ui : F.display,
              fontSize:       k === 'del' ? 13 : 22,
              fontWeight:     k === 'del' ? 600 : 500,
              cursor:         k === '' ? 'default' : 'pointer',
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'center',
            }}
          >
            {k === 'del' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.textPrimary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                <line x1="18" y1="9" x2="12" y2="15" /><line x1="12" y1="9" x2="18" y2="15" />
              </svg>
            ) : k === '' ? null : k}
          </button>
        ))}
      </div>
    ))}
  </div>
)

// ── Time display ───────────────────────────────────────────
const TimeDisplay = ({ digits }: { digits: number[] }) => {
  const [s1, s2, m1, m2, h1, h2] = digits
  const displayH = `${h2}${h1}`
  const displayM = `${m2}${m1}`
  const displayS = `${s2}${s1}`
  const isEmpty  = digits.every(x => x === 0)

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '8px 0' }}>
      {[displayH, displayM, displayS].map((val, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', gap: 4 }}>
            {val.split('').map((d, j) => (
              <div key={j} style={{
                width:              52,
                height:             64,
                borderRadius:       12,
                background:         C.elevated,
                border:             `1.5px solid ${C.hairline}`,
                display:            'flex',
                alignItems:         'center',
                justifyContent:     'center',
                fontFamily:         F.display,
                fontSize:           32,
                fontWeight:         700,
                fontVariantNumeric: 'tabular-nums',
                color:              isEmpty ? C.textTertiary : C.textPrimary,
              }}>
                {d}
              </div>
            ))}
          </div>
          {i < 2 && (
            <span style={{ fontFamily: F.display, fontSize: 28, fontWeight: 700, color: C.textTertiary, marginBottom: 4 }}>:</span>
          )}
        </div>
      ))}
    </div>
  )
}

// ── PR chips ───────────────────────────────────────────────
const PrChips = ({
  prs,
  selectedSeconds,
  onSelect,
}: {
  prs:             PersonalRecord[]
  selectedSeconds: number | null
  onSelect:        (seconds: number) => void
}) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
    {Object.keys(PR_LABELS)
      .filter((key) => prs.some((pr) => pr.distance === key))
      .map((key) => {
        const pr       = prs.find((p) => p.distance === key)!
        const isActive = selectedSeconds === pr.timeSeconds
        return (
          <button
            key={key}
            onClick={() => {
                hapticLight()
                onSelect(pr.timeSeconds)
            }}
            style={{
              padding:       '8px 14px',
              borderRadius:  100,
              border:        `1px solid ${isActive ? C.volt : C.hairline}`,
              background:    isActive ? 'rgba(200,249,78,0.1)' : C.elevated,
              cursor:        'pointer',
              display:       'flex',
              flexDirection: 'column',
              alignItems:    'center',
              gap:           2,
            }}
          >
            <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, color: isActive ? C.volt : C.textTertiary }}>
              {PR_LABELS[key]}
            </span>
            <span style={{ fontFamily: F.display, fontSize: 14, fontWeight: 700, color: isActive ? C.volt : C.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
              {fmtTime(pr.timeSeconds)}
            </span>
          </button>
        )
      })}
  </div>
)

// ── Pace strategy ──────────────────────────────────────────
const fmtPace = (seconds: number): string => {
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// The average pace the target works out to on this course
const averagePace = (targetSeconds: number, distance: number, useMetric: boolean): string =>
  `${fmtPace(targetSeconds / (distance / splitUnitMeters(useMetric)))}${useMetric ? '/km' : '/mi'} average`

const PaceStrategyPicker = ({
  value,
  onChange,
  targetSeconds,
  distance,
  useMetric,
}: {
  value:         PaceStrategy
  onChange:      (strategy: PaceStrategy) => void
  targetSeconds: number | null   // nothing to pace until there's a target
  distance:      number          // for the average pace
  useMetric:     boolean
}) => {
  const enabled = !!targetSeconds
  const current = PACE_STRATEGIES.find((s) => s.value === value)!

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: enabled ? 1 : 0.4, transition: 'opacity .2s' }}>
      <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0, textAlign: 'center' }}>
        Pace strategy
      </p>
      <div role="radiogroup" style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 100, background: C.surface, border: `1px solid ${C.hairline}` }}>
        {PACE_STRATEGIES.map((s) => {
          const selected = s.value === value
          return (
            <button
              key={s.value}
              role="radio"
              aria-checked={selected}
              disabled={!enabled}
              onClick={() => {
                if (selected) return
                hapticLight()
                onChange(s.value)
              }}
              style={{
                flex:         1,
                padding:      '8px 0',
                borderRadius: 100,
                border:       'none',
                background:   selected ? C.voltSoft : 'transparent',
                color:        selected ? C.volt : C.textSecondary,
                fontFamily:   F.ui,
                fontSize:     13,
                fontWeight:   700,
                cursor:       enabled ? 'pointer' : 'default',
                transition:   'background .15s, color .15s',
              }}
            >
              {s.label}
            </button>
          )
        })}
      </div>
      <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textSecondary, margin: 0, textAlign: 'center', minHeight: 17 }}>
        {current.hint}
        {targetSeconds && distance > 0 && (
          <span style={{ color: C.textTertiary }}> · {averagePace(targetSeconds, distance, useMetric)}</span>
        )}
      </p>
    </div>
  )
}

// ── Step 2: Target time ────────────────────────────────────
const TargetTimeStep = ({
  prs,
  initial,
  initialStrategy,
  distance,
  useMetric,
  onNext,
  onBack,
  onSkip,
}: {
  prs:             PersonalRecord[]
  initial:         number | null
  initialStrategy: PaceStrategy
  distance:        number          // the course being raced, for the average pace
  useMetric:       boolean
  onNext:          (seconds: number | null, strategy: PaceStrategy) => void
  onBack:          () => void
  onSkip:          () => void
}) => {
  const toDigits = (seconds: number): number[] => {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    return [s % 10, Math.floor(s / 10), m % 10, Math.floor(m / 10), h % 10, Math.floor(h / 10)]
  }

  const [digits, setDigits] = useState<number[]>(initial ? toDigits(initial) : [0,0,0,0,0,0])

  const [s1, s2, m1, m2, h1, h2] = digits
  const totalSeconds = parseInt(`${h2}${h1}`) * 3600 + parseInt(`${m2}${m1}`) * 60 + parseInt(`${s2}${s1}`)
  const isValid = totalSeconds > 0
  const [strategy, setStrategy] = useState<PaceStrategy>(initialStrategy)

  return (
    <StepShell title="Target time" subtitle="Optional - set a goal to race against." onBack={onBack}>
      {prs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0, textAlign: 'center' }}>
            Load from PR
          </p>
          <PrChips
            prs={prs}
            selectedSeconds={isValid ? totalSeconds : null}
            onSelect={(s) => setDigits(toDigits(s))}
          />
        </div>
      )}

      <TimeDisplay digits={digits} />

      <PaceStrategyPicker
        value={strategy}
        onChange={setStrategy}
        targetSeconds={isValid ? totalSeconds : null}
        distance={distance}
        useMetric={useMetric}
      />

      <TimeKeypad
        digits={digits}
        onPush={(d) => setDigits((prev) => [d, ...prev.slice(0, 5)])}
        onBack={() => setDigits((prev) => [...prev.slice(1), 0])}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
        <button
          onClick={() => {
            hapticMedium()
            onNext(isValid ? totalSeconds : null, strategy)
          }}
          style={{
            padding:      '15px',
            borderRadius: 14,
            border:       'none',
            background:   C.volt,
            color:        C.base,
            fontFamily:   F.ui,
            fontSize:     15,
            fontWeight:   700,
            cursor:       'pointer',
          }}
        >
          {isValid ? 'Next' : 'Skip'}
        </button>
        {isValid && (
          <button onClick={() => {
            hapticLight()
            onSkip()
          }}
          style={{ padding: '12px', borderRadius: 14, border: 'none', background: 'none', color: C.textTertiary, fontFamily: F.ui, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            Continue without a target
          </button>
        )}
      </div>
    </StepShell>
  )
}

// ── Step 3: PR selection ───────────────────────────────────
const PrStep = ({
  prs,
  initial,
  onNext,
  onBack,
  onSkip,
}: {
  prs:     PersonalRecord[]
  initial: number | null
  onNext:  (seconds: number | null) => void
  onBack:  () => void
  onSkip:  () => void
}) => {
  const [selected, setSelected] = useState<number | null>(initial)

  return (
    <StepShell title="Share your PR" subtitle="Let spectators see how you compare to your best." onBack={onBack}>
      {prs.length === 0 ? (
        <div style={{ padding: '20px', background: C.surface, borderRadius: 14, border: `1px solid ${C.hairline}`, textAlign: 'center' }}>
          <p style={{ fontFamily: F.ui, fontSize: 14, color: C.textSecondary, margin: 0 }}>
            You haven't set any PRs yet. Add them on the You page.
          </p>
        </div>
      ) : (
        <PrChips
          prs={prs}
          selectedSeconds={selected}
          onSelect={(s) => setSelected((prev) => prev === s ? null : s)}
        />
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
        <button
          onClick={() => {
            hapticMedium()
            onNext(selected)
          }}
          style={{
            padding:      '15px',
            borderRadius: 14,
            border:       'none',
            background:   C.volt,
            color:        C.base,
            fontFamily:   F.ui,
            fontSize:     15,
            fontWeight:   700,
            cursor:       'pointer',
          }}
        >
          {selected !== null ? 'Next' : 'Skip'}
        </button>
        {selected !== null && (
          <button onClick={() => {
            hapticLight()
            onSkip()
           }}
           style={{ padding: '12px', borderRadius: 14, border: 'none', background: 'none', color: C.textTertiary, fontFamily: F.ui, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            Continue without sharing a PR
          </button>
        )}
      </div>
    </StepShell>
  )
}

// ── Step 4: Confirm ────────────────────────────────────────
const ConfirmStep = ({
  route,
  eventName,
  targetTimeSeconds,
  prTimeSeconds,
  paceStrategy,
  groupLabel,
  tracking,
  useMetric,
  isStarting,
  error,
  onStart,
  onBack,
  onResume,
}: {
  route:             Route
  eventName:         string | null
  targetTimeSeconds: number | null
  prTimeSeconds:     number | null
  paceStrategy:      PaceStrategy
  groupLabel:        string | null
  tracking:          TrackingSource | null   // null: no tracker linked, so no choice to show
  useMetric:         boolean
  isStarting:        boolean
  error:             string | null
  onStart:           () => void
  onBack:            () => void
  onResume:          (() => void) | null   // a race is already in progress - go back to it
}) => (
  <StepShell title="Ready to race?" onBack={onBack}>
    {/* Summary card */}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1, borderRadius: 16, overflow: 'hidden', border: `1px solid ${C.hairline}` }}>
      {eventName && <SummaryRow label="Event" value={eventName} />}
      <SummaryRow label="Route" value={route.name} />
      <SummaryRow label="Distance" value={formatDistance(route.totalDistance, useMetric)} />
      {groupLabel && <SummaryRow label="Group race" value={groupLabel} highlight />}
      <SummaryRow label="Target time" value={targetTimeSeconds ? fmtTime(targetTimeSeconds) : '--'} highlight={!!targetTimeSeconds} />
      {targetTimeSeconds && <SummaryRow label="Pace strategy" value={`${paceStrategy} split`} highlight />}
      <SummaryRow label="Shared PR" value={prTimeSeconds ? fmtTime(prTimeSeconds) : '--'} highlight={!!prTimeSeconds} />
      {tracking && <SummaryRow label="Tracked by" value={tracking === 'Tracker' ? 'GPS tracker' : 'Phone'} highlight={tracking === 'Tracker'} />}
    </div>

    {/* Info callout */}
    <div style={{ padding: '14px 16px', background: 'rgba(59,130,246,0.08)', borderRadius: 12, border: '1px solid rgba(59,130,246,0.2)' }}>
      <p style={{ fontFamily: F.ui, fontSize: 13, color: '#93c5fd', lineHeight: 1.6, margin: 0 }}>
        Your run starts immediately so spectators can join. {clockStarts(tracking)}
      </p>
    </div>

    {error && (
      <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, margin: 0, textAlign: 'center' }}>{error}</p>
    )}

    {onResume && (
      <button
        onClick={() => {
          hapticLight()
          onResume()
        }}
        style={{
          width:        '100%',
          padding:      '14px',
          borderRadius: 14,
          border:       `1px solid ${C.hairline}`,
          background:   C.elevated,
          color:        C.textPrimary,
          fontFamily:   F.ui,
          fontSize:     15,
          fontWeight:   700,
          cursor:       'pointer',
        }}
      >
        Resume your run
      </button>
    )}

    <div style={{ marginTop: 'auto' }}>
      <button
        onClick={() => {
            hapticHeavy()
            onStart()
        }}
        disabled={isStarting}
        style={{
          width:        '100%',
          padding:      '16px',
          borderRadius: 14,
          border:       'none',
          background:   isStarting ? C.elevated : C.volt,
          color:        isStarting ? C.textTertiary : C.base,
          fontFamily:   F.ui,
          fontWeight:   700,
          fontSize:     16,
          cursor:       isStarting ? 'not-allowed' : 'pointer',
        }}
      >
        {isStarting ? 'Starting...' : groupLabel?.startsWith('With ') ? 'Join & Start Run' : 'Start Run'}
      </button>
    </div>
  </StepShell>
)

const SummaryRow = ({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', background: C.surface, gap: 12 }}>
    <span style={{ fontFamily: F.ui, fontSize: 14, color: C.textSecondary }}>{label}</span>
    <span style={{ fontFamily: F.display, fontSize: 15, fontWeight: 600, color: highlight ? C.volt : C.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
      {value}
    </span>
  </div>
)

// How the tracker's doing, so it's clear before relying on it
const trackerNote = (t: Tracker): string => {
  const parts = [`IMEI ending ${t.imei.slice(-4)}`]
  if (t.batteryPercent !== null) parts.push(`battery ${t.batteryPercent}%`)
  return ` ${parts.join(' · ')}.`
}

// When the race clock starts, for the info callouts
const clockStarts = (tracking: TrackingSource | null) =>
  tracking === 'Tracker'
    ? 'Your race clock starts when your tracker sees you take off from the start line.'
    : "Your race clock won't start until you cross the start line."

// ── Group race toggle ──────────────────────────────────────
const GroupToggle = ({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) => (
  <button
    onClick={() => {
      hapticLight()
      onChange(!on)
    }}
    role="switch"
    aria-checked={on}
    style={{
      display:      'flex',
      alignItems:   'center',
      gap:          12,
      width:        '100%',
      padding:      '14px 16px',
      borderRadius: 16,
      border:       `1px solid ${on ? 'rgba(200,249,78,0.35)' : C.hairline}`,
      background:   C.surface,
      cursor:       'pointer',
      textAlign:    'left',
      transition:   'border-color .15s',
    }}
  >
    <div style={{ width: 36, height: 36, borderRadius: 10, background: C.elevated, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <GroupIcon color={on ? C.volt : C.textSecondary} />
    </div>
    <div style={{ flex: 1 }}>
      <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary }}>
        Group race
      </div>
      <div style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, marginTop: 2, lineHeight: 1.45 }}>
        Let other runners join with your run code so spectators can follow everyone at once.
      </div>
    </div>
    <div style={{
      width:        44,
      height:       26,
      borderRadius: 100,
      background:   on ? C.volt : C.elevated,
      border:       `1px solid ${on ? C.volt : C.hairline}`,
      position:     'relative',
      flexShrink:   0,
      transition:   'background .15s',
    }}>
      <div style={{
        position:     'absolute',
        top:          2,
        left:         on ? 20 : 2,
        width:        20,
        height:       20,
        borderRadius: '50%',
        background:   on ? C.base : C.textSecondary,
        transition:   'left .15s',
      }} />
    </div>
  </button>
)

// ── Course choice (joining a group race) ───────────────────
const CourseOption = ({ selected, title, detail, onClick }: {
  selected: boolean
  title:    string
  detail:   string
  onClick:  () => void
}) => (
  <button
    onClick={() => {
      if (selected) return
      hapticLight()
      onClick()
    }}
    role="radio"
    aria-checked={selected}
    style={{
      display:      'flex',
      alignItems:   'center',
      gap:          12,
      width:        '100%',
      padding:      '14px 16px',
      borderRadius: 16,
      border:       `1px solid ${selected ? 'rgba(200,249,78,0.35)' : C.hairline}`,
      background:   C.surface,
      cursor:       'pointer',
      textAlign:    'left',
      transition:   'border-color .15s',
    }}
  >
    <div style={{ flex: 1 }}>
      <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary }}>{title}</div>
      <div style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, marginTop: 2, lineHeight: 1.45 }}>{detail}</div>
    </div>
    <RadioDot on={selected} />
  </button>
)

const MyRoutePicker = ({ routes, selectedId, useMetric, onSelect }: {
  routes:     Route[] | null
  selectedId: string | null
  useMetric:  boolean
  onSelect:   (id: string) => void
}) => {
  if (routes === null) {
    return <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0, textAlign: 'center' }}>Loading your routes...</p>
  }
  if (routes.length === 0) {
    return (
      <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0, textAlign: 'center', lineHeight: 1.5 }}>
        You don't have any routes yet. Build one from the Routes tab first.
      </p>
    )
  }
  return (
    <div style={{ background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16, maxHeight: 248, overflowY: 'auto' }}>
      {routes.map((r, i) => {
        const on = r.id === selectedId
        return (
          <button
            key={r.id}
            onClick={() => {
              if (on) return
              hapticLight()
              onSelect(r.id)
            }}
            role="radio"
            aria-checked={on}
            style={{
              display:     'flex',
              alignItems:  'center',
              gap:         12,
              width:       '100%',
              padding:     '13px 16px',
              border:      'none',
              borderTop:   i === 0 ? 'none' : `1px solid ${C.hairline}`,
              background:  'transparent',
              cursor:      'pointer',
              textAlign:   'left',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.name}
              </div>
              <div style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, marginTop: 2 }}>
                {formatDistance(r.totalDistance, useMetric)}
              </div>
            </div>
            <RadioDot on={on} />
          </button>
        )
      })}
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────
type Step = 'setup' | 'event' | 'target' | 'pr' | 'confirm'

export const EventSetupPage = () => {
  const navigate       = useNavigate()
  const [searchParams] = useSearchParams()
  const routeId        = searchParams.get('routeId')
  // Joining someone else's group race - the code is any runner's event code in that group
  const groupCode      = searchParams.get('groupCode')?.toUpperCase() ?? null
  const isJoining      = !!groupCode
  // Started from an event's page: they pick the route here
  const seriesParam    = !groupCode && !routeId ? searchParams.get('seriesId') : null
  const { startEvent, joinGroup, rehydrateActiveEvent, canResume, isStarting, error, activeEvent } = useEventHost()
  const { useMetric }  = useUnits()

  const [route, setRoute]                       = useState<Route | null>(null)
  const [isLoading, setIsLoading]               = useState(true)
  const [loadError, setLoadError]               = useState<string | null>(null)
  const [prs, setPrs]                           = useState<PersonalRecord[]>([])
  const [step, setStep]                         = useState<Step>('setup')
  const [targetTimeSeconds, setTargetTime]      = useState<number | null>(null)
  const [prTimeSeconds, setPrTime]              = useState<number | null>(null)
  const [paceStrategy, setPaceStrategy]         = useState<PaceStrategy>('Even')
  const [openToGroup, setOpenToGroup]           = useState(false)
  const [groupHost, setGroupHost]               = useState<{ name: string; runnerCount: number } | null>(null)
  // Joining: race the host's course, or one of your own (e.g. a 10K alongside a half)
  const [courseChoice, setCourseChoice]         = useState<'host' | 'own'>('host')
  const [myRoutes, setMyRoutes]                 = useState<Route[] | null>(null)
  const [ownRouteId, setOwnRouteId]             = useState<string | null>(null)
  // Which event this run is filed under, e.g. Akron Marathon
  const [seriesList, setSeriesList]             = useState<SeriesSummary[] | null>(null)
  const [seriesChoice, setSeriesChoice]         = useState<SeriesChoice | null>(null)
  // What a new event is called unless they say otherwise: the route, or the host's event
  const [suggestedName, setSuggestedName]       = useState<string | null>(null)
  // Starting from an event: the route they pick, defaulting to the one they ran it on last
  const [pickRouteId, setPickRouteId]           = useState<string | null>(null)
  const [routeTouched, setRouteTouched]         = useState(false)
  // With a tracker linked, the run can be tracked by it instead of the phone
  const [tracker, setTracker]                   = useState<Tracker | null>(null)
  const [trackingSource, setTrackingSource]     = useState<TrackingSource>('Phone')

  useEffect(() => {
    const loadPrs = fetchClient<PersonalRecord[]>('/api/users/me/prs').catch(() => [])
    seriesApi.list().then(setSeriesList).catch(() => setSeriesList([]))
    trackersApi.mine().then(setTracker).catch(() => setTracker(null))

    if (seriesParam) {
      Promise.all([routesApi.getAll(), loadPrs])
        .then(([routes, p]) => { setMyRoutes(routes); setPrs(p) })
        .catch(() => setMyRoutes([]))
        .finally(() => setIsLoading(false))
      return
    }

    if (groupCode) {
      // Their own routes, in case they're racing a different distance
      routesApi.getAll().then(setMyRoutes).catch(() => setMyRoutes([]))

      // Load the group's course via the code the runner was given
      eventsApi.getByCode(groupCode)
        .then(async (event) => {
          if (!event.groupId) {
            setLoadError("This runner hasn't opened their run to other runners.")
            return
          }
          const [group, p] = await Promise.all([groupsApi.getById(event.groupId), loadPrs])
          const host = group.runners.find((r) => r.isHost) ?? group.runners[0]
          setRoute(event.route)
          setSuggestedName(event.seriesName ?? event.route.name)
          setPrs(p)
          setGroupHost({ name: host?.runnerName ?? 'another runner', runnerCount: group.runners.length })
        })
        .catch(() => setLoadError('Run not found. Check the code and try again.'))
        .finally(() => setIsLoading(false))
      return
    }

    if (!routeId) { navigate('/routes'); return }
    Promise.all([
      routesApi.getById(routeId),
      loadPrs,
    ]).then(([r, p]) => {
      setRoute(r)
      setSuggestedName(r.name)
      setPrs(p)
    }).catch(() => setLoadError('Route not found.'))
      .finally(() => setIsLoading(false))
  }, [routeId, groupCode, seriesParam, navigate])

  // Painless by default: the event they came from, else one already named
  // after this route (or the host's event), else a new one by that name
  useEffect(() => {
    if (seriesChoice || !seriesList) return
    if (seriesParam) {
      if (seriesList.some((s) => s.id === seriesParam)) setSeriesChoice({ seriesId: seriesParam })
      else setLoadError('Event not found.')
      return
    }
    if (!suggestedName) return
    const match = seriesList.find((s) => sameName(s.name, suggestedName))
    setSeriesChoice(match ? { seriesId: match.id } : { newSeriesName: suggestedName, newSeriesType: null, newSeriesCustomDistanceMeters: null })
  }, [seriesList, seriesChoice, seriesParam, suggestedName])

  // Starting from an event, the route defaults to the one it was last run on
  const chosenSeriesId = seriesChoice?.seriesId ?? null
  useEffect(() => {
    if (!seriesParam || routeTouched || !myRoutes) return
    let cancelled = false
    const fallback = myRoutes[0]?.id ?? null
    if (!chosenSeriesId) { setPickRouteId((id) => id ?? fallback); return }
    seriesApi.get(chosenSeriesId)
      .then((detail) => {
        if (cancelled) return
        const last = detail.runs.find((run) => run.routeId && myRoutes.some((m) => m.id === run.routeId))
        setPickRouteId(last?.routeId ?? fallback)
      })
      .catch(() => { if (!cancelled) setPickRouteId((id) => id ?? fallback) })
    return () => { cancelled = true }
  }, [seriesParam, chosenSeriesId, myRoutes, routeTouched])

  useEffect(() => {
    if (activeEvent) navigate(`/events/${activeEvent.id}/host`)
  }, [activeEvent, navigate])

  const ownRoute = courseChoice === 'own' ? myRoutes?.find((r) => r.id === ownRouteId) ?? null : null
  // The course this runner will actually race
  const raceRoute = seriesParam
    ? myRoutes?.find((r) => r.id === pickRouteId) ?? null
    : isJoining && courseChoice === 'own' ? ownRoute : route
  const eventName = choiceName(seriesChoice, seriesList)
  const canGo     = !!raceRoute && !!seriesChoice
  // A new event still needs its type before the run can start
  const needsType = !!seriesChoice && !choiceIsValid(seriesChoice)

  // Only a confirmed tracker can track a run
  const hasTracker = tracker?.status === 'Linked'
  const tracking: TrackingSource | null = hasTracker ? trackingSource : null

  const handleStart = () => {
    const goals = { targetTimeSeconds, prTimeSeconds, paceStrategy: targetTimeSeconds ? paceStrategy : null }
    if (!choiceIsValid(seriesChoice)) return
    const series = cleanChoice(seriesChoice)
    if (groupCode) {
      joinGroup(groupCode, goals, ownRoute?.id, series, tracking ?? 'Phone')
    } else if (raceRoute) {
      startEvent(raceRoute.id, goals, openToGroup, series, tracking ?? 'Phone')
    }
  }

  const groupLabel = isJoining
    ? `With ${groupHost?.name ?? 'group'}`
    : openToGroup ? 'Open to runners' : null

  if (isLoading) {
    return (
      <div style={centerStyle}>
        <div style={{ width: 28, height: 28, borderRadius: '50%', border: `2.5px solid ${C.hairline}`, borderTopColor: C.volt, animation: 'rsSpin 0.7s linear infinite' }} />
        <style>{`@keyframes rsSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  if (loadError || (!route && !seriesParam)) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.red, marginBottom: 16, textAlign: 'center', padding: `0 ${screenPad}px` }}>{loadError ?? 'Route not found.'}</p>
        <button onClick={() => {
            hapticLight()
            navigate(isJoining ? '/groups/join' : seriesParam ? '/series' : '/routes')
        }}
        style={{ padding: '10px 20px', borderRadius: 10, border: `1px solid ${C.hairline}`, background: C.elevated, color: C.textSecondary, fontFamily: F.ui, cursor: 'pointer' }}>
          {isJoining ? 'Try another code' : seriesParam ? 'Back to Events' : 'Back to Routes'}
        </button>
      </div>
    )
  }

  if (step === 'target') {
    return (
      <TargetTimeStep
        prs={prs}
        initial={targetTimeSeconds}
        initialStrategy={paceStrategy}
        distance={(raceRoute ?? route)!.totalDistance}
        useMetric={useMetric}
        onNext={(s, strategy) => { setTargetTime(s); setPaceStrategy(strategy); setStep('pr') }}
        onBack={() => setStep('setup')}
        onSkip={() => { setTargetTime(null); setStep('pr') }}
      />
    )
  }

  if (step === 'pr') {
    return (
      <PrStep
        prs={prs}
        initial={prTimeSeconds}
        onNext={(s) => { setPrTime(s); setStep('confirm') }}
        onBack={() => setStep('target')}
        onSkip={() => { setPrTime(null); setStep('confirm') }}
      />
    )
  }

  if (step === 'confirm') {
    return (
      <ConfirmStep
        route={(raceRoute ?? route)!}
        eventName={eventName}
        targetTimeSeconds={targetTimeSeconds}
        prTimeSeconds={prTimeSeconds}
        paceStrategy={paceStrategy}
        groupLabel={groupLabel}
        tracking={tracking}
        useMetric={useMetric}
        isStarting={isStarting}
        error={error}
        onStart={handleStart}
        onBack={() => setStep('pr')}
        // Restoring the event sends us to the host screen (see the activeEvent effect)
        onResume={canResume ? () => { rehydrateActiveEvent() } : null}
      />
    )
  }

  if (step === 'event') {
    return (
      <StepShell title="Which event?" subtitle="Gold splits compare against your earlier runs of the same type" onBack={() => setStep('setup')}>
        <SeriesPicker
          series={seriesList}
          choice={seriesChoice}
          onChange={setSeriesChoice}
          suggestName={suggestedName ?? raceRoute?.name ?? ''}
          maxHeight={9999}
        />
        <div style={{ marginTop: 'auto' }}>
          <button
            onClick={() => { if (!choiceIsValid(seriesChoice)) return; hapticMedium(); setStep('setup') }}
            disabled={!choiceIsValid(seriesChoice)}
            style={{
              width: '100%', padding: '16px', borderRadius: 14, border: 'none',
              background: choiceIsValid(seriesChoice) ? C.volt : C.elevated, color: choiceIsValid(seriesChoice) ? C.base : C.textTertiary,
              fontFamily: F.ui, fontWeight: 700, fontSize: 16, cursor: choiceIsValid(seriesChoice) ? 'pointer' : 'default',
            }}
          >
            Done
          </button>
        </div>
      </StepShell>
    )
  }

  const chosenSeries = seriesChoice?.seriesId ? seriesList?.find((s) => s.id === seriesChoice.seriesId) ?? null : null

  // Step 1: Setup
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: `24px ${screenPad}px 32px`, gap: 20, color: C.textPrimary }}>

      {/* Back + title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={() => {
            hapticMedium()
            navigate(isJoining ? '/groups/join' : seriesParam ? `/series/${seriesParam}` : `/routes/${routeId}`)
          }}
          style={{ background: 'none', border: 'none', color: C.textSecondary, cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <h1 style={{ fontFamily: F.display, fontSize: 22, fontWeight: 700, letterSpacing: '-.01em', color: C.textPrimary, margin: 0 }}>
          {isJoining ? 'Join Group Race' : 'Start Run'}
        </h1>
      </div>

      {/* Event - picked for them, a tap to change */}
      <EventCard
        name={eventName}
        detail={chosenSeries
          ? `${eventTypeLabel(chosenSeries.type, chosenSeries.customDistanceMeters, useMetric)} · ${chosenSeries.runCount} ${chosenSeries.runCount === 1 ? 'run' : 'runs'}${chosenSeries.bestSeconds !== null ? ` · best ${fmtDuration(chosenSeries.bestSeconds)}` : ''}`
          : !eventName ? 'Pick an event'
          : seriesChoice && seriesChoice.seriesId === undefined && seriesChoice.newSeriesType && !needsType
          ? `New event · ${eventTypeLabel(seriesChoice.newSeriesType, seriesChoice.newSeriesCustomDistanceMeters, useMetric)}`
          : 'New event'}
        warning={needsType ? 'Pick what type of event this is' : null}
        onChange={() => { hapticLight(); setStep('event') }}
      />

      {/* Starting from an event: which route this time */}
      {seriesParam && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
            Route
          </p>
          <MyRoutePicker
            routes={myRoutes}
            selectedId={pickRouteId}
            useMetric={useMetric}
            onSelect={(id) => { setRouteTouched(true); setPickRouteId(id) }}
          />
        </div>
      )}

      {/* Route summary card */}
      {route && <div style={{ padding: '16px 18px', background: C.surface, borderRadius: 16, border: `1px solid ${C.hairline}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
          {isJoining ? "Host's course" : 'Selected Route'}
        </p>
        <p style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, color: C.textPrimary, margin: 0 }}>
          {route.name}
        </p>
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0 }}>
          {formatDistance(route.totalDistance, useMetric)} · {route.waypoints.length} waypoints
        </p>
        {isJoining && groupHost && (
          <p style={{ fontFamily: F.ui, fontSize: 13, color: C.volt, margin: '4px 0 0', fontWeight: 600 }}>
            Hosted by {groupHost.name} · {groupHost.runnerCount} {groupHost.runnerCount === 1 ? 'runner' : 'runners'}
          </p>
        )}
      </div>}

      {!isJoining && <GroupToggle on={openToGroup} onChange={setOpenToGroup} />}

      {isJoining && route && (
        <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
            Your course
          </p>
          <CourseOption
            selected={courseChoice === 'host'}
            title="Race the same course"
            detail={`${formatDistance(route.totalDistance, useMetric)} · saved to your routes`}
            onClick={() => setCourseChoice('host')}
          />
          <CourseOption
            selected={courseChoice === 'own'}
            title="Use one of my routes"
            detail="Racing a different distance on the day, like a 10K alongside a half."
            onClick={() => setCourseChoice('own')}
          />
          {courseChoice === 'own' && (
            <MyRoutePicker routes={myRoutes} selectedId={ownRouteId} useMetric={useMetric} onSelect={setOwnRouteId} />
          )}
        </div>
      )}

      {hasTracker && tracker && (
        <div role="radiogroup" aria-label="Tracked by" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
            Tracked by
          </p>
          <CourseOption
            selected={trackingSource === 'Phone'}
            title="Phone"
            detail="Carry your phone. The clock starts as you cross the start line."
            onClick={() => setTrackingSource('Phone')}
          />
          <CourseOption
            selected={trackingSource === 'Tracker'}
            title="GPS tracker"
            detail={`Leave your phone behind. The clock starts when you take off from the start line.${trackerNote(tracker)}`}
            onClick={() => setTrackingSource('Tracker')}
          />
        </div>
      )}

      {/* Info callout */}
      <div style={{ padding: '14px 16px', background: 'rgba(59,130,246,0.08)', borderRadius: 12, border: '1px solid rgba(59,130,246,0.2)' }}>
        <p style={{ fontFamily: F.ui, fontSize: 13, color: '#93c5fd', lineHeight: 1.6, margin: 0 }}>
          {!isJoining
            ? `Your run starts immediately so spectators can join. ${clockStarts(tracking)}`
            : courseChoice === 'own'
            ? `You'll get your own run code. Spectators see everyone on one map, each on their own course. ${clockStarts(tracking)}`
            : `You'll get your own run code, and the course will be saved to your routes. ${clockStarts(tracking)}`}
        </p>
      </div>

      {/* Actions */}
      <div style={{ marginTop: 'auto' }}>
        <button
          onClick={() => {
            if (!canGo) return
            hapticMedium()
            setStep(needsType ? 'event' : 'target')
          }}
          disabled={!canGo}
          style={{
            width: '100%', padding: '16px', borderRadius: 14, border: 'none',
            background: canGo ? C.volt : C.elevated, color: canGo ? C.base : C.textTertiary,
            fontFamily: F.ui, fontWeight: 700, fontSize: 16, cursor: canGo ? 'pointer' : 'default',
          }}
        >
          Next
        </button>
      </div>
    </div>
  )
}

const EventCard = ({ name, detail, warning, onChange }: { name: string | null; detail: string; warning: string | null; onChange: () => void }) => (
  <button
    onClick={onChange}
    style={{
      display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '14px 16px 14px 18px',
      background: C.surface, borderRadius: 16, border: `1px solid ${warning ? 'rgba(255,182,39,0.45)' : C.hairline}`, cursor: 'pointer', textAlign: 'left',
    }}
  >
    <div style={{ flex: 1, minWidth: 0 }}>
      <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
        Event
      </p>
      <p style={{ fontFamily: F.display, fontSize: 18, fontWeight: 700, color: name ? C.textPrimary : C.textTertiary, margin: '4px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {name ?? 'Loading...'}
      </p>
      <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textSecondary, margin: '3px 0 0' }}>{detail}</p>
      {warning && <p style={{ fontFamily: F.ui, fontSize: 12.5, fontWeight: 600, color: C.amber, margin: '3px 0 0' }}>{warning}</p>}
    </div>
    <span style={{ flexShrink: 0, fontFamily: F.ui, fontSize: 13, fontWeight: 700, color: C.volt }}>Change</span>
  </button>
)

const centerStyle: React.CSSProperties = {
  flex:           1,
  display:        'flex',
  flexDirection:  'column',
  alignItems:     'center',
  justifyContent: 'center',
  gap:            12,
}