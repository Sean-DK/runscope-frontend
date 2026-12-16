import { EventLocation, RaceEvent } from '../../events/types'

export const MILE = 1609.344
export const KM   = 1000

// Leftover distance at the end of a race shorter than this isn't worth its own row
const MIN_FINAL_SPLIT_METERS = 30
// Too little of the current split run to say anything useful about pace yet
const MIN_CURRENT_PACE_METERS = 50

export interface Split {
  index:              number        // 1-based
  endDistance:        number        // meters from the start where this split ends (or will end)
  distance:           number        // meters covered in this split
  seconds:            number        // time spent on it so far
  paceSecondsPerUnit: number | null // per mile or km, matching the unit asked for
  state:              'complete' | 'final' | 'current'
}

interface TrackPoint { t: number; d: number }

export const splitUnitMeters = (useMetric: boolean) => useMetric ? KM : MILE

// Rebuilds the runner's splits from their GPS track. Each point carries the
// distance along the route, so the moment a split boundary was crossed is
// interpolated between the two points either side of it.
//
// `untilMs` cuts the track off at a moment in time (replays); live views
// leave it out so a runner whose clock is a little ahead isn't trimmed.
export const computeSplits = (
  history:    EventLocation[],
  event:      Pick<RaceEvent, 'status' | 'startedAt' | 'finishedAt' | 'endedAt' | 'route'>,
  unitMeters: number,
  nowMs:      number,
  untilMs?:   number,
): Split[] => {
  if (!event.startedAt) return []

  const startMs  = Date.parse(event.startedAt)
  const finishMs = event.finishedAt ? Date.parse(event.finishedAt) : null
  const endMs    = finishMs ?? (event.endedAt ? Date.parse(event.endedAt) : null)
  const cutoff   = Math.min(untilMs ?? Infinity, endMs ?? Infinity)

  // The clock starts at the start line, at distance zero
  const track: TrackPoint[] = [{ t: startMs, d: 0 }]
  let maxD = 0
  for (const loc of history) {
    const t = Date.parse(loc.timestamp)
    if (t <= startMs || t > cutoff) continue
    // Distance only ever goes forward - ignore any GPS wobble backwards
    maxD = Math.max(maxD, loc.distanceFromStart)
    track.push({ t, d: maxD })
  }

  // Crossing the finish line means the whole course is done, even if the
  // last GPS fix landed a few meters short of it
  const finished = finishMs !== null && cutoff >= finishMs
  if (finished) {
    const last = track[track.length - 1]
    track.push({ t: Math.max(finishMs, last.t), d: Math.max(last.d, event.route.totalDistance) })
  }

  const splits: Split[] = []
  let boundary   = unitMeters
  let lastCrossT = startMs

  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1]
    const b = track[i]
    while (b.d >= boundary) {
      const frac   = b.d > a.d ? (boundary - a.d) / (b.d - a.d) : 1
      const crossT = a.t + (b.t - a.t) * frac
      const seconds = (crossT - lastCrossT) / 1000
      splits.push({
        index:              splits.length + 1,
        endDistance:        boundary,
        distance:           unitMeters,
        seconds,
        paceSecondsPerUnit: seconds,
        state:              'complete',
      })
      lastCrossT = crossT
      boundary  += unitMeters
    }
  }

  const last      = track[track.length - 1]
  const remainder = last.d - (boundary - unitMeters)
  const raceOver  = finished || (endMs !== null && cutoff >= endMs)

  if (raceOver) {
    // Whatever's left past the last full unit, e.g. the 0.1 of a half marathon
    if (remainder >= MIN_FINAL_SPLIT_METERS) {
      const seconds = (last.t - lastCrossT) / 1000
      splits.push({
        index:              splits.length + 1,
        endDistance:        last.d,
        distance:           remainder,
        seconds,
        paceSecondsPerUnit: seconds / (remainder / unitMeters),
        state:              'final',
      })
    }
  } else if (event.status === 'Active') {
    // The split they're running right now - its clock keeps ticking
    const seconds = Math.max(0, (Math.min(nowMs, untilMs ?? nowMs) - lastCrossT) / 1000)
    splits.push({
      index:              splits.length + 1,
      endDistance:        boundary,
      distance:           Math.max(0, remainder),
      seconds,
      paceSecondsPerUnit: remainder >= MIN_CURRENT_PACE_METERS ? seconds / (remainder / unitMeters) : null,
      state:              'current',
    })
  }

  return splits
}

// Adds a live point to a track, ignoring anything that isn't newer than what we have
export const appendLocation = (history: EventLocation[], location: EventLocation): EventLocation[] => {
  const last = history[history.length - 1]
  if (last && Date.parse(location.timestamp) <= Date.parse(last.timestamp)) return history
  return [...history, location]
}

// Combines a freshly fetched track with anything received live since the fetch began
export const mergeHistory = (fetched: EventLocation[], live: EventLocation[]): EventLocation[] => {
  const lastFetched = fetched.length ? Date.parse(fetched[fetched.length - 1].timestamp) : -Infinity
  const newer = live.filter((l) => Date.parse(l.timestamp) > lastFetched)
  return newer.length ? [...fetched, ...newer] : fetched
}
