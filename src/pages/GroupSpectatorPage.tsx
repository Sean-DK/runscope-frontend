import { useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useGroupSpectatorStore } from '../features/spectator/store/groupSpectatorStore'
import { useGroupSpectatorSignalR } from '../features/spectator/hooks/useGroupSpectatorSignalR'
import { RaceMap } from '../features/spectator/components/RaceMap'
import { StatsDrawer } from '../features/spectator/components/StatsDrawer'
import { SpectatorTopBar, badgeForGroup } from '../features/spectator/components/SpectatorTopBar'
import { RunnerSwitcher, RUNNER_SWITCHER_HEIGHT } from '../features/spectator/components/RunnerSwitcher'
import { groupsApi } from '../features/groups/api'
import { eventsApi } from '../features/events/api'
import { RaceGroup } from '../features/groups/types'
import { Route } from '../features/routes/types'
import { getOrderedRouteCoordinates } from '../features/routes/utils/routeGeometry'
import { haversineDistance } from '../features/events/hooks/useGeolocation'
import { C, F } from '../shared/ds'

export const GroupSpectatorPage = () => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const useMetric = searchParams.get('units') === 'kilometers'
  const devSimulationRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const {
    route,
    runners,
    selectedEventId,
    connectionStatus,
    mapMode,
    drawerOpen,
    error,
    setGroup,
    setRunnerHistory,
    selectRunner,
    setMapMode,
    setDrawerOpen,
    setError,
    setConnectionStatus,
    clear,
  } = useGroupSpectatorStore()

  useGroupSpectatorSignalR(route ? id ?? null : null)

  // Load each runner's track so far (for splits), including anyone who joins later
  const historyRequestsRef = useRef(new Set<string>())
  useEffect(() => {
    runners
      .filter((r) => !r.historyLoaded && !historyRequestsRef.current.has(r.eventId))
      .forEach((runner) => {
        historyRequestsRef.current.add(runner.eventId)
        eventsApi.getLocations(runner.eventId)
          .catch(() => []) // splits just build up from live points instead
          .then((history) => setRunnerHistory(runner.eventId, history))
          .finally(() => historyRequestsRef.current.delete(runner.eventId))
      })
  }, [runners])

  useEffect(() => {
    if (!id) { navigate('/join'); return }
    if (!searchParams.get('units')) { navigate(`/groups/${id}/units?${searchParams.toString()}`); return }

    // ?runner= picks who to focus on first (e.g. joined with that runner's code)
    const preferredRunner = searchParams.get('runner')

    groupsApi.getById(id)
      .then((group) => setGroup(group, preferredRunner))
      .catch(() => {
        if (import.meta.env.DEV) {
          devSimulationRef.current = startDevSimulation((g) => setGroup(g, preferredRunner), setConnectionStatus)
        } else {
          setError('Group race not found. The code may be invalid or expired.')
        }
      })

    return () => {
      clear()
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

  const selected = runners.find((r) => r.eventId === selectedEventId) ?? runners[0]

  if (!route || !selected) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.textSecondary }}>Connecting...</p>
      </div>
    )
  }

  return (
    <div style={{ height: '100dvh', position: 'relative', overflow: 'hidden', backgroundColor: C.base }}>

      {/* Full-screen map with every runner - only the selected runner's course is drawn */}
      <div style={{ position: 'absolute', inset: 0 }}>
        <RaceMap
          route={selected.event.route}
          runners={runners.map((r) => ({
            id:                r.eventId,
            position:          r.position,
            distanceFromStart: r.stats.distanceFromStart,
            status:            r.event.status,
            color:             r.color,
            label:             r.runnerName,
            initial:           r.runnerName.slice(0, 1).toUpperCase(),
            route:             r.event.route,
          }))}
          selectedId={selected.eventId}
          mapMode={mapMode}
          onMapModeChange={setMapMode}
          drawerOpen={drawerOpen}
          extraBottomPad={RUNNER_SWITCHER_HEIGHT}
          followLabel={`Follow ${selected.runnerName}`}
          onSelectRunner={selectRunner}
        />
      </div>

      <SpectatorTopBar
        title={selected.event.route.name}
        subtitle={`${runners.length} ${runners.length === 1 ? 'runner' : 'runners'}`}
        badge={badgeForGroup(runners.map((r) => r.event.status))}
        connectionStatus={connectionStatus}
      />

      {/* Keyed per runner so timers/finish delay start fresh when switching */}
      <StatsDrawer
        key={selected.eventId}
        event={selected.event}
        stats={selected.stats}
        connectionStatus={connectionStatus}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
        useMetric={useMetric}
        runnerName={selected.runnerName}
        history={selected.history}
        onReplay={() => navigate(
          `/groups/${id}/replay?units=${useMetric ? 'kilometers' : 'miles'}&runner=${selected.eventId}`
        )}
        header={
          <RunnerSwitcher
            runners={runners}
            selectedId={selected.eventId}
            useMetric={useMetric}
            onSelect={selectRunner}
          />
        }
      />
    </div>
  )
}

// ── Dev fallback ───────────────────────────────────────────
// Mirrors SpectatorPage's dev mode: when there's no backend, fake a
// three-runner group and move everyone along the course at different paces.
const DEV_ROUTE: Route = {
  id: 'dev-route',
  name: 'Morning Half Marathon',
  waypoints: [
    { id: 'wp1', coordinates: [-0.1276, 51.5074], order: 0 },
    { id: 'wp2', coordinates: [-0.1200, 51.5200], order: 1 },
    { id: 'wp3', coordinates: [-0.1050, 51.5250], order: 2 },
  ],
  segments: [
    { fromWaypointId: 'wp1', toWaypointId: 'wp2', distance: 0, path: [[-0.1276, 51.5074], [-0.1240, 51.5120], [-0.1200, 51.5200]] },
    { fromWaypointId: 'wp2', toWaypointId: 'wp3', distance: 0, path: [[-0.1200, 51.5200], [-0.1130, 51.5230], [-0.1050, 51.5250]] },
  ],
  totalDistance: 3200,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}

const DEV_GROUP: RaceGroup = {
  id: 'dev-group',
  hostEventId: 'dev-runner-1',
  route: DEV_ROUTE,
  runners: ['Sam R.', 'Alex M.', 'Jordan K.'].map((name, i) => ({
    eventId:           `dev-runner-${i + 1}`,
    runnerName:        name,
    isHost:            i === 0,
    status:            'Active' as const,
    createdAt:         new Date().toISOString(),
    startedAt:         new Date(Date.now() - 60000).toISOString(),
    finishedAt:        null,
    endedAt:           null,
    targetTimeSeconds: null,
    prTimeSeconds:     null,
    paceStrategy:      null,
    lastLocation:      null,
    route:             DEV_ROUTE,
  })),
}

const DEV_PACES = [400, 430, 470] // seconds per mile

const startDevSimulation = (
  setGroup: (group: RaceGroup) => void,
  setConnectionStatus: (status: 'Connected') => void,
) => {
  setConnectionStatus('Connected')
  setGroup(DEV_GROUP)

  const coords = getOrderedRouteCoordinates(DEV_ROUTE)
  const cumDists = coords.map((_, i) =>
    coords.slice(1, i + 1).reduce((sum, c, j) => sum + haversineDistance(coords[j], c), 0))
  const total = cumDists[cumDists.length - 1]

  const positionAt = (meters: number): [number, number] => {
    const i = Math.max(0, cumDists.findIndex((d) => d >= meters) - 1)
    const segLen = (cumDists[i + 1] ?? cumDists[i]) - cumDists[i]
    const t = segLen > 0 ? (meters - cumDists[i]) / segLen : 0
    const a = coords[i]
    const b = coords[i + 1] ?? a
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }

  const startedAt = Date.now() - 60000
  // Sped up so the demo actually goes somewhere
  return setInterval(() => {
    const elapsed = ((Date.now() - startedAt) / 1000) * 6
    const { applyLocationUpdate } = useGroupSpectatorStore.getState()
    DEV_PACES.forEach((pace, i) => {
      const distance = Math.min(total, (elapsed / pace) * 1609.344) % total
      applyLocationUpdate(`dev-runner-${i + 1}`, {
        coordinates:               positionAt(distance),
        timestamp:                 new Date().toISOString(),
        distanceFromStart:         distance,
        currentPaceSecondsPerMile: pace + Math.floor(Math.random() * 20 - 10),
        averagePaceSecondsPerMile: pace,
      })
    })
  }, 2000)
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
