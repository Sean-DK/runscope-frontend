import { EventStatus } from '../../events/types'
import { C, F } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'
import { ConnectionStatus } from '../types'

export type RaceBadge = 'live' | 'waiting' | 'finished' | 'stopped' | 'replay'

const BADGES: Record<RaceBadge, { label: string; color: string; bg: string; border: string; blink: boolean }> = {
  live:     { label: 'LIVE',     color: C.volt,          bg: 'rgba(200,249,78,0.15)',  border: 'rgba(200,249,78,0.2)',  blink: true  },
  waiting:  { label: 'WAITING',  color: C.amber,         bg: 'rgba(255,182,39,0.15)',  border: 'rgba(255,182,39,0.2)',  blink: true  },
  finished: { label: 'FINISHED', color: C.textSecondary, bg: 'rgba(152,160,172,0.15)', border: 'rgba(152,160,172,0.2)', blink: false },
  stopped:  { label: 'STOPPED',  color: C.red,           bg: 'rgba(255,82,71,0.15)',   border: 'rgba(255,82,71,0.2)',   blink: false },
  replay:   { label: 'REPLAY',   color: C.textPrimary,   bg: 'rgba(242,244,247,0.1)',  border: 'rgba(242,244,247,0.16)', blink: false },
}

export const badgeForStatus = (status: EventStatus): RaceBadge => {
  switch (status) {
    case 'Pending':   return 'waiting'
    case 'Active':    return 'live'
    case 'Finished':
    case 'Ended':     return 'finished'
    case 'Cancelled': return 'stopped'
  }
}

// A group is live while anyone is running, waiting while anyone has yet to start
export const badgeForGroup = (statuses: EventStatus[]): RaceBadge => {
  if (statuses.some((s) => s === 'Active'))  return 'live'
  if (statuses.some((s) => s === 'Pending')) return 'waiting'
  if (statuses.some((s) => s === 'Finished' || s === 'Ended')) return 'finished'
  return 'stopped'
}

interface SpectatorTopBarProps {
  title:            string
  subtitle?:        string
  badge:            RaceBadge
  connectionStatus?: ConnectionStatus  // left out for replays, which aren't connected to anything
  onBack?:          () => void
}

export const SpectatorTopBar = ({ title, subtitle, badge, connectionStatus = 'Connected', onBack }: SpectatorTopBarProps) => {
  const b = BADGES[badge]

  return (
    <>
      {/* Top overlays: name pill + status badge */}
      <div style={{
        position: 'absolute', top: 16, left: 16, right: 16, zIndex: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {onBack && (
            <button
              onClick={() => {
                hapticLight()
                onBack()
              }}
              aria-label="Back"
              style={{
                width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'rgba(10,11,13,.75)', backdropFilter: 'blur(10px)',
                border: `1px solid ${C.hairline}`, cursor: 'pointer', padding: 0,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={C.textPrimary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, minWidth: 0,
            padding: '7px 14px 7px 8px', borderRadius: 100,
            background: 'rgba(10,11,13,.75)', backdropFilter: 'blur(10px)',
            border: `1px solid ${C.hairline}`,
          }}>
            <div style={{
              width: 26, height: 26, borderRadius: '50%',
              background: C.elevated, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: F.display, fontSize: 10, fontWeight: 700, color: C.textPrimary, flexShrink: 0,
            }}>
              {title.slice(0, 1).toUpperCase()}
            </div>
            <span style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 600, color: C.textPrimary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {title}
            </span>
            {subtitle && (
              <span style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 600, color: C.textSecondary, whiteSpace: 'nowrap', flexShrink: 0 }}>
                · {subtitle}
              </span>
            )}
          </div>
        </div>

        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0,
          padding: '6px 12px', borderRadius: 100,
          background: b.bg, backdropFilter: 'blur(8px)',
          border: `1px solid ${b.border}`,
          fontFamily: F.ui, fontSize: 11, fontWeight: 700, color: b.color, letterSpacing: '.04em',
        }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: b.color, animation: b.blink ? 'rsBlink 1.2s infinite' : 'none' }} />
          {b.label}
        </span>
      </div>

      {/* Connection status - sits opposite the map mode toggle */}
      {connectionStatus !== 'Connected' && (
        <button
          onClick={() => {
            if (connectionStatus !== 'Disconnected') return
            hapticLight()
            window.location.reload()
          }}
          style={{
            position: 'absolute', top: 64, right: 16, zIndex: 10,
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '7px 12px', borderRadius: 100,
            border: `1px solid ${C.hairline}`,
            background: 'rgba(10,11,13,.85)', backdropFilter: 'blur(8px)',
            fontFamily: F.ui, fontSize: 12, fontWeight: 600,
            color: connectionStatus === 'Disconnected' ? C.red : C.textSecondary,
            cursor: connectionStatus === 'Disconnected' ? 'pointer' : 'default',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{
            width: 6, height: 6, borderRadius: '50%',
            background: connectionStatus === 'Disconnected' ? C.red : C.amber,
            animation: connectionStatus === 'Disconnected' ? 'none' : 'rsBlink 1.2s infinite',
          }} />
          {connectionStatus === 'Disconnected'
            ? 'Connection lost · Tap to retry'
            : connectionStatus === 'Reconnecting' ? 'Reconnecting...' : 'Connecting...'}
        </button>
      )}
    </>
  )
}
