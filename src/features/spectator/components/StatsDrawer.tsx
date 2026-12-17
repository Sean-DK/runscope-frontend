import { C, F, screenPad } from '../../../shared/ds'
import { CANCEL_REASONS, EventLocation, RaceEvent } from '../../events/types'
import { ConnectionStatus, SpectatorStats } from '../types'
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { hapticLight } from '../../../shared/utils/haptics'
import { Split, bestPossibleSeconds, computeSplits, flaggedSplitIndexes, goldSplitIndexes, pacePlanFor, splitUnitMeters } from '../utils/splits'
import { recordFor, useSplitRecords } from '../../series/hooks/useSplitRecords'
import { SplitsList } from './SplitsList'
import { GoldSplitInfo, goldSplitMessage } from './GoldSplitInfo'

const MILE = 1609.344
const KM   = 1000
const FINISH_DELAY_MS = 1200

const fmtPace = (spm: number | null, metric: boolean): string => {
  if (spm === null) return '--'
  const spu = metric ? spm / (MILE / KM) : spm
  const m   = Math.floor(spu / 60)
  const s   = Math.round(spu % 60)
  return `${m}:${String(s).padStart(2, '0')}${metric ? '/km' : '/mi'}`
}

const fmtElapsed = (seconds: number | null): string => {
  if (seconds === null) return '--'
  const h   = Math.floor(seconds / 3600)
  const m   = Math.floor((seconds % 3600) / 60)
  const s   = seconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

const fmtDist = (meters: number | null, metric: boolean): string => {
  if (meters === null) return '--'
  return metric
    ? `${(meters / KM).toFixed(2)} km`
    : `${(meters / MILE).toFixed(2)} mi`
}

const fmtETA = (ts: string | null): string => {
  if (!ts) return '--'
  return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

interface StatsDrawerProps {
  event:            RaceEvent
  stats:            SpectatorStats
  connectionStatus: ConnectionStatus
  drawerOpen:       boolean
  onToggleDrawer:   () => void
  useMetric:        boolean
  runnerName?:      string            // group races - personalises the copy
  header?:          React.ReactNode   // group races - runner switcher above the card
  controls?:        React.ReactNode   // replays - playback controls at the very top
  history?:         EventLocation[]   // the runner's track so far - enables splits
  nowMs?:           number            // replays - the moment being shown, instead of the real clock
  onReplay?:        () => void        // shows a "Watch replay" button once the race is over
  footerText?:      string
}

export const StatsDrawer = ({
  event,
  stats,
  connectionStatus,
  drawerOpen,
  onToggleDrawer,
  useMetric,
  runnerName,
  header,
  controls,
  history,
  nowMs,
  onReplay,
  footerText,
}: StatsDrawerProps) => {
  const rawIsFinished = event.status === 'Finished' || event.status === 'Ended'

  // Delay flipping to the "finished" summary card by a moment after
  // the event actually finishes - gives the racer dot/progress bar a
  // moment to visually reach the finish line before the UI switches over.
  // Already-finished events (e.g. opening the page later) show it straight away.
  const [isFinishedDelayed, setIsFinishedDelayed] = useState(rawIsFinished)
  const finishDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (finishDelayTimerRef.current) {
      clearTimeout(finishDelayTimerRef.current)
      finishDelayTimerRef.current = null
    }

    if (rawIsFinished) {
      finishDelayTimerRef.current = setTimeout(() => {
        setIsFinishedDelayed(true)
      }, FINISH_DELAY_MS)
    } else {
      setIsFinishedDelayed(false)
    }

    return () => {
      if (finishDelayTimerRef.current) clearTimeout(finishDelayTimerRef.current)
    }
  }, [rawIsFinished])

  // Ticks once a second while the race clock is running. Replays drive
  // the clock themselves through `nowMs` instead.
  const [tickNow, setTickNow] = useState(() => Date.now())
  const stopAt  = event.finishedAt ?? event.endedAt ?? null
  const ticking = nowMs === undefined && !!event.startedAt && !stopAt

  useEffect(() => {
    if (!ticking) return
    setTickNow(Date.now())
    const timer = setInterval(() => setTickNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [ticking])

  const now = nowMs ?? tickNow
  const liveElapsed = event.startedAt
    ? Math.max(0, Math.floor(((stopAt ? Date.parse(stopAt) : now) - Date.parse(event.startedAt)) / 1000))
    : null

  const unitMeters = splitUnitMeters(useMetric)
  const splits = useMemo(
    () => history ? computeSplits(history, event, unitMeters, now, nowMs) : null,
    [history, event, unitMeters, now, nowMs],
  )
  const pacePlan = useMemo(() => pacePlanFor(event), [event])
  // Splits that beat everything the runner has done in this type of event before
  const records  = useSplitRecords(history ? event.id : null)
  const record   = recordFor(records, useMetric)
  const golds    = useMemo(() => goldSplitIndexes(splits ?? [], record, records?.flags), [splits, record, records])
  const flagged  = useMemo(() => flaggedSplitIndexes(splits ?? [], records?.flags), [splits, records])
  // The gold split a spectator tapped, to explain what it means
  const [goldInfo, setGoldInfo] = useState<Split | null>(null)
  useEffect(() => setGoldInfo(null), [event.id])

  // Once it's over (or the replay has reached the end) this is the sum of golds
  const runOver      = !!stopAt && now >= Date.parse(stopAt)
  const bestPossible = useMemo(
    () => splits ? bestPossibleSeconds(splits, record, flagged, event.route.totalDistance ?? 0, unitMeters, runOver) : null,
    [splits, record, flagged, event.route.totalDistance, unitMeters, runOver],
  )

  const isPending   = event.status === 'Pending'
  const isCancelled = event.status === 'Cancelled'
  const isFinished  = isFinishedDelayed
  const totalDist   = event.route.totalDistance ?? 0
  const remaining   = event.status === 'Pending' ? totalDist : stats.distanceRemainingMeters ?? totalDist
  const covered     = Math.max(0, totalDist - remaining)
  const pct         = totalDist > 0 ? Math.min(1, covered / totalDist) : 0

  const distCovered    = fmtDist(covered, useMetric)
  const distRemaining  = fmtDist(remaining, useMetric)
  const distTotal      = fmtDist(totalDist, useMetric)
  const avgPace        = isPending ? '--' : fmtPace(stats.averagePaceSecondsPerMile, useMetric)
  const currPace       = isPending ? '--' : fmtPace(stats.currentPaceSecondsPerMile, useMetric)
  const elapsed        = fmtElapsed(liveElapsed)
  const estFinish      = fmtElapsed((stats.elapsedSeconds ?? 0) + (stats.estimatedFinishSeconds ?? 0))
  const targetFinish   = fmtElapsed(event.targetTimeSeconds)
  const prFinish       = fmtElapsed(event.prTimeSeconds)
  const eta            = fmtETA(stats.estimatedFinishTimestamp)

  // Beside the goal above the splits: the same estimate as the Est. finish card, or the real thing once done
  const splitsFinish = event.finishedAt && liveElapsed !== null
    ? { label: 'Final', seconds: liveElapsed }
    : stats.elapsedSeconds !== null && stats.estimatedFinishSeconds !== null
    ? { label: 'Current', seconds: stats.elapsedSeconds + stats.estimatedFinishSeconds }
    : null

  // Live: stat cards + splits when expanded. Over: the summary card, with
  // splits still a tap away if there are any.
  const showStatGrid = !isCancelled && !isFinished
  const showSplits   = !!splits && !isPending && (showStatGrid || splits.length > 0)
  const canExpand    = showStatGrid || showSplits
  const canReplay    = !!onReplay && !!event.startedAt

  // While racing, stats and splits share the expanded panel as tabs so a long
  // list of splits doesn't take over the screen. Once it's over, splits are all there is.
  const [tab, setTab] = useState<'stats' | 'splits'>('stats')
  const hasTabs   = showStatGrid && showSplits
  const activeTab = hasTabs ? tab : showStatGrid ? 'stats' : 'splits'

  // The splits tab borrows the stat grid's height so switching doesn't resize the drawer
  const gridRef = useRef<HTMLDivElement>(null)
  const [gridHeight, setGridHeight] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (activeTab === 'stats' && gridRef.current) setGridHeight(gridRef.current.offsetHeight)
  }, [activeTab, showStatGrid])

  // While racing, keep the newest split in view. A finished race reads from the top.
  const splitsRef  = useRef<HTMLDivElement>(null)
  const splitCount = splits?.length ?? 0
  useEffect(() => {
    if (hasTabs && activeTab === 'splits' && splitsRef.current) splitsRef.current.scrollTop = splitsRef.current.scrollHeight
  }, [hasTabs, activeTab, splitCount])

  const cancelReasonLabel = event.cancelReason
    ? CANCEL_REASONS.find(r => r.value === event.cancelReason)?.label ?? event.cancelReason
    : 'Unknown reason'

  const statCells = [
    { label: 'Average pace',    value: avgPace },
    { label: 'Elapsed',         value: elapsed },
    { label: 'Current pace',    value: currPace },
    { label: 'Target finish',   value: targetFinish },
    { label: 'PR',              value: prFinish },
    { label: 'Est. finish',     value: estFinish, highlight: true },
  ]

  return (
    <div style={{
      backgroundColor: C.base,
      display:         'flex',
      flexDirection:   'column',
      height:          '100%',
    }}>
      <div style={{
        position:       'absolute',
        bottom:         0,
        left:           0,
        right:          0,
        zIndex:         20,
        background:     'rgba(10,11,13,0.88)',
        backdropFilter: 'blur(18px)',
        borderRadius:   '20px 20px 0 0',
        border:         `1px solid ${C.hairline}`,
        borderBottom:   'none',
      }}>
        <div
          onClick={() => {
            hapticLight()
            onToggleDrawer()
          }}
          style={{ padding: '12px 20px 0px', cursor: 'pointer' }}
        >
          {/* Handle pill */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            {canExpand && (<div style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.2)' }} />)}
          </div>

          {controls}

          {header}

          {/* Cancellation summary - replaces progress card */}
          {isCancelled ? (
            <div style={{ margin: '0 16px 12px', padding: '18px 20px', background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div style={{
                  width:          36,
                  height:         36,
                  borderRadius:   10,
                  background:     'rgba(255,82,71,.12)',
                  border:         '1px solid rgba(255,82,71,.2)',
                  display:        'flex',
                  alignItems:     'center',
                  justifyContent: 'center',
                  flexShrink:     0,
                }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.red} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                </div>
                <div>
                  <p style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: C.red, margin: '0 0 2px', letterSpacing: '.04em', textTransform: 'uppercase' }}>
                    {runnerName ? `${runnerName} stopped` : 'Race stopped'}
                  </p>
                  <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0 }}>
                    {cancelReasonLabel}
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: C.elevated, borderRadius: 12, padding: '12px 14px' }}>
                  <p style={{ fontFamily: F.ui, fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 4px' }}>
                    Dist. covered
                  </p>
                  <p style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, color: C.textPrimary, margin: 0, letterSpacing: '-.01em' }}>
                    {distCovered}
                  </p>
                </div>
                <div style={{ background: C.elevated, borderRadius: 12, padding: '12px 14px' }}>
                  <p style={{ fontFamily: F.ui, fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 4px' }}>
                    Time elapsed
                  </p>
                  <p style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, color: C.textPrimary, margin: 0, fontVariantNumeric: 'tabular-nums', letterSpacing: '-.01em' }}>
                    {elapsed}
                  </p>
                </div>
              </div>

              {canReplay && <ReplayButton onClick={onReplay!} />}
            </div>
          ) : isFinished ? (
            <div style={{ margin: '0 16px 12px', padding: '18px 20px', background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div style={{
                  width:          36,
                  height:         36,
                  borderRadius:   10,
                  background:     'rgba(82,255,71,.12)',
                  border:         '1px solid rgba(82,255,71,.2)',
                  display:        'flex',
                  alignItems:     'center',
                  justifyContent: 'center',
                  flexShrink:     0,
                }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#52ff47" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <path d="m9 12 2 2 4-4"/>
                  </svg>
                </div>
                <div>
                  <p style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: C.green, margin: '0 0 2px', letterSpacing: '.04em', textTransform: 'uppercase' }}>
                    {runnerName ? `${runnerName} finished` : 'Race finished'}
                  </p>
                  <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0 }}>
                    {distTotal}
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: C.elevated, borderRadius: 12, padding: '12px 14px' }}>
                  <p style={{ fontFamily: F.ui, fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 4px' }}>
                    Average pace
                  </p>
                  <p style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, color: C.textPrimary, margin: 0, letterSpacing: '-.01em' }}>
                    {avgPace}
                  </p>
                </div>
                <div style={{ background: C.elevated, borderRadius: 12, padding: '12px 14px' }}>
                  <p style={{ fontFamily: F.ui, fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 4px' }}>
                    Time elapsed
                  </p>
                  <p style={{ fontFamily: F.display, fontSize: 20, fontWeight: 700, color: C.textPrimary, margin: 0, fontVariantNumeric: 'tabular-nums', letterSpacing: '-.01em' }}>
                    {elapsed}
                  </p>
                </div>
              </div>

              {canReplay && <ReplayButton onClick={onReplay!} />}
            </div>
          ) : isPending ? (
            <div style={{ margin: '0 16px 12px', padding: '18px 20px', textAlign: 'center' }}>
              <div style={{
                display:        'inline-flex',
                alignItems:     'center',
                gap:            8,
                marginBottom:   12,
              }}>
                <span style={{
                  width:        8,
                  height:       8,
                  borderRadius: '50%',
                  background:   C.volt,
                  animation:    'rsBlink 1.2s infinite',
                  flexShrink:   0,
                }} />
                <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.volt }}>
                  Waiting
                </span>
              </div>
              <p style={{ fontFamily: F.ui, fontSize: 15, fontWeight: 600, color: C.textPrimary, margin: '0 0 6px', lineHeight: 1.4 }}>
                {runnerName ?? 'Your runner'} hasn't started yet - hang tight!
              </p>
              <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0, lineHeight: 1.5 }}>
                The clock starts automatically when they cross the start line.
              </p>
            </div>
          ) : (
            totalDist > 0 && (
              <div style={{ margin: '0px 16px 0px 16px', padding: '0px 16px', zIndex: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                  <span style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary }}>
                    Distance to finish
                  </span>
                  <span style={{ fontFamily: F.display, fontSize: 13, fontWeight: 600, color: C.volt }}>
                    ETA {eta}
                  </span>
                </div>
                <div style={{ marginBottom: 8 }}>
                  <span style={{ fontFamily: F.display, fontSize: 36, fontWeight: 600, color: C.textPrimary }}>
                    {distRemaining}
                  </span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: C.elevated, overflow: 'hidden', marginBottom: 4 }}>
                  <div style={{ height: '100%', width: `${pct * 100}%`, background: C.volt, borderRadius: 4, transition: 'width .5s ease' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                  <span style={{ fontFamily: F.ui, fontSize: 11, color: C.textSecondary }}>{distCovered} done</span>
                  <span style={{ fontFamily: F.ui, fontSize: 11, color: C.textSecondary }}>{distTotal} total</span>
                </div>
              </div>
            )
          )}

          {/* Collapsible stat cards + splits */}
          {canExpand && (
            <div style={{
              maxHeight:  drawerOpen ? 'min(560px, calc(100dvh - 300px))' : '0px',
              overflowY:  drawerOpen ? 'auto' : 'hidden',
              transition: 'max-height 0.35s cubic-bezier(.4,0,.2,1)',
            }}>
              {hasTabs && <PanelTabs tab={activeTab} onChange={setTab} />}

              {activeTab === 'stats' && (
                <div ref={gridRef} style={{
                  display:             'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap:                 10,
                  padding:             `16px ${screenPad}px`,
                }}>
                  {statCells.map(({ label, value, highlight }) => (
                    <StatCard key={label} label={label} value={value} highlight={!!highlight} />
                  ))}
                </div>
              )}

              {activeTab === 'splits' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    // As a tab it matches the stat grid's height and only the rows scroll
                    height:    hasTabs ? gridHeight ?? 280 : undefined,
                    maxHeight: hasTabs ? undefined : 300,
                    overflowY: hasTabs ? 'hidden' : 'auto',
                    boxSizing: 'border-box',
                    padding:   `${hasTabs ? 16 : 4}px ${screenPad}px 16px`,
                    cursor:    'default',
                  }}
                >
                  <SplitsList
                    splits={splits!}
                    useMetric={useMetric}
                    unitMeters={unitMeters}
                    plan={pacePlan}
                    finish={splitsFinish}
                    showTitle={!hasTabs}
                    scroll={hasTabs}
                    listRef={splitsRef}
                    golds={golds}
                    flagged={flagged}
                    onGoldTap={(split) => { hapticLight(); setGoldInfo(split) }}
                    bestPossible={bestPossible}
                  />
                  {goldInfo && (
                    <GoldSplitInfo
                      split={goldInfo}
                      message={goldSplitMessage(goldInfo, golds, records, useMetric)}
                      useMetric={useMetric}
                      onClose={() => setGoldInfo(null)}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Footer */}
          <div style={{ padding: `0 ${screenPad}px 8px`, textAlign: 'center' }}>
            <p style={{ fontFamily: F.ui, fontSize: 11, color: C.textTertiary, margin: 0 }}>
              {footerText ?? (isCancelled || isFinished
                ? 'This run has ended'
                : connectionStatus === 'Connected'
                ? 'Auto-refresh · Updates in real time'
                : connectionStatus === 'Reconnecting'
                ? 'Reconnecting...'
                : 'Connection lost')}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

const StatCard = ({ label, value, highlight }: { label: string; value: string; highlight: boolean }) => (
  <div style={{
    background:   highlight ? 'transparent' : C.surface,
    border:       `1px solid ${highlight ? C.volt : C.hairline}`,
    borderRadius: 16,
    padding:      '14px 16px',
  }}>
    <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: highlight ? C.volt : C.textTertiary, margin: '0 0 6px' }}>
      {label}
    </p>
    <p style={{
      fontFamily:         F.display,
      fontSize:           22,
      fontWeight:         700,
      fontVariantNumeric: 'tabular-nums',
      color:              highlight ? C.volt : (value === '--' ? C.textTertiary : C.textPrimary),
      margin:             0,
      letterSpacing:      '-.01em',
    }}>
      {value}
    </p>
  </div>
)
const PanelTabs = ({ tab, onChange }: { tab: 'stats' | 'splits'; onChange: (tab: 'stats' | 'splits') => void }) => (
  <div
    onClick={(e) => e.stopPropagation()}
    role="tablist"
    style={{
      display:      'flex',
      gap:          4,
      margin:       `14px ${screenPad}px 0`,
      padding:      3,
      borderRadius: 100,
      background:   C.surface,
      border:       `1px solid ${C.hairline}`,
      cursor:       'default',
    }}
  >
    {(['stats', 'splits'] as const).map((t) => {
      const selected = t === tab
      return (
        <button
          key={t}
          role="tab"
          aria-selected={selected}
          onClick={() => {
            if (selected) return
            hapticLight()
            onChange(t)
          }}
          style={{
            flex:         1,
            padding:      '7px 0',
            borderRadius: 100,
            border:       'none',
            background:   selected ? C.voltSoft : 'transparent',
            color:        selected ? C.volt : C.textSecondary,
            fontFamily:   F.ui,
            fontSize:     13,
            fontWeight:   700,
            cursor:       'pointer',
            transition:   'background .15s, color .15s',
          }}
        >
          {t === 'stats' ? 'Stats' : 'Splits'}
        </button>
      )
    })}
  </div>
)

const ReplayButton = ({ onClick }: { onClick: () => void }) => (
  <button
    onClick={(e) => {
      e.stopPropagation()
      hapticLight()
      onClick()
    }}
    style={{
      width:          '100%',
      marginTop:      12,
      padding:        '12px',
      borderRadius:   12,
      border:         `1px solid ${C.hairline}`,
      background:     C.elevated,
      color:          C.textPrimary,
      fontFamily:     F.ui,
      fontSize:       14,
      fontWeight:     700,
      cursor:         'pointer',
      display:        'flex',
      alignItems:     'center',
      justifyContent: 'center',
      gap:            8,
    }}
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill={C.volt}>
      <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
    </svg>
    Watch replay
  </button>
)
