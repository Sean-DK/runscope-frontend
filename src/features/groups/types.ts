import { CancelReason, EventLocation, EventStatus, PaceStrategy, RaceEvent } from '../events/types'
import { Route } from '../routes/types'

// One runner in a group race, as spectators see them
export interface GroupRunner {
  eventId: string
  runnerName: string        // first name + last initial
  isHost: boolean
  status: EventStatus
  cancelReason?: CancelReason
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  endedAt: string | null
  targetTimeSeconds: number | null
  prTimeSeconds: number | null
  paceStrategy: PaceStrategy | null
  lastLocation: EventLocation | null
  route: Route              // the host's course, or their own (e.g. a 10K alongside a half)
}

export interface RaceGroup {
  id: string
  hostEventId: string
  route: Route              // the host's route
  runners: GroupRunner[]    // in join order, host first
}

// Lets group runners reuse the single-event stat helpers and components
export const runnerToEvent = (runner: GroupRunner, group: RaceGroup): RaceEvent => ({
  id:                runner.eventId,
  eventCode:         '',
  routeId:           runner.route.id,
  groupId:           group.id,
  seriesId:          '',
  seriesName:        null,
  route:             runner.route,
  status:            runner.status,
  cancelReason:      runner.cancelReason ?? undefined,
  createdAt:         runner.createdAt,
  startedAt:         runner.startedAt,
  finishedAt:        runner.finishedAt,
  endedAt:           runner.endedAt,
  lastLocation:      runner.lastLocation,
  targetTimeSeconds: runner.targetTimeSeconds,
  prTimeSeconds:     runner.prTimeSeconds,
  paceStrategy:      runner.paceStrategy,
})
