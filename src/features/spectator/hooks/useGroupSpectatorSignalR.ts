import { useEffect, useRef } from 'react'
import { HubConnection } from '@microsoft/signalr'
import { EventLocation } from '../../events/types'
import { groupsApi } from '../../groups/api'
import { eventsApi } from '../../events/api'
import { useGroupSpectatorStore } from '../store/groupSpectatorStore'
import { DEBOUNCE_MS } from './useSpectatorSignalR'
import {
  buildSpectatorConnection,
  LocationsBackfilledMessage,
  LocationUpdateMessage,
  SIGNALR_HUB_URL,
  StatusUpdateMessage,
  toEventLocation,
} from '../utils/hubConnection'

// Live updates for every runner in a group race. Mirrors useSpectatorSignalR,
// but buffers the latest location per runner and applies them together.
export const useGroupSpectatorSignalR = (groupId: string | null) => {
  const connectionRef = useRef<HubConnection | null>(null)
  const pendingRef    = useRef<Map<string, EventLocation>>(new Map())

  useEffect(() => {
    if (!groupId || !SIGNALR_HUB_URL) return

    let stopped = false
    const store = useGroupSpectatorStore.getState()

    const refreshGroup = async () => {
      try {
        const group = await groupsApi.getById(groupId)
        if (!stopped) useGroupSpectatorStore.getState().setGroup(group)
      } catch {
        // Keep showing what we have
      }
    }

    // Refetch every runner's track - fills in anything missed while disconnected
    const refreshHistories = async () => {
      const { runners } = useGroupSpectatorStore.getState()
      await Promise.all(runners.map(async (runner) => {
        try {
          const history = await eventsApi.getLocations(runner.eventId)
          if (!stopped) useGroupSpectatorStore.getState().setRunnerHistory(runner.eventId, history)
        } catch {
          // Keep what we have
        }
      }))
    }

    // Apply the newest buffered location for each runner every DEBOUNCE_MS
    const debounceTimer = setInterval(() => {
      if (pendingRef.current.size === 0) return
      const pending = pendingRef.current
      pendingRef.current = new Map()
      const { applyLocationUpdate } = useGroupSpectatorStore.getState()
      pending.forEach((location, eventId) => applyLocationUpdate(eventId, location))
    }, DEBOUNCE_MS)

    const connection = buildSpectatorConnection()
    connectionRef.current = connection

    connection.on('LocationUpdate', (message: LocationUpdateMessage) => {
      if (!message.eventId) return
      const location = toEventLocation(message)
      pendingRef.current.set(message.eventId, location)
      // Splits want every point, not just the one the debounce keeps
      useGroupSpectatorStore.getState().appendHistory(message.eventId, location)
    })

    // A runner's tracker sent points it held onto while it had no signal
    connection.on('LocationsBackfilled', async (message: LocationsBackfilledMessage) => {
      try {
        const history = await eventsApi.getLocations(message.eventId)
        if (!stopped) useGroupSpectatorStore.getState().setRunnerHistory(message.eventId, history)
      } catch {
        // Keep what we have
      }
    })

    connection.on('StatusUpdate', (update: StatusUpdateMessage) => {
      if (!update.eventId) return
      useGroupSpectatorStore.getState().applyStatusUpdate(update.eventId, update)
    })

    // Someone new joined - reload the group to pick up their details
    connection.on('RunnerJoined', () => { refreshGroup() })

    connection.onreconnecting(() => store.setConnectionStatus('Reconnecting'))
    connection.onreconnected(async () => {
      // New connection ID - rejoin the group, then catch up on what was missed
      try {
        await connection.invoke('JoinRaceGroup', groupId)
        store.setConnectionStatus('Connected')
        await refreshGroup()
        await refreshHistories()
      } catch {
        // Still connected even if the catch-up fetch failed
      }
    })
    connection.onclose(() => { if (!stopped) store.setConnectionStatus('Disconnected') })

    store.setConnectionStatus('Connecting')
    connection.start()
      .then(() => connection.invoke('JoinRaceGroup', groupId))
      .then(() => { if (!stopped) store.setConnectionStatus('Connected') })
      .catch(() => {
        if (stopped) return
        store.setConnectionStatus('Disconnected')
        store.setError('Could not connect to the race. Please refresh to try again.')
      })

    return () => {
      stopped = true
      clearInterval(debounceTimer)
      pendingRef.current = new Map()
      connection.stop()
      connectionRef.current = null
    }
  }, [groupId])
}
