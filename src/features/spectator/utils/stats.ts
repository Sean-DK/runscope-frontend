import { EventLocation, RaceEvent } from '../../events/types'
import { SpectatorStats } from '../types'

const MILE = 1609.344

export const emptyStats = (): SpectatorStats => ({
  currentPaceSecondsPerMile: null,
  averagePaceSecondsPerMile: null,
  elapsedSeconds: null,
  distanceRemainingMeters: null,
  distanceFromStart: null,
  estimatedFinishSeconds: null,
  estimatedFinishTimestamp: null,
})

// Derives everything the stat cards show from a runner's latest location.
// `nowMs` is the moment to measure from - replays pass the playback time.
export const computeSpectatorStats = (
  event: RaceEvent,
  location: EventLocation,
  nowMs: number = Date.now(),
): SpectatorStats => {
  const totalDistance = event.route.totalDistance
  const distanceRemainingMeters = Math.max(
    0,
    totalDistance - location.distanceFromStart
  )

  // Estimated finish - only meaningful if we have average pace
  let estimatedFinishSeconds: number | null = null
  let estimatedFinishTimestamp: string | null = null
  if (location.averagePaceSecondsPerMile !== null && distanceRemainingMeters > 0) {
    const remainingMiles = distanceRemainingMeters / MILE
    estimatedFinishSeconds = Math.round(
      location.averagePaceSecondsPerMile * remainingMiles
    )
    estimatedFinishTimestamp = new Date(
      nowMs + estimatedFinishSeconds * 1000
    ).toISOString()
  }

  // Elapsed seconds since start line crossing
  let elapsedSeconds: number | null = null
  if (event.startedAt) {
    elapsedSeconds = Math.floor(
      (nowMs - new Date(event.startedAt).getTime()) / 1000
    )
  }

  return {
    currentPaceSecondsPerMile: location.currentPaceSecondsPerMile,
    averagePaceSecondsPerMile: location.averagePaceSecondsPerMile,
    elapsedSeconds,
    distanceRemainingMeters,
    distanceFromStart: location.distanceFromStart,
    estimatedFinishSeconds,
    estimatedFinishTimestamp,
  }
}
