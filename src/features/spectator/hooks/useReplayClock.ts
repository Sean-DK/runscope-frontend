import { useCallback, useEffect, useRef, useState } from 'react'
import { ReplaySpeed } from '../utils/replay'

// How often the replay redraws. Fast enough to look smooth on the map
// without re-rendering the whole page every animation frame.
export const REPLAY_FRAME_MS = 100

// A playback clock running from `start` to `end` (epoch ms) at a chosen speed
export const useReplayClock = (start: number, end: number) => {
  const [time, setTime]       = useState(start)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed]     = useState<ReplaySpeed>(1)

  const timeRef  = useRef(start)
  const speedRef = useRef<ReplaySpeed>(1)
  speedRef.current = speed

  const seek = useCallback((t: number) => {
    const clamped = Math.min(end, Math.max(start, t))
    timeRef.current = clamped
    setTime(clamped)
  }, [start, end])

  // New race loaded - back to the beginning
  useEffect(() => {
    setPlaying(false)
    seek(start)
  }, [start, end, seek])

  useEffect(() => {
    if (!playing) return

    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const next = Math.min(end, timeRef.current + (now - last) * speedRef.current)
      last = now
      timeRef.current = next
      setTime(next)
      if (next >= end) setPlaying(false)
    }, REPLAY_FRAME_MS)

    return () => clearInterval(timer)
  }, [playing, end])

  const play = useCallback(() => {
    // Replaying from the end starts over
    if (timeRef.current >= end) seek(start)
    setPlaying(true)
  }, [start, end, seek])

  const pause  = useCallback(() => setPlaying(false), [])
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, play, pause])

  return { time, playing, speed, setSpeed, play, pause, toggle, seek }
}
