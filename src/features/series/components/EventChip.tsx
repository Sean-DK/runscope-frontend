import { C, F } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'

// Which event a run is filed under, with a quick way to refile it
export const EventChip = ({ name, onMove }: { name: string; onMove: () => void }) => (
  <div style={{
    display:      'inline-flex',
    alignItems:   'center',
    gap:          10,
    maxWidth:     '100%',
    marginTop:    12,
    padding:      '5px 5px 5px 12px',
    borderRadius: 100,
    background:   C.surface,
    border:       `1px solid ${C.hairline}`,
    boxSizing:    'border-box',
  }}>
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={C.textSecondary} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M4 22V4a1 1 0 0 1 1-1h12l-2 4 2 4H5" />
    </svg>
    <span style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 600, color: C.textPrimary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
      {name}
    </span>
    <button
      onClick={() => { hapticLight(); onMove() }}
      style={{
        flexShrink:   0,
        padding:      '5px 11px',
        borderRadius: 100,
        border:       'none',
        background:   C.voltSoft,
        color:        C.volt,
        fontFamily:   F.ui,
        fontSize:     12,
        fontWeight:   700,
        cursor:       'pointer',
      }}
    >
      Move
    </button>
  </div>
)
