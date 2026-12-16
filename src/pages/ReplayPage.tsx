import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { RaceMap } from '../features/spectator/components/RaceMap'
import { StatsDrawer } from '../features/spectator/components/StatsDrawer'
import { SpectatorTopBar } from '../features/spectator/components/SpectatorTopBar'
import { RunnerSwitcher, RUNNER_SWITCHER_HEIGHT } from '../features/spectator/components/RunnerSwitcher'
import { PlaybackControls, PLAYBACK_CONTROLS_HEIGHT } from '../features/spectator/components/PlaybackControls'
import { GroupRunnerState } from '../features/spectator/store/groupSpectatorStore'
import { REPLAY_FRAME_MS, useReplayClock } from '../features/spectator/hooks/useReplayClock'
import { buildTrack, eventAt, replayBounds, ReplayTrack, sampleTrack } from '../features/spectator/utils/replay'
import { computeSpectatorStats, emptyStats } from '../features/spectator/utils/stats'
import { MapMode } from '../features/spectator/types'
import { spectatorApi } from '../features/spectator/api'
import { eventsApi } from '../features/events/api'
import { RaceEvent } from '../features/events/types'
import { groupsApi } from '../features/groups/api'
import { runnerToEvent } from '../features/groups/types'
import { useUnits } from '../shared/hooks/useUnits'
import { C, F, runnerColor } from '../shared/ds'

interface ReplayRunner {
  eventId:    string
  runnerName: string
  isHost:     boolean
  color:      string
  event:      RaceEvent      // how the race ended up - replays work back from this
  track:      ReplayTrack
}

interface ReplayData {
  runners: ReplayRunner[]
}

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

// Plays a finished race back on the map, for one runner (/events/:id/replay)
// or everyone in a group race (/groups/:id/replay)
export const ReplayPage = ({ mode }: { mode: 'event' | 'group' }) => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { useMetric: preferMetric } = useUnits()
  const unitsParam = searchParams.get('units')
  const useMetric  = unitsParam ? unitsParam === 'kilometers' : preferMetric
  const isGroup    = mode === 'group'

  const [data, setData]             = useState<ReplayData | null>(null)
  const [error, setError]           = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('runner'))
  const [mapMode, setMapMode]       = useState<MapMode>('follow')
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setData(null)
    setError(null)
    setSelectedId(searchParams.get('runner'))

    const load = async (): Promise<ReplayData | null> => {
      if (isGroup) {
        const group  = await groupsApi.getById(id)
        const tracks = await Promise.all(group.runners.map((r) => eventsApi.getLocations(r.eventId)))
        return {
          runners: group.runners.map((runner, i) => ({
            eventId:    runner.eventId,
            runnerName: runner.runnerName,
            isHost:     runner.isHost,
            color:      runnerColor(i),
            event:      runnerToEvent(runner, group),
            track:      buildTrack(tracks[i]),
          })),
        }
      }

      const event = await spectatorApi.getEventById(id)

      // Group races replay with everyone on the map, starting on this runner
      if (event.groupId) {
        const params = new URLSearchParams(searchParams)
        params.set('runner', event.id)
        navigate(`/groups/${event.groupId}/replay?${params.toString()}`, { replace: true })
        return null
      }

      const track = buildTrack(await eventsApi.getLocations(event.id))
      return {
        runners: [{ eventId: event.id, runnerName: '', isHost: true, color: C.volt, event, track }],
      }
    }

    load()
      .then((loaded) => {
        if (cancelled || !loaded) return
        // Only runners who actually got going have anything to replay
        const runners = loaded.runners.filter((r) => r.event.startedAt && r.track.points.length > 0)
        if (runners.length === 0) {
          setError("There's no tracking data to replay for this race.")
          return
        }
        setData({ ...loaded, runners })
      })
      .catch(() => {
        if (!cancelled) setError(isGroup ? 'Group race not found.' : 'Event not found.')
      })

    return () => { cancelled = true }
  }, [id, mode])

  const bounds = useMemo(() => data ? replayBounds(data.runners) : null, [data])
  const clock  = useReplayClock(bounds?.start ?? 0, bounds?.end ?? 0)

  // Everyone as they were at the current playback moment
  const frames: GroupRunnerState[] = useMemo(() => (data?.runners ?? []).map((runner) => {
    const location = sampleTrack(runner.track, runner.event, clock.time)
    const event    = eventAt(runner.event, clock.time, location)
    return {
      eventId:       runner.eventId,
      runnerName:    runner.runnerName,
      isHost:        runner.isHost,
      color:         runner.color,
      event,
      position:      location?.coordinates ?? null,
      stats:         location ? computeSpectatorStats(event, location, clock.time) : emptyStats(),
      history:       runner.track.points,
      historyLoaded: true,
    }
  }), [data, clock.time])

  const goBack = () => {
    // Back to wherever we came from, or the live view if this was opened directly
    if ((window.history.state?.idx ?? 0) > 0) { navigate(-1); return }
    const params = new URLSearchParams({ units: useMetric ? 'kilometers' : 'miles' })
    navigate(`/${isGroup ? 'groups' : 'events'}/${id}/watch?${params.toString()}`)
  }

  if (error) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.red, textAlign: 'center', maxWidth: 280, marginBottom: 16 }}>{error}</p>
        <button onClick={goBack} style={backBtn}>Go back</button>
      </div>
    )
  }

  const selected = frames.find((r) => r.eventId === selectedId) ?? frames[0]

  if (!data || !bounds || !selected) {
    return (
      <div style={centerStyle}>
        <p style={{ fontFamily: F.ui, color: C.textSecondary }}>Loading replay...</p>
      </div>
    )
  }

  const selectRunner = (eventId: string) => setSelectedId(eventId)

  return (
    <div style={{ height: '100dvh', position: 'relative', overflow: 'hidden', backgroundColor: C.base }}>

      <div style={{ position: 'absolute', inset: 0 }}>
        {/* Only the selected runner's course is drawn - groups can mix distances */}
        <RaceMap
          route={selected.event.route}
          runners={frames.map((r) => ({
            id:                r.eventId,
            position:          r.position,
            distanceFromStart: r.stats.distanceFromStart,
            status:            r.event.status,
            route:             r.event.route,
            ...(isGroup && {
              color:   r.color,
              label:   r.runnerName,
              initial: r.runnerName.slice(0, 1).toUpperCase(),
            }),
          }))}
          selectedId={selected.eventId}
          mapMode={mapMode}
          onMapModeChange={setMapMode}
          drawerOpen={drawerOpen}
          extraBottomPad={PLAYBACK_CONTROLS_HEIGHT + (isGroup ? RUNNER_SWITCHER_HEIGHT : 0)}
          trimTraversed={!isGroup}
          followLabel={isGroup ? `Follow ${selected.runnerName}` : undefined}
          onSelectRunner={isGroup ? selectRunner : undefined}
          followDurationMs={clock.playing ? REPLAY_FRAME_MS : undefined}
        />
      </div>

      <SpectatorTopBar
        title={selected.event.route.name}
        subtitle={isGroup ? `${frames.length} ${frames.length === 1 ? 'runner' : 'runners'}` : undefined}
        badge="replay"
        onBack={goBack}
      />

      {/* Keyed per runner so the finish delay starts fresh when switching */}
      <StatsDrawer
        key={selected.eventId}
        event={selected.event}
        stats={selected.stats}
        history={selected.history}
        nowMs={clock.time}
        connectionStatus="Connected"
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
        useMetric={useMetric}
        runnerName={isGroup ? selected.runnerName : undefined}
        footerText={`Replay · ${fmtDate(bounds.start)}`}
        controls={
          <PlaybackControls
            start={bounds.start}
            end={bounds.end}
            time={clock.time}
            playing={clock.playing}
            speed={clock.speed}
            onToggle={clock.toggle}
            onSeek={clock.seek}
            onSpeed={clock.setSpeed}
          />
        }
        header={isGroup ? (
          <RunnerSwitcher
            runners={frames}
            selectedId={selected.eventId}
            useMetric={useMetric}
            onSelect={selectRunner}
          />
        ) : undefined}
      />
    </div>
  )
}

const centerStyle: React.CSSProperties = {
  height: '100dvh', backgroundColor: C.base,
  display: 'flex', flexDirection: 'column',
  alignItems: 'center', justifyContent: 'center', padding: '0 24px',
}

const backBtn: React.CSSProperties = {
  padding: '11px 22px', borderRadius: 100,
  border: `1px solid ${C.hairline}`, background: C.elevated,
  color: C.textSecondary, fontFamily: F.ui, fontWeight: 600, fontSize: 14, cursor: 'pointer',
}
