import { useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../auth/store/authStore'
import { useEventStore } from '../store/eventStore'
import { eventsApi } from '../api'

// Pages a runner with a race in progress shouldn't be pulled away from:
// the host screen itself, anything spectator-facing, and the sign-in flow
const EXEMPT_PATHS = [
  /^\/events\/[^/]+\/(host|watch|units|replay)$/,
  /^\/groups\/[^/]+\/(watch|units|replay)$/,
  /^\/join$/,
  /^\/routes\/shared\//,
  /^\/sign-in$/,
  /^\/auth\/callback$/,
  /^\/demo$/,
  /^\/haptics-test$/,
]

const isExempt = (pathname: string) => EXEMPT_PATHS.some((p) => p.test(pathname))

// Sends a runner back to their race if they reopen the app while one is
// still going (e.g. the app was closed mid-race). Runs once per signed-in
// session, as soon as they land on a page where taking over is fine.
export const useActiveEventRedirect = () => {
  const navigate   = useNavigate()
  const location   = useLocation()
  const isSignedIn = useAuthStore((state) => state.isSignedIn)
  const checkedRef = useRef(false)

  useEffect(() => {
    if (!isSignedIn) {
      checkedRef.current = false
      return
    }
    if (checkedRef.current || isExempt(location.pathname)) return
    // Already racing in this session - nothing to recover
    if (useEventStore.getState().activeEvent) return

    checkedRef.current = true
    eventsApi.getActive()
      .then((event) => {
        // The host page restores the rest (location tracking, distance so far)
        if (event) navigate(`/events/${event.id}/host`, { replace: true })
      })
      .catch(() => {
        // Couldn't reach the server - try again on the next page
        checkedRef.current = false
      })
  }, [isSignedIn, location.pathname, navigate])
}
