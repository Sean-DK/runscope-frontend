import { useEffect, useState } from 'react'
import { eventsApi } from '../../events/api'
import { useEventStore } from '../../events/store/eventStore'
import { hapticHeavy } from '../../../shared/utils/haptics'
import { trackersApi } from '../api'
import { Tracker } from '../types'

// About as often as a tracker in race mode reports
const POLL_MS = 5000

// Keeps a tracker run's host screen up to date. Its positions, start and
// finish are all worked out on the server from the tracker's reports, so
// they're fetched here rather than worked out on the phone. Also returns the
// tracker itself, for how it's doing.
export const useTrackerRun = (active: boolean): Tracker | null => {
  const [tracker, setTracker] = useState<Tracker | null>(null)

  useEffect(() => {
    if (!active) return
    let stopped = false

    const poll = async () => {
      try {
        const [fresh, mine] = await Promise.all([eventsApi.getActive(), trackersApi.mine()])
        if (stopped) return
        setTracker(mine)

        const store   = useEventStore.getState()
        const current = store.activeEvent
        if (!fresh || !current || fresh.id !== current.id) return

        // The tracker saw them take off: same buzz the phone gives at the line
        if (fresh.startedAt && !current.startedAt) hapticHeavy()

        store.setActiveEvent({
          ...current,
          status:       fresh.status,
          startedAt:    fresh.startedAt,
          finishedAt:   fresh.finishedAt,
          lastLocation: fresh.lastLocation ?? current.lastLocation,
        })
        if (fresh.startedAt) store.setHasTriggeredStartLine(true)
        if (fresh.finishedAt) store.setHasTriggeredFinishLine(true)
      } catch {
        // Try again next time round
      }
    }

    poll()
    const timer = setInterval(poll, POLL_MS)
    return () => { stopped = true; clearInterval(timer) }
  }, [active])

  return tracker
}
