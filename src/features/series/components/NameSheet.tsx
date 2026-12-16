import { useEffect, useRef, useState } from 'react'
import { C, F, screenPad } from '../../../shared/ds'
import { apiErrorMessage } from '../../../shared/utils/fetchClient'
import { hapticMedium } from '../../../shared/utils/haptics'

interface Props {
  title:        string
  initial?:     string
  confirmLabel: string
  onSave:       (name: string) => Promise<void>
  onClose:      () => void
}

// Bottom sheet for naming an event, new or existing
export const NameSheet = ({ title, initial = '', confirmLabel, onSave, onClose }: Props) => {
  const [name, setName]     = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus(); inputRef.current?.select() }, [])

  const canSave = !!name.trim() && name.trim() !== initial.trim() && !saving

  const save = async () => {
    if (!canSave) return
    hapticMedium()
    setSaving(true)
    setError(null)
    try {
      await onSave(name.trim())
    } catch (err) {
      setError(apiErrorMessage(err, "Couldn't save that. Try again."))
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
          width: '100%', maxWidth: 480, background: C.base, borderRadius: '20px 20px 0 0',
          border: `1px solid ${C.hairline}`, borderBottom: 'none', padding: `24px ${screenPad}px 32px`,
          display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box',
        }}
      >
        <p style={{ fontFamily: F.ui, fontSize: 16, fontWeight: 700, color: C.textPrimary, margin: 0 }}>{title}</p>
        <input
          ref={inputRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') save() }}
          placeholder="e.g. Akron Marathon"
          maxLength={120}
          style={{
            width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: 14,
            border: `1px solid ${name.trim() ? 'rgba(200,249,78,0.35)' : C.hairline}`, background: C.surface,
            outline: 'none', fontFamily: F.ui, fontSize: 16, color: C.textPrimary,
          }}
        />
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
            {saving ? 'Saving...' : confirmLabel}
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
