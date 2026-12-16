import { fetchClient } from '../../shared/utils/fetchClient'
import { RaceEvent } from '../events/types'
import { RaceGroup } from './types'

export const groupsApi = {
  getById: async (id: string): Promise<RaceGroup> => {
    return fetchClient<RaceGroup>(`/api/groups/${id}`)
  },

  // Join a group race using any of its runners' event codes.
  // Creates (and returns) a new event for the current user.
  // Pass routeId to race one of your own routes instead of the host's course.
  join: async (eventCode: string, targetTimeSeconds?: number, prTimeSeconds?: number, routeId?: string): Promise<RaceEvent> => {
    return fetchClient<RaceEvent>('/api/groups/join', {
      method: 'POST',
      body: {
        eventCode,
        targetTimeSeconds: targetTimeSeconds ?? null,
        prTimeSeconds:     prTimeSeconds ?? null,
        routeId:           routeId ?? null,
      },
    })
  },
}
