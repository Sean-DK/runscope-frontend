import { useEffect, useState } from 'react'
import { C, F } from '../../../shared/ds'
import { ago } from '../format'
import { RaceMode, Tracker } from '../types'

const MODE: Record<RaceMode, { label: string; color: string; bg: string }> = {
  On:       { label: 'Race mode',     color: C.volt,          bg: 'rgba(200,249,78,0.13)' },
  Starting: { label: 'Waking up',     color: C.amber,         bg: 'rgba(255,182,39,0.13)' },
  Failed:   { label: 'Not answering', color: C.red,           bg: 'rgba(255,82,71,0.12)' },
  Stopping: { label: 'Resting',       color: C.textSecondary, bg: C.elevated },
  Off:      { label: 'Resting',       color: C.textSecondary, bg: C.elevated },
}

const HINT: Record<RaceMode, string | null> = {
  On:       'Reporting every few seconds and staying awake for your run.',
  Starting: "Switching it to race mode the next time it checks in. Make sure it's on.",
  Failed:   "It hasn't answered the switch to race mode. Check it's on and has signal.",
  Stopping: 'Going back to saving its battery.',
  Off:      null,
}

// How the runner's tracker is doing during a tracker run: whether it's in
// race mode, when it last got a fix, and its battery
export const TrackerStatusCard = ({ tracker }: { tracker: Tracker | null }) => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [])

  const mode   = tracker ? MODE[tracker.raceMode] : null
  const hint   = tracker ? HINT[tracker.raceMode] : null
  const detail = tracker ? [
    tracker.connected ? 'Connected' : tracker.lastSeenAt ? `Last seen ${ago(tracker.lastSeenAt, now)}` : 'Not seen yet',
    tracker.lastFixAt ? `last fix ${ago(tracker.lastFixAt, now)}` : null,
    tracker.batteryPercent !== null ? `battery ${tracker.batteryPercent}%` : null,
  ].filter(Boolean).join(' · ') : 'Checking on your tracker...'

  return (
    <div style={{
      width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: 14,
      border: `1px solid ${tracker?.raceMode === 'Failed' ? 'rgba(255,82,71,0.35)' : C.hairline}`,
      background: C.surface, display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <p style={{ flex: 1, fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
          GPS tracker
        </p>
        {mode && (
          <span style={{ flexShrink: 0, padding: '4px 10px', borderRadius: 100, fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: mode.color, background: mode.bg }}>
            {mode.label}
          </span>
        )}
      </div>
      <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textPrimary, margin: 0, lineHeight: 1.45 }}>{detail}</p>
      {hint && <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textSecondary, margin: 0, lineHeight: 1.45 }}>{hint}</p>}
    </div>
  )
}
