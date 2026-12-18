import { BufferedLocation, EventLocation } from '../types'
import { eventsApi } from '../api'
import { ApiError } from '../../../shared/utils/fetchClient'
import { debugLog } from '../../../shared/utils/debugLog'

// Gets the runner's GPS points to the server. Every point goes into a queue
// (kept in memory, and in IndexedDB so a closed app doesn't lose it) and the
// queue is sent in batches, one at a time, each with a time limit so a hung
// request can't stall the queue. A point that can't be sent never holds up the
// ones after it: the whole backlog goes the next time anything gets through,
// and the server slots late points into place, even after the finish.

const DB_NAME    = 'runscope'
const STORE_NAME = 'locationBuffer'
const DB_VERSION = 1

const BATCH_SIZE     = 200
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

const sendAll = async () => {
  while (queue.length > 0) {
    const stale = queue.filter((i) => Date.now() - timeOf(i) > MAX_AGE_MS)
    if (stale.length > 0) forget(stale)
    if (queue.length === 0) break

    const eventId = queue[0].eventId
    const batch = queue
      .filter((i) => i.eventId === eventId)
      .sort((a, b) => timeOf(a) - timeOf(b))
      .slice(0, BATCH_SIZE)

    try {
      const sentAt = Date.now()
      await eventsApi.pushLocations(eventId, batch.map((i) => i.location))
      forget(batch)
      if (batch.length > 1) {
        const behind = Math.round((sentAt - timeOf(batch[0])) / 1000)
        debugLog(`Sent ${batch.length} queued point(s), oldest ${behind}s behind, in ${Date.now() - sentAt}ms`)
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
      debugLog(`Location upload failed (${why}) - ${queue.length} point(s) waiting, retrying in ${retryDelay / 1000}s`)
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

  // Queues a point and sends it straight away if the server's reachable.
  // Doesn't wait on navigator.onLine: it isn't reliable in a backgrounded
  // app, and trying is the only real test.
  enqueue(eventId: string, location: EventLocation) {
    const item: BufferedLocation = {
      id:       crypto.randomUUID(),
      eventId,
      location,
      syncedAt: null,
    }
    queue.push(item)
    dbPut(item).catch((err) => console.error('Could not save location:', err))
    void locationSync.flush()
  },

  // Sends whatever's queued. Without `force`, waits out the current back-off
  // so a dead connection isn't hit on every GPS update.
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
