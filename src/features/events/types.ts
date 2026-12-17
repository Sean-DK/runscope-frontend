import { Route } from '../routes/types'

export type EventStatus =
  | 'Pending'    // started, waiting to cross start line
  | 'Active'     // start line crossed, clock running
  | 'Finished'   // end of route reached, clock stopped
  | 'Cancelled'  // racer cancelled
  | 'Ended'      // racer manually ended, no longer joinable

export type CancelReason =
  | 'DNF'
  | 'Injury'
  | 'Weather'
  | 'Other'

export const CANCEL_REASONS: { value: CancelReason; label: string }[] = [
  { value: 'DNF',      label: 'DNF' },
  { value: 'Injury',   label: 'Injury' },
  { value: 'Weather',  label: 'Weather' },
  { value: 'Other',    label: 'Other' },
]

// How a runner plans to spread their target time over the course
export type PaceStrategy =
  | 'Even'       // same pace the whole way
  | 'Negative'   // start easier, finish faster
  | 'Positive'   // go out quicker, hang on late

export const PACE_STRATEGIES: { value: PaceStrategy; label: string; hint: string }[] = [
  { value: 'Even',     label: 'Even',     hint: 'Same pace the whole way' },
  { value: 'Negative', label: 'Negative', hint: 'Start easier, finish faster' },
  { value: 'Positive', label: 'Positive', hint: 'Go out quicker, hang on late' },
]

// What a runner is racing against, chosen before the start
export interface RaceGoals {
  targetTimeSeconds?: number | null
  prTimeSeconds?:     number | null
  paceStrategy?:      PaceStrategy | null   // only sent with a target time
}

export interface EventLocation {
  coordinates: [number, number]  // [lng, lat]
  timestamp: string              // ISO
  distanceFromStart: number      // meters along route
  currentPaceSecondsPerMile: number | null
  averagePaceSecondsPerMile: number | null
}

export interface RaceEvent {
  id: string
  eventCode: string
  routeId: string
  groupId: string | null    // set when the event is part of a group race
  seriesId: string          // the event this run is filed under, e.g. Akron Marathon
  seriesName: string | null
  route: Route
  status: EventStatus
  cancelReason?: CancelReason
  createdAt: string         // when racer pressed Start Run
  startedAt: string | null  // when start line geofence was crossed
  finishedAt: string | null // when finish line geofence was crossed
  endedAt: string | null    // when racer pressed End Run
  lastLocation: EventLocation | null
  targetTimeSeconds: number | null
  prTimeSeconds: number | null
  paceStrategy: PaceStrategy | null  // set whenever there's a target time
  // Tracker: a linked GPS tracker reports positions and the server works them out
  trackingSource?: TrackingSource
}

export type TrackingSource = 'Phone' | 'Tracker'

// Buffered location point stored in IndexedDB when offline
export interface BufferedLocation {
  id: string
  eventId: string
  location: EventLocation
  syncedAt: string | null
}