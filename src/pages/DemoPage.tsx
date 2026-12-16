import { useEffect, useRef, useState } from 'react'
import { useSpectatorStore } from '../features/spectator/store/spectatorStore'
import { SpectatorMap } from '../features/spectator/components/SpectatorMap'
import { SpectatorStats } from '../features/spectator/components/SpectatorStats'
import { C, F } from '../shared/ds'
import { useUnits } from '../shared/hooks/useUnits'

// North Kaibab Trailhead → Bright Angel Trailhead
// High-resolution waypoints following the actual trail path
const DEMO_WAYPOINTS = [
  // North Kaibab Trailhead area
  { id: 'wp00', coordinates: [-112.0552, 36.2142] as [number, number], order: 0  },
  { id: 'wp01', coordinates: [-112.0558, 36.2108] as [number, number], order: 1  },
  { id: 'wp02', coordinates: [-112.0563, 36.2074] as [number, number], order: 2  },
  { id: 'wp03', coordinates: [-112.0568, 36.2040] as [number, number], order: 3  },
  { id: 'wp04', coordinates: [-112.0571, 36.2005] as [number, number], order: 4  },
  // Supai Tunnel area
  { id: 'wp05', coordinates: [-112.0576, 36.1970] as [number, number], order: 5  },
  { id: 'wp06', coordinates: [-112.0576, 36.1940] as [number, number], order: 6  },
  { id: 'wp07', coordinates: [-112.0576, 36.1910] as [number, number], order: 7  },
  // Roaring Springs descent
  { id: 'wp08', coordinates: [-112.0582, 36.1880] as [number, number], order: 8  },
  { id: 'wp09', coordinates: [-112.0588, 36.1845] as [number, number], order: 9  },
  { id: 'wp10', coordinates: [-112.0593, 36.1810] as [number, number], order: 10 },
  { id: 'wp11', coordinates: [-112.0598, 36.1756] as [number, number], order: 11 },
  // Down toward canyon floor
  { id: 'wp12', coordinates: [-112.0640, 36.1720] as [number, number], order: 12 },
  { id: 'wp13', coordinates: [-112.0700, 36.1680] as [number, number], order: 13 },
  { id: 'wp14', coordinates: [-112.0760, 36.1640] as [number, number], order: 14 },
  { id: 'wp15', coordinates: [-112.0820, 36.1580] as [number, number], order: 15 },
  { id: 'wp16', coordinates: [-112.0870, 36.1510] as [number, number], order: 16 },
  // Cottonwood Campground
  { id: 'wp17', coordinates: [-112.0910, 36.1430] as [number, number], order: 17 },
  { id: 'wp18', coordinates: [-112.0940, 36.1370] as [number, number], order: 18 },
  { id: 'wp19', coordinates: [-112.0960, 36.1310] as [number, number], order: 19 },
  { id: 'wp20', coordinates: [-112.0989, 36.1251] as [number, number], order: 20 },
  // Down to river
  { id: 'wp21', coordinates: [-112.0990, 36.1200] as [number, number], order: 21 },
  { id: 'wp22', coordinates: [-112.0990, 36.1150] as [number, number], order: 22 },
  { id: 'wp23', coordinates: [-112.0990, 36.1100] as [number, number], order: 23 },
  // Phantom Ranch / Colorado River crossing
  { id: 'wp24', coordinates: [-112.0990, 36.1060] as [number, number], order: 24 },
  { id: 'wp25', coordinates: [-112.0975, 36.1065] as [number, number], order: 25 },
  // Bright Angel Campground
  { id: 'wp26', coordinates: [-112.0960, 36.1070] as [number, number], order: 26 },
  { id: 'wp27', coordinates: [-112.0947, 36.1075] as [number, number], order: 27 },
  // Ascending Bright Angel Trail
  { id: 'wp28', coordinates: [-112.0940, 36.1040] as [number, number], order: 28 },
  { id: 'wp29', coordinates: [-112.0925, 36.1005] as [number, number], order: 29 },
  { id: 'wp30', coordinates: [-112.0910, 36.0970] as [number, number], order: 30 },
  { id: 'wp31', coordinates: [-112.0890, 36.0940] as [number, number], order: 31 },
  // Indian Garden
  { id: 'wp32', coordinates: [-112.0870, 36.0915] as [number, number], order: 32 },
  { id: 'wp33', coordinates: [-112.0855, 36.0905] as [number, number], order: 33 },
  { id: 'wp34', coordinates: [-112.0843, 36.0892] as [number, number], order: 34 },
  // Climbing to South Rim
  { id: 'wp35', coordinates: [-112.0855, 36.0865] as [number, number], order: 35 },
  { id: 'wp36', coordinates: [-112.0863, 36.0840] as [number, number], order: 36 },
  { id: 'wp37', coordinates: [-112.0870, 36.0815] as [number, number], order: 37 },
  // 3-Mile Resthouse
  { id: 'wp38', coordinates: [-112.0875, 36.0790] as [number, number], order: 38 },
  { id: 'wp39', coordinates: [-112.0878, 36.0775] as [number, number], order: 39 },
  // Final climb to South Rim
  { id: 'wp40', coordinates: [-112.0930, 36.0750] as [number, number], order: 40 },
  { id: 'wp41', coordinates: [-112.0990, 36.0720] as [number, number], order: 41 },
  { id: 'wp42', coordinates: [-112.1060, 36.0700] as [number, number], order: 42 },
  { id: 'wp43', coordinates: [-112.1130, 36.0670] as [number, number], order: 43 },
  { id: 'wp44', coordinates: [-112.1200, 36.0640] as [number, number], order: 44 },
  { id: 'wp45', coordinates: [-112.1300, 36.0610] as [number, number], order: 45 },
  { id: 'wp46', coordinates: [-112.1370, 36.0585] as [number, number], order: 46 },
  // Bright Angel Trailhead - South Rim
  { id: 'wp47', coordinates: [-112.1428, 36.0567] as [number, number], order: 47 },
]

const DEMO_SEGMENTS = DEMO_WAYPOINTS.slice(0, -1).map((wp, i) => ({
  fromWaypointId: wp.id,
  toWaypointId:   DEMO_WAYPOINTS[i + 1].id,
  distance:       0,
  path:           [wp.coordinates, DEMO_WAYPOINTS[i + 1].coordinates] as [number, number][],
}))

const TOTAL_DISTANCE  = 37_000 // ~37km
const TIME_SCALE      = 1800   // 1 real second = 0.5 simulated hour
const DEBOUNCE_MS     = 2000   // matches real spectator debounce cadence

const DEMO_ROUTE = {
  id:            'demo-route',
  name:          'Grand Canyon Rim to Rim',
  totalDistance: TOTAL_DISTANCE,
  waypoints:     DEMO_WAYPOINTS,
  segments:      DEMO_SEGMENTS,
  createdAt:     new Date().toISOString(),
  updatedAt:     new Date().toISOString(),
}

const interpolatePosition = (fraction: number): [number, number] => {
  const totalSegments = DEMO_WAYPOINTS.length - 1
  const segmentFloat  = fraction * totalSegments
  const segmentIndex  = Math.min(Math.floor(segmentFloat), totalSegments - 1)
  const segmentFrac   = segmentFloat - segmentIndex
  const from = DEMO_WAYPOINTS[segmentIndex].coordinates
  const to   = DEMO_WAYPOINTS[segmentIndex + 1].coordinates
  return [
    from[0] + (to[0] - from[0]) * segmentFrac,
    from[1] + (to[1] - from[1]) * segmentFrac,
  ]
}

const PENDING_DURATION  = 3000
const ACTIVE_DURATION   = 30000
const STEPS             = 120
const STEP_INTERVAL     = ACTIVE_DURATION / STEPS

interface DemoLocation {
  coordinates:               [number, number]
  timestamp:                 string
  distanceFromStart:         number
  currentPaceSecondsPerMile: number
  averagePaceSecondsPerMile: number
}

export const DemoPage = () => {
  const { setEvent, applyLocationUpdate, clearSpectator, setConnectionStatus } = useSpectatorStore()
  const { useMetric } = useUnits()
  const [phase, setPhase] = useState<'pending' | 'active' | 'finished'>('pending')

  // Debounce buffer - holds the latest simulated location, flushed to
  // the store every DEBOUNCE_MS to match real spectator update cadence
  const pendingLocationRef = useRef<DemoLocation | null>(null)
  const debounceTimerRef   = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    clearSpectator()
    setConnectionStatus('Connected')

    const makeEvent = (
      status:    'Pending' | 'Active' | 'Finished',
      startedAt: string | null,
      finishedAt: string | null,
      lastLocation: DemoLocation | null
    ) => ({
      id:                'demo-event',
      eventCode:         'DEMO01',
      routeId:           'demo-route',
      groupId:           null,
      seriesId:          '',
      seriesName:        null,
      route:             DEMO_ROUTE,
      status,
      cancelReason:      undefined,
      targetTimeSeconds: 9 * 3600 + 30 * 60, // 9:30:00 target
      prTimeSeconds:     10 * 3600 + 15 * 60, // 10:15:00 PR
      paceStrategy:      'Negative' as const,
      createdAt:         new Date().toISOString(),
      startedAt,
      finishedAt,
      endedAt:           null,
      lastLocation,
    })

    setEvent(makeEvent('Pending', null, null, null))
    setPhase('pending')

    // Flush the latest buffered location to the store every 2 seconds -
    // mirrors the debounce behavior spectators see with real SignalR updates
    debounceTimerRef.current = setInterval(() => {
      if (pendingLocationRef.current) {
        applyLocationUpdate(pendingLocationRef.current)
        pendingLocationRef.current = null
      }
    }, DEBOUNCE_MS)

    const pendingTimer = setTimeout(() => {
      setPhase('active')

      let step = 0

      const moveTimer = setInterval(() => {
        step++
        const fraction          = step / STEPS
        const position          = interpolatePosition(fraction)
        const distanceFromStart = fraction * TOTAL_DISTANCE

        const realElapsedMs     = step * STEP_INTERVAL
        const simElapsedSeconds = (realElapsedMs / 1000) * TIME_SCALE

        // Backdate startedAt each tick so SpectatorStats elapsed timer
        // shows simulated hours instead of real seconds
        const scaledStartedAt = new Date(Date.now() - simElapsedSeconds * 1000).toISOString()

        const distMiles   = distanceFromStart / 1609.344
        const avgPaceSPM  = distMiles > 0 ? simElapsedSeconds / distMiles : 540
        const currPaceSPM = avgPaceSPM * (0.92 + Math.random() * 0.16)

        const location: DemoLocation = {
          coordinates:               position,
          timestamp:                 new Date().toISOString(),
          distanceFromStart,
          currentPaceSecondsPerMile: currPaceSPM,
          averagePaceSecondsPerMile: avgPaceSPM,
        }

        // Event status/timestamps update every tick (cheap), but the
        // actual location only gets buffered - the debounce loop above
        // is responsible for flushing it to the store
        setEvent(makeEvent('Active', scaledStartedAt, null, location))
        pendingLocationRef.current = location

        if (step >= STEPS) {
          clearInterval(moveTimer)
          const finishedAt     = new Date().toISOString()
          const finalStartedAt = new Date(Date.now() - simElapsedSeconds * 1000).toISOString()

          const finalLocation: DemoLocation = {
            coordinates:               interpolatePosition(1),
            timestamp:                 finishedAt,
            distanceFromStart:         TOTAL_DISTANCE,
            currentPaceSecondsPerMile: avgPaceSPM,
            averagePaceSecondsPerMile: avgPaceSPM,
          }

          // Finish immediately - don't wait for the next debounce tick
          pendingLocationRef.current = null
          applyLocationUpdate(finalLocation)

          setEvent(makeEvent('Finished', finalStartedAt, finishedAt, finalLocation))
          setPhase('finished')
        }
      }, STEP_INTERVAL)

      // Also set initial Active state with startedAt = now (0 elapsed)
      setEvent(makeEvent('Active', new Date().toISOString(), null, null))

      return () => clearInterval(moveTimer)
    }, PENDING_DURATION)

    return () => {
      clearTimeout(pendingTimer)
      if (debounceTimerRef.current) clearInterval(debounceTimerRef.current)
      clearSpectator()
    }
  }, [])

  return (
    <div style={{ height: '100dvh', position: 'relative', overflow: 'hidden', backgroundColor: C.base }}>

      {/* Demo badge */}
      <div style={{
        position:       'absolute',
        top:            16,
        left:           '50%',
        transform:      'translateX(-50%)',
        zIndex:         30,
        display:        'flex',
        alignItems:     'center',
        gap:            6,
        padding:        '5px 12px',
        borderRadius:   100,
        background:     'rgba(10,11,13,0.85)',
        backdropFilter: 'blur(10px)',
        border:         `1px solid ${C.hairline}`,
        fontFamily:     F.ui,
        fontSize:       11,
        fontWeight:     700,
        color:          C.textTertiary,
        letterSpacing:  '.08em',
        whiteSpace:     'nowrap',
      }}>
        DEMO MODE
      </div>

      {/* Full-screen map */}
      <div style={{ position: 'absolute', inset: 0 }}>
        <SpectatorMap />
      </div>

      {/* Top overlay: route name + status badge */}
      <div style={{
        position: 'absolute', top: 16, left: 16, right: 16, zIndex: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '7px 14px 7px 8px', borderRadius: 100,
          background: 'rgba(10,11,13,.75)', backdropFilter: 'blur(10px)',
          border: `1px solid ${C.hairline}`,
        }}>
          <div style={{
            width: 26, height: 26, borderRadius: '50%',
            background: C.elevated, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: F.display, fontSize: 10, fontWeight: 700, color: C.textPrimary, flexShrink: 0,
          }}>
            G
          </div>
          <span style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 600, color: C.textPrimary }}>
            Grand Canyon Rim to Rim
          </span>
        </div>

        {phase === 'active' && (
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '6px 12px', borderRadius: 100,
            background: 'rgba(200,249,78,0.15)', backdropFilter: 'blur(8px)',
            border: '1px solid rgba(200,249,78,0.2)',
            fontFamily: F.ui, fontSize: 11, fontWeight: 700, color: C.volt, letterSpacing: '.04em',
          }}>
            <span style={{ width: 5, height: 5, borderRadius: '50%', background: C.volt, animation: 'rsBlink 1.2s infinite' }} />
            LIVE
          </span>
        )}
      </div>

      <SpectatorStats useMetric={useMetric} replayable={false} />
    </div>
  )
}