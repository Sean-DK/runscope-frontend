import { fetchClient } from '../../shared/utils/fetchClient'
import { ManualRun, NewManualRun, SeriesChoice, SeriesDetail, SeriesSummary, SplitRecords } from './types'

export const seriesApi = {
  list:   () => fetchClient<SeriesSummary[]>('/api/series'),
  get:    (id: string) => fetchClient<SeriesDetail>(`/api/series/${id}`),
  create: (name: string) => fetchClient<{ id: string; name: string }>('/api/series', { method: 'POST', body: { name } }),
  rename: (id: string, name: string) => fetchClient<{ id: string; name: string }>(`/api/series/${id}`, { method: 'PATCH', body: { name } }),
  remove: (id: string) => fetchClient<void>(`/api/series/${id}`, { method: 'DELETE' }),

  addRun:        (seriesId: string, run: NewManualRun) => fetchClient<{ id: string }>(`/api/series/${seriesId}/runs`, { method: 'POST', body: run }),
  getManualRun:  (id: string) => fetchClient<ManualRun>(`/api/series/runs/${id}`),
  deleteManualRun: (id: string) => fetchClient<void>(`/api/series/runs/${id}`, { method: 'DELETE' }),

  // File a run (tracked or manual) under a different event
  moveRun: (runId: string, to: SeriesChoice) =>
    fetchClient<{ seriesId: string; seriesName: string }>(`/api/events/${runId}/series`, { method: 'PATCH', body: to }),

  // Fastest full split in earlier runs of the same event - anything quicker is gold
  records: (runId: string) => fetchClient<SplitRecords>(`/api/events/${runId}/records`),
}
