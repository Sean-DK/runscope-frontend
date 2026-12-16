import { useSpectatorStore } from '../store/spectatorStore'
import { StatsDrawer } from './StatsDrawer'

interface SpectatorStatsProps {
  useMetric: boolean
}

// Single-runner stats drawer, driven by the spectator store
export const SpectatorStats = ({ useMetric }: SpectatorStatsProps) => {
  const { event, stats, connectionStatus, drawerOpen, setDrawerOpen } = useSpectatorStore()

  if (!event) return null

  return (
    <StatsDrawer
      event={event}
      stats={stats}
      connectionStatus={connectionStatus}
      drawerOpen={drawerOpen}
      onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
      useMetric={useMetric}
    />
  )
}
