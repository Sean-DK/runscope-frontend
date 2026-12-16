import { useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useSpectatorStore } from '../features/spectator/store/spectatorStore'
import { useSpectatorSignalR } from '../features/spectator/hooks/useSpectatorSignalR'
import { SpectatorMap } from '../features/spectator/components/SpectatorMap'
import { spectatorApi } from '../features/spectator/api'
import { eventsApi } from '../features/events/api'
import { C, F } from '../shared/ds'
import { SpectatorStats } from '../features/spectator/components/SpectatorStats'
import { SpectatorTopBar, badgeForStatus } from '../features/spectator/components/SpectatorTopBar'

// Flattened path used to simulate the racer moving along the dummy route in dev mode
const DEV_ROUTE_PATH: [number, number][] = [
  [-0.1276, 51.5074],
  [-0.1240, 51.5120],
  [-0.1200, 51.5200],
  [-0.1130, 51.5230],
  [-0.1050, 51.5250],
]

export const SpectatorPage = () => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate  = useNavigate()
  const { event, error, setEvent, setError, setHistory, clearSpectator, connectionStatus, applyLocationUpdate, setConnectionStatus } = useSpectatorStore()
  const useMetric = searchParams.get('units') === 'kilometers'
  const devSimulationRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useSpectatorSignalR(event ? id ?? null : null)

  // Runners in a group race are watched from the group view, focused on this runner.
  // Also kicks in live if the runner opens their event up while we're watching.
  useEffect(() => {
    if (!id || !event?.groupId) return
    const params = new URLSearchParams(searchParams)
    params.set('runner', id)
    navigate(`/groups/${event.groupId}/watch?${params.toString()}`, { replace: true })
  }, [event?.groupId])

  useEffect(() => {
    if (!id) { navigate('/join'); return }
    if (!searchParams.get('units')) { navigate(`/events/${id}/units`); return }
    spectatorApi.getEventById(id)
      .then((e) => {
        setEvent(e)

        if (e.lastLocation) {
          applyLocationUpdate(e.lastLocation)
        }

        // The full track so far, for splits - live points keep extending it
        eventsApi.getLocations(e.id)
          .then(setHistory)
          .catch(() => { /* splits just build up from live points instead */ })
      })
      .catch(() => {
        if (import.meta.env.DEV) {
          setConnectionStatus('Connected')
          setEvent({
            id: 'dev-event',
            eventCode: '74K291',
            routeId: 'dev-route',
            groupId: null,
            seriesId: '',
            seriesName: null,
            route: {
              id: 'dev-route',
              name: 'Morning Half Marathon',
              waypoints: [
                { id: 'wp1', coordinates: [-0.1276, 51.5074], order: 0 },
                { id: 'wp2', coordinates: [-0.1200, 51.5200], order: 1 },
                { id: 'wp3', coordinates: [-0.1050, 51.5250], order: 2 },
              ],
              segments: [
                {
                  fromWaypointId: 'wp1',
                  toWaypointId: 'wp2',
                  distance: 0,
                  path: [
                    [-0.1276, 51.5074],
                    [-0.1240, 51.5120],
                    [-0.1200, 51.5200],
                  ],
                },
                {
                  fromWaypointId: 'wp2',
                  toWaypointId: 'wp3',
                  distance: 0,
                  path: [
                    [-0.1200, 51.5200],
                    [-0.1130, 51.5230],
                    [-0.1050, 51.5250],
                  ],
                },
              ],
              totalDistance: 21100,
              createdAt: new Date(Date.now() - 4200000).toISOString(),
              updatedAt: new Date(Date.now() - 4200000).toISOString(),
            },
            status: 'Active',
            createdAt: new Date(Date.now() - 4200000).toISOString(),
            startedAt: new Date(Date.now() - 4200000).toISOString(),
            finishedAt: null,
            endedAt: null,
            lastLocation: null,
            targetTimeSeconds: null,
            prTimeSeconds: null,
            paceStrategy: null,
          })

          applyLocationUpdate({
            coordinates: DEV_ROUTE_PATH[0],
            timestamp: new Date().toISOString(),
            distanceFromStart: 0,
            currentPaceSecondsPerMile: 342,
            averagePaceSecondsPerMile: 339,
          })

          // Simulate the racer moving along the dummy route every 2 seconds
          let pointIndex = 0
          devSimulationRef.current = setInterval(() => {
            pointIndex = (pointIndex + 1) % DEV_ROUTE_PATH.length
            const coords = DEV_ROUTE_PATH[pointIndex]

            applyLocationUpdate({
              coordinates: coords,
              timestamp: new Date().toISOString(),
              distanceFromStart: (pointIndex / (DEV_ROUTE_PATH.length - 1)) * 21100,
              currentPaceSecondsPerMile: 340 + Math.floor(Math.random() * 20),
              averagePaceSecondsPerMile: 339,
            })
          }, 2000)
        } else {
          setError('Run not found. The code may be invalid or expired.')
        }
      })

    return () => {
      clearSpectator()
      if (devSimulationRef.current) {
        clearInterval(devSimulationRef.current)
        devSimulationRef.current = null
      }
    }
  }, [id])

  if (error) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.red, textAlign: 'center', maxWidth: 280, marginBottom: 16 }}>{error}</p>
        <button onClick={() => navigate('/join')} style={backBtn}>Try another code</button>
      </div>
    )
  }

  if (!event) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.textSecondary }}>Connecting...</p>
      </div>
    )
  }

  return (
    <div style={{ height: '100dvh', position: 'relative', overflow: 'hidden', backgroundColor: C.base }}>

      {/* Full-screen map */}
      <div style={{ position: 'absolute', inset: 0 }}>
        <SpectatorMap />
      </div>

      <SpectatorTopBar
        title={event.route.name}
        badge={badgeForStatus(event.status)}
        connectionStatus={connectionStatus}
      />

      <SpectatorStats useMetric={useMetric} />
    </div>
  )
}

const centerStyle: React.CSSProperties = {
  height: '100dvh', backgroundColor: C.base,
  display: 'flex', flexDirection: 'column',
  alignItems: 'center', justifyContent: 'center', padding: '0 24px',
}

const backBtn: React.CSSProperties = {
  padding: '11px 22px', borderRadius: 100,
  border: `1px solid ${C.hairline}`, background: C.elevated,
  color: C.textSecondary, fontFamily: F.ui, fontWeight: 600, fontSize: 14, cursor: 'pointer',
}