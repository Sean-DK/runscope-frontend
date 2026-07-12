import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { C, F, screenPad } from '../shared/ds'

const options = [
  { label: 'Impact — Light',   action: () => Haptics.impact({ style: ImpactStyle.Light }) },
  { label: 'Impact — Medium',  action: () => Haptics.impact({ style: ImpactStyle.Medium }) },
  { label: 'Impact — Heavy',   action: () => Haptics.impact({ style: ImpactStyle.Heavy }) },
  { label: 'Vibrate (default)', action: () => Haptics.vibrate() },
  { label: 'Vibrate — 500ms',   action: () => Haptics.vibrate({ duration: 500 }) },
  { label: 'Selection Start',   action: () => Haptics.selectionStart() },
  { label: 'Selection Changed', action: () => Haptics.selectionChanged() },
  { label: 'Selection End',     action: () => Haptics.selectionEnd() },
  { label: 'Notification — Success', action: () => Haptics.notification({ type: NotificationType.Success }) },
  { label: 'Notification — Warning', action: () => Haptics.notification({ type: NotificationType.Warning }) },
  { label: 'Notification — Error',   action: () => Haptics.notification({ type: NotificationType.Error }) },
  {
    label: 'Custom pattern (double-tap feel)',
    action: async () => {
      await Haptics.impact({ style: ImpactStyle.Heavy })
      await new Promise((r) => setTimeout(r, 150))
      await Haptics.impact({ style: ImpactStyle.Heavy })
    },
  },
  {
    label: 'Custom pattern (triple pulse)',
    action: async () => {
      await Haptics.impact({ style: ImpactStyle.Medium })
      await new Promise((r) => setTimeout(r, 100))
      await Haptics.impact({ style: ImpactStyle.Medium })
      await new Promise((r) => setTimeout(r, 100))
      await Haptics.impact({ style: ImpactStyle.Medium })
    },
  },
]

export const HapticsTestPage = () => (
  <div style={{
    flex:            1,
    display:         'flex',
    flexDirection:   'column',
    backgroundColor: C.base,
    padding:         `24px ${screenPad}px`,
    gap:             10,
    overflowY:       'auto',
  }}>
    <h1 style={{ fontFamily: F.display, fontSize: 22, fontWeight: 700, color: C.textPrimary, margin: '0 0 8px' }}>
      Haptics Test
    </h1>

    {options.map(({ label, action }) => (
      <button
        key={label}
        onClick={action}
        style={{
          padding:      '14px 16px',
          borderRadius: 14,
          border:       `1px solid ${C.hairline}`,
          background:   C.elevated,
          color:        C.textPrimary,
          fontFamily:   F.ui,
          fontSize:     14,
          fontWeight:   600,
          cursor:       'pointer',
          textAlign:    'left',
        }}
      >
        {label}
      </button>
    ))}
  </div>
)