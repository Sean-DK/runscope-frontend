import { create } from 'zustand'
import { RaceEvent, EventLocation } from '../../events/types'
import { ConnectionStatus, MapMode, SpectatorStats } from '../types'
import { computeSpectatorStats, emptyStats } from '../utils/stats'

interface SpectatorStoreState {
  event: RaceEvent | null
  racerPosition: [number, number] | null
  stats: SpectatorStats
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
  clearSpectator: () => void
}

export const useSpectatorStore = create<SpectatorStoreState>((set, get) => ({
  event: null,
  racerPosition: null,
  stats: emptyStats(),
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

    set({
      racerPosition: location.coordinates,
      stats: computeSpectatorStats(event, location),
    })
  },

  clearSpectator: () => set({
    event: null,
    racerPosition: null,
    stats: emptyStats(),
    connectionStatus: 'Connecting',
    mapMode: 'follow',
    drawerOpen: false,
    error: null,
  }),
}))
