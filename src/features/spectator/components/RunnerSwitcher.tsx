import { useEffect, useRef } from 'react'
import { GroupRunnerState } from '../store/groupSpectatorStore'
import { C, F } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'

const MILE = 1609.344
const KM   = 1000

// Height the switcher adds to the drawer - the map uses it to keep the
// followed runner clear of the drawer
export const RUNNER_SWITCHER_HEIGHT = 62

const chipDetail = (runner: GroupRunnerState, useMetric: boolean): string => {
  switch (runner.event.status) {
    case 'Pending':   return 'Waiting'
    case 'Cancelled': return 'Stopped'
    case 'Finished':
    case 'Ended':     return runner.event.finishedAt ? 'Finished' : 'Ended'
    case 'Active': {
      const meters = runner.stats.distanceFromStart
      if (meters === null) return 'Running'
      return useMetric ? `${(meters / KM).toFixed(1)} km` : `${(meters / MILE).toFixed(1)} mi`
    }
  }
}

interface RunnerSwitcherProps {
  runners:    GroupRunnerState[]
  selectedId: string | null
  useMetric:  boolean
  onSelect:   (eventId: string) => void
}

// Horizontal chip row for flipping between runners' stat cards
export const RunnerSwitcher = ({ runners, selectedId, useMetric, onSelect }: RunnerSwitcherProps) => {
  const chipRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  // Keep the selected chip in view (e.g. after tapping a marker on the map)
  useEffect(() => {
    if (!selectedId) return
    chipRefs.current[selectedId]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [selectedId])

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        display:        'flex',
        gap:            8,
        overflowX:      'auto',
        margin:         '0 -20px 12px',
        padding:        '0 20px 2px',
        scrollbarWidth: 'none',
        cursor:         'default',
      }}
    >
      {runners.map((runner) => {
        const isSelected = runner.eventId === selectedId
        return (
          <button
            key={runner.eventId}
            ref={(el) => { chipRefs.current[runner.eventId] = el }}
            onClick={() => {
              if (isSelected) return
              hapticLight()
              onSelect(runner.eventId)
            }}
            style={{
              display:       'flex',
              alignItems:    'center',
              gap:           8,
              flexShrink:    0,
              padding:       '8px 14px 8px 10px',
              borderRadius:  100,
              border:        `1.5px solid ${isSelected ? runner.color : C.hairline}`,
              background:    isSelected ? C.elevated : C.surface,
              cursor:        'pointer',
              transition:    'border-color .15s, background .15s',
            }}
          >
            <span style={{
              width:          22,
              height:         22,
              borderRadius:   '50%',
              background:     runner.color,
              display:        'flex',
              alignItems:     'center',
              justifyContent: 'center',
              fontFamily:     F.display,
              fontSize:       10,
              fontWeight:     700,
              color:          C.base,
              flexShrink:     0,
            }}>
              {runner.runnerName.slice(0, 1).toUpperCase()}
            </span>
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
              <span style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 700, color: isSelected ? C.textPrimary : C.textSecondary, whiteSpace: 'nowrap' }}>
                {runner.runnerName}
              </span>
              <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 600, color: C.textTertiary, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {chipDetail(runner, useMetric)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
