import { useEffect, useState } from 'react'
import { C, F } from '../../../shared/ds'
import { hapticLight } from '../../../shared/utils/haptics'
import { EVENT_TYPES, EventType } from '../types'
import { KM, MILE } from '../../spectator/utils/splits'

interface Props {
  type:         EventType | null
  customMeters: number | null
  useMetric:    boolean
  onChange:     (type: EventType, customMeters: number | null) => void
}

// What kind of race an event is. Gold splits compare against every earlier
// run of the same type; a Custom event also needs its distance.
export const EventTypePicker = ({ type, customMeters, useMetric, onChange }: Props) => {
  const unit = useMetric ? KM : MILE
  const [customText, setCustomText] = useState(customMeters ? String(Number((customMeters / unit).toFixed(2))) : '')

  // Keeps the box in step if the distance is set from outside
  useEffect(() => {
    if (customMeters && Math.abs(Number(customText) * unit - customMeters) > 1) setCustomText(String(Number((customMeters / unit).toFixed(2))))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customMeters, unit])

  const metersFrom = (text: string) => (Number(text) > 0 ? Number(text) * unit : null)

  return (
    <div>
      <div role="radiogroup" aria-label="Event type" style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        {EVENT_TYPES.map((t) => {
          const on = t.value === type
          return (
            <button
              key={t.value}
              role="radio"
              aria-checked={on}
              onClick={() => {
                if (on) return
                hapticLight()
                onChange(t.value, t.value === 'Custom' ? metersFrom(customText) : null)
              }}
              style={{
                padding: '8px 13px', borderRadius: 100, cursor: 'pointer',
                border: `1px solid ${on ? 'rgba(200,249,78,0.35)' : C.hairline}`,
                background: on ? C.voltSoft : C.elevated, color: on ? C.volt : C.textPrimary,
                fontFamily: F.ui, fontSize: 13, fontWeight: 700,
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {type === 'Custom' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <input
            value={customText}
            onChange={(e) => {
              const text = e.target.value.replace(/[^\d.]/g, '')
              setCustomText(text)
              onChange('Custom', metersFrom(text))
            }}
            inputMode="decimal"
            placeholder="Race distance"
            aria-label="Race distance"
            style={{
              flex: 1, boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12,
              border: `1px solid ${customMeters ? 'rgba(200,249,78,0.35)' : C.hairline}`, background: C.elevated,
              outline: 'none', fontFamily: F.ui, fontSize: 15, color: C.textPrimary,
            }}
          />
          <span style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textSecondary }}>{useMetric ? 'km' : 'mi'}</span>
        </div>
      )}

      <p style={{ fontFamily: F.ui, fontSize: 12, color: C.textTertiary, margin: '8px 0 0', lineHeight: 1.45 }}>
        {type === 'Training'
          ? "Training runs don't get gold splits."
          : type === 'Custom'
          ? 'Gold splits compare against your other custom events of about this distance.'
          : 'Gold splits compare against every earlier run of this type, whatever the event.'}
      </p>
    </div>
  )
}
