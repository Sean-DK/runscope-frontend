import { create } from 'zustand'
import { RaceEvent, EventLocation } from '../../events/types'
import { ConnectionStatus, MapMode, SpectatorStats } from '../types'
import { computeSpectatorStats, emptyStats } from '../utils/stats'
import { appendLocation, mergeHistory } from '../utils/splits'

interface SpectatorStoreState {
  event: RaceEvent | null
  racerPosition: [number, number] | null
  stats: SpectatorStats
  history: EventLocation[]    // every point so far - splits are rebuilt from it
  connectionStatus: ConnectionStatus
  mapMode: MapMode
  drawerOpen: boolean
  error: string | null

  // Actions
  setEvent: (event: RaceEvent) => void
  setConnectionStatus: (status: ConnectionStatus) => void
  setMapMode: (mode: MapMode) => void
  setDrawerOpen: (open: boolean) => void
  setError: (error: string | null) => void
  applyLocationUpdate: (location: EventLocation) => void
  appendHistory: (location: EventLocation) => void
  setHistory: (history: EventLocation[]) => void
  clearSpectator: () => void
}

export const useSpectatorStore = create<SpectatorStoreState>((set, get) => ({
  event: null,
  racerPosition: null,
  stats: emptyStats(),
  history: [],
  connectionStatus: 'Connecting',
  mapMode: 'follow',
  drawerOpen: false,
  error: null,

  setEvent: (event) => set({ event }),
  setConnectionStatus: (status) => set({ connectionStatus: status }),
  setMapMode: (mode) => set({ mapMode: mode }),
  setDrawerOpen: (open: boolean) => set({ drawerOpen: open }),
  setError: (error) => set({ error }),

  applyLocationUpdate: (location) => {
    const { event } = get()
    if (!event) return

    set((state) => ({
      racerPosition: location.coordinates,
      stats: computeSpectatorStats(event, location),
      history: appendLocation(state.history, location),
    }))
  },

  appendHistory: (location) => set((state) => ({ history: appendLocation(state.history, location) })),

  // Anything that arrived live while the fetch was in flight is kept
  setHistory: (history) => set((state) => ({ history: mergeHistory(history, state.history) })),

  clearSpectator: () => set({
    event: null,
    racerPosition: null,
    stats: emptyStats(),
    history: [],
    connectionStatus: 'Connecting',
    mapMode: 'follow',
    drawerOpen: false,
    error: null,
  }),
}))
