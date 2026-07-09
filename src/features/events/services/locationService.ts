import { Capacitor, registerPlugin } from '@capacitor/core'
import { haversineDistance } from '../hooks/useGeolocation'
import { LocalNotifications } from '@capacitor/local-notifications'
import { BackgroundGeolocationPlugin } from "@capacitor-community/background-geolocation"

/*const debugLog = (message: string) => {
  // Fire and forget — don't await, don't block location processing
  fetch(`${import.meta.env.VITE_API_BASE_URL}/api/debug/log`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ message }),
  })
  .then((res) => console.log('debugLog response:', res.status))
  .catch((err) => console.error('debugLog failed:', err))
}*/

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");

type PositionHandler = (coords: GeolocationCoordinates) => void
type ErrorHandler = (error: unknown) => void

let watchId: string | null = null
let isStarting = false
let positionHandler: PositionHandler | null = null
let errorHandler: ErrorHandler | null = null
let lastPosition: [number, number] | null = null
const MIN_DISTANCE_METERS = 5

export const locationService = {
  async start(onPosition: PositionHandler, onError?: ErrorHandler) {
    positionHandler = onPosition
    errorHandler = onError ?? null

    if (watchId !== null || isStarting) return
    isStarting = true

    try {
      lastPosition = null

      if (Capacitor.isNativePlatform()) {
        await LocalNotifications.requestPermissions()

        watchId = await BackgroundGeolocation.addWatcher(
          {
            backgroundMessage:   'RunScope is tracking your location.',
            backgroundTitle:     'RunScope',
            requestPermissions:  true,
            stale:               false,
            distanceFilter:      MIN_DISTANCE_METERS,
          },
          (location, error) => {
            /*debugLog(`RAW location: ${JSON.stringify({
              lat:      location?.latitude,
              lng:      location?.longitude,
              time:     location?.time,
              timeAge:  location?.time ? (Date.now() - location.time) / 1000 : 'null',
              accuracy: location?.accuracy,
              source:   "native",
            })}`)*/

            if (error) {
              console.error('BackgroundGeolocation error:', error)
              errorHandler?.(error)
              return
            }
            if (!location) return

            // Filter stale locations — ignore if older than 10 seconds
            if (location.time !== null) {
              const ageSeconds = (Date.now() - new Date(location.time).getTime()) / 1000
              if (ageSeconds > 10) {
                console.log('Ignoring stale location, age:', ageSeconds.toFixed(1), 's')
                return
              }
            }

            // Filter inaccurate locations — ignore if accuracy worse than 50m
            if (location.accuracy > 50) {
              console.log('Ignoring inaccurate location, accuracy:', location.accuracy.toFixed(1), 'm')
              return
            }

            const coords: [number, number] = [location.longitude, location.latitude]
            lastPosition = coords

            // Adapt to GeolocationCoordinates shape expected by handlePosition
            positionHandler?.({
              latitude:         location.latitude,
              longitude:        location.longitude,
              accuracy:         location.accuracy,
              altitude:         location.altitude ?? null,
              altitudeAccuracy: null,
              heading:          location.bearing ?? null,
              speed:            location.speed ?? null,
              toJSON:           () => ({}),
            } as GeolocationCoordinates)
          }
        )

      } else {
        // Web fallback
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            /*debugLog(`RAW location: ${JSON.stringify({
              lat:      pos?.coords.latitude,
              lng:      pos?.coords.longitude,
              time:     pos?.timestamp,
              timeAge:  pos?.timestamp ? (Date.now() - pos?.timestamp) / 1000 : 'null',
              accuracy: pos?.coords.accuracy,
              source:   "web"
            })}`)*/

            const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude]

            if (lastPosition) {
              const dist = haversineDistance(lastPosition, coords)
              if (dist < MIN_DISTANCE_METERS) return
            }

            lastPosition = coords
            positionHandler?.(pos.coords)
          },
          (err) => {
            console.error('watchPosition error:', err.code, err.message)
            errorHandler?.(err)
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
        )

        watchId = String(id)
      }
    } finally {
      isStarting = false
    }
  },

  async stop() {
    if (watchId !== null) {
      if (Capacitor.isNativePlatform()) {
        await BackgroundGeolocation.removeWatcher({ id: watchId })
      } else {
        navigator.geolocation.clearWatch(Number(watchId))
      }
      watchId = null
    }
    positionHandler = null
    errorHandler    = null
    lastPosition    = null
  },

  isRunning() {
    return watchId !== null
  },
}