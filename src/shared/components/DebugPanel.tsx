import { useDebugStore } from '../utils/debugLog'
import { C, F } from '../ds'

interface DebugPanelProps {
  liveState: Record<string, string | number | boolean | null>
  onClose:   () => void
}

export const DebugPanel = ({ liveState, onClose }: DebugPanelProps) => {
  const { logs, clearLogs } = useDebugStore()

  return (
    <div style={{
      position:       'fixed',
      inset:          0,
      zIndex:         999,
      background:     'rgba(0,0,0,0.95)',
      display:        'flex',
      flexDirection:  'column',
      fontFamily:     'monospace',
    }}>
      {/* Header */}
      <div style={{
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'space-between',
        padding:        '12px 16px',
        borderBottom:   `1px solid ${C.hairline}`,
        flexShrink:     0,
      }}>
        <span style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 700, color: C.volt }}>
          DEBUG PANEL
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={clearLogs}
            style={{
              padding:      '6px 12px',
              borderRadius: 8,
              border:       `1px solid ${C.hairline}`,
              background:   C.elevated,
              color:        C.textSecondary,
              fontFamily:   F.ui,
              fontSize:     12,
              cursor:       'pointer',
            }}
          >
            Clear
          </button>
          <button
            onClick={onClose}
            style={{
              padding:      '6px 12px',
              borderRadius: 8,
              border:       `1px solid ${C.hairline}`,
              background:   C.elevated,
              color:        C.textSecondary,
              fontFamily:   F.ui,
              fontSize:     12,
              cursor:       'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* Live state */}
      <div style={{
        padding:      '10px 16px',
        borderBottom: `1px solid ${C.hairline}`,
        flexShrink:   0,
        maxHeight:    '35%',
        overflowY:    'auto',
      }}>
        <p style={{ fontSize: 11, color: C.textTertiary, margin: '0 0 6px', fontWeight: 700, letterSpacing: '.08em' }}>
          LIVE STATE
        </p>
        {Object.entries(liveState).map(([key, value]) => (
          <div key={key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.textSecondary, padding: '2px 0' }}>
            <span style={{ color: C.textTertiary }}>{key}</span>
            <span style={{ color: C.volt, fontVariantNumeric: 'tabular-nums' }}>
              {value === null ? 'null' : String(value)}
            </span>
          </div>
        ))}
      </div>

      {/* Log feed */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px' }}>
        <p style={{ fontSize: 11, color: C.textTertiary, margin: '0 0 6px', fontWeight: 700, letterSpacing: '.08em' }}>
          LOG ({logs.length})
        </p>
        {logs.length === 0 ? (
          <p style={{ fontSize: 11, color: C.textTertiary }}>No log entries yet</p>
        ) : (
          logs.slice().reverse().map((entry, i) => (
            <div key={i} style={{ fontSize: 10, color: C.textSecondary, padding: '4px 0', borderBottom: `1px solid ${C.hairline}` }}>
              <div style={{ color: C.textTertiary, fontSize: 9 }}>
                {new Date(entry.timestamp).toLocaleTimeString('en-US', { hour12: false })}
              </div>
              <div style={{ wordBreak: 'break-word' }}>{entry.message}</div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}