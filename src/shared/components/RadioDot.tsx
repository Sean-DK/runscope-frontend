import { C } from '../ds'

export const RadioDot = ({ on }: { on: boolean }) => (
  <div style={{
    width:          20,
    height:         20,
    borderRadius:   '50%',
    border:         `2px solid ${on ? C.volt : C.textTertiary}`,
    display:        'flex',
    alignItems:     'center',
    justifyContent: 'center',
    flexShrink:     0,
    transition:     'border-color .15s',
  }}>
    {on && <div style={{ width: 10, height: 10, borderRadius: '50%', background: C.volt }} />}
  </div>
)
