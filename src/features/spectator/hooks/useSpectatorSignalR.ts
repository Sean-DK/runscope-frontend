import { useCallback, useEffect, useRef } from 'react'
import { HubConnection } from '@microsoft/signalr'
import { useSpectatorStore } from '../store/spectatorStore'
import { EventLocation } from '../../events/types'
import { getOrderedRouteCoordinates } from '../../routes/utils/routeGeometry'
import { spectatorApi } from '../api'
import { eventsApi } from '../../events/api'
import {
  buildSpectatorConnection,
  GroupOpenedMessage,
  LocationsBackfilledMessage,
  LocationUpdateMessage,
  SIGNALR_HUB_URL,
  StatusUpdateMessage,
  toEventLocation,
} from '../utils/hubConnection'

const IS_DEV = import.meta.env.DEV
export const DEBOUNCE_MS = 2000

export const useSpectatorSignalR = (eventId: string | null) => {
  const store = useSpectatorStore()
  const connectionRef = useRef<HubConnection | null>(null)
  const stoppedRef    = useRef(false)
  const dummyIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Debounce buffer - holds the most recent LocationUpdate received
  // during the current 2s window, applied only when the window elapses
  const pendingLocationRef = useRef<EventLocation | null>(null)
  const debounceTimerRef   = useRef<ReturnType<typeof setInterval> | null>(null)

  const startDebounceLoop = useCallback(() => {
    if (debounceTimerRef.current) return // already running

    debounceTimerRef.current = setInterval(() => {
      if (pendingLocationRef.current) {
        store.applyLocationUpdate(pendingLocationRef.current)
        pendingLocationRef.current = null
      }
    }, DEBOUNCE_MS)
  }, [store])

  const stopDebounceLoop = useCallback(() => {
    if (debounceTimerRef.current) {
      clearInterval(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    pendingLocationRef.current = null
  }, [])

  // Called on every incoming LocationUpdate - just updates the buffer,
  // the debounce loop is responsible for actually applying it
  const bufferLocationUpdate = useCallback((location: EventLocation) => {
    pendingLocationRef.current = location
  }, [])

  const stopDummy = useCallback(() => {
    if (dummyIntervalRef.current) {
      clearInterval(dummyIntervalRef.current)
      dummyIntervalRef.current = null
    }
  }, [])

  const startDummy = useCallback((_eventId: string) => {
    const { event } = useSpectatorStore.getState()
    if (!event) return

    store.setConnectionStatus('Connected')
    startDebounceLoop()

    const allCoords = getOrderedRouteCoordinates(event.route)
    if (allCoords.length === 0) return

    let index = 0
    let distanceCovered = 0

    dummyIntervalRef.current = setInterval(() => {
      if (index >= allCoords.length) {
        stopDummy()
        return
      }

      const coordinates = allCoords[index] as [number, number]

      if (index > 0) {
        const prev = allCoords[index - 1] as [number, number]
        const R = 6371000
        const toRad = (d: number) => (d * Math.PI) / 180
        const dLat = toRad(coordinates[1] - prev[1])
        const dLng = toRad(coordinates[0] - prev[0])
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(prev[1])) *
          Math.cos(toRad(coordinates[1])) *
          Math.sin(dLng / 2) ** 2
        distanceCovered += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
      }

      const paceSecondsPerMile = 540

      const location: EventLocation = {
        coordinates,
        timestamp: new Date().toISOString(),
        distanceFromStart: distanceCovered,
        currentPaceSecondsPerMile: paceSecondsPerMile + (Math.random() * 30 - 15),
        averagePaceSecondsPerMile: paceSecondsPerMile + (Math.random() * 10 - 5),
      }

      bufferLocationUpdate(location)
      index++
    }, 1500)
  }, [store, stopDummy, startDebounceLoop, bufferLocationUpdate])

  const connect = useCallback(async (eventId: string) => {
    if (IS_DEV && !SIGNALR_HUB_URL) {
      setTimeout(() => startDummy(eventId), 800)
      return
    }

    stoppedRef.current = false

    try {
      store.setConnectionStatus('Connecting')

      const connection = buildSpectatorConnection()
      connectionRef.current = connection

      // Buffer incoming updates instead of applying them immediately -
      // the debounce loop applies only the latest one every 2 seconds.
      // This smooths out near-simultaneous/out-of-order deliveries and
      // gives the racer marker time to animate smoothly between points.
      connection.on('LocationUpdate', (message: LocationUpdateMessage) => {
        if (message.eventId && message.eventId !== eventId) return
        const location = toEventLocation(message)
        bufferLocationUpdate(location)
        // Splits want every point, not just the one the debounce keeps
        useSpectatorStore.getState().appendHistory(location)
      })

      // A tracker sent points it held onto while it had no signal - refetch
      // the track so the splits include them
      connection.on('LocationsBackfilled', async (message: LocationsBackfilledMessage) => {
        if (message.eventId && message.eventId !== eventId) return
        try {
          useSpectatorStore.getState().setHistory(await eventsApi.getLocations(eventId))
        } catch {
          // Keep what we have
        }
      })

      connection.on('StatusUpdate', (update: StatusUpdateMessage) => {
        if (update.eventId && update.eventId !== eventId) return
        const { event } = useSpectatorStore.getState()
        if (!event) return

        useSpectatorStore.getState().setEvent({
            ...event,
            status: update.status,
            cancelReason: update.cancelReason ?? undefined,
            startedAt: update.startedAt,
            finishedAt: update.finishedAt,
            endedAt: update.endedAt,
        })
      })

      // The runner opened their event to others - the page switches to the group view
      connection.on('GroupOpened', (message: GroupOpenedMessage) => {
        const { event } = useSpectatorStore.getState()
        if (!event) return
        useSpectatorStore.getState().setEvent({ ...event, groupId: message.groupId })
      })

      connection.onreconnecting(() => store.setConnectionStatus('Reconnecting'))
      connection.onreconnected(async () => {
        // A reconnect gets a brand new connection ID that isn't in any SignalR
        // group yet, so rejoin - then catch up on anything missed while offline
        try {
          await connection.invoke('JoinEvent', eventId)
          store.setConnectionStatus('Connected')
          const latest = await spectatorApi.getEventById(eventId)
          useSpectatorStore.getState().setEvent(latest)
          if (latest.lastLocation) bufferLocationUpdate(latest.lastLocation)
          useSpectatorStore.getState().setHistory(await eventsApi.getLocations(eventId))
        } catch {
          // Still connected even if the catch-up fetch failed
        }
      })
      connection.onclose(() => store.setConnectionStatus('Disconnected'))

      await connection.start()
      await connection.invoke('JoinEvent', eventId)
      if (stoppedRef.current) return

      store.setConnectionStatus('Connected')
      startDebounceLoop()
    } catch {
      // Ignore failures caused by leaving the page mid-connect
      if (stoppedRef.current) return
      store.setConnectionStatus('Disconnected')
      store.setError('Could not connect to the run. Please refresh to try again.')
    }
  }, [store, startDummy, startDebounceLoop, bufferLocationUpdate])

  const disconnect = useCallback(async () => {
    stoppedRef.current = true
    stopDummy()
    stopDebounceLoop()
    if (connectionRef.current) {
      await connectionRef.current.stop()
      connectionRef.current = null
    }
    store.setConnectionStatus('Disconnected')
  }, [store, stopDummy, stopDebounceLoop])

  useEffect(() => {
    if (!eventId) return
    connect(eventId)
    return () => { disconnect() }
  }, [eventId])

  return { connect, disconnect }
}