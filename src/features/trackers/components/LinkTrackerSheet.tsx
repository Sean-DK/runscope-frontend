import { useEffect, useRef, useState } from 'react'
import { C, F, screenPad } from '../../../shared/ds'
import { apiErrorMessage } from '../../../shared/utils/fetchClient'
import { hapticMedium } from '../../../shared/utils/haptics'
import { cleanImei, isImei } from '../format'

interface Props {
  // Retrying a link only needs the password again
  retryImei?: string
  onSave:     (imei: string, password: string) => Promise<void>
  onClose:    () => void
}

const field = (good: boolean): React.CSSProperties => ({
  width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: 14,
  border: `1px solid ${good ? 'rgba(200,249,78,0.35)' : C.hairline}`, background: C.surface,
  outline: 'none', fontFamily: F.ui, fontSize: 16, color: C.textPrimary,
})

const label: React.CSSProperties = {
  fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '4px 0 8px',
}

// Bottom sheet for linking a GPS tracker by its IMEI and command password
export const LinkTrackerSheet = ({ retryImei, onSave, onClose }: Props) => {
  const [imei, setImei]         = useState(retryImei ?? '')
  const [password, setPassword] = useState('')
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const firstRef = useRef<HTMLInputElement>(null)
  const passRef  = useRef<HTMLInputElement>(null)

  useEffect(() => { (retryImei ? passRef : firstRef).current?.focus() }, [retryImei])

  const imeiOk  = isImei(imei)
  const typedImei = cleanImei(imei).length === 15
  const canSave = imeiOk && !!password && !saving

  const save = async () => {
    if (!canSave) return
    hapticMedium()
    setSaving(true)
    setError(null)
    try {
      await onSave(cleanImei(imei), password)
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't link that tracker. Try again."))
      setSaving(false)
    }
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', background: C.base, borderRadius: '20px 20px 0 0',
          border: `1px solid ${C.hairline}`, borderBottom: 'none', padding: `24px ${screenPad}px 32px`,
          display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box',
        }}
      >
        <div>
          <p style={{ fontFamily: F.ui, fontSize: 16, fontWeight: 700, color: C.textPrimary, margin: 0 }}>
            {retryImei ? 'Try the password again' : 'Link a tracker'}
          </p>
          <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: '4px 0 0', lineHeight: 1.5 }}>
            {retryImei
              ? "The tracker didn't accept the last password. Check it and try again."
              : 'Track your runs with a GPS tracker instead of your phone.'}
          </p>
        </div>

        {!retryImei && (
          <div>
            <p style={label}>IMEI</p>
            <input
              ref={firstRef}
              value={imei}
              onChange={(e) => setImei(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              aria-label="IMEI"
              placeholder="15 digits from the tracker's label"
              maxLength={24}
              style={field(imeiOk)}
            />
            {typedImei && !imeiOk && (
              <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.amber, margin: '6px 0 0' }}>
                That number doesn't check out. Look again at the label.
              </p>
            )}
          </div>
        )}

        <div>
          <p style={label}>Password</p>
          <input
            ref={passRef}
            value={password}
            onChange={(e) => setPassword(e.target.value.replace(/\s/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter') save() }}
            type="password"
            autoComplete="off"
            aria-label="Tracker password"
            placeholder="The password set on the tracker"
            maxLength={20}
            style={field(!!password)}
          />
          <p style={{ fontFamily: F.ui, fontSize: 12.5, color: C.textTertiary, margin: '6px 0 0', lineHeight: 1.45 }}>
            Proves the tracker is yours: it's linked once it accepts a test command with this password.
          </p>
        </div>

        {error && <p style={{ fontFamily: F.ui, fontSize: 13, color: C.red, margin: 0, textAlign: 'center' }}>{error}</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            onClick={save}
            disabled={!canSave}
            style={{
              padding: '15px', borderRadius: 14, border: 'none',
              background: canSave ? C.volt : C.elevated, color: canSave ? C.base : C.textTertiary,
              fontFamily: F.ui, fontSize: 15, fontWeight: 700, cursor: canSave ? 'pointer' : 'default',
            }}
          >
            {saving ? 'Linking...' : retryImei ? 'Try again' : 'Link tracker'}
          </button>
          <button
            onClick={onClose}
            style={{ padding: '12px', borderRadius: 14, border: 'none', background: 'none', color: C.textTertiary, fontFamily: F.ui, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
