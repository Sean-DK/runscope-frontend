import { useCallback, useEffect, useRef, useState } from 'react'
import { useEventStore } from '../store/eventStore'
import { locationService } from '../services/locationService.ts'
import { useGeofence } from './useGeofence'
import { useOfflineBuffer } from './useOfflineBuffer'
import { eventsApi } from '../api'
import { groupsApi } from '../../groups/api'
import { ApiError, apiErrorMessage } from '../../../shared/utils/fetchClient'
import { CancelReason, EventLocation, RaceEvent, RaceGoals, TrackingSource } from '../types'
import { SeriesChoice } from '../../series/types'
import { getOrderedRouteCoordinates, projectDistanceAlongRoute } from '../../routes/utils/routeGeometry'
import { Capacitor } from '@capacitor/core'
import { Haptics } from '@capacitor/haptics'
import { debugLog } from '../../../shared/utils/debugLog.ts'

const MILE_IN_METERS = 1609.344

// A tracker run's positions come from the tracker, worked out on the server:
// the phone's GPS isn't used at all
export const isTrackerRun = (event: RaceEvent | null | undefined) => event?.trackingSource === 'Tracker'
const FINISH_DISTANCE_THRESHOLD = 0.98

interface PaceTracker {
  timestamp:         number
  distanceFromStart: number
}

export const useEventHost = () => {
  const store = useEventStore()
  const paceHistoryRef  = useRef<PaceTracker[]>([])
  const maxDistanceRef  = useRef<number>(0)
  const offlineBuffer   = useOfflineBuffer(store.activeEvent?.id ?? '')
  const finishGeofenceResetRef = useRef<(() => void) | null>(null)
  // Set when starting/joining was refused because a race is already in progress
  const [canResume, setCanResume] = useState(false)

  useEffect(() => {
    const handleOnline = () => offlineBuffer.flushBuffer()
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [offlineBuffer])

  const startLineCoords  = store.activeEvent?.route.waypoints[0]?.coordinates
  const finishLineCoords = store.activeEvent?.route.waypoints[
    (store.activeEvent?.route.waypoints.length ?? 1) - 1
  ]?.coordinates

  const resetDistanceTracking = () => {
    debugLog(`resetDistanceTracking() called - maxDistance was ${maxDistanceRef.current.toFixed(1)}m`)
    maxDistanceRef.current  = 0
    paceHistoryRef.current  = []
  }

  const triggerStartFeedback = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        debugLog(`triggerStartFeedback() called - Native`)
        await Haptics.vibrate({ duration: 1000 })
      } catch (err) {
        console.error('Haptics failed:', err)
      }
    } else {
      if ('vibrate' in navigator) {
        debugLog(`triggerStartFeedback() called - WebView`)
        navigator.vibrate([1000, 200, 1000, 200, 1000])
      }
    }
  }

  const startGeofence = useGeofence({
    center:       startLineCoords ?? [0, 0],
    radiusMeters: 10,
    onEnter: useCallback(() => {
      if (!store.activeEvent || store.hasTriggeredStartLine) return
      debugLog('START geofence triggered')
      const timestamp = new Date().toISOString()
      store.setStartedAt(timestamp)
      store.setHasTriggeredStartLine(true)
      resetDistanceTracking()
      triggerStartFeedback()
      eventsApi.updateStatus(store.activeEvent.id, 'Active', { startedAt: timestamp })
    }, [store]),
  })

  const finishGeofence = useGeofence({
    center:       finishLineCoords ?? [0, 0],
    radiusMeters: 10,
    onEnter: useCallback(() => {
      if (!store.activeEvent || store.hasTriggeredFinishLine) return
      if (store.activeEvent.status !== 'Active') return

      const totalDistance = store.activeEvent.route.totalDistance
      debugLog(`FINISH geofence check - maxDistance=${maxDistanceRef.current.toFixed(1)}m, threshold=${(totalDistance * FINISH_DISTANCE_THRESHOLD).toFixed(1)}m`)
      if (totalDistance > 0 && maxDistanceRef.current < totalDistance * FINISH_DISTANCE_THRESHOLD) {
        debugLog('FINISH geofence gated - distance threshold not met')
        finishGeofenceResetRef.current?.()
        return
      }

      debugLog('FINISH geofence triggered')
      const timestamp = new Date().toISOString()
      store.setFinishedAt(timestamp)
      store.setHasTriggeredFinishLine(true)
      eventsApi.updateStatus(store.activeEvent.id, 'Finished', { finishedAt: timestamp })
    }, [store]),
  })

  finishGeofenceResetRef.current = finishGeofence.reset

  const manualStartEvent = useCallback(async () => {
    if (!store.activeEvent || store.hasTriggeredStartLine) return
    debugLog('START manually triggered')
    const timestamp = new Date().toISOString()
    store.setStartedAt(timestamp)
    store.setHasTriggeredStartLine(true)
    resetDistanceTracking()
    triggerStartFeedback()
    await eventsApi.updateStatus(store.activeEvent.id, 'Active', { startedAt: timestamp })
  }, [store])

  const handlePosition = useCallback(async (coords: GeolocationCoordinates) => {
    const { activeEvent } = store
    if (!activeEvent || activeEvent.status === 'Ended' || activeEvent.status === 'Cancelled') return
    // The tracker's positions are the run's - the phone's would fight them
    if (isTrackerRun(activeEvent)) return

    const position: [number, number] = [coords.longitude, coords.latitude]

    // Each line only needs checking until it's been crossed
    if (!store.hasTriggeredStartLine) startGeofence.check(position)

    const now = Date.now()

    // Project GPS position onto the route path to get distance from start.
    // This is more accurate than accumulating GPS deltas since it's based
    // on the route geometry rather than GPS drift.
    const routeCoords       = getOrderedRouteCoordinates(activeEvent.route)
    const projectedDistance = routeCoords.length > 1
      ? projectDistanceAlongRoute(position, routeCoords, maxDistanceRef.current, 1000)
      : 0

    const distanceFromStart = Math.max(projectedDistance, maxDistanceRef.current)
    
    // Track furthest distance for finish gate
    if (distanceFromStart > maxDistanceRef.current) {
      maxDistanceRef.current = distanceFromStart
    }

    //debugLog(`pos update - lat=${coords.latitude.toFixed(6)} lng=${coords.longitude.toFixed(6)} acc=${coords.accuracy?.toFixed(1)}m projected=${projectedDistance.toFixed(1)}m maxDist=${maxDistanceRef.current.toFixed(1)}m`)

    if (store.hasTriggeredStartLine && !store.hasTriggeredFinishLine) finishGeofence.check(position)

    paceHistoryRef.current.push({ timestamp: now, distanceFromStart })

    // Trim pace history to rolling 1-mile window
    paceHistoryRef.current = paceHistoryRef.current.filter(
      (p) => distanceFromStart - p.distanceFromStart <= MILE_IN_METERS
    )

    let currentPaceSecondsPerMile: number | null = null
    const oldest = paceHistoryRef.current[0]
    const newest = paceHistoryRef.current[paceHistoryRef.current.length - 1]
    if (oldest && newest && oldest !== newest) {
      const windowDistance = newest.distanceFromStart - oldest.distanceFromStart
      const windowTime     = (newest.timestamp - oldest.timestamp) / 1000
      if (windowDistance > 0) {
        currentPaceSecondsPerMile = (windowTime / windowDistance) * MILE_IN_METERS
      }
    }

    let averagePaceSecondsPerMile: number | null = null
    if (activeEvent.startedAt && distanceFromStart > 0) {
      const elapsedSeconds = (now - new Date(activeEvent.startedAt).getTime()) / 1000
      averagePaceSecondsPerMile = (elapsedSeconds / distanceFromStart) * MILE_IN_METERS
    }

    const location: EventLocation = {
      coordinates:               position,
      timestamp:                 new Date(now).toISOString(),
      distanceFromStart,
      currentPaceSecondsPerMile,
      averagePaceSecondsPerMile,
    }

    store.updateLastLocation(location)

    if (navigator.onLine) {
      try {
        // Send anything buffered while offline first. The server ignores points
        // older than the newest one it has, so pushing this one first would
        // cause every buffered point to be thrown away.
        const caughtUp = await offlineBuffer.flushBuffer()
        if (caughtUp) {
          await eventsApi.pushLocation(activeEvent.id, location)
        } else {
          await offlineBuffer.bufferLocation(location)
        }
      } catch {
        await offlineBuffer.bufferLocation(location)
      }
    } else {
      await offlineBuffer.bufferLocation(location)
    }
  }, [store, startGeofence, finishGeofence, offlineBuffer])

  useEffect(() => {
    if (store.activeEvent && !isTrackerRun(store.activeEvent) &&
        (store.activeEvent.status === 'Pending' ||
         store.activeEvent.status === 'Active')) {
      locationService.start(handlePosition)
    }
  }, [handlePosition, store.activeEvent?.status])

  const rehydrateActiveEvent = useCallback(async () => {
    try {
      const event = await eventsApi.getActive()
      if (!event) return false

      debugLog(`rehydrateActiveEvent() called - event Id is ${event.id}`)
      store.setError(null)
      store.setActiveEvent(event)
      if (event.startedAt) store.setHasTriggeredStartLine(true)
      if (event.finishedAt) store.setHasTriggeredFinishLine(true)

      resetDistanceTracking()

      // Pick up from the distance already covered, so the finish line still
      // counts and the projection can't snap back to an earlier part of the course
      const last = event.lastLocation
      if (event.startedAt && last && Date.parse(last.timestamp) >= Date.parse(event.startedAt)) {
        maxDistanceRef.current = last.distanceFromStart
        debugLog(`rehydrateActiveEvent() - resuming from ${last.distanceFromStart.toFixed(1)}m`)
      }

      if (!isTrackerRun(event) && (event.status === 'Pending' || event.status === 'Active')) {
        locationService.start(handlePosition)
      }

      return true
    } catch {
      return false
    }
  }, [store, handlePosition])

  // A 409 from start/join usually means a race is still running (e.g. the app
  // was closed mid-race). If so, offer to go back to it rather than dead-ending.
  const checkForOngoingEvent = async (err: unknown) => {
    if (!(err instanceof ApiError) || err.status !== 409) return
    try {
      setCanResume(!!(await eventsApi.getActive()))
    } catch {
      // Leave the error message as it is
    }
  }

  const startEvent = useCallback(async (
    routeId: string,
    goals: RaceGoals = {},
    openToGroup = false,
    series?: SeriesChoice,
    trackingSource: TrackingSource = 'Phone',
  ) => {
    store.setStarting(true)
    store.setError(null)
    setCanResume(false)
    try {
      const event = await eventsApi.create(routeId, goals, openToGroup, series, trackingSource)
      debugLog(`startEvent() called - event Id is ${event.id}`)
      store.setActiveEvent(event)
      resetDistanceTracking()
      if (!isTrackerRun(event)) locationService.start(handlePosition)
    } catch (err) {
      store.setError(apiErrorMessage(err, 'Failed to start run. Please try again.'))
      await checkForOngoingEvent(err)
    } finally {
      store.setStarting(false)
    }
  }, [store, handlePosition])

  // Join someone else's group race - creates our own event on their course
  const joinGroup = useCallback(async (eventCode: string, goals: RaceGoals = {}, routeId?: string, series?: SeriesChoice, trackingSource: TrackingSource = 'Phone') => {
    store.setStarting(true)
    store.setError(null)
    setCanResume(false)
    try {
      const event = await groupsApi.join(eventCode, goals, routeId, series, trackingSource)
      debugLog(`joinGroup() called - joined ${eventCode}, event Id is ${event.id}`)
      store.setActiveEvent(event)
      resetDistanceTracking()
      if (!isTrackerRun(event)) locationService.start(handlePosition)
    } catch (err) {
      store.setError(apiErrorMessage(err, 'Failed to join the group race. Please try again.'))
      await checkForOngoingEvent(err)
    } finally {
      store.setStarting(false)
    }
  }, [store, handlePosition])

  // Turn the current solo event into a group race other runners can join
  const openGroup = useCallback(async (): Promise<boolean> => {
    const { activeEvent } = store
    if (!activeEvent) return false
    try {
      const { groupId } = await eventsApi.openGroup(activeEvent.id)
      debugLog(`openGroup() called - event Id is ${activeEvent.id}, group Id is ${groupId}`)
      store.setGroupId(groupId)
      return true
    } catch {
      store.setError('Failed to open your run to other runners. Please try again.')
      return false
    }
  }, [store])

  const endEvent = useCallback(async (): Promise<boolean> => {
    const { activeEvent } = store
    if (!activeEvent) return false
    store.setEnding(true)
    try {
      debugLog(`endEvent() called - event Id is ${activeEvent.id}`)
      const endedAt = new Date().toISOString()
      await eventsApi.updateStatus(activeEvent.id, 'Ended', { endedAt })
      locationService.stop()
      store.clearActiveEvent()
      return true
    } catch {
      store.setError('Failed to end run. Please try again.')
      return false
    } finally {
      store.setEnding(false)
    }
  }, [store])

  const cancelEvent = useCallback(async (reason: CancelReason): Promise<boolean> => {
    const { activeEvent } = store
    if (!activeEvent) return false
    store.setEnding(true)
    try {
      debugLog(`cancelEvent() called - event Id is ${activeEvent.id}`)
      const endedAt = new Date().toISOString()
      await eventsApi.updateStatus(activeEvent.id, 'Cancelled', { cancelReason: reason, endedAt })
      store.setCancelReason(reason)
      locationService.stop()
      store.clearActiveEvent()
      return true
    } catch {
      store.setError('Failed to cancel run. Please try again.')
      return false
    } finally {
      store.setEnding(false)
    }
  }, [store])

  return {
    activeEvent:            store.activeEvent,
    isStarting:             store.isStarting,
    isEnding:               store.isEnding,
    error:                  store.error,
    hasTriggeredStartLine:  store.hasTriggeredStartLine,
    hasTriggeredFinishLine: store.hasTriggeredFinishLine,
    elapsedSeconds:         store.elapsedSeconds,
    canResume,
    rehydrateActiveEvent,
    startEvent,
    joinGroup,
    openGroup,
    endEvent,
    cancelEvent,
    manualStartEvent,
    debugState: {
      maxDistance: maxDistanceRef.current,
      hasTriggeredStartLine: store.hasTriggeredStartLine,
      hasTriggeredFinishLine: store.hasTriggeredFinishLine,
      paceHistoryLength: paceHistoryRef.current.length,
      activeEventStatus: store.activeEvent?.status ?? null,
      activeEventId: store.activeEvent?.id ?? null,
      groupId: store.activeEvent?.groupId ?? null,
    },
  }
}