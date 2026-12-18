import { fetchClient } from '../../shared/utils/fetchClient'
import { RaceEvent, RaceGoals, CancelReason, EventLocation } from './types'
import { SeriesChoice } from '../series/types'

export const eventsApi = {
  create: (routeId: string, goals: RaceGoals = {}, openToGroup = false, series?: SeriesChoice) =>
    fetchClient<RaceEvent>('/api/events', {
      method: 'POST',
      body:   {
        routeId,
        targetTimeSeconds: goals.targetTimeSeconds ?? null,
        prTimeSeconds:     goals.prTimeSeconds ?? null,
        paceStrategy:      goals.paceStrategy ?? null,
        openToGroup,
        seriesId:      series?.seriesId ?? null,
        newSeriesName: series?.newSeriesName ?? null,
        newSeriesType: series?.newSeriesType ?? null,
        newSeriesCustomDistanceMeters: series?.newSeriesCustomDistanceMeters ?? null,
      },
    }
  ),

  // 204 No Content when there's no active event - fetchClient resolves that as undefined
  getActive: async (): Promise<RaceEvent | null> => {
    const res = await fetchClient<RaceEvent | undefined>('/api/events/active')
    return res ?? null
  },

  // Opens a running event up so other runners can join it as a group race
  openGroup: async (id: string): Promise<{ groupId: string }> => {
    return fetchClient<{ groupId: string }>(`/api/events/${id}/group`, { method: 'POST' })
  },

  getById: async (id: string): Promise<RaceEvent> => {
    return fetchClient<RaceEvent>(`/api/events/${id}`)
  },

  getByCode: async (code: string): Promise<RaceEvent> => {
    return fetchClient<RaceEvent>(`/api/events/code/${code}`)
  },

  // Every GPS point the runner sent, oldest first - used for splits and replays
  getLocations: async (id: string): Promise<EventLocation[]> => {
    return fetchClient<EventLocation[]>(`/api/events/${id}/locations`)
  },

  getPast: async (): Promise<RaceEvent[]> => {
    return fetchClient<RaceEvent[]>('/api/events/past')
  },

  getByIdForReview: async (id: string): Promise<RaceEvent> => {
    return fetchClient<RaceEvent>(`/api/events/past/${id}`)
  },

  updateStatus: async (
    id: string,
    status: RaceEvent['status'],
    extra?: {
      cancelReason?: CancelReason
      startedAt?: string
      finishedAt?: string
      endedAt?: string
    }
  ): Promise<void> => {
    await fetchClient(`/api/events/${id}/status`, {
      method: 'PATCH',
      body: {
        status,
        cancelReason: extra?.cancelReason ?? null,
        startedAt: extra?.startedAt ?? null,
        finishedAt: extra?.finishedAt ?? null,
        endedAt: extra?.endedAt ?? null,
      },
    })
  },

  // Any number of points, in any order - the server files each by its time
  pushLocations: async (id: string, locations: EventLocation[]): Promise<void> => {
    await fetchClient(`/api/events/${id}/locations/batch`, {
      method: 'POST',
      body: {
        locations: locations.map((l) => ({
          coordinates: l.coordinates,
          distanceFromStart: l.distanceFromStart,
          currentPaceSecondsPerMile: l.currentPaceSecondsPerMile,
          averagePaceSecondsPerMile: l.averagePaceSecondsPerMile,
          timestamp: l.timestamp,
        })),
      },
    })
  },
}