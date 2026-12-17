import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr'
import { CancelReason, EventLocation, EventStatus } from '../../events/types'

export const SIGNALR_HUB_URL = import.meta.env.VITE_SIGNALR_HUB_URL as string | undefined

export const buildSpectatorConnection = () =>
  new HubConnectionBuilder()
    .withUrl(`${SIGNALR_HUB_URL}/hubs/spectator`)
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build()

// Payloads the SpectatorHub sends. eventId tells group spectators which runner it's for.
export interface LocationUpdateMessage extends EventLocation {
  eventId?: string
}

export interface StatusUpdateMessage {
  eventId?: string
  status: EventStatus
  cancelReason: CancelReason | null
  startedAt: string | null
  finishedAt: string | null
  endedAt: string | null
}

export interface GroupOpenedMessage {
  eventId: string
  groupId: string
}

// A tracker's late points were slotted into the run's track
export interface LocationsBackfilledMessage {
  eventId: string
}

export interface RunnerJoinedMessage {
  eventId: string
}

// Strip the routing field so the rest can be used as a plain EventLocation
export const toEventLocation = ({ eventId: _eventId, ...location }: LocationUpdateMessage): EventLocation => location
