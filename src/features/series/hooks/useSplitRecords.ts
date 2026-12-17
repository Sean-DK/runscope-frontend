import { useEffect, useState } from 'react'
import { seriesApi } from '../api'
import { SplitRecords } from '../types'

// Records only look at runs before this one, so they rarely change while it's
// being watched. Cached so flipping tabs or runners doesn't refetch.
const cache = new Map<string, SplitRecords>()

// The fastest mile and km split from the runner's earlier runs of the same
// type of event, plus this run's stretches marked as bad data, the runner's
// first name and the event type. Bump `version` (after
// forgetSplitRecords) to fetch again.
export const useSplitRecords = (runId: string | null | undefined, version = 0): SplitRecords | null => {
  const [records, setRecords] = useState<SplitRecords | null>(() => (runId ? cache.get(runId) ?? null : null))

  useEffect(() => {
    if (!runId) { setRecords(null); return }
    const cached = cache.get(runId)
    if (cached) { setRecords(cached); return }

    let cancelled = false
    seriesApi.records(runId)
      .then((r) => { cache.set(runId, r); if (!cancelled) setRecords(r) })
      .catch(() => { /* no golds is a fine fallback */ })
    return () => { cancelled = true }
  }, [runId, version])

  return records
}

export const recordFor = (records: SplitRecords | null, useMetric: boolean): number | null =>
  records ? (useMetric ? records.kilometer : records.mile) : null

// Moving, adding, deleting or marking runs changes what a run has to beat
export const forgetSplitRecords = () => cache.clear()
