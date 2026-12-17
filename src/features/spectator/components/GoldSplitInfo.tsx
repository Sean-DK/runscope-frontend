import { createPortal } from 'react-dom'
import { C, F, screenPad } from '../../../shared/ds'
import { eventTypeLabel, fmtDistance, fmtDuration } from '../../series/format'
import { SplitRecords } from '../../series/types'
import { Split } from '../utils/splits'
import { GOLD_INK } from './SplitsList'

// "This is the fastest Sean has ever run a mile in any 5K event." A gold that
// a later split in the same run has since beaten was the fastest at the time,
// so it says so.
export const goldSplitMessage = (
  split: Split,
  golds: Set<number>,
  records: SplitRecords | null,
  useMetric: boolean,
): string => {
  const who  = records?.runnerFirstName || 'this runner'
  const unit = useMetric ? 'kilometer' : 'mile'
  const type = records?.eventType
  const kind = !type ? 'race like this one'
    : type === 'Custom' && records?.customDistanceMeters ? `${fmtDistance(records.customDistanceMeters, useMetric)} event`
    : `${eventTypeLabel(type, null, useMetric)} event`
  const beatenAt = [...golds].filter((i) => i > split.index).sort((a, b) => a - b)[0]

  return beatenAt === undefined
    ? `This is the fastest ${who} has ever run a ${unit} in any ${kind}.`
    : `This was the fastest ${who} had ever run a ${unit} in any ${kind}, until ${unit} ${beatenAt} beat it.`
}

interface Props {
  split:     Split
  message:   string
  useMetric: boolean
  onClose:   () => void
}

// What a gold split means, for spectators who haven't seen one before.
// Portalled out so the drawer it's opened from can't trap or clip it.
export const GoldSplitInfo = ({ split, message, useMetric, onClose }: Props) => createPortal(
  <div
    role="dialog"
    aria-label="Gold split"
    onClick={(e) => { e.stopPropagation(); onClose() }}
    style={{
      position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.6)',
      display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
    }}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        width: '100%', maxWidth: 480, background: C.base, borderRadius: '20px 20px 0 0',
        border: `1px solid ${C.hairline}`, borderBottom: 'none',
        padding: `28px ${screenPad}px 36px`, display: 'flex', flexDirection: 'column', gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {/* The same metal as the row that was tapped */}
        <div className="rs-gold" style={{ width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={GOLD_INK} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="9" r="6" />
            <polyline points="8.5 14 7 22 12 19 17 22 15.5 14" />
          </svg>
        </div>
        <div>
          <p style={{ fontFamily: F.ui, fontSize: 16, fontWeight: 700, color: C.textPrimary, margin: 0 }}>
            Gold split
          </p>
          <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textTertiary, margin: '2px 0 0' }}>
            {useMetric ? 'Kilometer' : 'Mile'} {split.index} · {fmtDuration(split.seconds)}
          </p>
        </div>
      </div>

      <p style={{ fontFamily: F.ui, fontSize: 14, color: C.textSecondary, margin: 0, lineHeight: 1.55 }}>
        {message}
      </p>

      <button
        onClick={onClose}
        style={{
          padding: '15px', borderRadius: 14, border: 'none', background: C.volt, color: C.base,
          fontFamily: F.ui, fontSize: 15, fontWeight: 700, cursor: 'pointer',
        }}
      >
        Got it
      </button>
    </div>
  </div>,
  document.body,
)
