import { CSSProperties } from 'react'
import { C, F } from '../ds'
import { hapticLight } from '../utils/haptics'

// Two or more tabs in a pill, the selected one lit in volt
export const PillTabs = <T extends string>({
  tabs,
  tab,
  onChange,
  style,
}: {
  tabs:     { value: T; label: string }[]
  tab:      T
  onChange: (tab: T) => void
  style?:   CSSProperties
}) => (
  <div
    onClick={(e) => e.stopPropagation()}
    role="tablist"
    style={{
      display:      'flex',
      gap:          4,
      padding:      3,
      borderRadius: 100,
      background:   C.surface,
      border:       `1px solid ${C.hairline}`,
      cursor:       'default',
      ...style,
    }}
  >
    {tabs.map((t) => {
      const selected = t.value === tab
      return (
        <button
          key={t.value}
          role="tab"
          aria-selected={selected}
          onClick={() => {
            if (selected) return
            hapticLight()
            onChange(t.value)
          }}
          style={{
            flex:         1,
            padding:      '7px 0',
            borderRadius: 100,
            border:       'none',
            background:   selected ? C.voltSoft : 'transparent',
            color:        selected ? C.volt : C.textSecondary,
            fontFamily:   F.ui,
            fontSize:     13,
            fontWeight:   700,
            cursor:       'pointer',
            transition:   'background .15s, color .15s',
          }}
        >
          {t.label}
        </button>
      )
    })}
  </div>
)
