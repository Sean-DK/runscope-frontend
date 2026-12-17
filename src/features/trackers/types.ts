export type TrackerLinkStatus = 'Pending' | 'Linked' | 'Failed'

// A GPS tracker linked to the runner's account, so it can track runs
// instead of their phone
export interface Tracker {
  id:                string
  imei:              string
  status:            TrackerLinkStatus
  waitingForTracker: boolean          // test command still waiting for it to check in
  connected:         boolean
  lastSeenAt:        string | null
  lastFixAt:         string | null
  lastPosition:      [number, number] | null   // [lng, lat]
  batteryPercent:    number | null
  linkedAt:          string | null
}
