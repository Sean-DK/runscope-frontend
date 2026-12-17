import { useEffect, useRef, useState } from 'react'
import { C, F, screenPad } from '../../../shared/ds'
import { apiErrorMessage } from '../../../shared/utils/fetchClient'
import { hapticMedium } from '../../../shared/utils/haptics'
import { useUnits } from '../../../shared/hooks/useUnits'
import { EventType, SeriesFields } from '../types'
import { typeIsValid } from '../format'
import { EventTypePicker } from './EventTypePicker'

interface Props {
  title:        string
  initial?:     SeriesFields
  confirmLabel: string
  onSave:       (fields: SeriesFields) => Promise<void>
  onClose:      () => void
}

// Bottom sheet for an event's name and type, new or existing
export const EventSheet = ({ title, initial, confirmLabel, onSave, onClose }: Props) => {
  const { useMetric } = useUnits()
  const [name, setName]     = useState(initial?.name ?? '')
  const [type, setType]     = useState<EventType | null>(initial?.type ?? null)
  const [custom, setCustom] = useState<number | null>(initial?.customDistanceMeters ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Straight into typing a new event's name; an existing one opens on its type
  useEffect(() => { if (!initial) inputRef.current?.focus() }, [initial])

  const changed = !initial || name.trim() !== initial.name || type !== initial.type ||
    (type === 'Custom' && custom !== initial.customDistanceMeters)
  const canSave = !!name.trim() && typeIsValid(type, custom) && changed && !saving

  const save = async () => {
    if (!canSave || !type) return
    hapticMedium()
    setSaving(true)
    setError(null)
    try {
      await onSave({ name: name.trim(), type, customDistanceMeters: type === 'Custom' ? custom : null })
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
          width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', background: C.base, borderRadius: '20px 20px 0 0',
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
        <div>
          <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '4px 0 8px' }}>
            Type
          </p>
          <EventTypePicker
            type={type}
            customMeters={custom}
            useMetric={useMetric}
            onChange={(t, m) => { setType(t); setCustom(m) }}
          />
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
