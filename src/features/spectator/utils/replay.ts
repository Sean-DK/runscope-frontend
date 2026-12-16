import { EventLocation, EventStatus, RaceEvent } from '../../events/types'

export const REPLAY_SPEEDS = [1, 2, 4, 8, 16] as const
export type ReplaySpeed = typeof REPLAY_SPEEDS[number]

// A runner's GPS track with timestamps pre-parsed for quick lookups
export interface ReplayTrack {
  points: EventLocation[]
  times:  number[]
}

export const buildTrack = (points: EventLocation[]): ReplayTrack => ({
  points,
  times: points.map((p) => Date.parse(p.timestamp)),
})

// Index of the last point at or before `t`, or -1 if the track starts later
const indexAt = (times: number[], t: number): number => {
  let lo = 0
  let hi = times.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) { found = mid; lo = mid + 1 } else { hi = mid - 1 }
  }
  return found
}

// When the runner stopped racing - after this they stay put on the map
const raceEndMs = (event: RaceEvent): number | null => {
  const end = event.finishedAt ?? event.endedAt
  return end ? Date.parse(end) : null
}

// Where the runner was at time `t`, interpolated between the GPS fixes either side
export const sampleTrack = (track: ReplayTrack, event: RaceEvent, t: number): EventLocation | null => {
  const end = raceEndMs(event) ?? Infinity
  const at  = Math.min(t, end)
  const i   = indexAt(track.times, at)
  if (i < 0) return null

  const a = track.points[i]
  const b = track.points[i + 1]
  const span = b ? track.times[i + 1] - track.times[i] : 0
  // Don't drift towards fixes logged after they'd stopped racing
  if (!b || span <= 0 || track.times[i + 1] > end) return a

  const f = (at - track.times[i]) / span
  return {
    ...a,
    coordinates: [
      a.coordinates[0] + (b.coordinates[0] - a.coordinates[0]) * f,
      a.coordinates[1] + (b.coordinates[1] - a.coordinates[1]) * f,
    ],
    distanceFromStart: a.distanceFromStart + (b.distanceFromStart - a.distanceFromStart) * f,
    timestamp: new Date(at).toISOString(),
  }
}

// The event as a spectator would have seen it at time `t`, so the
// live stat card and map can be reused for replays unchanged
export const eventAt = (event: RaceEvent, t: number, location: EventLocation | null): RaceEvent => {
  const reached = (iso: string | null) => iso !== null && Date.parse(iso) <= t
  const started  = reached(event.startedAt)
  const finished = reached(event.finishedAt)
  const ended    = reached(event.endedAt)

  let status: EventStatus = 'Pending'
  if (finished)      status = 'Finished'
  else if (ended)    status = event.status === 'Cancelled' ? 'Cancelled' : 'Ended'
  else if (started)  status = 'Active'

  return {
    ...event,
    status,
    cancelReason: status === 'Cancelled' ? event.cancelReason : undefined,
    startedAt:    started  ? event.startedAt  : null,
    finishedAt:   finished ? event.finishedAt : null,
    endedAt:      ended    ? event.endedAt    : null,
    lastLocation: location,
  }
}

// The stretch of time worth replaying: first start line to last runner done
export const replayBounds = (runners: { event: RaceEvent; track: ReplayTrack }[]): { start: number; end: number } | null => {
  const starts: number[] = []
  const ends:   number[] = []

  for (const { event, track } of runners) {
    if (!event.startedAt || track.times.length === 0) continue
    starts.push(Date.parse(event.startedAt))
    ends.push(raceEndMs(event) ?? track.times[track.times.length - 1])
  }

  if (starts.length === 0) return null
  const start = Math.min(...starts)
  const end   = Math.max(...ends)
  return end > start ? { start, end } : null
}
