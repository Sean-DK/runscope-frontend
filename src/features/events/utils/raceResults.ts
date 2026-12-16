import { RaceEvent } from '../types'

// Seconds from crossing the start line to crossing the finish line
export const finishSeconds = (event: RaceEvent): number | null =>
  event.startedAt && event.finishedAt
    ? Math.floor((new Date(event.finishedAt).getTime() - new Date(event.startedAt).getTime()) / 1000)
    : null

// Did the runner beat the PR they shared when setting up this race?
export const isNewPr = (event: RaceEvent): boolean => {
  const seconds = finishSeconds(event)
  return seconds !== null && event.prTimeSeconds !== null && seconds < event.prTimeSeconds
}
