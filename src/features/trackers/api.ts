import { fetchClient } from '../../shared/utils/fetchClient'
import { Tracker } from './types'

export const trackersApi = {
  mine: async (): Promise<Tracker | null> =>
    (await fetchClient<{ tracker: Tracker | null }>('/api/trackers/mine')).tracker,

  // Linked once the tracker accepts a test command with this password
  link: (imei: string, password: string) =>
    fetchClient<Tracker>('/api/trackers', { method: 'POST', body: { imei, password } }),

  retry: (password: string) =>
    fetchClient<Tracker>('/api/trackers/mine/retry', { method: 'POST', body: { password } }),

  unlink: () => fetchClient<void>('/api/trackers/mine', { method: 'DELETE' }),
}
