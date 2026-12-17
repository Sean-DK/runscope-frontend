import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { EventCodeDisplay } from './EventCodeDisplay'
import { CancelEventModal } from './CancelEventModal'
import { GroupRaceCard } from './GroupRaceCard'
import { ConfirmModal } from '../../../shared/components/ConfirmModal'
import { isTrackerRun, useEventHost } from '../hooks/useEventHost'
import { useTrackerRun } from '../../trackers/hooks/useTrackerRun'
import { TrackerStatusCard } from '../../trackers/components/TrackerStatusCard'
import { useUnits } from '../../../shared/hooks/useUnits'
import { CancelReason } from '../types'
import { C, F, screenPad } from '../../../shared/ds'
import { hapticHeavy, hapticMedium } from '../../../shared/utils/haptics'
import { DebugPanel } from '../../../shared/components/DebugPanel'

const MILE = 1609.344
const KM   = 1000

const formatElapsed = (seconds: number): string => {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

const fmtDist = (meters: number | null, useMetric: boolean): string => {
  if (meters === null) return '--'
  return useMetric
    ? `${(meters / KM).toFixed(2)} km`
    : `${(meters / MILE).toFixed(2)} mi`
}

const fmtPace = (spm: number | null, useMetric: boolean): string => {
  if (spm === null) return '--'
  const spu = useMetric ? spm / (MILE / KM) : spm
  const m   = Math.floor(spu / 60)
  const s   = Math.round(spu % 60)
  return `${m}:${String(s).padStart(2, '0')}${useMetric ? '/km' : '/mi'}`
}

// Haversine distance in meters between two [lng, lat] coordinates
const haversineMeters = (
  [lng1, lat1]: [number, number],
  [lng2, lat2]: [number, number]
): number => {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export const EventHostScreen = () => {
  const navigate = useNavigate()
  const { useMetric } = useUnits()
  const {
    activeEvent,
    isEnding,
    error,
    elapsedSeconds,
    endEvent,
    cancelEvent,
    manualStartEvent,
    openGroup,
    debugState,
  } = useEventHost()

  const [showCancelModal, setShowCancelModal]         = useState(false)
  const [showManualStartConfirm, setShowManualStartConfirm] = useState(false)
  const [showOpenGroupConfirm, setShowOpenGroupConfirm] = useState(false)
  const [displaySeconds, setDisplaySeconds]           = useState(0)
  const [showDebugPanel, setShowDebugPanel] = useState(false)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const isNative = Capacitor.isNativePlatform()

  // A tracker run gets its positions, start and finish from the server
  const trackerRun = isTrackerRun(activeEvent)
  const tracker    = useTrackerRun(trackerRun && !!activeEvent && activeEvent.status !== 'Ended' && activeEvent.status !== 'Cancelled')

  useEffect(() => {
    if (activeEvent?.status === 'Active') {
      // Show the current time straight away rather than 00:00 for the first second
      setDisplaySeconds(elapsedSeconds() ?? 0)
      timerRef.current = setInterval(() => {
        setDisplaySeconds(elapsedSeconds() ?? 0)
      }, 1000)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
      if (activeEvent?.status === 'Finished') {
        setDisplaySeconds(elapsedSeconds() ?? 0)
      }
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [activeEvent?.status, elapsedSeconds])

  // Only leave the screen if the server accepted it - otherwise stay put
  // so the error is visible and the runner can try again
  const handleCancel = async (reason: CancelReason) => {
    const ok = await cancelEvent(reason)
    setShowCancelModal(false)
    if (ok) navigate('/')
  }

  const handleEnd = async () => {
    const ok = await endEvent()
    if (ok) navigate('/')
  }

  const handleOpenGroup = async () => {
    setShowOpenGroupConfirm(false)
    await openGroup()
  }

  const handleManualStart = async () => {
    setShowManualStartConfirm(false)
    await manualStartEvent()
  }

  const handleRouteNamePressStart = () => {
    longPressTimerRef.current = setTimeout(() => {
      setShowDebugPanel(true)
    }, 1500) // 1.5s long press
  }
  
  const handleRouteNamePressEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  if (!activeEvent) return null

  const isActive   = activeEvent.status === 'Active'
  const isFinished = activeEvent.status === 'Finished'
  const isPending  = activeEvent.status === 'Pending'
  const canCancel  = isPending || isActive

  const lastLocation = activeEvent.lastLocation
  const distValue    = fmtDist(lastLocation?.distanceFromStart ?? null, useMetric)
  const paceValue    = fmtPace(lastLocation?.currentPaceSecondsPerMile ?? null, useMetric)

  // Distance from current position to the start waypoint - shown while pending
  const startCoords = activeEvent.route.waypoints[0]?.coordinates
  const distToStart = isPending && lastLocation && startCoords
    ? haversineMeters(lastLocation.coordinates, startCoords)
    : null
  const distToStartValue = fmtDist(distToStart, useMetric)

  return (
    <div style={{
      minHeight:       '100dvh',
      backgroundColor: C.base,
      color:           C.textPrimary,
      display:         'flex',
      flexDirection:   'column',
      alignItems:      'center',
      padding:         `28px ${screenPad}px 32px`,
      boxSizing:       'border-box',
      gap:             20,
    }}>
      {/* LIVE badge */}
      <span style={{
        display:       'inline-flex',
        alignItems:    'center',
        gap:           6,
        padding:       '6px 14px',
        borderRadius:  100,
        background:    'rgba(200,249,78,0.13)',
        fontFamily:    F.ui,
        fontSize:      12,
        fontWeight:    700,
        color:         C.volt,
        letterSpacing: '.04em',
      }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.volt, animation: 'rsBlink 1.2s infinite' }} />
        {isFinished ? 'FINISHED' : isActive ? 'LIVE' : 'PENDING'}
      </span>

      {/* Route name */}
      <p
        onTouchStart={handleRouteNamePressStart}
        onTouchEnd={handleRouteNamePressEnd}
        onMouseDown={handleRouteNamePressStart}
        onMouseUp={handleRouteNamePressEnd}
        onMouseLeave={handleRouteNamePressEnd}
        style={{ fontFamily: F.ui, fontSize: 14, color: C.textSecondary, margin: 0, textAlign: 'center', userSelect: 'none' }}
      >
        {activeEvent.route.name}
      </p>

      {/* Big elapsed timer */}
      {(isActive || isFinished) && (
        <div style={{ textAlign: 'center' }}>
          <div style={{
            fontFamily:         F.display,
            fontSize:           68,
            fontWeight:         700,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing:      '-.01em',
            color:              isFinished ? C.volt : C.textPrimary,
            lineHeight:         1,
          }}>
            {formatElapsed(displaySeconds)}
          </div>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: '10px 0 0' }}>
            {isFinished ? 'Final time' : 'Elapsed'}
          </p>
        </div>
      )}

      {/* Pending hint + distance to start */}
      {isPending && (
        <div style={{
          background:   C.surface,
          border:       `1px solid ${C.hairline}`,
          borderRadius: 16,
          padding:      '18px 20px',
          textAlign:    'center',
          width:        '100%',
        }}>
          <p style={{ fontFamily: F.ui, fontSize: 14, color: C.textSecondary, lineHeight: 1.55, margin: '0 0 12px' }}>
            {trackerRun
              ? `Head to the start line. Your timer starts when your tracker sees you take off, running faster than ${useMetric ? '10 km/h' : '6 mph'}.`
              : 'Head to the start line. Your timer starts automatically when you cross it.'}
          </p>
          {distToStart !== null && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <span style={{ fontFamily: F.display, fontSize: 28, fontWeight: 700, color: C.volt, letterSpacing: '-.01em' }}>
                {distToStartValue}
              </span>
              <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary }}>
                to start line
              </span>
            </div>
          )}
        </div>
      )}

      {/* The tracker's doing the tracking: how it's getting on */}
      {trackerRun && <TrackerStatusCard tracker={tracker} />}

      {/* PWA warning - only shown when not running as native app, and
          only matters when the phone's doing the tracking */}
      {!isNative && !trackerRun && (
        <div style={{
          display:      'flex',
          gap:          12,
          alignItems:   'flex-start',
          width:        '100%',
          padding:      '14px 16px',
          borderRadius: 14,
          background:   'rgba(255,182,39,0.08)',
          border:       `1px solid rgba(255,182,39,0.25)`,
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.amber} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <div>
            <p style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 600, color: C.amber, margin: '0 0 4px' }}>
              Keep your screen on
            </p>
            <p style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, margin: '0 0 6px', lineHeight: 1.5 }}>
              GPS tracking will stop if you lock your phone while using the browser. For uninterrupted tracking, use the RunScope app.
            </p>
            <a
              href="https://play.google.com/store/apps/details?id=net.stablesea.runscope"
              style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: C.volt, textDecoration: 'none' }}
            >
              Download the app →
            </a>
          </div>
        </div>
      )}

      {/* Event code card */}
      <div style={{ width: '100%' }}>
        <EventCodeDisplay
          eventCode={activeEvent.eventCode}
          eventId={activeEvent.id}
        />
      </div>

      {/* Group race - who's in it, or an offer to open the event up */}
      <GroupRaceCard
        eventId={activeEvent.id}
        groupId={activeEvent.groupId}
        canOpen={canCancel}
        onOpen={() => setShowOpenGroupConfirm(true)}
      />

      {/* Stat cards - only while active */}
      {isActive && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
          <MiniStatCard label='Distance' value={distValue} />
          <MiniStatCard label='Pace'     value={paceValue} />
        </div>
      )}

      {/* Error */}
      {error && (
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, textAlign: 'center', margin: 0 }}>
          {error}
        </p>
      )}

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {isFinished && (
          <button
            onClick={() => {
                hapticHeavy()
                handleEnd()
            }}
            disabled={isEnding}
            style={{
              padding:      '15px',
              borderRadius: 16,
              border:       'none',
              background:   isEnding ? C.elevated : C.red,
              color:        isEnding ? C.textTertiary : '#fff',
              fontFamily:   F.ui,
              fontSize:     15,
              fontWeight:   700,
              cursor:       isEnding ? 'not-allowed' : 'pointer',
              width:        '100%',
            }}
          >
            {isEnding ? 'Saving...' : 'End race'}
          </button>
        )}

        {isPending && (
          <button
            onClick={() => {
                hapticMedium()
                setShowManualStartConfirm(true)
            }}
            style={{
              padding:      '14px',
              borderRadius: 16,
              border:       `1.5px solid ${C.volt}`,
              background:   'rgba(200,249,78,.08)',
              color:        C.volt,
              fontFamily:   F.ui,
              fontSize:     15,
              fontWeight:   700,
              cursor:       'pointer',
              width:        '100%',
            }}
          >
            Start manually
          </button>
        )}

        {canCancel && (
          <button
            onClick={() => {
                hapticMedium()
                setShowCancelModal(true)
            }}
            disabled={isEnding}
            style={{
              padding:      '14px',
              borderRadius: 16,
              border:       `1.5px solid ${C.red}`,
              background:   'rgba(255,82,71,.1)',
              color:        C.red,
              fontFamily:   F.ui,
              fontSize:     15,
              fontWeight:   700,
              cursor:       'pointer',
              width:        '100%',
            }}
          >
            Cancel
          </button>
        )}
      </div>

      {showCancelModal && (
        <CancelEventModal
          onConfirm={handleCancel}
          onDismiss={() => setShowCancelModal(false)}
          isLoading={isEnding}
        />
      )}

      {showManualStartConfirm && (
        <ConfirmModal
          title="Start race manually?"
          message={trackerRun
            ? "This will start your race timer right now, instead of waiting for your tracker to see you take off. Only do this if the automatic start didn't trigger."
            : "This will start your race timer right now, even though you haven't crossed the start line. Only do this if the automatic start didn't trigger."}
          confirmLabel="Start now"
          onConfirm={handleManualStart}
          onCancel={() => setShowManualStartConfirm(false)}
        />
      )}

      {showOpenGroupConfirm && (
        <ConfirmModal
          title="Make it a group race?"
          message="Other runners can join using your run code and race the same course alongside you. Spectators will see everyone on one map."
          confirmLabel="Open to runners"
          onConfirm={handleOpenGroup}
          onCancel={() => setShowOpenGroupConfirm(false)}
        />
      )}

      {showDebugPanel && (
        <DebugPanel
          liveState={debugState}
          onClose={() => setShowDebugPanel(false)}
        />
      )}
    </div>
  )
}

const MiniStatCard = ({ label, value }: { label: string; value: string }) => (
  <div style={{
    background:   C.surface,
    border:       `1px solid ${C.hairline}`,
    borderRadius: 14,
    padding:      '14px 16px',
  }}>
    <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 6px' }}>
      {label}
    </p>
    <p style={{ fontFamily: F.display, fontSize: 24, fontWeight: 700, color: C.textPrimary, margin: 0, letterSpacing: '-.01em', fontVariantNumeric: 'tabular-nums' }}>
      {value}
    </p>
  </div>
)