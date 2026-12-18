import { BufferedLocation, EventLocation } from '../types'
import { eventsApi } from '../api'
import { ApiError } from '../../../shared/utils/fetchClient'
import { debugLog } from '../../../shared/utils/debugLog'

// Gets the runner's GPS points to the server.
//
// Live: every point is sent the moment it's recorded, on its own request,
// never waiting on anything else. A request that fails or hangs only costs
// that one point; the next one a few seconds later still gets through, so
// spectators' dot keeps moving.
//
// Backlog: a point that doesn't make it stays queued (in memory, and in
// IndexedDB so a closed app doesn't lose it) and is sent in batches in the
// background: after the next live point gets through, on a timer, and when
// the app comes back or regains signal. The server files late points by
// their own time, so replays and splits fill in without moving the dot.

const DB_NAME    = 'runscope'
const STORE_NAME = 'locationBuffer'
const DB_VERSION = 1

const BATCH_SIZE     = 200
// A live point that hasn't got an answer by now joins the backlog. This also
// bounds how many live requests can be out at once on a dead connection
// (one per GPS update for this long), so there's no separate cap: a cap
// would hold back the first good points once the connection came back.
const LIVE_TIMEOUT_MS = 12_000
const MIN_RETRY_MS   = 2_000
const MAX_RETRY_MS   = 15_000
// Points this old are given up on rather than retried forever
const MAX_AGE_MS     = 7 * 24 * 60 * 60 * 1000

// The server will never take these, so retrying is pointless
const isRejected = (err: unknown) =>
  err instanceof ApiError && [400, 403, 404, 410, 413, 422].includes(err.status)

let dbPromise: Promise<IDBDatabase> | null = null

const openDb = (): Promise<IDBDatabase> => {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror   = () => reject(req.error)
    }).catch((err) => {
      dbPromise = null
      throw err
    })
  }
  return dbPromise
}

const withStore = async (
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => void,
): Promise<void> => {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    work(tx.objectStore(STORE_NAME))
    tx.oncomplete = () => resolve()
    tx.onerror    = () => reject(tx.error)
    tx.onabort    = () => reject(tx.error)
  })
}

const dbGetAll = async (): Promise<BufferedLocation[]> => {
  let items: BufferedLocation[] = []
  await withStore('readonly', (store) => {
    const req = store.getAll()
    req.onsuccess = () => { items = req.result as BufferedLocation[] }
  })
  return items
}

const dbPut    = (item: BufferedLocation) => withStore('readwrite', (s) => { s.put(item) })
const dbDelete = (ids: string[]) => withStore('readwrite', (s) => { ids.forEach((id) => s.delete(id)) })

let queue: BufferedLocation[] = []
let started     = false
let draining: Promise<void> | null = null
let retryDelay  = MIN_RETRY_MS
let nextTryAt   = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
// Points being sent live right now: the backlog leaves these alone
const inFlight = new Set<string>()
let liveFailing = false

const timeOf = (item: BufferedLocation) => Date.parse(item.location.timestamp)

const forget = (items: BufferedLocation[]) => {
  const ids = new Set(items.map((i) => i.id))
  queue = queue.filter((i) => !ids.has(i.id))
  dbDelete([...ids]).catch(() => { /* gone from memory either way */ })
}

const scheduleRetry = () => {
  nextTryAt  = Date.now() + retryDelay
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = setTimeout(() => {
    retryTimer = null
    void locationSync.flush(true)
  }, retryDelay)
  retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS)
}

const waiting = () => queue.filter((i) => !inFlight.has(i.id))

const sendAll = async () => {
  while (waiting().length > 0) {
    const stale = waiting().filter((i) => Date.now() - timeOf(i) > MAX_AGE_MS)
    if (stale.length > 0) forget(stale)
    const ready = waiting()
    if (ready.length === 0) break

    const eventId = ready[0].eventId
    const batch = ready
      .filter((i) => i.eventId === eventId)
      .sort((a, b) => timeOf(a) - timeOf(b))
      .slice(0, BATCH_SIZE)

    try {
      const sentAt = Date.now()
      await eventsApi.pushLocations(eventId, batch.map((i) => i.location))
      forget(batch)
      if (batch.length > 1) {
        const behind = Math.round((sentAt - timeOf(batch[0])) / 1000)
        debugLog(`Caught up ${batch.length} point(s), oldest ${behind}s behind, in ${Date.now() - sentAt}ms`)
      }
      retryDelay = MIN_RETRY_MS
      nextTryAt  = 0
    } catch (err) {
      if (isRejected(err)) {
        debugLog(`Location upload rejected (${(err as ApiError).status}) - dropping ${batch.length} point(s)`)
        forget(batch)
        continue
      }
      const why = err instanceof Error ? err.message : String(err)
      debugLog(`Catch-up upload failed (${why}) - ${waiting().length} point(s) waiting, retrying in ${retryDelay / 1000}s`)
      scheduleRetry()
      return
    }
  }
}

const loadSaved = async () => {
  try {
    const saved = await dbGetAll()
    const known = new Set(queue.map((i) => i.id))
    const fresh = saved.filter((i) => !known.has(i.id) && !i.syncedAt)
    if (fresh.length > 0) {
      debugLog(`Found ${fresh.length} unsent location point(s) from earlier`)
      queue = queue.concat(fresh)
    }
  } catch (err) {
    console.error('Could not read saved locations:', err)
  }
}

export const locationSync = {
  // Picks up anything left from earlier and keeps sending in the background.
  // Safe to call more than once.
  start() {
    if (!started) {
      started = true
      window.addEventListener('online', () => void locationSync.flush(true))
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void locationSync.flush(true)
      })
      void loadSaved().then(() => locationSync.flush(true))
      return
    }
    void locationSync.flush(true)
  },

  // Sends a point straight away, on its own. If it doesn't get through it
  // joins the backlog. Doesn't wait on navigator.onLine: it isn't reliable
  // in a backgrounded app, and trying is the only real test.
  send(eventId: string, location: EventLocation) {
    const item: BufferedLocation = {
      id:       crypto.randomUUID(),
      eventId,
      location,
      syncedAt: null,
    }
    queue.push(item)
    dbPut(item).catch((err) => console.error('Could not save location:', err))

    inFlight.add(item.id)
    eventsApi.pushLocations(eventId, [location], LIVE_TIMEOUT_MS)
      .then(() => {
        inFlight.delete(item.id)
        forget([item])
        if (liveFailing) {
          liveFailing = false
          debugLog('Live location uploads working again')
        }
        // The connection's good, so send anything that's waiting
        if (waiting().length > 0) void locationSync.flush(true)
      })
      .catch((err) => {
        inFlight.delete(item.id)
        if (isRejected(err)) {
          forget([item])
          return
        }
        if (!liveFailing) {
          liveFailing = true
          const why = err instanceof Error ? err.message : String(err)
          debugLog(`Live location upload failed (${why}) - queuing until one gets through`)
        }
        void locationSync.flush()
      })
  },

  // Sends the backlog. Without `force`, waits out the current back-off so a
  // dead connection isn't hit on every GPS update.
  flush(force = false): Promise<void> {
    if (draining) return draining
    if (!force && Date.now() < nextTryAt) return Promise.resolve()
    if (retryTimer && force) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    draining = sendAll().finally(() => { draining = null })
    return draining
  },

  pendingCount(eventId?: string) {
    return eventId ? queue.filter((i) => i.eventId === eventId).length : queue.length
  },
}
