import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { ApiError, BASE, fetchClient, withTimeout } from '../../shared/utils/fetchClient'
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

  // Any number of points, in any order - the server files each by its time.
  // Gives up after `timeoutMs`: a request that hangs (say, started on wifi as
  // the runner left it) mustn't hold up the points queued behind it.
  pushLocations: async (id: string, locations: EventLocation[], timeoutMs = 20_000): Promise<void> => {
    const url  = `${BASE}/api/events/${id}/locations/batch`
    const body = {
      locations: locations.map((l) => ({
        coordinates: l.coordinates,
        distanceFromStart: l.distanceFromStart,
        currentPaceSecondsPerMile: l.currentPaceSecondsPerMile,
        averagePaceSecondsPerMile: l.averagePaceSecondsPerMile,
        timestamp: l.timestamp,
      })),
    }

    if (Capacitor.isNativePlatform()) {
      // fetch in the app goes through native HTTP with no timeouts at all,
      // so call it directly with some. The race is a backstop in case the
      // native side still never answers.
      const request = CapacitorHttp.request({
        url,
        method:         'POST',
        headers:        { 'Content-Type': 'application/json' },
        data:           body,
        connectTimeout: 10_000,
        readTimeout:    15_000,
      })
      const res = await withTimeout(request, timeoutMs)
      if (res.status < 200 || res.status >= 300) {
        throw new ApiError(res.status, typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? ''))
      }
      return
    }

    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        method:      'POST',
        credentials: 'include',
        headers:     { 'Content-Type': 'application/json' },
        body:        JSON.stringify(body),
        signal:      abort.signal,
      })
      if (!res.ok) throw new ApiError(res.status, await res.text().catch(() => res.statusText))
    } finally {
      clearTimeout(timer)
    }
  },
}