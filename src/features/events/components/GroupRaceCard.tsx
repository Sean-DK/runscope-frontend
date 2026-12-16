import { useEffect, useState } from 'react'
import { groupsApi } from '../../groups/api'
import { GroupRunner } from '../../groups/types'
import { C, F, runnerColor } from '../../../shared/ds'
import { hapticMedium } from '../../../shared/utils/haptics'

const REFRESH_MS = 30000

interface GroupRaceCardProps {
  eventId:   string
  groupId:   string | null
  canOpen:   boolean            // only while the event is pending/active
  onOpen:    () => void         // asks to open the event to other runners
}

const runnerStatusLabel = (runner: GroupRunner): string => {
  switch (runner.status) {
    case 'Pending':   return 'Waiting'
    case 'Active':    return 'Running'
    case 'Finished':
    case 'Ended':     return runner.finishedAt ? 'Finished' : 'Ended'
    case 'Cancelled': return 'Stopped'
  }
}

export const GroupRaceCard = ({ eventId, groupId, canOpen, onOpen }: GroupRaceCardProps) => {
  const [runners, setRunners] = useState<GroupRunner[] | null>(null)

  useEffect(() => {
    if (!groupId) return
    let cancelled = false

    const load = () => {
      groupsApi.getById(groupId)
        .then((g) => { if (!cancelled) setRunners(g.runners) })
        .catch(() => {})
    }

    load()
    const interval = setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [groupId])

  // Solo event - offer to open it up
  if (!groupId) {
    if (!canOpen) return null
    return (
      <button
        onClick={() => {
          hapticMedium()
          onOpen()
        }}
        style={{
          display:        'flex',
          alignItems:     'center',
          gap:            12,
          width:          '100%',
          padding:        '14px 16px',
          borderRadius:   16,
          border:         `1px solid ${C.hairline}`,
          background:     C.surface,
          cursor:         'pointer',
          textAlign:      'left',
        }}
      >
        <div style={iconBox}>
          <GroupIcon />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary }}>
            Make it a group race
          </div>
          <div style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, marginTop: 2, lineHeight: 1.45 }}>
            Let other runners join with your code
          </div>
        </div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.textTertiary} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    )
  }

  return (
    <div style={{
      width:         '100%',
      background:    C.surface,
      border:        `1px solid ${C.hairline}`,
      borderRadius:  18,
      padding:       '16px 18px',
      display:       'flex',
      flexDirection: 'column',
      gap:           12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={iconBox}>
          <GroupIcon />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.13em', textTransform: 'uppercase', color: C.textTertiary, margin: 0 }}>
            Group race
          </p>
          <p style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary, margin: '2px 0 0' }}>
            {runners === null
              ? 'Loading runners...'
              : runners.length === 1
              ? 'Waiting for other runners'
              : `${runners.length} runners`}
          </p>
        </div>
      </div>

      <p style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, margin: 0, lineHeight: 1.5 }}>
        Other runners can join with your event code from <span style={{ color: C.textPrimary, fontWeight: 600 }}>Join a group race</span>.
        Spectators following anyone in the group see everyone on one map.
      </p>

      {runners && runners.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {runners.map((runner, i) => (
            <span
              key={runner.eventId}
              style={{
                display:      'inline-flex',
                alignItems:   'center',
                gap:          6,
                padding:      '5px 10px',
                borderRadius: 100,
                background:   C.elevated,
                border:       `1px solid ${runner.eventId === eventId ? runnerColor(i) : C.hairline}`,
                fontFamily:   F.ui,
                fontSize:     12,
                fontWeight:   600,
                color:        C.textPrimary,
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: runnerColor(i), flexShrink: 0 }} />
              {runner.eventId === eventId ? 'You' : runner.runnerName}
              <span style={{ color: C.textTertiary, fontWeight: 500 }}>· {runnerStatusLabel(runner)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

const iconBox: React.CSSProperties = {
  width:          36,
  height:         36,
  borderRadius:   10,
  background:     C.elevated,
  display:        'flex',
  alignItems:     'center',
  justifyContent: 'center',
  flexShrink:     0,
}

export const GroupIcon = ({ color = C.volt, size = 18 }: { color?: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)
