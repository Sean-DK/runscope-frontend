import { useCallback, useEffect, useRef } from 'react'
import Map, { Layer, MapRef, Marker, Source } from 'react-map-gl/mapbox'
import { Feature, LineString } from 'geojson'
import { RacerMarker } from './RacerMarker'
import { EventStatus } from '../../events/types'
import { Route } from '../../routes/types'
import { MapMode } from '../types'
import 'mapbox-gl/dist/mapbox-gl.css'
import { getOrderedRouteCoordinates, snapToRoute } from '../../routes/utils/routeGeometry'
import { C, F } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string
const MAP_STYLE = 'mapbox://styles/seansc/cmr0nb8ey000001s48tlcheew'

export interface MapRunner {
  id:                string
  position:          [number, number] | null
  distanceFromStart: number | null
  status:            EventStatus
  color?:            string
  label?:            string
  initial?:          string
  route?:            Route   // the course they're on, if not the one drawn (mixed-distance groups)
}

interface RaceMapProps {
  route:            Route              // the course drawn - the selected runner's
  runners:          MapRunner[]
  selectedId:       string | null      // the runner the camera follows
  mapMode:          MapMode
  onMapModeChange:  (mode: MapMode) => void
  drawerOpen:       boolean
  extraBottomPad?:  number             // room for anything stacked on top of the drawer
  trimTraversed?:   boolean            // single-runner view: only draw the route still ahead
  followLabel?:     string
  onSelectRunner?:  (id: string) => void
  followDurationMs?: number            // replays - a steady pan matched to the playback frame rate
}

const getRouteBounds = (
  route: Route
): [[number, number], [number, number]] | null => {
  if (route.waypoints.length === 0) return null
  const lngs = route.waypoints.map((wp) => wp.coordinates[0])
  const lats = route.waypoints.map((wp) => wp.coordinates[1])
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ]
}

// Split the route at the runner's position. `floor` is the furthest index
// they've already reached, so on loop or out-and-back courses the split can't
// jump back to an earlier pass of the same spot.
const splitRouteAtPosition = (
  coords: [number, number][],
  racerPosition: [number, number] | null,
  floor: number,
): { traversed: [number, number][]; remaining: [number, number][]; closestIndex: number } => {
  if (!racerPosition || coords.length === 0) return { traversed: [], remaining: coords, closestIndex: floor }

  // Small lookback tolerance to absorb minor GPS jitter right at the
  // boundary, without allowing a full jump back across a loop
  const LOOKBACK = 5
  const startSearch = Math.max(0, floor - LOOKBACK)

  let closestIndex = startSearch
  let closestDist  = Infinity

  for (let i = startSearch; i < coords.length; i++) {
    const [lng, lat] = coords[i]
    const dLng = lng - racerPosition[0]
    const dLat = lat - racerPosition[1]
    const dist = dLng * dLng + dLat * dLat
    if (dist < closestDist) {
      closestDist  = dist
      closestIndex = i
    }
  }

  return {
    traversed: coords.slice(0, closestIndex + 1),
    remaining: coords.slice(closestIndex),
    closestIndex,
  }
}

export const RaceMap = ({
  route,
  runners,
  selectedId,
  mapMode,
  onMapModeChange,
  drawerOpen,
  extraBottomPad = 0,
  trimTraversed = false,
  followLabel = 'Follow Racer',
  onSelectRunner,
  followDurationMs,
}: RaceMapProps) => {
  const mapRef = useRef<MapRef>(null)
  const hasInitiallyFollowed = useRef(false)
  const maxTraversedIndexRef = useRef(0)
  const traversedForIdRef    = useRef<string | null>(null)
  const lastDistanceRef      = useRef(0)

  // Course geometry, worked out once per route object
  const coordsCache = useRef(new WeakMap<Route, [number, number][]>())
  const coordsFor = (r: Route): [number, number][] => {
    let coords = coordsCache.current.get(r)
    if (!coords) {
      coords = getOrderedRouteCoordinates(r)
      coordsCache.current.set(r, coords)
    }
    return coords
  }

  const allCoords = coordsFor(route)

  // Snap each runner onto their own course so GPS jitter doesn't put them in a hedge
  const displayRunners = runners.map((runner) => {
    const coords = runner.route ? coordsFor(runner.route) : allCoords
    return {
      ...runner,
      displayPosition: runner.position && coords.length > 1
        ? snapToRoute(runner.position, coords, 20, runner.distanceFromStart ?? 0, 1000)
        : runner.position,
    }
  })

  const selected = displayRunners.find((r) => r.id === selectedId) ?? null
  const followPosition = selected?.displayPosition ?? null
  const followLng = followPosition?.[0]
  const followLat = followPosition?.[1]

  const bottomPadding = (drawerOpen ? 510 : 220) + extraBottomPad

  // Progress floor belongs to one runner - start over when that changes,
  // or when they go backwards (only possible when scrubbing a replay)
  const selectedDistance = selected?.distanceFromStart ?? 0
  if (traversedForIdRef.current !== selectedId || selectedDistance < lastDistanceRef.current) {
    traversedForIdRef.current  = selectedId
    maxTraversedIndexRef.current = 0
  }
  lastDistanceRef.current = selectedDistance

  let traversed: [number, number][] = []
  let remaining: [number, number][] = allCoords
  if (trimTraversed && selected && selected.distanceFromStart !== null && selected.status !== 'Pending') {
    const split = splitRouteAtPosition(allCoords, followPosition, maxTraversedIndexRef.current)
    traversed = split.traversed
    remaining = split.remaining
    maxTraversedIndexRef.current = Math.max(maxTraversedIndexRef.current, split.closestIndex)
  }

  const traversedGeoJson: Feature<LineString> = {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: traversed },
    properties: {},
  }

  const remainingGeoJson: Feature<LineString> = {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: remaining },
    properties: {},
  }

  const handleMapLoad = useCallback(() => {
    if (mapMode === 'follow' && followLng !== undefined && followLat !== undefined && !hasInitiallyFollowed.current) {
      mapRef.current?.easeTo({
        center:   [followLng, followLat],
        zoom:     15,
        duration: 800,
      })
      hasInitiallyFollowed.current = true
      return
    }

    const bounds = getRouteBounds(route)
    if (bounds) mapRef.current?.fitBounds(bounds, { padding: 48, duration: 0 })
  }, [route, followLng, followLat, mapMode])

  // Follow the selected runner. Keyed on the coordinates themselves so
  // unrelated re-renders (drawer toggles etc.) don't restart the animation.
  useEffect(() => {
    if (mapMode !== 'follow' || followLng === undefined || followLat === undefined || !mapRef.current) return

    // Never pad more than the map can take (short screens with the drawer open)
    const mapHeight = mapRef.current.getContainer().clientHeight
    const bottom    = Math.max(0, Math.min(bottomPadding, mapHeight - 160))
    const steady    = followDurationMs !== undefined && hasInitiallyFollowed.current

    mapRef.current.easeTo({
      center:   [followLng, followLat],
      zoom:     hasInitiallyFollowed.current ? mapRef.current.getZoom() : 15,
      duration: steady ? followDurationMs : 800,
      easing:   steady ? (t: number) => t : undefined,
      padding:  { top: 0, bottom, left: 0, right: 0 },
    })
    hasInitiallyFollowed.current = true
  }, [followLng, followLat, mapMode, bottomPadding, followDurationMs])

  useEffect(() => {
    if (mapMode !== 'overview') return
    hasInitiallyFollowed.current = false
    const bounds = getRouteBounds(route)
    if (bounds) mapRef.current?.fitBounds(bounds, { padding: 48, duration: 600 })
  }, [mapMode, route])

  const startCoords  = route.waypoints[0]?.coordinates
  const finishCoords = route.waypoints[route.waypoints.length - 1]?.coordinates

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Map
        ref={mapRef}
        mapboxAccessToken={MAPBOX_TOKEN}
        initialViewState={{ longitude: 0, latitude: 0, zoom: 1 }}
        style={{ width: '100%', height: '100%' }}
        mapStyle={MAP_STYLE}
        onLoad={handleMapLoad}
      >
        {/* Traversed portion - faded volt, behind us */}
        {traversed.length > 1 && (
          <Source id="route-traversed" type="geojson" data={traversedGeoJson}>
            <Layer
              id="route-traversed-outline"
              type="line"
              paint={{ 'line-color': '#7a9e2e', 'line-width': 6, 'line-opacity': 0.17, 'line-emissive-strength': 1 }}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            />
            <Layer
              id="route-traversed-line"
              type="line"
              paint={{ 'line-color': '#C8F94E', 'line-width': 4, 'line-opacity': 0.45, 'line-emissive-strength': 1 }}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            />
          </Source>
        )}

        {/* Remaining portion - volt, the goal ahead */}
        {remaining.length > 1 && (
          <Source id="route-remaining" type="geojson" data={remainingGeoJson}>
            <Layer
              id="route-remaining-outline"
              type="line"
              paint={{ 'line-color': '#7a9e2e', 'line-width': 6, 'line-opacity': 0.35, 'line-emissive-strength': 1 }}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            />
            <Layer
              id="route-remaining-line"
              type="line"
              paint={{ 'line-color': '#C8F94E', 'line-width': 4, 'line-opacity': 0.95, 'line-emissive-strength': 1 }}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            />
          </Source>
        )}

        {startCoords && (
          <Marker longitude={startCoords[0]} latitude={startCoords[1]}>
            <div style={pinStyle(C.green)}>S</div>
          </Marker>
        )}

        {finishCoords && (
          <Marker longitude={finishCoords[0]} latitude={finishCoords[1]}>
            <div style={pinStyle(C.red)}>F</div>
          </Marker>
        )}

        {displayRunners.map((runner) => runner.displayPosition && (
          <RacerMarker
            key={runner.id}
            coordinates={runner.displayPosition}
            status={runner.status}
            color={runner.color}
            label={runner.label}
            initial={runner.initial}
            isSelected={runner.id === selectedId}
            onClick={onSelectRunner ? () => {
              hapticLight()
              onSelectRunner(runner.id)
              onMapModeChange('follow')
            } : undefined}
          />
        ))}
      </Map>

      {/* Map mode toggle */}
      <button
        onClick={() => {
            hapticLight()
            onMapModeChange(mapMode === 'follow' ? 'overview' : 'follow')
        }}
        style={{
          position:       'absolute',
          top:            64,
          left:           16,
          zIndex:         10,
          display:        'flex',
          alignItems:     'center',
          gap:            6,
          padding:        '7px 12px',
          borderRadius:   100,
          border:         `1px solid ${C.hairline}`,
          background:     'rgba(10,11,13,0.75)',
          backdropFilter: 'blur(10px)',
          color:          C.textPrimary,
          fontFamily:     F.ui,
          fontWeight:     600,
          fontSize:       12,
          cursor:         'pointer',
          boxShadow:      '0 2px 8px rgba(0,0,0,0.3)',
          whiteSpace:     'nowrap',
        }}
      >
        {mapMode === 'follow' ? 'View Full Route' : followLabel}
      </button>
    </div>
  )
}

const pinStyle = (color: string): React.CSSProperties => ({
  width: 28, height: 28, borderRadius: '50%',
  backgroundColor: color, border: '2px solid #0C0E12',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  color: 'white', fontWeight: 800, fontSize: 13,
  boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
})
