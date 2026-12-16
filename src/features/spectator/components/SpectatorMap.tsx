import { useSpectatorStore } from '../store/spectatorStore'
import { RaceMap } from './RaceMap'

// Single-runner spectator map, driven by the spectator store
export const SpectatorMap = () => {
  const {
    event,
    racerPosition,
    stats,
    mapMode,
    drawerOpen,
    setMapMode,
  } = useSpectatorStore()

  if (!event) return null

  return (
    <RaceMap
      route={event.route}
      runners={[{
        id:                event.id,
        position:          racerPosition,
        distanceFromStart: stats.distanceFromStart,
        status:            event.status,
      }]}
      selectedId={event.id}
      mapMode={mapMode}
      onMapModeChange={setMapMode}
      drawerOpen={drawerOpen}
      trimTraversed
    />
  )
}
