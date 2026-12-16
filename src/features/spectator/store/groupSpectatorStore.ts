import { create } from 'zustand'
import { EventLocation, RaceEvent } from '../../events/types'
import { RaceGroup, runnerToEvent } from '../../groups/types'
import { Route } from '../../routes/types'
import { runnerColor } from '../../../shared/ds'
import { ConnectionStatus, MapMode, SpectatorStats } from '../types'
import { computeSpectatorStats, emptyStats } from '../utils/stats'
import { StatusUpdateMessage } from '../utils/hubConnection'

export interface GroupRunnerState {
  eventId:    string
  runnerName: string
  isHost:     boolean
  color:      string
  event:      RaceEvent
  position:   [number, number] | null
  stats:      SpectatorStats
}

interface GroupSpectatorStoreState {
  groupId:          string | null
  route:            Route | null
  runners:          GroupRunnerState[]   // join order - keeps colours stable
  selectedEventId:  string | null
  connectionStatus: ConnectionStatus
  mapMode:          MapMode
  drawerOpen:       boolean
  error:            string | null

  // Actions
  setGroup: (group: RaceGroup, preferredEventId?: string | null) => void
  selectRunner: (eventId: string) => void
  applyLocationUpdate: (eventId: string, location: EventLocation) => void
  applyStatusUpdate: (eventId: string, update: StatusUpdateMessage) => void
  setConnectionStatus: (status: ConnectionStatus) => void
  setMapMode: (mode: MapMode) => void
  setDrawerOpen: (open: boolean) => void
  setError: (error: string | null) => void
  clear: () => void
}

const initialState = {
  groupId:          null,
  route:            null,
  runners:          [],
  selectedEventId:  null,
  connectionStatus: 'Connecting' as ConnectionStatus,
  mapMode:          'follow' as MapMode,
  drawerOpen:       false,
  error:            null,
}

export const useGroupSpectatorStore = create<GroupSpectatorStoreState>((set, get) => ({
  ...initialState,

  // Called on load and whenever the group changes (e.g. a runner joins).
  // The server copy is always at least as fresh as anything we've applied live.
  setGroup: (group, preferredEventId) => {
    const runners: GroupRunnerState[] = group.runners.map((runner, i) => {
      const event = runnerToEvent(runner, group)
      return {
        eventId:    runner.eventId,
        runnerName: runner.runnerName,
        isHost:     runner.isHost,
        color:      runnerColor(i),
        event,
        position:   runner.lastLocation?.coordinates ?? null,
        stats:      runner.lastLocation ? computeSpectatorStats(event, runner.lastLocation) : emptyStats(),
      }
    })

    const { selectedEventId } = get()
    const has = (id: string | null | undefined) => !!id && runners.some((r) => r.eventId === id)
    const selected =
      has(selectedEventId)  ? selectedEventId :
      has(preferredEventId) ? preferredEventId! :
      runners[0]?.eventId ?? null

    set({ groupId: group.id, route: group.route, runners, selectedEventId: selected })
  },

  selectRunner: (eventId) => set({ selectedEventId: eventId }),

  applyLocationUpdate: (eventId, location) => set((state) => ({
    runners: state.runners.map((r) =>
      r.eventId === eventId
        ? { ...r, position: location.coordinates, stats: computeSpectatorStats(r.event, location) }
        : r
    ),
  })),

  applyStatusUpdate: (eventId, update) => set((state) => ({
    runners: state.runners.map((r) =>
      r.eventId === eventId
        ? {
            ...r,
            event: {
              ...r.event,
              status:       update.status,
              cancelReason: update.cancelReason ?? undefined,
              startedAt:    update.startedAt,
              finishedAt:   update.finishedAt,
              endedAt:      update.endedAt,
            },
          }
        : r
    ),
  })),

  setConnectionStatus: (status) => set({ connectionStatus: status }),
  setMapMode: (mode) => set({ mapMode: mode }),
  setDrawerOpen: (open) => set({ drawerOpen: open }),
  setError: (error) => set({ error }),
  clear: () => set({ ...initialState }),
}))
