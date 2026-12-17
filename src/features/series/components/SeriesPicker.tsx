import React, { useEffect, useRef } from 'react'
import { C, F } from '../../../shared/ds'
import { RadioDot } from '../../../shared/components/RadioDot'
import { hapticLight } from '../../../shared/utils/haptics'
import { useUnits } from '../../../shared/hooks/useUnits'
import { SeriesChoice, SeriesSummary } from '../types'
import { eventTypeLabel, fmtDuration, sameName } from '../format'
import { EventTypePicker } from './EventTypePicker'

interface Props {
  series:      SeriesSummary[] | null
  choice:      SeriesChoice | null
  onChange:    (choice: SeriesChoice) => void
  // Filled into the new event's name the first time it's picked
  suggestName?: string
  // The event the run is already in, labelled as such
  currentId?:  string
  maxHeight?:  number
}

// One of the runner's events, or a new one named and typed on the spot
export const SeriesPicker = ({ series, choice, onChange, suggestName = '', currentId, maxHeight = 300 }: Props) => {
  const { useMetric } = useUnits()
  const inputRef = useRef<HTMLInputElement>(null)
  const newChoice = choice && choice.seriesId === undefined ? choice : null
  const isNew     = !!newChoice
  // A new name that's already one of theirs goes into that event (the server
  // does the same), so it takes that event's type
  const sameAs    = newChoice ? series?.find((s) => sameName(s.name, newChoice.newSeriesName)) ?? null : null

  const setNew = (name: string, type = newChoice?.newSeriesType ?? null, custom = newChoice?.newSeriesCustomDistanceMeters ?? null) => {
    const match = series?.find((s) => sameName(s.name, name))
    onChange(match
      ? { newSeriesName: name, newSeriesType: match.type, newSeriesCustomDistanceMeters: match.customDistanceMeters }
      : { newSeriesName: name, newSeriesType: type, newSeriesCustomDistanceMeters: custom })
  }

  // Straight into typing when "New event" is picked
  useEffect(() => {
    if (isNew) inputRef.current?.focus()
  }, [isNew])

  if (series === null) {
    return <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textSecondary, margin: 0, textAlign: 'center' }}>Loading your events...</p>
  }

  const row = (i: number): React.CSSProperties => ({
    display:    'flex',
    alignItems: 'center',
    gap:        12,
    width:      '100%',
    padding:    '13px 16px',
    border:     'none',
    borderTop:  i === 0 ? 'none' : `1px solid ${C.hairline}`,
    background: 'transparent',
    cursor:     'pointer',
    textAlign:  'left',
  })

  return (
    <div style={{ background: C.surface, border: `1px solid ${C.hairline}`, borderRadius: 16, maxHeight, overflowY: 'auto' }}>
      {series.map((s, i) => {
        const on = choice?.seriesId === s.id
        return (
          <button
            key={s.id}
            role="radio"
            aria-checked={on}
            onClick={() => {
              if (on) return
              hapticLight()
              onChange({ seriesId: s.id })
            }}
            style={row(i)}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {s.name}
              </div>
              <div style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, marginTop: 2 }}>
                {eventTypeLabel(s.type, s.customDistanceMeters, useMetric)} · {s.id === currentId
                  ? 'Current event'
                  : `${s.runCount} ${s.runCount === 1 ? 'run' : 'runs'}${s.bestSeconds !== null ? ` · best ${fmtDuration(s.bestSeconds)}` : ''}`}
              </div>
            </div>
            <RadioDot on={on} />
          </button>
        )
      })}

      {/* New event, named right here */}
      <div style={{ borderTop: series.length === 0 ? 'none' : `1px solid ${C.hairline}` }}>
        <button
          role="radio"
          aria-checked={isNew}
          onClick={() => {
            if (isNew) return
            hapticLight()
            setNew(suggestName, null, null)
          }}
          style={row(0)}
        >
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.volt} strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 600, color: C.textPrimary }}>New event</span>
          </div>
          <RadioDot on={isNew} />
        </button>
        {isNew && (
          <div style={{ padding: '0 16px 14px' }}>
            <input
              ref={inputRef}
              value={newChoice?.newSeriesName ?? ''}
              onChange={(e) => setNew(e.target.value)}
              placeholder="e.g. Akron Marathon"
              maxLength={120}
              style={{
                width:        '100%',
                boxSizing:    'border-box',
                padding:      '12px 14px',
                borderRadius: 12,
                border:       `1px solid ${newChoice?.newSeriesName.trim() ? 'rgba(200,249,78,0.35)' : C.hairline}`,
                background:   C.elevated,
                outline:      'none',
                fontFamily:   F.ui,
                fontSize:     15,
                color:        C.textPrimary,
              }}
            />
            {sameAs ? (
              <p style={{ fontFamily: F.ui, fontSize: 12, color: C.textSecondary, margin: '8px 0 0', lineHeight: 1.45 }}>
                You already have an event called {sameAs.name}, so this run will go there.
              </p>
            ) : (
              <div style={{ marginTop: 14 }}>
                <p style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.textTertiary, margin: '0 0 8px' }}>
                  Type
                </p>
                <EventTypePicker
                  type={newChoice?.newSeriesType ?? null}
                  customMeters={newChoice?.newSeriesCustomDistanceMeters ?? null}
                  useMetric={useMetric}
                  onChange={(type, custom) => setNew(newChoice?.newSeriesName ?? '', type, custom)}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
