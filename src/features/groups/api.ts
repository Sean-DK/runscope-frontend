import { fetchClient } from '../../shared/utils/fetchClient'
import { RaceEvent, RaceGoals, TrackingSource } from '../events/types'
import { SeriesChoice } from '../series/types'
import { RaceGroup } from './types'

export const groupsApi = {
  getById: async (id: string): Promise<RaceGroup> => {
    return fetchClient<RaceGroup>(`/api/groups/${id}`)
  },

  // Join a group race using any of its runners' event codes.
  // Creates (and returns) a new event for the current user.
  // Pass routeId to race one of your own routes instead of the host's course.
  join: async (eventCode: string, goals: RaceGoals = {}, routeId?: string, series?: SeriesChoice, trackingSource: TrackingSource = 'Phone'): Promise<RaceEvent> => {
    return fetchClient<RaceEvent>('/api/groups/join', {
      method: 'POST',
      body: {
        eventCode,
        targetTimeSeconds: goals.targetTimeSeconds ?? null,
        prTimeSeconds:     goals.prTimeSeconds ?? null,
        paceStrategy:      goals.paceStrategy ?? null,
        routeId:           routeId ?? null,
        seriesId:          series?.seriesId ?? null,
        newSeriesName:     series?.newSeriesName ?? null,
        newSeriesType:     series?.newSeriesType ?? null,
        newSeriesCustomDistanceMeters: series?.newSeriesCustomDistanceMeters ?? null,
        trackingSource,
      },
    })
  },
}
