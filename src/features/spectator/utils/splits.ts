import { EventLocation, PaceStrategy, RaceEvent } from '../../events/types'

export const MILE = 1609.344
export const KM   = 1000

// Leftover distance at the end of a race shorter than this isn't worth its own row
const MIN_FINAL_SPLIT_METERS = 30
// Too little of the current split run to say anything useful about pace yet
const MIN_CURRENT_PACE_METERS = 50

export interface Split {
  index:              number        // 1-based
  startDistance:      number        // meters from the start where this split begins
  endDistance:        number        // meters from the start where this split ends (or will end)
  distance:           number        // meters covered in this split
  seconds:            number        // time spent on it so far
  trackedSeconds:     number        // time taken to cover `distance`, as of the last GPS fix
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
        startDistance:      boundary - unitMeters,
        endDistance:        boundary,
        distance:           unitMeters,
        seconds,
        trackedSeconds:     seconds,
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
        startDistance:      boundary - unitMeters,
        endDistance:        last.d,
        distance:           remainder,
        seconds,
        trackedSeconds:     seconds,
        paceSecondsPerUnit: seconds / (remainder / unitMeters),
        state:              'final',
      })
    }
  } else if (event.status === 'Active') {
    // The split they're running right now - its clock keeps ticking
    const seconds = Math.max(0, (Math.min(nowMs, untilMs ?? nowMs) - lastCrossT) / 1000)
    splits.push({
      index:              splits.length + 1,
      startDistance:      boundary - unitMeters,
      endDistance:        boundary,
      distance:           Math.max(0, remainder),
      seconds,
      // Measured to the last fix rather than now, so the gap between
      // fixes doesn't read as the runner slowing down
      trackedSeconds:     Math.max(0, (last.t - lastCrossT) / 1000),
      paceSecondsPerUnit: remainder >= MIN_CURRENT_PACE_METERS ? seconds / (remainder / unitMeters) : null,
      state:              'current',
    })
  }

  return splits
}

// ── Pacing against a goal ──────────────────────────────────

export interface PacePlan {
  goal:          'target' | 'pr'        // which time the runner is racing against
  totalSeconds:  number
  // What the runner told spectators to expect. Splits are still measured
  // against an even pace - a negative splitter is meant to look behind early.
  strategy:      PaceStrategy | null    // only with a target time
  totalDistance: number                 // meters
}

// Target time first, then PR. Nothing to pace against without either.
export const pacePlanFor = (
  event: Pick<RaceEvent, 'targetTimeSeconds' | 'prTimeSeconds' | 'paceStrategy' | 'route'>,
): PacePlan | null => {
  const totalDistance = event.route.totalDistance
  if (!totalDistance) return null
  if (event.targetTimeSeconds) {
    return { goal: 'target', totalSeconds: event.targetTimeSeconds, strategy: event.paceStrategy ?? 'Even', totalDistance }
  }
  if (event.prTimeSeconds) {
    return { goal: 'pr', totalSeconds: event.prTimeSeconds, strategy: null, totalDistance }
  }
  return null
}

// Seconds an even pace to the goal time allows for a stretch of the course
export const planSecondsBetween = (plan: PacePlan, from: number, to: number): number => {
  const clamp = (m: number) => Math.min(plan.totalDistance, Math.max(0, m))
  return plan.totalSeconds * (clamp(to) - clamp(from)) / plan.totalDistance
}

// How far off even pace a split is: positive is slower, negative is faster.
// Null for a split that's only just begun.
export const splitDelta = (plan: PacePlan, split: Split): number | null => {
  if (split.state === 'current' && split.distance < MIN_CURRENT_PACE_METERS) return null
  const planned = planSecondsBetween(plan, split.startDistance, split.startDistance + split.distance)
  return split.trackedSeconds - planned
}

// Ahead or behind the goal overall, as of the latest GPS fix
export const overallDelta = (plan: PacePlan, splits: Split[]): number | null => {
  const deltas = splits.map((s) => splitDelta(plan, s)).filter((d): d is number => d !== null)
  return deltas.length ? deltas.reduce((a, b) => a + b, 0) : null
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

// ── Gold splits ────────────────────────────────────────────
// A stretch of the run marked as bad data, in meters from the start
export interface FlaggedStretch { startMeters: number; endMeters: number }

// A split is flagged when it shares real ground with a marked stretch, in
// either unit (marking mile 3 also covers the km splits it overlaps). The
// meter of slack keeps a stretch from catching the splits either side of it.
export const isSplitFlagged = (split: Split, flags: FlaggedStretch[] | undefined): boolean => {
  if (!flags?.length || split.state === 'current') return false
  const start = split.startDistance
  const end   = split.startDistance + split.distance
  return flags.some((f) => f.startMeters < end - 1 && f.endMeters > start + 1)
}

export const flaggedSplitIndexes = (splits: Split[], flags: FlaggedStretch[] | undefined): Set<number> =>
  new Set(splits.filter((s) => isSplitFlagged(s, flags)).map((s) => s.index))

// A full split is gold when it beats every split from the runner's earlier
// runs of the same type of event, and every split before it in this run. `record` is
// the fastest full split from those earlier runs; null means there's nothing
// to beat yet (a first run), so nothing is gold. Partial last legs, the split
// still being run, and splits marked as bad data never count.
export const goldSplitIndexes = (
  splits: Split[],
  record: number | null | undefined,
  flags?: FlaggedStretch[],
): Set<number> => {
  const golds = new Set<number>()
  if (record === null || record === undefined) return golds
  let best = record
  for (const split of splits) {
    if (split.state !== 'complete' || isSplitFlagged(split, flags)) continue
    if (Math.round(split.seconds) < Math.round(best)) golds.add(split.index)
    best = Math.min(best, split.seconds)
  }
  return golds
}

// Best possible time, the way LiveSplit works it out: the time so far, with
// every split still to come run at gold pace. The gold is the faster of the
// record from earlier runs and the best full split in this run (so a new gold
// mid-race counts straight away); a first run uses its own best split so far.
// The split being run counts at gold pace until it's taken longer than that,
// then at the time it's taken. Once the run is over it's the sum of golds:
// the whole course at gold pace. Null until there's a gold to go on.
export const bestPossibleSeconds = (
  splits: Split[],
  record: number | null | undefined,
  flagged: Set<number>,
  totalMeters: number,
  unitMeters: number,
  over: boolean,
): number | null => {
  let gold = record ?? Infinity
  for (const split of splits) {
    if (split.state === 'complete' && !flagged.has(split.index)) gold = Math.min(gold, split.seconds)
  }
  if (!Number.isFinite(gold) || !(totalMeters > 0)) return null
  const goldFor = (meters: number) => gold * Math.max(0, meters) / unitMeters

  if (over) return goldFor(totalMeters)

  const current = splits.find((s) => s.state === 'current')
  const done    = splits.filter((s) => s.state !== 'current')
  const doneSec = done.reduce((sum, s) => sum + s.seconds, 0)
  if (!current) {
    const reached = done.length ? done[done.length - 1].startDistance + done[done.length - 1].distance : 0
    return doneSec + goldFor(totalMeters - reached)
  }
  const segment = Math.min(current.endDistance, totalMeters) - current.startDistance
  return doneSec + Math.max(current.seconds, goldFor(segment)) + goldFor(totalMeters - current.endDistance)
}
