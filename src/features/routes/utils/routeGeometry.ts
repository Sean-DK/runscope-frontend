import { Route } from '../types'

// Sort segments by waypoint order and build a clean coordinate array.
// Segments from the API may come back in any order - this ensures the
// LineString follows the route sequentially without spaghetti connections.
export const getOrderedRouteCoordinates = (route: Route): [number, number][] => {
  const orderedWaypoints = [...route.waypoints].sort((a, b) => a.order - b.order)
  const coords: [number, number][] = []

  for (let i = 0; i < orderedWaypoints.length - 1; i++) {
    const fromId = orderedWaypoints[i].id
    const toId = orderedWaypoints[i + 1].id
    const segment = route.segments.find(
      (s) => s.fromWaypointId === fromId && s.toWaypointId === toId
    )
    if (segment) {
      // slice(1) on subsequent segments avoids duplicating the shared
      // junction point between adjacent segments
      const path = segment.path as [number, number][]
      coords.push(...(coords.length === 0 ? path : path.slice(1)))
    }
  }

  return coords
}

export const snapToRoute = (
  position:           [number, number],
  routeCoords:        [number, number][],
  snapThresholdMeters: number = 25,
  lastDistanceMeters:  number = 0,
  searchWindowMeters:  number = 1000,
): [number, number] => {
  if (routeCoords.length < 2) return position

  // Build cumulative distances
  const cumDists: number[] = [0]
  for (let i = 1; i < routeCoords.length; i++) {
    cumDists.push(cumDists[i - 1] + haversineMeters(routeCoords[i - 1], routeCoords[i]))
  }

  const totalRouteDistance = cumDists[cumDists.length - 1]
  const windowStart = Math.max(0, lastDistanceMeters - searchWindowMeters)
  const windowEnd   = Math.min(totalRouteDistance, lastDistanceMeters + searchWindowMeters)

  // Find segment indices within the search window
  let startSegment = 0
  let endSegment   = routeCoords.length - 2

  for (let i = 0; i < cumDists.length - 1; i++) {
    if (cumDists[i + 1] >= windowStart) { startSegment = i; break }
  }
  for (let i = routeCoords.length - 2; i >= 0; i--) {
    if (cumDists[i] <= windowEnd) { endSegment = i; break }
  }

  let closestPoint: [number, number] = routeCoords[startSegment]
  let closestDist = Infinity

  for (let i = startSegment; i <= endSegment; i++) {
    const snapped = closestPointOnSegment(position, routeCoords[i], routeCoords[i + 1])
    const dist    = haversineMeters(position, snapped)
    if (dist < closestDist) {
      closestDist  = dist
      closestPoint = snapped
    }
  }

  return closestDist <= snapThresholdMeters ? closestPoint : position
}

// Find the closest point on a line segment [a→b] to point [p]
const closestPointOnSegment = (
  p: [number, number],
  a: [number, number],
  b: [number, number],
): [number, number] => {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return a // segment is a point

  // Project p onto the line, clamp to [0, 1]
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))

  return [a[0] + t * dx, a[1] + t * dy]
}

// Simple Euclidean distance in meters using Haversine
const haversineMeters = (
  [lng1, lat1]: [number, number],
  [lng2, lat2]: [number, number],
): number => {
  const R     = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat  = toRad(lat2 - lat1)
  const dLng  = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export const projectDistanceAlongRoute = (
  position:           [number, number],
  routeCoords:        [number, number][],
  lastDistanceMeters: number = 0,
  searchWindowMeters: number = 1000,
): number => {
  if (routeCoords.length < 2) return 0

  // Build cumulative distances for each coord so we can find
  // which segment indices fall within the search window
  const cumDists: number[] = [0]
  for (let i = 1; i < routeCoords.length; i++) {
    cumDists.push(cumDists[i - 1] + haversineMeters(routeCoords[i - 1], routeCoords[i]))
  }

  const totalRouteDistance = cumDists[cumDists.length - 1]

  // Clamp search window to route bounds
  const windowStart = Math.max(0, lastDistanceMeters - searchWindowMeters)
  const windowEnd   = Math.min(totalRouteDistance, lastDistanceMeters + searchWindowMeters)

  // Find segment indices that fall within the search window
  // A segment is included if any part of it overlaps the window
  let startSegment = 0
  let endSegment   = routeCoords.length - 2

  for (let i = 0; i < cumDists.length - 1; i++) {
    if (cumDists[i + 1] >= windowStart) { startSegment = i; break }
  }
  for (let i = routeCoords.length - 2; i >= 0; i--) {
    if (cumDists[i] <= windowEnd) { endSegment = i; break }
  }

  // Search only within the window
  let bestDist         = Infinity
  let bestSegmentIndex = startSegment
  let bestT            = 0

  for (let i = startSegment; i <= endSegment; i++) {
    const a     = routeCoords[i]
    const b     = routeCoords[i + 1]
    const dx    = b[0] - a[0]
    const dy    = b[1] - a[1]
    const lenSq = dx * dx + dy * dy

    let t = 0
    if (lenSq > 0) {
      t = ((position[0] - a[0]) * dx + (position[1] - a[1]) * dy) / lenSq
      t = Math.max(0, Math.min(1, t))
    }

    const closest: [number, number] = [a[0] + t * dx, a[1] + t * dy]
    const dist = haversineMeters(position, closest)

    if (dist < bestDist) {
      bestDist         = dist
      bestSegmentIndex = i
      bestT            = t
    }
  }

  // Distance = cumulative dist to start of best segment + partial dist within it
  const segStart     = routeCoords[bestSegmentIndex]
  const segEnd       = routeCoords[bestSegmentIndex + 1]
  const partialPoint: [number, number] = [
    segStart[0] + bestT * (segEnd[0] - segStart[0]),
    segStart[1] + bestT * (segEnd[1] - segStart[1]),
  ]

  return cumDists[bestSegmentIndex] + haversineMeters(segStart, partialPoint)
}