import { useNavigate } from 'react-router-dom'
import { useSpectatorStore } from '../store/spectatorStore'
import { StatsDrawer } from './StatsDrawer'

interface SpectatorStatsProps {
  useMetric:   boolean
  replayable?: boolean   // off for the demo, which has nothing on the server to replay
}

// Single-runner stats drawer, driven by the spectator store
export const SpectatorStats = ({ useMetric, replayable = true }: SpectatorStatsProps) => {
  const navigate = useNavigate()
  const { event, stats, history, connectionStatus, drawerOpen, setDrawerOpen } = useSpectatorStore()

  if (!event) return null

  return (
    <StatsDrawer
      event={event}
      stats={stats}
      history={history}
      connectionStatus={connectionStatus}
      drawerOpen={drawerOpen}
      onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
      useMetric={useMetric}
      onReplay={replayable
        ? () => navigate(`/events/${event.id}/replay?units=${useMetric ? 'kilometers' : 'miles'}`)
        : undefined}
    />
  )
}
