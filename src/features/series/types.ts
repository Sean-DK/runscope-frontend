import { CancelReason, EventStatus } from '../events/types'

// An event a runner keeps coming back to, e.g. Akron Marathon. Each time they
// run it is a run (a RaceEvent in code), with its own route.
export interface SeriesSummary {
  id:                  string
  name:                string
  runCount:            number
  bestSeconds:         number | null   // fastest finish across its runs
  lastRunAt:           string | null
  totalDistanceMeters: number
}

export interface RunSummary {
  id:             string
  isManual:       boolean          // added after the fact - no map, track or replay
  date:           string
  status:         EventStatus
  cancelReason:   CancelReason | null
  routeId:        string | null
  routeName:      string | null
  distanceMeters: number | null
  finishSeconds:  number | null
}

// A stretch of a run marked as bad data (e.g. GPS drift), in meters from the start
export interface SplitFlag {
  startMeters: number
  endMeters:   number
}

export interface SplitRecords {
  mile:      number | null
  kilometer: number | null
  flags?:    SplitFlag[]   // this run's marked stretches (from the records endpoint)
}

export interface SeriesDetail {
  id:           string
  name:         string
  bestSeconds:  number | null
  fastestSplit: SplitRecords
  runs:         RunSummary[]   // newest first
}

export interface StoredSplit {
  index:          number
  distanceMeters: number
  seconds:        number
  isFull:         boolean
}

export interface ManualRun {
  id:             string
  seriesId:       string
  seriesName:     string
  date:           string
  distanceMeters: number
  finishSeconds:  number | null
  splits:         { mile: StoredSplit[]; kilometer: StoredSplit[] }
}

// Which event a run goes under: one of theirs, or a new one by name
export type SeriesChoice =
  | { seriesId: string; newSeriesName?: undefined }
  | { seriesId?: undefined; newSeriesName: string }

export interface NewManualRun {
  date:           string           // ISO
  distanceMeters: number
  unit:           'Mile' | 'Kilometer'
  splitSeconds:   number[] | null  // every split, last one short if the distance isn't whole
  finishSeconds:  number | null    // when there are no splits
}
