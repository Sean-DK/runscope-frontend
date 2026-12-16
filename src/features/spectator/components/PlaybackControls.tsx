import { C, F } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'
import { REPLAY_SPEEDS, ReplaySpeed } from '../utils/replay'

// Height the controls add to the drawer - the map uses it to keep the
// followed runner clear of the drawer
export const PLAYBACK_CONTROLS_HEIGHT = 104

const fmtClock = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h   = Math.floor(total / 3600)
  const m   = Math.floor((total % 3600) / 60)
  const s   = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

interface PlaybackControlsProps {
  start:    number   // epoch ms
  end:      number
  time:     number
  playing:  boolean
  speed:    ReplaySpeed
  onToggle: () => void
  onSeek:   (time: number) => void
  onSpeed:  (speed: ReplaySpeed) => void
}

export const PlaybackControls = ({ start, end, time, playing, speed, onToggle, onSeek, onSpeed }: PlaybackControlsProps) => {
  const duration = end - start
  const pct      = duration > 0 ? ((time - start) / duration) * 100 : 0

  return (
    // Sits inside the tappable drawer header - keep taps here from toggling it
    <div onClick={(e) => e.stopPropagation()} style={{ marginBottom: 14, cursor: 'default' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <button
          onClick={() => {
            hapticLight()
            onToggle()
          }}
          aria-label={playing ? 'Pause' : 'Play'}
          style={{
            width:          44,
            height:         44,
            borderRadius:   '50%',
            border:         'none',
            background:     C.volt,
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'center',
            flexShrink:     0,
            cursor:         'pointer',
            padding:        0,
          }}
        >
          {playing ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill={C.base}>
              <rect x="5" y="4" width="5" height="16" rx="1.5" />
              <rect x="14" y="4" width="5" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill={C.base} style={{ marginLeft: 2 }}>
              <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />
            </svg>
          )}
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <input
            type="range"
            className="rs-scrubber"
            aria-label="Replay position"
            min={0}
            // Whole seconds, rounded up so dragging all the way reaches the very end
            max={Math.max(1000, Math.ceil(duration / 1000) * 1000)}
            step={1000}
            value={time - start}
            onChange={(e) => onSeek(start + Number(e.target.value))}
            style={{ '--pct': `${pct}%` } as React.CSSProperties}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
            <span style={{ fontFamily: F.display, fontSize: 12, fontWeight: 600, color: C.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
              {fmtClock(time - start)}
            </span>
            <span style={{ fontFamily: F.display, fontSize: 12, fontWeight: 600, color: C.textTertiary, fontVariantNumeric: 'tabular-nums' }}>
              {fmtClock(duration)}
            </span>
          </div>
        </div>
      </div>

      {/* Speed picker */}
      <div style={{
        display:      'flex',
        gap:          4,
        marginTop:    12,
        padding:      3,
        borderRadius: 100,
        background:   C.surface,
        border:       `1px solid ${C.hairline}`,
      }}>
        {REPLAY_SPEEDS.map((s) => {
          const selected = s === speed
          return (
            <button
              key={s}
              onClick={() => {
                if (selected) return
                hapticLight()
                onSpeed(s)
              }}
              style={{
                flex:         1,
                padding:      '6px 0',
                borderRadius: 100,
                border:       'none',
                background:   selected ? C.voltSoft : 'transparent',
                color:        selected ? C.volt : C.textSecondary,
                fontFamily:   F.display,
                fontSize:     13,
                fontWeight:   700,
                cursor:       'pointer',
                transition:   'background .15s, color .15s',
              }}
            >
              {s}x
            </button>
          )
        })}
      </div>
    </div>
  )
}
