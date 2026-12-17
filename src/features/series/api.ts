import { fetchClient } from '../../shared/utils/fetchClient'
import { ManualRun, NewManualRun, SeriesChoice, SeriesDetail, SeriesFields, SeriesSummary, SplitFlag, SplitRecords } from './types'

export const seriesApi = {
  list:   () => fetchClient<SeriesSummary[]>('/api/series'),
  get:    (id: string) => fetchClient<SeriesDetail>(`/api/series/${id}`),
  create: (fields: SeriesFields) => fetchClient<SeriesFields & { id: string }>('/api/series', { method: 'POST', body: fields }),
  update: (id: string, fields: Partial<SeriesFields>) => fetchClient<SeriesFields & { id: string }>(`/api/series/${id}`, { method: 'PATCH', body: fields }),
  // Deletes the event and every run in it (soft - kept on the server, hidden everywhere)
  remove: (id: string) => fetchClient<void>(`/api/series/${id}`, { method: 'DELETE' }),

  addRun:        (seriesId: string, run: NewManualRun) => fetchClient<{ id: string }>(`/api/series/${seriesId}/runs`, { method: 'POST', body: run }),
  getManualRun:  (id: string) => fetchClient<ManualRun>(`/api/series/runs/${id}`),
  // Any finished run, tracked or added by hand
  deleteRun:     (id: string) => fetchClient<void>(`/api/events/${id}`, { method: 'DELETE' }),

  // File a run (tracked or manual) under a different event
  moveRun: (runId: string, to: SeriesChoice) =>
    fetchClient<{ seriesId: string; seriesName: string }>(`/api/events/${runId}/series`, { method: 'PATCH', body: to }),

  // Fastest full split in earlier runs of the same event - anything quicker is gold
  records: (runId: string) => fetchClient<SplitRecords>(`/api/events/${runId}/records`),

  // Mark a split's stretch of the run as bad data, or count it again
  flagSplit:   (runId: string, startMeters: number, endMeters: number) =>
    fetchClient<{ flags: SplitFlag[] }>(`/api/events/${runId}/split-flags`, { method: 'POST', body: { startMeters, endMeters } }),
  unflagSplit: (runId: string, startMeters: number, endMeters: number) =>
    fetchClient<{ flags: SplitFlag[] }>(`/api/events/${runId}/split-flags?startMeters=${startMeters}&endMeters=${endMeters}`, { method: 'DELETE' }),
}
