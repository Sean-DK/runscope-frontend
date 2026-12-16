import { Marker } from 'react-map-gl/mapbox'
import { EventStatus } from '../../events/types'
import { C, F } from '../../../shared/ds'

interface RacerMarkerProps {
  coordinates: [number, number]
  status:      EventStatus
  color?:      string
  label?:      string        // group races: runner name shown above the selected marker
  initial?:    string        // group races: letter shown inside the dot
  isSelected?: boolean
  onClick?:    () => void
}

export const RacerMarker = ({
  coordinates,
  status,
  color = C.volt,
  label,
  initial,
  isSelected = true,
  onClick,
}: RacerMarkerProps) => {
  const size = isSelected ? 20 : 18

  return (
    <Marker
      longitude={coordinates[0]}
      latitude={coordinates[1]}
      style={{ zIndex: isSelected ? 2 : 1, cursor: onClick ? 'pointer' : undefined }}
      onClick={(e) => {
        if (!onClick) return
        e.originalEvent.stopPropagation()
        onClick()
      }}
    >
      <div style={{ position: 'relative', width: size, height: size }}>
        {/* Name tag above the selected runner */}
        {label && isSelected && (
          <div style={{
            position:       'absolute',
            bottom:         size + 10,
            left:           '50%',
            transform:      'translateX(-50%)',
            padding:        '3px 8px',
            borderRadius:   100,
            background:     'rgba(10,11,13,.85)',
            border:         `1px solid ${color}`,
            fontFamily:     F.ui,
            fontSize:       11,
            fontWeight:     700,
            color:          C.textPrimary,
            whiteSpace:     'nowrap',
            pointerEvents:  'none',
          }}>
            {label}
          </div>
        )}
        {/* Pulsing ring - only on the runner being followed */}
        {isSelected && (
          <div style={{
            position: 'absolute',
            inset: -6,
            borderRadius: '50%',
            backgroundColor: `${color}33`,
            animation: status === 'Active' ? 'racerPulse .5s ease-out infinite' : 'racerPulse 2s ease-out infinite',
          }} />
        )}
        {/* Solid dot */}
        <div style={{
          width: size,
          height: size,
          borderRadius: '50%',
          backgroundColor: color,
          border: '3px solid #0C0E12',
          boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
          position: 'relative',
          zIndex: 1,
          opacity: isSelected ? 1 : 0.85,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: F.display,
          fontSize: 9,
          fontWeight: 700,
          color: C.base,
          lineHeight: 1,
          boxSizing: 'border-box',
        }}>
          {!isSelected && initial}
        </div>
      </div>
    </Marker>
  )
}
