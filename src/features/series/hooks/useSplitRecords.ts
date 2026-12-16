import { useEffect, useState } from 'react'
import { seriesApi } from '../api'
import { SplitRecords } from '../types'

// Records only look at runs before this one, so they can't change while it's
// being watched. Cached so flipping tabs or runners doesn't refetch.
const cache = new Map<string, SplitRecords>()

// The fastest mile and km split from the runner's earlier runs of the same event
export const useSplitRecords = (runId: string | null | undefined): SplitRecords | null => {
  const [records, setRecords] = useState<SplitRecords | null>(() => (runId ? cache.get(runId) ?? null : null))

  useEffect(() => {
    if (!runId) { setRecords(null); return }
    const cached = cache.get(runId)
    if (cached) { setRecords(cached); return }

    let cancelled = false
    setRecords(null)
    seriesApi.records(runId)
      .then((r) => { cache.set(runId, r); if (!cancelled) setRecords(r) })
      .catch(() => { /* no golds is a fine fallback */ })
    return () => { cancelled = true }
  }, [runId])

  return records
}

export const recordFor = (records: SplitRecords | null, useMetric: boolean): number | null =>
  records ? (useMetric ? records.kilometer : records.mile) : null

// Moving, adding or deleting runs changes what earlier runs a run has to beat
export const forgetSplitRecords = () => cache.clear()
