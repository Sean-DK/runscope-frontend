import { useCallback, useEffect, useRef } from 'react'
import Map, { Layer, MapRef, Marker, Source } from 'react-map-gl/mapbox'
import { Feature, LineString } from 'geojson'
import { useSpectatorStore } from '../store/spectatorStore'
import { RacerMarker } from './RacerMarker'
import { ConnectionStatusBar } from './ConnectionStatusBar'
import { Route } from '../../routes/types'
import 'mapbox-gl/dist/mapbox-gl.css'
import { getOrderedRouteCoordinates, snapToRoute } from '../../routes/utils/routeGeometry'
import { C } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string
const MAP_STYLE = 'mapbox://styles/seansc/cmr0nb8ey000001s48tlcheew'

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

export const SpectatorMap = () => {
  const mapRef = useRef<MapRef>(null)
  const maxTraversedIndexRef = useRef<number>(0)
  const hasInitiallyFollowed = useRef(false)
  const {
    event,
    racerPosition,
    stats,
    connectionStatus,
    mapMode,
    drawerOpen,
    setMapMode,
  } = useSpectatorStore()

  const splitRouteAtPosition = (
    coords: [number, number][],
    racerPosition: [number, number] | null,
  ): { traversed: [number, number][]; remaining: [number, number][] } => {
    if (!racerPosition || coords.length === 0) return { traversed: [], remaining: coords }
  
    const searchFloor = maxTraversedIndexRef.current
    // Small lookback tolerance to absorb minor GPS jitter right at the
    // boundary, without allowing a full jump back across a loop
    const LOOKBACK = 5
    const startSearch = Math.max(0, searchFloor - LOOKBACK)
  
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
  
    maxTraversedIndexRef.current = Math.max(maxTraversedIndexRef.current, closestIndex)
  
    return {
      traversed: coords.slice(0, closestIndex + 1),
      remaining: coords.slice(closestIndex),
    }
  }

  const route = event?.route

  const allCoords = route ? getOrderedRouteCoordinates(route) : []

  const displayPosition = racerPosition && allCoords.length > 1
    ? snapToRoute(racerPosition, allCoords, 20, stats.distanceFromStart ?? 0, 1000)
    : racerPosition

  const bottomPadding = drawerOpen ? 510 : 220

  const { traversed, remaining } = stats.distanceFromStart !== null && event?.status !== 'Pending'
    ? splitRouteAtPosition(allCoords, displayPosition)
    : { traversed: [], remaining: allCoords }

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
    if (!route) return

    if (mapMode === 'follow' && displayPosition && !hasInitiallyFollowed.current) {
      mapRef.current?.easeTo({
        center:   displayPosition,
        zoom:     15,
        duration: 800,
      })
      hasInitiallyFollowed.current = true
      return
    }

    const bounds = getRouteBounds(route)
    if (bounds) mapRef.current?.fitBounds(bounds, { padding: 48, duration: 0 })
  }, [route, displayPosition, mapMode])

  useEffect(() => {
    maxTraversedIndexRef.current = 0
  }, [event?.id])

  useEffect(() => {
    if (mapMode !== 'follow' || !displayPosition || !mapRef.current) return
  
    if (!hasInitiallyFollowed.current) {
      mapRef.current.easeTo({
        center:   displayPosition,
        zoom:     15,
        duration: 800,
        padding:  { top: 0, bottom: bottomPadding, left: 0, right: 0 },
      })
      hasInitiallyFollowed.current = true
    } else {
      mapRef.current.easeTo({
        center:   displayPosition,
        zoom:     mapRef.current.getZoom(),
        duration: 800,
        padding:  { top: 0, bottom: bottomPadding, left: 0, right: 0 },
      })
    }
  }, [displayPosition, mapMode, bottomPadding])

  useEffect(() => {
    if (mapMode !== 'overview' || !route) return
    hasInitiallyFollowed.current = false
    const bounds = getRouteBounds(route)
    if (bounds) mapRef.current?.fitBounds(bounds, { padding: 48, duration: 600 })
  }, [mapMode, route])

  if (!route) return null

  const startCoords  = route.waypoints[0]?.coordinates
  const finishCoords = route.waypoints[route.waypoints.length - 1]?.coordinates

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <ConnectionStatusBar status={connectionStatus} />

      <Map
        ref={mapRef}
        mapboxAccessToken={MAPBOX_TOKEN}
        initialViewState={{ longitude: 0, latitude: 0, zoom: 1 }}
        style={{ width: '100%', height: '100%' }}
        mapStyle={MAP_STYLE}
        onLoad={handleMapLoad}
      >
        {/* Traversed portion - muted gray, behind us */}
        {/* Disabled for now but leaving the code here for the future */}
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
            <div style={{
              width: 28, height: 28, borderRadius: '50%',
              backgroundColor: C.green, border: '2px solid #0C0E12',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', fontWeight: 800, fontSize: 13,
              boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
            }}>
              S
            </div>
          </Marker>
        )}

        {finishCoords && (
          <Marker longitude={finishCoords[0]} latitude={finishCoords[1]}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%',
              backgroundColor: C.red, border: '2px solid #0C0E12',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'white', fontWeight: 800, fontSize: 13,
              boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
            }}>
              F
            </div>
          </Marker>
        )}

        {displayPosition && <RacerMarker coordinates={displayPosition} />}
      </Map>

      {/* Map mode toggle */}
      <button
        onClick={() => {
            hapticLight()
            setMapMode(mapMode === 'follow' ? 'overview' : 'follow')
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
          border:         '1px solid rgba(255,255,255,0.1)',
          background:     'rgba(10,11,13,0.75)',
          backdropFilter: 'blur(10px)',
          color:          '#e2e8f0',
          fontFamily:     'system-ui, sans-serif',
          fontWeight:     600,
          fontSize:       12,
          cursor:         'pointer',
          boxShadow:      '0 2px 8px rgba(0,0,0,0.3)',
          whiteSpace:     'nowrap',
        }}
      >
        {mapMode === 'follow' ? 'View Full Route' : 'Follow Racer'}
      </button>
    </div>
  )
}