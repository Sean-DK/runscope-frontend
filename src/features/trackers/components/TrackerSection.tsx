import { useCallback, useEffect, useState } from 'react'
import { C, F } from '../../../shared/ds'
import { ConfirmModal } from '../../../shared/components/ConfirmModal'
import { apiErrorMessage } from '../../../shared/utils/fetchClient'
import { hapticLight, hapticMedium } from '../../../shared/utils/haptics'
import { trackersApi } from '../api'
import { ago } from '../format'
import { Tracker } from '../types'
import { LinkTrackerSheet } from './LinkTrackerSheet'

const eyebrow: React.CSSProperties = {
  fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 8px',
}

const STATUS = {
  Linked:  { label: 'Linked',        color: C.volt,  bg: 'rgba(200,249,78,0.13)' },
  Pending: { label: 'Confirming',    color: C.amber, bg: 'rgba(255,182,39,0.13)' },
  Failed:  { label: 'Not confirmed', color: C.red,   bg: 'rgba(255,82,71,0.12)' },
} as const

// What the runner needs to know about where linking has got to, or how the tracker's doing
const detailFor = (t: Tracker, now: number): string => {
  if (t.status === 'Failed') return "The tracker didn't accept that password."
  if (t.status === 'Pending') {
    return t.waitingForTracker
      ? "Waiting for the tracker to check in. Turn it on if it's off: it's confirmed the next time it connects."
      : 'Checking the password with the tracker...'
  }
  const parts = [t.connected ? 'Connected' : t.lastSeenAt ? `Last seen ${ago(t.lastSeenAt, now)}` : 'Not seen yet']
  if (t.batteryPercent !== null) parts.push(`battery ${t.batteryPercent}%`)
  if (t.lastFixAt) parts.push(`last fix ${ago(t.lastFixAt, now)}`)
  return parts.join(' · ')
}

// The You page's GPS tracker section: link one, see how it's doing, unlink it
export const TrackerSection = () => {
  const [tracker, setTracker]     = useState<Tracker | null | undefined>(undefined)
  const [sheet, setSheet]         = useState<'link' | 'retry' | null>(null)
  const [unlinking, setUnlinking] = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [now, setNow]             = useState(() => Date.now())

  const load = useCallback(() => {
    trackersApi.mine().then((t) => { setTracker(t); setNow(Date.now()) }).catch(() => setTracker((t) => t ?? null))
  }, [])

  useEffect(load, [load])

  // Watch for it being confirmed; otherwise keep "last seen" fresh
  const pending = tracker?.status === 'Pending'
  useEffect(() => {
    if (!tracker) return
    const timer = setInterval(load, pending ? 4000 : 30000)
    return () => clearInterval(timer)
  }, [tracker, pending, load])

  const unlink = async () => {
    hapticMedium()
    setError(null)
    try {
      await trackersApi.unlink()
      setTracker(null)
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't unlink the tracker. Try again."))
    } finally {
      setUnlinking(false)
    }
  }

  if (tracker === undefined) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <p style={eyebrow}>GPS Tracker</p>

      {tracker === null ? (
        <button
          onClick={() => { hapticLight(); setSheet('link') }}
          style={{
            display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '14px 16px', borderRadius: 14,
            border: `1px solid ${C.hairline}`, background: C.surface, cursor: 'pointer', textAlign: 'left',
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontFamily: F.ui, fontSize: 15, fontWeight: 500, color: C.textPrimary, margin: 0 }}>Link a tracker</p>
            <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textTertiary, margin: '3px 0 0', lineHeight: 1.4 }}>
              Run without your phone: a small GPS tracker can broadcast your runs instead.
            </p>
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.textTertiary} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      ) : (
        <div style={{ padding: '14px 16px', borderRadius: 14, border: `1px solid ${C.hairline}`, background: C.surface, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontFamily: F.ui, fontSize: 15, fontWeight: 500, color: C.textPrimary, margin: 0 }}>Tracker</p>
              <p style={{ fontFamily: F.mono, fontSize: 12.5, color: C.textTertiary, margin: '3px 0 0' }}>IMEI {tracker.imei}</p>
            </div>
            <span style={{
              flexShrink: 0, padding: '4px 10px', borderRadius: 100, fontFamily: F.ui, fontSize: 12, fontWeight: 700,
              color: STATUS[tracker.status].color, background: STATUS[tracker.status].bg,
            }}>
              {STATUS[tracker.status].label}
            </span>
          </div>
          <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0, lineHeight: 1.45 }}>
            {detailFor(tracker, now)}
          </p>
          <div style={{ display: 'flex', gap: 16 }}>
            {tracker.status === 'Failed' && (
              <button
                onClick={() => { hapticLight(); setSheet('retry') }}
                style={{ padding: 0, border: 'none', background: 'none', color: C.volt, fontFamily: F.ui, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                Try the password again
              </button>
            )}
            <button
              onClick={() => { hapticLight(); setUnlinking(true) }}
              style={{ padding: 0, border: 'none', background: 'none', color: C.red, fontFamily: F.ui, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
            >
              {tracker.status === 'Linked' ? 'Unlink' : 'Cancel linking'}
            </button>
          </div>
          {error && <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, margin: 0 }}>{error}</p>}
        </div>
      )}

      {sheet && (
        <LinkTrackerSheet
          retryImei={sheet === 'retry' ? tracker?.imei : undefined}
          onClose={() => setSheet(null)}
          onSave={async (imei, password) => {
            setTracker(sheet === 'retry' ? await trackersApi.retry(password) : await trackersApi.link(imei, password))
            setSheet(null)
          }}
        />
      )}

      {unlinking && tracker && (
        <ConfirmModal
          title={tracker.status === 'Linked' ? 'Unlink this tracker?' : 'Stop linking this tracker?'}
          message="Your runs will be tracked with your phone until you link one again."
          confirmLabel={tracker.status === 'Linked' ? 'Unlink' : 'Stop linking'}
          destructive
          onConfirm={unlink}
          onCancel={() => setUnlinking(false)}
        />
      )}
    </div>
  )
}
